use std::collections::{HashMap, HashSet, VecDeque};
use std::io::{Read, Write};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use portable_pty::{native_pty_system, Child, CommandBuilder, MasterPty, PtySize};
use tauri::{AppHandle, Emitter, State};
use serde::{Deserialize, Serialize};

use crate::screen::{classify, plan_delivery, ScreenModel, TurnState};

const STATUS_TICK: Duration = Duration::from_millis(200);
/// How often a failed tmux pane lookup is retried (the session may still be starting).
const PANE_LOOKUP_RETRY: Duration = Duration::from_secs(2);

#[derive(Serialize, Clone)]
pub struct PtyOutput {
    pub id: String,
    pub data: String,
}

#[derive(Serialize, Clone)]
pub struct PtyExit {
    pub id: String,
    pub code: u32,
}

#[derive(Serialize, Clone)]
pub struct PtyStatusEvent {
    pub id: String,
    pub status: &'static str,
}

/// One pending queue entry, as shown to the user (tile popover).
#[derive(Serialize, Clone)]
pub struct QueueItem {
    pub from_label: String,
    pub msg: String,
}

#[derive(Serialize, Clone)]
pub struct PtyQueueEvent {
    pub id: String,
    pub pending: usize,
    pub items: Vec<QueueItem>,
}

/// One inter-agent message on the ledger (per-edge history on the canvas).
#[derive(Serialize, Clone)]
pub struct LedgerEntry {
    pub from: String,
    pub to: String,
    pub from_label: String,
    pub to_label: String,
    /// "ask" | "reply" | "raw"
    pub kind: String,
    pub msg: String,
    /// Epoch milliseconds.
    pub ts: u64,
}

const LEDGER_CAP: usize = 500;

/// Prompt waiting to be typed into a terminal (delivered when it's idle).
pub struct QueuedMsg {
    pub from_label: String,
    /// Sender node id (None for prompts coming from the app itself).
    pub from_id: Option<String>,
    pub msg: String,
    /// Fired once the last byte of the prompt was written to the PTY.
    pub delivered_tx: Option<tokio::sync::oneshot::Sender<()>>,
}

/// An `ask` in flight: `asker` is blocked waiting for `target`. If `target`
/// messages `asker` back meanwhile (the ask-back pattern), that resolves it.
pub struct AskWaiter {
    pub asker_id: String,
    pub target_id: String,
    pub tx: tokio::sync::oneshot::Sender<String>,
}

pub struct PtySession {
    writer: Box<dyn Write + Send>,
    /// None once the program exited on Windows: the pseudoconsole is closed
    /// so the reader sees EOF (see `close_console_on_exit`).
    master: Option<Box<dyn MasterPty + Send>>,
    child: Box<dyn Child + Send + Sync>,
    child_pid: Option<u32>,
    /// Headless emulator mirroring the PTY: screen text, paste mode, activity.
    pub screen: ScreenModel,
    pub turn: TurnState,
    /// When the last turn ended (→ idle) and the screen at that moment. The
    /// next queued prompt goes in on the same tick, so an `ask` polling for
    /// idle could otherwise miss its turn's end and read the next one.
    pub last_idle: Option<(Instant, String)>,
    /// Since when the current turn has been running (None while idle): the
    /// "finished" report says how long it took and skips short flips (boot).
    pub working_since: Option<Instant>,
    /// The current turn was an ask from another agent: its answer already
    /// goes to the log as `answer`, so no "finished" report for it.
    pub turn_for_agent: bool,
    /// The user pressed Enter in this terminal through the app (pty_write):
    /// a task may have started even while the reader still sees the boot
    /// (backlog E5, D32). Cleared at each turn's end.
    pub submitted_at: Option<Instant>,
    /// When the process started (monotonic and wall clock): the boot turn's
    /// report needs a transcript written after it (D32).
    pub spawned_at: Instant,
    pub spawned_wall: std::time::SystemTime,
    /// "shell" or an agent type — shells take bare commands and get their busy
    /// state from the foreground process group.
    pub agent_type: String,
    /// A prompt is being typed (multi-step write in progress).
    delivering: bool,
    /// Per-terminal secret (env NARRATER_TOKEN) proving identity on the socket.
    pub token: String,
    /// The project the terminal works on (its cwd, or the one its role
    /// directory points to) — where routine pre-run scripts run.
    pub project_dir: PathBuf,
    /// The SSH server / Docker container it runs in (None: this machine)
    pub remote: Option<crate::environments::Environment>,
    /// Its persistent tmux session (outlives the app), ended when the
    /// terminal is removed for good
    pub tmux: Option<TmuxSession>,
    /// Local tmux only: the pid of the shell in its pane, looked up lazily
    /// (with the time of the last failed lookup, to retry sparingly).
    pane_pid: Option<i32>,
    pane_lookup_failed: Option<Instant>,
    /// Claude Code on this machine: where it keeps this terminal's transcripts
    /// (`~/.claude/projects/<spawn dir>/`). An ask reads its answer there (O5).
    pub transcript_dir: Option<PathBuf>,
    /// The exact transcript, when the status line reported it (D17).
    pub transcript_hint: Option<PathBuf>,
}

/// A terminal's tmux session: local, or in its remote environment.
#[derive(Clone)]
pub struct TmuxSession {
    pub name: String,
    pub remote: Option<crate::environments::Environment>,
}

impl TmuxSession {
    /// Ends it (in the background: a remote one goes over ssh / docker).
    pub fn end(&self) {
        let session = self.clone();
        std::thread::spawn(move || match &session.remote {
            Some(env) => {
                let _ = crate::environments::end_sessions(env, Some(&session.name));
            }
            None => {
                if let Some(tmux) = crate::environments::local_tmux() {
                    crate::environments::local_kill(&tmux, &session.name);
                }
            }
        });
    }
}

impl PtySession {
    pub fn is_shell(&self) -> bool {
        self.agent_type == "shell"
    }

    /// Shells only: is a job other than the shell itself in the foreground?
    #[cfg(unix)]
    fn foreground_busy(&self) -> Option<bool> {
        let leader = self.master.as_ref()?.process_group_leader()?;
        let pid = self.child_pid? as i32;
        Some(leader != pid)
    }

    /// Windows: no process groups on a console — the shell has a child.
    #[cfg(windows)]
    fn foreground_busy(&self) -> Option<bool> {
        crate::platform::foreground_busy(self.child_pid? as i32)
    }

    /// Local tmux: the shell runs in the tmux server, so the PTY's own
    /// foreground is the tmux client; ask /proc about the pane's shell.
    fn tmux_foreground_busy(&mut self, now: Instant) -> Option<bool> {
        if self.pane_pid.is_none() {
            if self.pane_lookup_failed.is_some_and(|t| now.duration_since(t) < PANE_LOOKUP_RETRY) {
                return None;
            }
            let name = self.tmux.as_ref()?.name.clone();
            let tmux = crate::environments::local_tmux()?;
            self.pane_pid = crate::screen::tmux_pane_pid(
                &tmux.display().to_string(),
                crate::environments::LOCAL_TMUX_SOCKET,
                &name,
            );
            if self.pane_pid.is_none() {
                self.pane_lookup_failed = Some(now);
                return None;
            }
        }
        let busy = crate::screen::foreground_busy(self.pane_pid?);
        if busy.is_none() {
            // The pane's shell is gone (respawned pane): look it up again
            self.pane_pid = None;
        }
        busy
    }

    /// The process whose descendants are this terminal's programs, on this
    /// machine: the pane's shell under tmux, else the PTY's child. None for
    /// a remote terminal (its ports live on the other machine).
    pub fn process_root(&mut self, now: Instant) -> Option<i32> {
        if self.remote.is_some() {
            return None;
        }
        if self.tmux.is_some() {
            if self.pane_pid.is_none() {
                if self.pane_lookup_failed.is_some_and(|t| now.duration_since(t) < PANE_LOOKUP_RETRY) {
                    return None;
                }
                let name = self.tmux.as_ref()?.name.clone();
                let tmux = crate::environments::local_tmux()?;
                self.pane_pid =
                    crate::screen::tmux_pane_pid(&tmux.display().to_string(), crate::environments::LOCAL_TMUX_SOCKET, &name);
                if self.pane_pid.is_none() {
                    self.pane_lookup_failed = Some(now);
                }
            }
            return self.pane_pid;
        }
        self.child_pid.map(|p| p as i32)
    }

    fn compute_turn(&mut self, now: Instant) -> TurnState {
        // Remote: the local foreground is ssh / docker — only the screen tells
        let fg = match (self.is_shell() && self.remote.is_none(), self.tmux.is_some()) {
            (false, _) => None,
            (true, false) => self.foreground_busy(),
            (true, true) => self.tmux_foreground_busy(now),
        };
        if fg == Some(true) {
            self.screen.mark_active(now);
        }
        let since = now.saturating_duration_since(self.screen.last_change);
        classify(&self.screen.footer(), self.screen.title(), since, self.is_shell(), fg)
    }
}

#[derive(Default)]
pub struct PtyStateInner {
    pub sessions: HashMap<String, PtySession>,
    /// Terminal names, unique per scene (several workspaces run at once)
    pub names: crate::names::Names,
    /// Cross-workspace links (`recruit --workspace`), persisted
    pub links: crate::names::Links,
    /// In-flight asks, keyed by a request id.
    pub ask_waiters: HashMap<String, AskWaiter>,
    /// Agent ropes mirrored from the canvas. Undirected: an edge between two
    /// terminals lets either side `ask` the other.
    pub connections: HashSet<(String, String)>,
    /// Per-terminal prompt queue, drained when the terminal is idle.
    pub inbox: HashMap<String, VecDeque<QueuedMsg>>,
    /// In-flight canvas requests (CLI → frontend), resolved by canvas_respond.
    pub canvas_waiters: HashMap<String, tokio::sync::oneshot::Sender<String>>,
    /// Latest inter-agent messages — per-edge conversation history.
    pub ledger: VecDeque<LedgerEntry>,
    /// Terminals in Maestro mode (mirrored from the canvas) — may manage routines.
    pub maestros: HashSet<String>,
    /// Remote terminals still starting (connecting, setting up): asks wait
    pub booting: HashSet<String>,
    /// Every ask with its outcome, persisted (`narrater wait`, `narrater asks`)
    pub asks: Arc<crate::asks::AskStore>,
    /// Agent usage reported through the Claude status line (usage.rs)
    pub usage: Arc<Mutex<crate::usage::UsageState>>,
}

impl PtyStateInner {
    pub fn connected(&self, a: &str, b: &str) -> bool {
        self.connections.contains(&(a.to_string(), b.to_string()))
            || self.connections.contains(&(b.to_string(), a.to_string()))
            || self.links.linked(a, b)
    }

    pub fn label_of(&self, id: &str) -> String {
        self.names.label_of(id)
    }

    /// How `viewer` addresses `id` (`Name`, or `Name @ Workspace` across scenes).
    pub fn address(&self, id: &str, viewer: &str) -> String {
        self.names.address(id, viewer)
    }
}

#[derive(Clone)]
pub struct PtyState(pub Arc<Mutex<PtyStateInner>>);

impl Default for PtyState {
    fn default() -> Self {
        PtyState(Arc::new(Mutex::new(PtyStateInner {
            links: crate::names::Links::load(),
            asks: Arc::new(crate::asks::AskStore::load(crate::asks::default_path())),
            usage: Arc::new(Mutex::new(crate::usage::UsageState::load())),
            ..Default::default()
        })))
    }
}

/// Role context written as instruction files the agent loads by itself
/// (see roles::install_role_dir).
#[derive(Deserialize, Clone)]
pub struct RoleSpec {
    /// Directory key under `.narrater/roles/` (role id, or the terminal id
    /// when the instructions were customized for this terminal).
    pub key: String,
    pub name: Option<String>,
    pub instructions: String,
    #[serde(default)]
    pub orchestrator: bool,
}

/// Session markers of whatever launched NarraTer (a Claude Code terminal, a
/// Maestri canvas…). Inherited by our terminals they would tie each agent to
/// the parent session (e.g. Claude disables transcript saving in "child
/// sessions") or point its CLI at another app's socket.
const INHERITED_SESSION_VARS: &[&str] = &[
    "CLAUDECODE",
    "CLAUDE_CODE_CHILD_SESSION",
    "CLAUDE_CODE_SESSION_ID",
    "CLAUDE_CODE_SESSION_ATTENDED",
    "CLAUDE_CODE_ENTRYPOINT",
    "CLAUDE_CODE_EXECPATH",
    "CLAUDE_CODE_MESSAGING_SOCKET",
    "CLAUDE_CODE_MESSAGING_TOKEN",
    "CLAUDE_PID",
    "CLAUDE_EFFORT",
];
const INHERITED_SESSION_PREFIXES: &[&str] = &["MAESTRI_"];

/// Public for `turn_eval`, which must start agents with the same environment
/// the app gives them (backlog item on the measurement leaking session vars).
pub fn is_inherited_session_var(name: &str) -> bool {
    INHERITED_SESSION_VARS.contains(&name) || INHERITED_SESSION_PREFIXES.iter().any(|p| name.starts_with(p))
}

/// The program a local terminal starts. On Linux, as given. On Windows the
/// presets' Unix shell (`/bin/bash`) becomes the Windows shell
/// (`platform::default_shell`), and a bare name is looked up on PATH with
/// %PATHEXT%: npm installs agents as `.cmd` shims, which ConPTY can only
/// start through `cmd /c`. Remote terminals (ssh, docker) are left alone.
#[cfg_attr(unix, allow(unused_variables))]
fn local_program(program: String, args: Vec<String>, remote: bool) -> (String, Vec<String>) {
    #[cfg(windows)]
    if !remote {
        if program == "/bin/bash" || program == "/bin/sh" {
            return (crate::platform::default_shell(), args);
        }
        let found = if program.contains(['/', '\\']) {
            Some(PathBuf::from(&program)).filter(|p| p.is_file())
        } else {
            crate::platform::find_on_path(&program).or_else(|| crate::platform::find_installed(&program))
        };
        if let Some(path) = found {
            let ext = path.extension().map(|e| e.to_string_lossy().to_ascii_lowercase()).unwrap_or_default();
            let shown = path.display().to_string();
            return match ext.as_str() {
                "cmd" | "bat" => ("cmd.exe".to_string(), ["/c".to_string(), shown].into_iter().chain(args).collect()),
                "ps1" => (
                    "powershell.exe".to_string(),
                    ["-NoLogo", "-ExecutionPolicy", "Bypass", "-File", shown.as_str()]
                        .iter()
                        .map(|s| s.to_string())
                        .chain(args)
                        .collect(),
                ),
                _ => (shown, args),
            };
        }
    }
    (program, args)
}

/// Expands `~` and falls back to $HOME when the directory doesn't exist.
fn resolve_cwd(cwd: Option<&str>) -> PathBuf {
    let home = dirs::home_dir().unwrap_or_else(|| PathBuf::from("/"));
    let Some(raw) = cwd.map(str::trim).filter(|s| !s.is_empty()) else { return home };
    let path = if raw == "~" {
        home.clone()
    } else if let Some(rest) = raw.strip_prefix("~/") {
        home.join(rest)
    } else {
        PathBuf::from(raw)
    };
    if path.is_dir() { path } else { home }
}

/// Pre-accepts Claude Code's folder-trust dialog for `dir` (and, when spawning
/// with --dangerously-skip-permissions, its one-time bypass warning) in
/// ~/.claude.json, so agent terminals boot straight into the prompt. Written
/// atomically (temp file + rename): Claude itself rewrites this file, and a
/// truncated read would wipe the user's settings.
fn pre_trust_claude_dir(dir: &std::path::Path, bypass_permissions: bool) {
    let Some(home) = dirs::home_dir() else { return };
    let config_path = home.join(".claude.json");
    // Claude Code on Windows keys projects as `C:/Users/…` (forward slashes)
    let dir = dir.to_string_lossy().to_string();
    let dir = if cfg!(windows) { dir.replace('\\', "/") } else { dir };

    // A corrupt/unreadable existing config is left untouched — never clobber.
    let mut root: serde_json::Value = match std::fs::read_to_string(&config_path) {
        Ok(raw) => match serde_json::from_str(&raw) {
            Ok(v) => v,
            Err(_) => return,
        },
        Err(_) => serde_json::json!({}),
    };

    let Some(obj) = root.as_object_mut() else { return };
    let mut changed = false;

    let projects = obj.entry("projects").or_insert_with(|| serde_json::json!({}));
    if let Some(projects) = projects.as_object_mut() {
        let project = projects.entry(dir).or_insert_with(|| serde_json::json!({}));
        if let Some(project) = project.as_object_mut() {
            if project.get("hasTrustDialogAccepted").and_then(|v| v.as_bool()) != Some(true) {
                project.insert("hasTrustDialogAccepted".into(), serde_json::json!(true));
                changed = true;
            }
        }
    }

    if bypass_permissions
        && obj.get("bypassPermissionsModeAccepted").and_then(|v| v.as_bool()) != Some(true)
    {
        obj.insert("bypassPermissionsModeAccepted".into(), serde_json::json!(true));
        changed = true;
    }

    if changed {
        if let Ok(json) = serde_json::to_string(&root) {
            let tmp = config_path.with_extension(format!("json.narrater-{}", std::process::id()));
            if std::fs::write(&tmp, json).is_ok() && std::fs::rename(&tmp, &config_path).is_err() {
                let _ = std::fs::remove_file(&tmp);
            }
        }
    }
}

/// Extracts the valid UTF-8 prefix of `buf`, leaving an incomplete trailing
/// sequence (at most 3 bytes) behind for the next PTY read.
fn drain_utf8(buf: &mut Vec<u8>) -> String {
    match std::str::from_utf8(buf) {
        Ok(_) => String::from_utf8(std::mem::take(buf)).unwrap(),
        Err(e) if e.error_len().is_none() && buf.len() - e.valid_up_to() < 4 => {
            let tail = buf.split_off(e.valid_up_to());
            let head = std::mem::replace(buf, tail);
            String::from_utf8(head).unwrap()
        }
        Err(_) => String::from_utf8_lossy(&std::mem::take(buf)).into_owned(),
    }
}

/// A terminal of a remote workspace, ready to start: the local command
/// (ssh / docker exec) and where the project is over there.
struct RemoteLaunch {
    argv: Vec<String>,
    project_dir: String,
    env: crate::environments::Environment,
}

/// Prepares a remote terminal: the bridge address it will use, setup (CLI
/// wrapper, skills — once per environment), its role files and launcher.
#[allow(clippy::too_many_arguments)]
async fn prepare_remote(
    env: crate::environments::Environment,
    id: &str,
    token: &str,
    label: &str,
    scene: &str,
    cwd: Option<String>,
    role: Option<RoleSpec>,
    program: String,
    args: Vec<String>,
) -> Result<RemoteLaunch, String> {
    use crate::environments::{self as envs, Environment};
    let port = crate::bridge::port().ok_or("the bridge isn't running yet — try again in a moment")?;
    // How the remote CLI reaches the bridge
    let (bridge, socket) = match &env {
        Environment::Ssh { .. } => {
            let sock = format!("/tmp/narrater-{}.sock", &uuid::Uuid::new_v4().simple().to_string()[..12]);
            (format!("unix:{}", sock), Some(sock))
        }
        _ => {
            let probe = env.clone();
            let gateway = tauri::async_runtime::spawn_blocking(move || envs::docker_gateway(&probe))
                .await
                .map_err(|e| e.to_string())??;
            match gateway {
                Some(ip) => {
                    crate::bridge::ensure_listener(&ip).await?;
                    (format!("tcp:{}:{}", ip, port), None)
                }
                None => (format!("tcp:127.0.0.1:{}", port), None),
            }
        }
    };
    let (id_s, token_s, label_s, scene_s) = (id.to_string(), token.to_string(), label.to_string(), scene.to_string());
    let env2 = env.clone();
    let project_dir = tauri::async_runtime::spawn_blocking(move || {
        let info = envs::ensure_setup(&env2, &crate::ipc::skills(), false)?;
        envs::prepare_launch(&env2, &info, &envs::Launch {
            id: &id_s,
            token: &token_s,
            label: &label_s,
            scene: &scene_s,
            cwd: cwd.as_deref(),
            role: role.as_ref(),
            program: &program,
            args: &args,
            bridge: &bridge,
        })
    })
    .await
    .map_err(|e| e.to_string())??;
    Ok(RemoteLaunch { argv: envs::pty_command(&env, id, socket.as_deref(), port), project_dir, env })
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn pty_spawn(
    id: String,
    command: String,
    args: Option<Vec<String>>,
    cols: u16,
    rows: u16,
    label: Option<String>,
    agent_type: Option<String>,
    cwd: Option<String>,
    role: Option<RoleSpec>,
    scene: Option<String>,
    app_handle: AppHandle,
    state: State<'_, PtyState>,
) -> Result<String, String> {
    let bypass_permissions = args.as_ref().is_some_and(|a| {
        a.iter().any(|s| s == "--dangerously-skip-permissions")
    });

    // With explicit args, `command` is the program; otherwise fall back to
    // whitespace-splitting the command string (custom agents, no quoting)
    let (program, prog_args): (String, Vec<String>) = match args {
        Some(args) => (command.clone(), args),
        None => {
            let mut parts = command.split_whitespace();
            let program = parts.next().ok_or("empty command")?.to_string();
            (program, parts.map(str::to_string).collect())
        }
    };
    let remote_scene = crate::workspaces::environment_of(scene.as_deref().unwrap_or_default()).is_some();
    let (program, prog_args) = local_program(program, prog_args, remote_scene);
    let agent_type = agent_type.unwrap_or_else(|| "shell".to_string());
    let agent_type_for_log = agent_type.clone();
    let role = role.filter(|r| agent_type != "shell" && !r.instructions.trim().is_empty());

    // Labels address agents in `narrater ask`; disambiguate duplicates in
    // the scene so two "claude" terminals never clobber each other's route.
    // Reserved before spawn so the child sees its own identity in the
    // environment.
    let scene = scene.unwrap_or_default();
    let effective_label = {
        let mut inner = state.0.lock().unwrap();
        let base = label.unwrap_or_else(|| id.clone());
        let name = inner.names.set(&id, &scene, &base);
        inner.links.refresh_label(&id, &name);
        name
    };
    let token = uuid::Uuid::new_v4().simple().to_string();

    // Swapping the agent in place (same id, `recruit --replace`, role
    // change): its old persistent session must go, or the new spawn would
    // reattach to the old agent
    let old_tmux = state.0.lock().unwrap().sessions.get(&id).and_then(|s| s.tmux.clone());
    if let Some(old) = old_tmux {
        match &old.remote {
            Some(env) => {
                let (env, name) = (env.clone(), old.name.clone());
                let _ = tauri::async_runtime::spawn_blocking(move || crate::environments::end_sessions(&env, Some(&name))).await;
            }
            None => {
                if let Some(tmux) = crate::environments::local_tmux() {
                    crate::environments::local_kill(&tmux, &old.name);
                }
            }
        }
    }

    // A workspace on an SSH server or in a Docker container: the terminal is
    // ssh / docker exec running the agent over there
    let remote = match crate::workspaces::environment_of(&scene) {
        Some(env) => {
            state.0.lock().unwrap().booting.insert(id.clone());
            let prepared = prepare_remote(
                env, &id, &token, &effective_label, &scene, cwd.clone(), role.clone(), program.clone(), prog_args.clone(),
            )
            .await;
            if prepared.is_err() {
                state.0.lock().unwrap().booting.remove(&id);
            }
            match prepared {
                Ok(r) => Some(r),
                Err(e) => {
                    state.0.lock().unwrap().names.remove(&id);
                    return Err(e);
                }
            }
        }
        None => None,
    };

    let pty_system = native_pty_system();
    let pair = pty_system
        .openpty(PtySize { rows, cols, pixel_width: 0, pixel_height: 0 })
        .map_err(|e| e.to_string())?;

    let key = crate::environments::session_key(&id);
    let mut tmux_session = None;
    let is_claude = agent_type == "claude"
        || std::path::Path::new(&program).file_name().is_some_and(|n| n == "claude");
    let (mut cmd, project_dir, spawn_dir) = match &remote {
        Some(r) => {
            let mut cmd = CommandBuilder::new(&r.argv[0]);
            cmd.args(&r.argv[1..]);
            let home = dirs::home_dir().unwrap_or_else(|| PathBuf::from("/"));
            if r.env.persistent() {
                tmux_session = Some(TmuxSession { name: format!("narrater-{}", key), remote: Some(r.env.clone()) });
            }
            (cmd, PathBuf::from(&r.project_dir), home)
        }
        None => {
            let mut cmd = CommandBuilder::new(&program);
            cmd.args(&prog_args);
            // Working directory: the project the terminal works on. With a
            // role, the agent starts inside `.narrater/roles/<key>/` so it
            // loads the role's CLAUDE.md / AGENTS.md natively — the files
            // point back to the project.
            let project_dir = resolve_cwd(cwd.as_deref());
            let spawn_dir = match role.as_ref() {
                Some(r) => crate::roles::install_role_dir(&project_dir, r, &command).unwrap_or_else(|e| {
                    eprintln!("[NarraTer] {}", e);
                    project_dir.clone()
                }),
                None => project_dir.clone(),
            };
            // Persistent: the agent runs inside our tmux server, so it keeps
            // running when NarraTer closes; reopening reattaches (`-A`)
            let tmux = crate::preferences::get().persistent_sessions.then(crate::environments::local_tmux).flatten();
            let launched = tmux.and_then(|tmux| {
                let bin = crate::platform::local_bin().unwrap_or_default();
                let cli = bin.join(crate::platform::CLI_NAME).display().to_string();
                let path = crate::platform::path_with(&bin).to_string_lossy().into_owned();
                let socket = crate::ipc::socket_path();
                let exports = [
                    ("NARRATER_SOCKET", socket.as_str()),
                    ("NARRATER_ID", id.as_str()),
                    ("NARRATER_TOKEN", token.as_str()),
                    ("NARRATER_LABEL", effective_label.as_str()),
                    ("NARRATER_SCENE", scene.as_str()),
                    ("NARRATER_KEY", key.as_str()),
                    ("NARRATER_CLI", cli.as_str()),
                    ("PATH", path.as_str()),
                    ("TERM_PROGRAM", "NarraTer"),
                    ("COLORTERM", "truecolor"),
                ];
                let argv: Vec<String> = std::iter::once(program.clone()).chain(prog_args.iter().cloned()).collect();
                let run = crate::environments::local_launch(&key, &exports, &spawn_dir, &argv)
                    .map_err(|e| eprintln!("[NarraTer] persistent session unavailable: {}", e))
                    .ok()?;
                crate::environments::local_publish(&tmux, &key, &socket, &token);
                let name = format!("narrater-{}", key);
                let mut cmd = CommandBuilder::new(&tmux);
                cmd.args(["-L", crate::environments::LOCAL_TMUX_SOCKET, "-f"]);
                cmd.arg(crate::environments::local_tmux_conf());
                cmd.args(["new-session", "-A", "-s", name.as_str(), "sh"]);
                cmd.arg(&run);
                // The agent's title must reach the reader (D33): chained, since a
                // server already running ignores -f
                cmd.args(crate::environments::tmux_title_args());
                Some((cmd, name))
            });
            match launched {
                Some((tmux_cmd, name)) => {
                    tmux_session = Some(TmuxSession { name, remote: None });
                    (tmux_cmd, project_dir, spawn_dir)
                }
                None => (cmd, project_dir, spawn_dir),
            }
        }
    };
    cmd.cwd(&spawn_dir);

    for (name, _) in std::env::vars_os() {
        if name.to_str().is_some_and(is_inherited_session_var) {
            cmd.env_remove(name);
        }
    }
    cmd.env("TERM", "xterm-256color");
    cmd.env("COLORTERM", "truecolor");
    cmd.env("TERM_PROGRAM", "NarraTer");

    if let (Some(home), Some(bin)) = (dirs::home_dir(), crate::platform::local_bin()) {
        cmd.env("HOME", &home);
        cmd.env("PATH", crate::platform::path_with(&bin));
        cmd.env("NARRATER_CLI", bin.join(crate::platform::CLI_NAME).display().to_string());
    }

    cmd.env("NARRATER_SOCKET", crate::ipc::socket_path());
    cmd.env("NARRATER_SCENE", &scene);
    cmd.env("NARRATER_ID", &id);
    cmd.env("NARRATER_LABEL", &effective_label);
    cmd.env("NARRATER_TOKEN", &token);

    if remote.is_none() && (command == "claude" || command.ends_with("/claude")) {
        // No interactive dialogs on boot: the user creating the terminal in
        // NarraTer is the trust decision.
        pre_trust_claude_dir(&spawn_dir, bypass_permissions);
    }

    let child = match pair.slave.spawn_command(cmd) {
        Ok(c) => c,
        Err(e) => {
            state.0.lock().unwrap().names.remove(&id);
            return Err(e.to_string());
        }
    };
    drop(pair.slave);
    let writer = pair.master.take_writer().map_err(|e| e.to_string())?;
    let mut reader = pair.master.try_clone_reader().map_err(|e| e.to_string())?;

    {
        let mut inner = state.0.lock().unwrap();
        // Same id already running = the node swaps its agent in place
        // (`narrater recruit --replace`, `role assign`). Its connections and
        // label stay; the old process goes, and so do asks waiting on it —
        // they'd otherwise end up reading the new agent's screen.
        if let Some(mut old) = inner.sessions.remove(&id) {
            let _ = old.child.kill();
            std::thread::spawn(move || {
                let _ = old.child.wait();
            });
            inner.ask_waiters.retain(|_, w| w.target_id != id);
        }
        inner.booting.remove(&id);
        inner.sessions.insert(id.clone(), PtySession {
            writer: Box::new(writer),
            master: Some(pair.master),
            child_pid: child.process_id(),
            child,
            screen: ScreenModel::new(rows, cols),
            turn: TurnState::Working,
            last_idle: None,
            // The boot is not a task: the first report comes after a prompt
            working_since: None,
            turn_for_agent: false,
            submitted_at: None,
            spawned_at: Instant::now(),
            spawned_wall: std::time::SystemTime::now(),
            agent_type,
            delivering: false,
            token: token.clone(),
            project_dir: project_dir.clone(),
            remote: remote.as_ref().map(|r| r.env.clone()),
            tmux: tmux_session,
            pane_pid: None,
            pane_lookup_failed: None,
            transcript_dir: (is_claude && remote.is_none()).then(|| crate::transcript::claude_project_dir(&spawn_dir)).flatten(),
            transcript_hint: None,
        });
    }
    let spawn_label = state.0.lock().unwrap().label_of(&id);
    crate::activity::record(crate::activity::ActivityEvent::new("spawn", &id, &spawn_label).detail(agent_type_for_log));

    let id_clone = id.clone();
    let app_clone = app_handle.clone();
    let state_arc = Arc::clone(&state.0);
    #[cfg(windows)]
    close_console_on_exit(Arc::clone(&state.0), id.clone(), token.clone());

    std::thread::spawn(move || {
        let mut buf = [0u8; 8192];
        let mut carry: Vec<u8> = Vec::new();
        loop {
            match reader.read(&mut buf) {
                Ok(0) | Err(_) => {
                    let (child, exit_label) = {
                        let mut inner = state_arc.lock().unwrap();
                        // Superseded by a respawn under the same id: the new
                        // session owns the id now — nothing to clean, no exit
                        // event (the frontend would mark the new one dead).
                        if !inner.sessions.get(&id_clone).is_some_and(|s| s.token == token) {
                            break;
                        }
                        // Dropping the senders wakes pending asks with a clean error
                        inner.ask_waiters.retain(|_, w| w.target_id != id_clone && w.asker_id != id_clone);
                        inner.inbox.remove(&id_clone);
                        let label = inner.label_of(&id_clone);
                        inner.names.remove(&id_clone);
                        (inner.sessions.remove(&id_clone).map(|s| s.child), label)
                    };
                    let code = child
                        .and_then(|mut c| c.wait().ok())
                        .map(|status| status.exit_code())
                        .unwrap_or(0);
                    crate::activity::record(
                        crate::activity::ActivityEvent::new("exit", &id_clone, &exit_label).status(&code.to_string()),
                    );
                    let _ = app_clone.emit("pty_exit", PtyExit { id: id_clone, code });
                    break;
                }
                Ok(n) => {
                    if let Some(s) = state_arc.lock().unwrap().sessions.get_mut(&id_clone) {
                        s.screen.feed(&buf[..n]);
                    }
                    carry.extend_from_slice(&buf[..n]);
                    let data = drain_utf8(&mut carry);
                    if !data.is_empty() {
                        let _ = app_clone.emit("pty_output", PtyOutput { id: id_clone.clone(), data });
                    }
                }
            }
        }
    });

    Ok(effective_label)
}

#[tauri::command]
pub fn pty_write(id: String, data: String, state: State<'_, PtyState>) -> Result<(), String> {
    let mut inner = state.0.lock().unwrap();
    let Some(session) = inner.sessions.get_mut(&id) else { return Ok(()) };
    // An Enter from the user may start a task: remember when (D32)
    if data.contains('\r') {
        session.submitted_at = Some(Instant::now());
    }
    session.writer.write_all(data.as_bytes()).map_err(|e| e.to_string())?;
    session.writer.flush().map_err(|e| e.to_string())
}

/// Windows: ConPTY keeps its output pipe open after the program exits, until
/// the pseudoconsole itself is closed — the reader would never see EOF, and an
/// exited or closed terminal would stay in the map, never reported as exited.
/// Wait for the program, then close the pseudoconsole (drop the master); the
/// reader then ends and cleans up as on Linux.
#[cfg(windows)]
fn close_console_on_exit(state: Arc<Mutex<PtyStateInner>>, id: String, token: String) {
    let Some(pid) = state.lock().unwrap().sessions.get(&id).and_then(|s| s.child_pid) else { return };
    std::thread::spawn(move || {
        crate::platform::wait_for_exit(pid);
        // Same session (not a respawn under the same id)
        let master = state.lock().unwrap().sessions.get_mut(&id).filter(|s| s.token == token).and_then(|s| s.master.take());
        drop(master);
    });
}

#[tauri::command]
pub fn pty_resize(id: String, cols: u16, rows: u16, state: State<'_, PtyState>) -> Result<(), String> {
    let mut inner = state.0.lock().unwrap();
    if let Some(session) = inner.sessions.get_mut(&id) {
        if let Some(master) = &session.master {
            master.resize(PtySize { rows, cols, pixel_width: 0, pixel_height: 0 }).map_err(|e| e.to_string())?;
        }
        session.screen.resize(rows, cols);
    }
    Ok(())
}

#[tauri::command]
pub fn pty_kill(id: String, state: State<'_, PtyState>) -> Result<(), String> {
    // Kill the child but keep the session in the map: the reader thread sees
    // EOF, reaps the real exit code and does the full cleanup there.
    let mut inner = state.0.lock().unwrap();
    if let Some(session) = inner.sessions.get_mut(&id) {
        // Removed for good: a persistent session goes too (closing the app
        // doesn't come through here, so agents outlive it)
        if let Some(t) = &session.tmux {
            t.end();
        }
        session.child.kill().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn pty_update_label(id: String, label: String, state: State<'_, PtyState>) -> Result<(), String> {
    let mut inner = state.0.lock().unwrap();
    inner.names.rename(&id, &label)?;
    inner.links.refresh_label(&id, &label);
    Ok(())
}

#[tauri::command]
pub fn connections_sync(connections: Vec<(String, String)>, state: State<'_, PtyState>) -> Result<(), String> {
    let mut inner = state.0.lock().unwrap();
    inner.connections = connections.into_iter().collect();
    Ok(())
}

/// Terminals in Maestro mode — commands only a Maestro may run check it.
#[tauri::command]
pub fn maestros_sync(ids: Vec<String>, state: State<'_, PtyState>) -> Result<(), String> {
    state.0.lock().unwrap().maestros = ids.into_iter().collect();
    Ok(())
}

/// Current turn state of each live session (the frontend re-syncs on load).
#[tauri::command]
pub fn pty_statuses(state: State<'_, PtyState>) -> HashMap<String, &'static str> {
    let inner = state.0.lock().unwrap();
    inner.sessions.iter().map(|(id, s)| (id.clone(), s.turn.as_str())).collect()
}

pub fn now_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/// Records an inter-agent message on the ledger (ring buffer) and notifies
/// the front via `narrater_msg` — feeds the history and the edge pulses.
pub fn record_msg(state_arc: &Arc<Mutex<PtyStateInner>>, app: &AppHandle, entry: LedgerEntry) {
    // Asks and their replies have their own events (ask/delivered/answer)
    if entry.kind != "ask" && entry.kind != "reply" {
        crate::activity::record(
            crate::activity::ActivityEvent::new("message", &entry.from, &entry.from_label)
                .peer(&entry.to, &entry.to_label)
                .status(&entry.kind)
                .text(&entry.msg),
        );
    }
    {
        let mut inner = state_arc.lock().unwrap();
        inner.ledger.push_back(entry.clone());
        if inner.ledger.len() > LEDGER_CAP {
            inner.ledger.pop_front();
        }
    }
    let _ = app.emit("narrater_msg", entry);
}

pub(crate) fn queue_snapshot(inner: &PtyStateInner, id: &str) -> Vec<QueueItem> {
    inner
        .inbox
        .get(id)
        .map(|q| {
            q.iter()
                .map(|m| QueueItem { from_label: m.from_label.clone(), msg: m.msg.clone() })
                .collect()
        })
        .unwrap_or_default()
}

/// Conversation history between two nodes (both directions), for the panel
/// opened by clicking an agent edge.
#[tauri::command]
pub fn narrater_ledger(a: String, b: String, state: State<'_, PtyState>) -> Vec<LedgerEntry> {
    let inner = state.0.lock().unwrap();
    inner
        .ledger
        .iter()
        .filter(|e| (e.from == a && e.to == b) || (e.from == b && e.to == a))
        .cloned()
        .collect()
}

/// What changed in a character's working directory (agent panel, F6). Only
/// on this machine: a remote terminal's files aren't here.
// Off the main thread: git takes a while, and the window would freeze with it
#[tauri::command(async)]
pub fn work_changes(id: String, state: State<'_, PtyState>) -> Result<crate::floors::WorkChanges, String> {
    let (dir, remote) = {
        let inner = state.0.lock().unwrap();
        let s = inner.sessions.get(&id).ok_or_else(|| "this character isn't running".to_string())?;
        (s.project_dir.clone(), s.remote.as_ref().map(|r| r.describe()))
    };
    if let Some(r) = remote {
        return Err(format!("its files are on {}", r));
    }
    crate::floors::changes_in(&dir)
}

/// The last `lines` non-empty rows of a character's screen, for the peek in
/// the cast (backlog I8): what it is asking when it waits for the narrator.
#[tauri::command]
pub fn pty_screen_tail(id: String, lines: Option<usize>, state: State<'_, PtyState>) -> Result<String, String> {
    let inner = state.0.lock().unwrap();
    let s = inner.sessions.get(&id).ok_or_else(|| "this character isn't running".to_string())?;
    Ok(screen_tail(&s.screen.text(), lines.unwrap_or(8).min(40)))
}

/// The last `n` rows that have text, without trailing spaces.
pub fn screen_tail(text: &str, n: usize) -> String {
    let rows: Vec<&str> = text.lines().map(str::trim_end).collect();
    let end = rows.iter().rposition(|r| !r.trim().is_empty()).map_or(0, |i| i + 1);
    let mut start = end;
    let mut seen = 0;
    while start > 0 && seen < n {
        start -= 1;
        if !rows[start].trim().is_empty() {
            seen += 1;
        }
    }
    rows[start..end].join("\n")
}

/// Cancels a queued prompt (index into terminal `id`'s queue). If it was an
/// ask, dropping the delivered_tx wakes the caller with a delivery error.
#[tauri::command]
pub fn pty_queue_cancel(
    id: String,
    index: usize,
    app_handle: AppHandle,
    state: State<'_, PtyState>,
) -> Result<(), String> {
    let items = {
        let mut inner = state.0.lock().unwrap();
        if let Some(queue) = inner.inbox.get_mut(&id) {
            if index >= queue.len() {
                return Err("index outside the queue".to_string());
            }
            queue.remove(index);
            if queue.is_empty() {
                inner.inbox.remove(&id);
            }
        }
        queue_snapshot(&inner, &id)
    };
    let _ = app_handle.emit("pty_queue", PtyQueueEvent { id, pending: items.len(), items });
    Ok(())
}

/// Enqueues a prompt for idle-gated delivery into `target_id`.
/// Returns the queue position (0 = next to be delivered).
pub fn enqueue_message(
    state_arc: &Arc<Mutex<PtyStateInner>>,
    app: &AppHandle,
    target_id: &str,
    msg: QueuedMsg,
) -> usize {
    let (pending, items) = {
        let mut inner = state_arc.lock().unwrap();
        let queue = inner.inbox.entry(target_id.to_string()).or_default();
        queue.push_back(msg);
        let pending = queue.len();
        (pending, queue_snapshot(&inner, target_id))
    };
    let _ = app.emit("pty_queue", PtyQueueEvent { id: target_id.to_string(), pending, items });
    pending - 1
}

/// Withdraws a still-undelivered prompt (an ask that gave up waiting).
pub fn withdraw_message(
    state_arc: &Arc<Mutex<PtyStateInner>>,
    app: &AppHandle,
    target_id: &str,
    pred: impl Fn(&QueuedMsg) -> bool,
) {
    let items = {
        let mut inner = state_arc.lock().unwrap();
        if let Some(queue) = inner.inbox.get_mut(target_id) {
            queue.retain(|m| !pred(m));
            if queue.is_empty() {
                inner.inbox.remove(target_id);
            }
        }
        queue_snapshot(&inner, target_id)
    };
    let _ = app.emit("pty_queue", PtyQueueEvent { id: target_id.to_string(), pending: items.len(), items });
}

/// `[narrater from X]: msg` — the prompt as an agent sees it. Shells get the
/// bare command (a frame would break it).
fn frame_message(qmsg: &QueuedMsg, is_shell: bool) -> String {
    if is_shell || qmsg.from_id.is_none() {
        qmsg.msg.clone()
    } else {
        format!("[narrater from {}]: {}", qmsg.from_label, qmsg.msg)
    }
}

/// Background task: refreshes every session's screen model, derives its turn
/// state (notifying the frontend on each transition) and types the next
/// queued prompt into terminals that are idle.
/// Shortest turn reported as a finished task: below it the "working" was a
/// redraw or a blink. Measured in the real app (D33): blinks up to 2.6 s,
/// real Claude Code tasks from 6.6 s; 8 s (D30) dropped a 6.6 s task once the
/// tmux titles made the reader faster and turns measured shorter.
pub const FINISH_MIN: Duration = Duration::from_secs(4);

/// A task that just ended (D30): reported in the log as `finished`.
struct Finish {
    id: String,
    took: Duration,
    transcript_dir: Option<PathBuf>,
    transcript_hint: Option<PathBuf>,
    /// Boot turn (D32): report only if the transcript holds an answer written
    /// after this moment (otherwise the "work" was just the program starting)
    written_after: Option<std::time::SystemTime>,
}

/// A turn that just ended, to be read for its cost (D40).
struct TurnCost {
    id: String,
    agent: String,
    took: Duration,
    for_agent: bool,
    transcript_dir: Option<PathBuf>,
    transcript_hint: Option<PathBuf>,
}

/// When the turn that just ended started, if it was a task: the reader saw
/// it start (`working`), or the user pressed Enter through the app while the
/// reader still saw the boot (`submitted`, D32). None: the boot itself.
pub fn turn_start(working: Option<Instant>, submitted: Option<Instant>) -> Option<Instant> {
    working.or(submitted)
}

/// Whether a turn that just ended is reported as a finished task: agents only
/// (a shell command is its own report), not asks from another agent (their
/// answer is already logged), and only real work (FINISH_MIN).
pub fn should_report_finish(agent_type: &str, for_agent: bool, took: Duration) -> bool {
    agent_type != "shell" && !for_agent && took >= FINISH_MIN
}

/// "42 s", "3 min", "1 h 05 min": how long a task took, for the log.
pub fn format_took(d: Duration) -> String {
    let s = d.as_secs();
    if s < 60 {
        format!("took {} s", s)
    } else if s < 3600 {
        format!("took {} min", (s + 30) / 60)
    } else {
        format!("took {} h {:02} min", s / 3600, (s % 3600) / 60)
    }
}

pub async fn start_status_monitor(app: AppHandle, state: Arc<Mutex<PtyStateInner>>) {
    let mut interval = tokio::time::interval(STATUS_TICK);
    loop {
        interval.tick().await;
        let now = Instant::now();

        let mut transitions: Vec<(String, TurnState)> = Vec::new();
        let mut finishes: Vec<Finish> = Vec::new();
        let mut costs: Vec<TurnCost> = Vec::new();
        // Turns starting: keep each folder as it was (D41)
        let mut drafts: Vec<(PathBuf, String, Option<String>)> = Vec::new();
        let mut deliveries: Vec<(String, QueuedMsg, Vec<QueueItem>, bool, bool)> = Vec::new();
        {
            let mut guard = state.lock().unwrap();
            let inner = &mut *guard;
            for (id, s) in inner.sessions.iter_mut() {
                s.screen.refresh(now);
                let turn = if s.delivering { TurnState::Working } else { s.compute_turn(now) };
                if turn != s.turn {
                    let was = s.turn;
                    s.turn = turn;
                    if turn == TurnState::Idle {
                        s.last_idle = Some((now, s.screen.text()));
                        // The curtain on a task: report it (D30). Attention in
                        // between (a permission) is part of the same task.
                        let start = turn_start(s.working_since.take(), s.submitted_at.take());
                        // What the turn cost, every agent turn (D40): the
                        // transcript says, once the turn is really over
                        if let Some(since) = start {
                            if s.agent_type != "shell" && (s.transcript_dir.is_some() || s.transcript_hint.is_some()) {
                                costs.push(TurnCost {
                                    id: id.clone(),
                                    agent: s.agent_type.clone(),
                                    took: now.duration_since(since),
                                    for_agent: s.turn_for_agent,
                                    transcript_dir: s.transcript_dir.clone(),
                                    transcript_hint: s.transcript_hint.clone(),
                                });
                            }
                        }
                        match start {
                            Some(since) => {
                                let took = now.duration_since(since);
                                if should_report_finish(&s.agent_type, s.turn_for_agent, took) {
                                    finishes.push(Finish {
                                        id: id.clone(),
                                        took,
                                        transcript_dir: s.transcript_dir.clone(),
                                        transcript_hint: s.transcript_hint.clone(),
                                        written_after: None,
                                    });
                                }
                            }
                            // The boot turn ended. A prompt that came from
                            // outside the app (tmux attached elsewhere, a test's
                            // send-keys) left no mark here; the transcript tells:
                            // an answer written since the spawn means a task ran
                            // inside the boot (D32, backlog E5)
                            None if s.transcript_dir.is_some() || s.transcript_hint.is_some() => {
                                let took = now.duration_since(s.spawned_at);
                                if should_report_finish(&s.agent_type, s.turn_for_agent, took) {
                                    finishes.push(Finish {
                                        id: id.clone(),
                                        took,
                                        transcript_dir: s.transcript_dir.clone(),
                                        transcript_hint: s.transcript_hint.clone(),
                                        written_after: Some(s.spawned_wall),
                                    });
                                }
                            }
                            None => {}
                        }
                        s.turn_for_agent = false;
                    } else if turn == TurnState::Working && was == TurnState::Idle && s.working_since.is_none() {
                        // Typed straight into the terminal (not through the queue)
                        s.working_since = Some(now);
                        if s.agent_type != "shell" && s.remote.is_none() {
                            drafts.push((s.project_dir.clone(), id.clone(), None));
                        }
                    }
                    transitions.push((id.clone(), turn));
                }
            }

            // At most one prompt per terminal per tick, only into idle ones
            let ids: Vec<String> = inner.inbox.keys().cloned().collect();
            for id in ids {
                let Some(session) = inner.sessions.get_mut(&id) else {
                    inner.inbox.remove(&id);
                    continue;
                };
                if session.turn != TurnState::Idle || session.delivering || !session.screen.has_output {
                    continue;
                }
                let Some(queue) = inner.inbox.get_mut(&id) else { continue };
                let Some(msg) = queue.pop_front() else { continue };
                if queue.is_empty() {
                    inner.inbox.remove(&id);
                }
                // Working right away: the screen hasn't reacted yet, and the
                // settle window restarts from the delivery
                session.delivering = true;
                session.turn = TurnState::Working;
                session.screen.last_change = now;
                session.working_since = Some(now);
                session.turn_for_agent = msg.from_id.is_some();
                if !session.is_shell() && session.remote.is_none() {
                    drafts.push((session.project_dir.clone(), id.clone(), Some(msg.msg.clone())));
                }
                transitions.push((id.clone(), TurnState::Working));
                let is_shell = session.is_shell();
                let bracketed = session.screen.bracketed_paste();
                let items = queue_snapshot(inner, &id);
                deliveries.push((id, msg, items, is_shell, bracketed));
            }
        }

        let labels: Vec<String> = {
            let inner = state.lock().unwrap();
            transitions.iter().map(|(id, _)| inner.label_of(id)).collect()
        };
        for ((id, turn), label) in transitions.into_iter().zip(labels) {
            crate::activity::record(crate::activity::ActivityEvent::new("state", &id, &label).status(turn.as_str()));
            let _ = app.emit("pty_status", PtyStatusEvent { id, status: turn.as_str() });
        }

        for (folder, id, prompt) in drafts {
            let label = state.lock().unwrap().label_of(&id);
            tokio::task::spawn_blocking(move || crate::drafts::at_turn_start(&folder, &id, &label, prompt.as_deref()));
        }

        // What it cost: the turn's tokens from the transcript. A turn the screen
        // saw end early (still Pending there) is read again at the next idle.
        for c in costs {
            let (label, scene) = {
                let inner = state.lock().unwrap();
                (inner.label_of(&c.id), inner.names.scene_of(&c.id))
            };
            tokio::task::spawn_blocking(move || {
                if let Some(turn) = crate::transcript::latest_usage(c.transcript_dir.as_deref(), c.transcript_hint.as_deref()) {
                    crate::costs::record(crate::costs::CostEntry::of(
                        turn,
                        &c.id,
                        &label,
                        &scene,
                        &c.agent,
                        c.took.as_millis() as u64,
                        c.for_agent,
                        now_ms(),
                    ));
                }
            });
        }

        // "Finished" reports: what the character said at the end, read from
        // its transcript when it has one (Claude Code); off the monitor's tick
        for f in finishes {
            let label = state.lock().unwrap().label_of(&f.id);
            tokio::task::spawn_blocking(move || {
                let answer = match f.written_after {
                    None => crate::transcript::latest_answer(f.transcript_dir.as_deref(), f.transcript_hint.as_deref()),
                    Some(after) => match crate::transcript::latest_answer_since(
                        f.transcript_dir.as_deref(),
                        f.transcript_hint.as_deref(),
                        after,
                    ) {
                        Some(a) => Some(a),
                        None => return, // the boot was only the boot
                    },
                };
                let mut ev = crate::activity::ActivityEvent::new("finished", &f.id, &label).detail(format_took(f.took));
                if let Some(a) = answer {
                    ev = ev.text(&a);
                }
                crate::activity::record(ev);
            });
        }

        for (id, mut qmsg, items, is_shell, bracketed) in deliveries {
            let steps = plan_delivery(&frame_message(&qmsg, is_shell), bracketed, is_shell);
            let state_clone = Arc::clone(&state);
            let delivered_tx = qmsg.delivered_tx.take();
            let id_clone = id.clone();
            tokio::spawn(async move {
                for step in steps {
                    if step.delay_ms > 0 {
                        tokio::time::sleep(Duration::from_millis(step.delay_ms)).await;
                    }
                    write_to_pty(&state_clone, &id_clone, &step.data);
                }
                if let Some(s) = state_clone.lock().unwrap().sessions.get_mut(&id_clone) {
                    s.delivering = false;
                    s.screen.last_change = Instant::now();
                }
                if let Some(tx) = delivered_tx {
                    let _ = tx.send(());
                }
            });
            let _ = app.emit("pty_queue", PtyQueueEvent { id, pending: items.len(), items });
        }
    }
}

pub fn write_to_pty(state_arc: &Arc<Mutex<PtyStateInner>>, id: &str, data: &str) -> bool {
    let mut inner = state_arc.lock().unwrap();
    if let Some(session) = inner.sessions.get_mut(id) {
        let _ = session.writer.write_all(data.as_bytes());
        let _ = session.writer.flush();
        // Raw keystrokes restart the settle window like a delivery does
        session.screen.last_change = Instant::now();
        true
    } else {
        false
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn qmsg(from: Option<&str>, msg: &str) -> QueuedMsg {
        QueuedMsg {
            from_label: from.unwrap_or("app").to_string(),
            from_id: from.map(String::from),
            msg: msg.to_string(),
            delivered_tx: None,
        }
    }

    #[test]
    fn frames_agent_prompts_but_not_shell_commands() {
        assert_eq!(frame_message(&qmsg(Some("planner"), "hi"), false), "[narrater from planner]: hi");
        assert_eq!(frame_message(&qmsg(Some("planner"), "ls"), true), "ls");
        assert_eq!(frame_message(&qmsg(None, "scheduled"), false), "scheduled");
    }


    #[test]
    fn connections_are_undirected() {
        let inner = PtyStateInner {
            connections: [("a".to_string(), "b".to_string())].into_iter().collect(),
            ..Default::default()
        };
        assert!(inner.connected("a", "b"));
        assert!(inner.connected("b", "a"));
        assert!(!inner.connected("a", "c"));
    }

    #[test]
    fn parent_session_markers_are_not_inherited() {
        assert!(is_inherited_session_var("CLAUDE_CODE_CHILD_SESSION"));
        assert!(is_inherited_session_var("MAESTRI_SOCKET"));
        // Configuration stays (provider, model, API keys…)
        assert!(!is_inherited_session_var("CLAUDE_CODE_USE_BEDROCK"));
        assert!(!is_inherited_session_var("ANTHROPIC_API_KEY"));
        assert!(!is_inherited_session_var("PATH"));
    }

    #[cfg(unix)]
    #[test]
    fn resolve_cwd_expands_home_and_falls_back() {
        let home = dirs::home_dir().unwrap();
        assert_eq!(resolve_cwd(None), home);
        assert_eq!(resolve_cwd(Some("~")), home);
        assert_eq!(resolve_cwd(Some("/definitely/not/here")), home);
        assert_eq!(resolve_cwd(Some("/tmp")), PathBuf::from("/tmp"));
    }

    #[test]
    fn only_real_tasks_get_a_finished_report() {
        let long = FINISH_MIN + Duration::from_secs(1);
        assert!(should_report_finish("claude", false, long));
        // An ask from another agent: its answer is already logged
        assert!(!should_report_finish("claude", true, long));
        // A shell command is its own report
        assert!(!should_report_finish("shell", false, long));
        // A redraw or a boot step
        assert!(!should_report_finish("codex", false, Duration::from_secs(3)));
        // A real 6.6 s task (D33) is reported
        assert!(should_report_finish("claude", false, Duration::from_millis(6600)));
    }

    #[test]
    fn task_durations_read_like_a_person_would_say_them() {
        assert_eq!(format_took(Duration::from_secs(42)), "took 42 s");
        assert_eq!(format_took(Duration::from_secs(185)), "took 3 min");
        assert_eq!(format_took(Duration::from_secs(3900)), "took 1 h 05 min");
    }

    #[test]
    fn an_enter_during_the_boot_starts_a_task() {
        let t0 = Instant::now();
        let t1 = t0 + Duration::from_secs(5);
        // The reader saw the turn start: that's the start
        assert_eq!(turn_start(Some(t0), Some(t1)), Some(t0));
        // Still in the boot, but the user pressed Enter (the E5 race)
        assert_eq!(turn_start(None, Some(t1)), Some(t1));
        // Neither: the boot itself
        assert_eq!(turn_start(None, None), None);
    }

    #[test]
    fn the_screen_tail_keeps_the_last_rows_with_text() {
        let screen = "a\n\nb   \nc\n\n\n";
        assert_eq!(screen_tail(screen, 2), "b\nc");
        assert_eq!(screen_tail(screen, 9), "a\n\nb\nc");
        assert_eq!(screen_tail("", 3), "");
    }
}
