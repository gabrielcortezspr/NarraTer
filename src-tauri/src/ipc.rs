#[cfg(unix)]
use std::path::PathBuf;
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};
use serde::Deserialize;
use tauri::{AppHandle, Emitter};
use tokio::io::{AsyncRead, AsyncReadExt, AsyncWrite, AsyncWriteExt};
use tokio::sync::oneshot;

use crate::pty::{
    enqueue_message, now_ms, record_msg, withdraw_message, write_to_pty, AskWaiter, LedgerEntry,
    PtyStateInner, QueuedMsg,
};
use crate::browser::BrowserState;
use crate::chat::ChatState;
use crate::routines::RoutinesState;
use crate::asks::AskState;
use crate::screen::TurnState;

/// `ask` blocks until the target finishes — the caller's own tool timeout is
/// the real bound; this only reclaims waiters nobody is reading anymore.
const ASK_DEFAULT_TIMEOUT: Duration = Duration::from_secs(3600);
const CANVAS_TIMEOUT: Duration = Duration::from_secs(10);
const POLL: Duration = Duration::from_millis(250);
/// After delivery, the target must stay settled this long before the answer
/// is read (the screen-state settle window already applies on top).
const MIN_TURN: Duration = Duration::from_millis(800);
/// How long an ask waits for a remote teammate that is still starting.
const BOOT_WAIT: Duration = Duration::from_secs(120);
/// `--raw` returns once the terminal reacts and settles, at most this long.
const RAW_MAX_WAIT: Duration = Duration::from_secs(10);
/// Ledger copies of replies are capped — the full text goes to the caller.
const LEDGER_REPLY_CAP: usize = 4000;

/// Skills installed for the agents: (directory name, SKILL.md content).
const SKILLS: &[(&str, &str)] = &[
    ("narrater", include_str!("../assets/SKILL.md")),
    ("narrater-manager", include_str!("../assets/SKILL-manager.md")),
    ("narrater-browser", include_str!("../assets/SKILL-browser.md")),
    ("narrater-routines", include_str!("../assets/SKILL-routines.md")),
    ("narrater-scenes", include_str!("../assets/SKILL-scenes.md")),
    ("narrater-chat", include_str!("../assets/SKILL-chat.md")),
    ("narrater-me", include_str!("../assets/SKILL-me.md")),
];
/// Skills NarraTer no longer ships (Android device pages were dropped; portal and
/// workspace were renamed to browser and scenes in D47): removed wherever an older
/// version installed them.
pub const RETIRED_SKILLS: &[&str] = &["narrater-portal-devices", "narrater-portal", "narrater-workspace"];
/// The skills, as (name, SKILL.md) — also installed in remote workspaces.
pub fn skills() -> Vec<(&'static str, &'static str)> {
    SKILLS.to_vec()
}

/// Skill directories read by the agent CLIs: Claude Code, and the open Agent
/// Skills location shared by Codex, Gemini CLI, OpenCode and others.
const SKILL_BASES: &[&str] = &[".claude/skills", ".agents/skills"];

#[derive(Deserialize)]
struct IpcRequest {
    /// Caller node id (NARRATER_ID inside the terminal).
    #[serde(default)]
    from: String,
    /// Terminal secret (env NARRATER_TOKEN) proving the `from` identity.
    #[serde(default)]
    token: Option<String>,
    /// "ping" | "whoami" | "ask" | "batch" | "wait" | "asks" | "usage" | "raw" | "check" | "canvas" | "portal" | "routine" | "workspace" | "chat"
    #[serde(default)]
    mode: Option<String>,
    /// Target agent name (label) or node id.
    #[serde(default)]
    to: Option<String>,
    #[serde(default)]
    msg: Option<String>,
    /// mode "batch": agent name → prompt.
    #[serde(default)]
    batch: Option<serde_json::Map<String, serde_json::Value>>,
    #[serde(default)]
    timeout_secs: Option<u64>,
    /// mode "ask" / "batch": return the ask id(s) at once (`--no-wait`).
    #[serde(default)]
    no_wait: bool,
    /// mode "ask" / "batch": acceptance check (`--check "CMD"`), run in the
    /// target's project once its turn ends; failing turns the ask "failed".
    #[serde(default)]
    check: Option<String>,
    /// mode "wait": the ask ids (none: the caller's uncollected `--no-wait` asks).
    #[serde(default)]
    ids: Vec<String>,
    /// mode "wait": until every one finished; mode "asks": the whole history.
    #[serde(default)]
    all: bool,
    /// mode "canvas": action handled by the frontend (list, note_*, connect);
    /// mode "routine": the parsed flags.
    #[serde(default)]
    action: Option<String>,
    #[serde(default)]
    params: Option<serde_json::Value>,
    /// mode "portal": the verb's arguments after the portal name.
    #[serde(default)]
    args: Option<Vec<String>>,
}

/// Per-process socket inside a private (0700) directory.
#[cfg(unix)]
pub fn socket_path() -> String {
    static PATH: OnceLock<String> = OnceLock::new();
    PATH.get_or_init(|| {
        let dir = std::env::temp_dir().join(format!("narrater-{}", std::process::id()));
        dir.join("narrater.sock").display().to_string()
    })
    .clone()
}

/// Windows has no Unix socket in std or tokio: the CLI reaches the app over
/// TCP on loopback, `tcp:127.0.0.1:PORT`. The port is bound on first use, so
/// a terminal spawned before the server loop starts already has its address.
/// What a Unix socket's file mode gave (only the user reaches it) is kept by
/// the terminal token on every request, and Me also checks the caller's
/// process tree (`platform::tcp_peer_pid`).
#[cfg(windows)]
fn tcp_listener() -> &'static (String, Mutex<Option<std::net::TcpListener>>) {
    static LISTENER: OnceLock<(String, Mutex<Option<std::net::TcpListener>>)> = OnceLock::new();
    LISTENER.get_or_init(|| match std::net::TcpListener::bind(("127.0.0.1", 0)) {
        Ok(l) => {
            let addr = l.local_addr().map(|a| format!("tcp:{}", a)).unwrap_or_default();
            (addr, Mutex::new(Some(l)))
        }
        Err(e) => {
            eprintln!("[NarraTer IPC] Failed to listen on loopback: {}", e);
            (String::new(), Mutex::new(None))
        }
    })
}

#[cfg(windows)]
pub fn socket_path() -> String {
    tcp_listener().0.clone()
}

pub async fn start_ipc_server(
    app: AppHandle,
    state: Arc<Mutex<PtyStateInner>>,
    browser: BrowserState,
    routines: RoutinesState,
    chat: ChatState,
) {
    install_cli();
    install_skills();
    crate::usage::install_claude_statusline();
    remove_legacy_files();
    remove_stale_socket_dirs();

    let ctx = IpcCtx { app, state, browser, routines, chat };
    // Remote workspaces (SSH, Docker) reach the same dispatch over HTTP
    tokio::spawn(crate::bridge::serve(ctx.clone()));
    serve_local(ctx).await;
}

#[cfg(unix)]
async fn serve_local(ctx: IpcCtx) {
    let socket_path = socket_path();
    let dir = PathBuf::from(&socket_path).parent().map(PathBuf::from).unwrap_or_default();
    let _ = std::fs::create_dir_all(&dir);
    crate::platform::set_mode(&dir, 0o700);
    let _ = std::fs::remove_file(&socket_path);

    let listener = match tokio::net::UnixListener::bind(&socket_path) {
        Ok(l) => l,
        Err(e) => {
            eprintln!("[NarraTer IPC] Failed to bind socket {}: {}", socket_path, e);
            return;
        }
    };
    crate::platform::set_mode(std::path::Path::new(&socket_path), 0o600);

    loop {
        match listener.accept().await {
            Ok((stream, _)) => {
                let peer = stream.peer_cred().ok().and_then(|c| c.pid());
                tokio::spawn(handle_connection(stream, peer, ctx.clone()));
            }
            Err(e) => eprintln!("[NarraTer IPC] Accept error: {}", e),
        }
    }
}

#[cfg(windows)]
async fn serve_local(ctx: IpcCtx) {
    let Some(std_listener) = tcp_listener().1.lock().unwrap().take() else { return };
    let listener = match std_listener.set_nonblocking(true).and_then(|_| tokio::net::TcpListener::from_std(std_listener)) {
        Ok(l) => l,
        Err(e) => {
            eprintln!("[NarraTer IPC] Failed to listen on {}: {}", socket_path(), e);
            return;
        }
    };
    let ours = listener.local_addr().ok();
    loop {
        match listener.accept().await {
            Ok((stream, peer)) => {
                // The connection is in the table as soon as accept returns
                let pid = ours.and_then(|ours| crate::platform::tcp_peer_pid(peer, ours));
                tokio::spawn(handle_connection(stream, pid, ctx.clone()));
            }
            Err(e) => eprintln!("[NarraTer IPC] Accept error: {}", e),
        }
    }
}

/// Everything a CLI request may need.
#[derive(Clone)]
pub struct IpcCtx {
    pub app: AppHandle,
    pub state: Arc<Mutex<PtyStateInner>>,
    pub browser: BrowserState,
    pub routines: RoutinesState,
    pub chat: ChatState,
}

/// One CLI request; `peer` is the pid of the process that connected.
async fn handle_connection<S: AsyncRead + AsyncWrite + Unpin>(mut stream: S, peer: Option<i32>, ctx: IpcCtx) {
    let mut buf = Vec::new();
    if stream.read_to_end(&mut buf).await.is_err() {
        return;
    }
    // Me (D48): a token can be read from another terminal's environment by any
    // process of the user, so for Me the token isn't enough — the asking
    // process must run inside the terminal it claims to be.
    if let Some(refusal) = me_caller_check(&ctx, &buf, peer) {
        let _ = stream.write_all(refusal.as_bytes()).await;
        return;
    }
    let reply = dispatch(&ctx, &buf).await;
    let _ = stream.write_all(reply.as_bytes()).await;
}

/// For a `narrater me` request over the local socket: None when the process
/// that sent it (`peer`) descends from the terminal named in `from`.
fn me_caller_check(ctx: &IpcCtx, buf: &[u8], peer: Option<i32>) -> Option<String> {
    let v: serde_json::Value = serde_json::from_slice(buf).ok()?;
    if v["mode"] != "me" {
        return None;
    }
    let from = v["from"].as_str().unwrap_or("");
    let root = {
        let mut inner = ctx.state.lock().unwrap();
        inner.sessions.get_mut(from).and_then(|s| s.process_root(std::time::Instant::now()))
    };
    match (peer, root) {
        (Some(pid), Some(root)) if descends_from(pid, root) => None,
        _ => Some("Error: Me answers only programs running in your own NarraTer terminal — nothing was read\n".into()),
    }
}

/// Is `pid` the process `root` or one of its descendants?
pub fn descends_from(pid: i32, root: i32) -> bool {
    crate::platform::descends_from(pid, root)
}

/// Runs one CLI request (the JSON `cli_core` builds); returns what to print.
/// Every answer except Me's own is scrubbed of the user's secrets (D48).
/// Every answer to the CLI is scrubbed of Me's secrets (D48): none should
/// ever be in one, and if an agent's screen, a note or a page had one, it
/// doesn't travel to another agent.
pub async fn dispatch(ctx: &IpcCtx, buf: &[u8]) -> String {
    let out = dispatch_inner(ctx, buf).await;
    crate::me::me().redact(&out)
}

async fn dispatch_inner(ctx: &IpcCtx, buf: &[u8]) -> String {
    let IpcCtx { app, state, browser, routines, chat } = ctx;
    let req: IpcRequest = match serde_json::from_slice(buf) {
        Ok(r) => r,
        Err(_) => return "Error: invalid request format\n".to_string(),
    };

    match authenticate(&req, state) {
        Err(e) => e,
        Ok(()) => match req.mode.as_deref() {
            Some("ping") => "ok\n".to_string(),
            Some("whoami") => {
                let inner = state.lock().unwrap();
                format!("id: {}\nname: {}\n", req.from, inner.label_of(&req.from))
            }
            Some("ask") if req.no_wait => {
                let timeout = req.timeout_secs.map(Duration::from_secs).unwrap_or(ASK_DEFAULT_TIMEOUT);
                let (to, msg) = (req.to.as_deref().unwrap_or(""), req.msg.as_deref().unwrap_or(""));
                match start_ask(state, app, &req.from, to, msg, timeout, true, req.check.as_deref()) {
                    Ok(id) => {
                        let asks = Arc::clone(&state.lock().unwrap().asks);
                        let repeat = asks.get(&id).and_then(|r| r.repeat_of).and_then(|p| asks.get(&p));
                        format!(
                            "{} sent to '{}'. Collect it with `narrater wait` (or `narrater wait {}`); do NOT re-send.\n{}",
                            id,
                            to.trim(),
                            id,
                            repeat.map(|r| repeat_notice(&r) + "\n").unwrap_or_default()
                        )
                    }
                    Err(e) => with_newline(e),
                }
            }
            Some("ask") => {
                let timeout = req.timeout_secs.map(Duration::from_secs).unwrap_or(ASK_DEFAULT_TIMEOUT);
                match ask_one(state, app, &req.from, req.to.as_deref().unwrap_or(""), req.msg.as_deref().unwrap_or(""), timeout, req.check.as_deref()).await {
                    Ok(text) => with_newline(text),
                    Err(e) => with_newline(e),
                }
            }
            Some("batch") => handle_batch(&req, app, state).await,
            Some("raw") => handle_raw(&req, app, state).await,
            Some("wait") => handle_wait(&req, state).await,
            Some("asks") => handle_asks(&req, state),
            Some("usage") => {
                // `narrater usage-report`: a Claude Code status-line payload (usage.rs)
                let payload = req.params.clone().unwrap_or(serde_json::Value::Null);
                // The payload names the session's transcript: the exact file an ask reads (O5)
                if let Some(path) = payload.get("transcript_path").and_then(|p| p.as_str()).filter(|p| p.ends_with(".jsonl")) {
                    if let Some(s) = state.lock().unwrap().sessions.get_mut(&req.from) {
                        s.transcript_hint = Some(std::path::PathBuf::from(path));
                    }
                }
                let usage = Arc::clone(&state.lock().unwrap().usage);
                let event = usage.lock().unwrap().ingest_claude(&req.from, &payload, now_ms());
                let _ = app.emit("agent_usage", event);
                "ok\n".into()
            }
            Some("check") => handle_check(&req, state),
            Some("canvas") => handle_canvas(&req, app, state).await,
            Some("chat") => {
                let params = req.params.clone().unwrap_or(serde_json::Value::Null);
                with_newline(crate::chat::run_cli(chat, app, &req.from, &params))
            }
            Some("workspace") => {
                let params = req.params.clone().unwrap_or(serde_json::Value::Null);
                // "yours" in `workspace list` is the caller's own scene
                let mine = Some(state.lock().unwrap().names.scene_of(&req.from)).filter(|s| !s.is_empty());
                with_newline(crate::workspaces::run_cli(app, state, &req.from, mine, &params))
            }
            Some("routine") => {
                let params = req.params.clone().unwrap_or(serde_json::Value::Null);
                with_newline(routines.run_cli(app, state, &req.from, &params).await)
            }
            Some("me") => {
                let params = req.params.clone().unwrap_or(serde_json::Value::Null);
                let who = {
                    let inner = state.lock().unwrap();
                    crate::me::Caller {
                        id: req.from.clone(),
                        label: inner.label_of(&req.from),
                        scene: inner.names.scene_of(&req.from),
                        remote: inner.sessions.get(&req.from).and_then(|s| s.remote.as_ref().map(|r| r.describe())),
                    }
                };
                let emit = |ev: &str, v: serde_json::Value| {
                    let _ = app.emit(ev, v);
                };
                let (from, label) = (req.from.clone(), who.label.clone());
                let record = move |text: &str| {
                    crate::activity::record(crate::activity::ActivityEvent::new("me", &from, &label).text(text));
                };
                let (b, a) = (browser.clone(), app.clone());
                let fill = move |r: crate::me::FillReq| -> crate::me::BoxFut<Result<String, String>> {
                    let (b, a) = (b.clone(), a.clone());
                    Box::pin(async move { b.fill_secret(&a, r).await })
                };
                let host = crate::me::Host { emit: &emit, record: &record, fill: &fill };
                with_newline(crate::me::me().run_cli(&host, &who, &params).await)
            }
            Some("portal") => {
                let verb = req.msg.as_deref().unwrap_or("");
                let args = req.args.clone().unwrap_or_default();
                with_newline(browser.run_cli(app, &req.from, req.to.as_deref().unwrap_or(""), verb, &args).await)
            }
            _ => "Error: unknown command — run `narrater help`\n".to_string(),
        },
    }
}

fn with_newline(s: String) -> String {
    if s.ends_with('\n') { s } else { s + "\n" }
}

/// Anti-spoof: the caller proves its `from` identity with its own terminal's
/// token (env NARRATER_TOKEN).
fn authenticate(req: &IpcRequest, state: &Arc<Mutex<PtyStateInner>>) -> Result<(), String> {
    if req.mode.as_deref() == Some("ping") {
        return Ok(());
    }
    if req.from.is_empty() {
        return Err("Error: NARRATER_ID not set — run this from a NarraTer terminal (`narrater debug` to diagnose)\n".into());
    }
    let inner = state.lock().unwrap();
    match inner.sessions.get(&req.from) {
        None => Err("Error: unknown terminal — restart it from NarraTer (`narrater debug` to diagnose)\n".into()),
        Some(s) if req.token.as_deref() != Some(s.token.as_str()) => {
            Err("Error: invalid NARRATER_TOKEN — the given identity doesn't match\n".into())
        }
        Some(_) => Ok(()),
    }
}

/// Resolves `to` (exact name, node id, then case-insensitive name) among the
/// agents connected to `from`. Returns (target id, caller name, target name).
fn resolve_target(inner: &PtyStateInner, from: &str, to: &str) -> Result<(String, String, String), String> {
    let to = to.trim();
    if to.is_empty() {
        return Err("Error: no agent name given — run `narrater list` for the exact names".into());
    }
    let target_id = inner
        .names
        .resolve(from, to, |id| inner.connected(from, id))
        .or_else(|| inner.sessions.contains_key(to).then(|| to.to_string()))
        .ok_or_else(|| format!("Error: no agent named '{}' — run `narrater list` for the exact names", to))?;
    if target_id == from {
        return Err("Error: that's you — pick a connected agent from `narrater list`".into());
    }
    if !inner.connected(from, &target_id) {
        return Err(format!(
            "Error: '{}' is not connected to you — only agents connected on the canvas can be reached (see `narrater list`)",
            inner.address(&target_id, from)
        ));
    }
    if !inner.sessions.contains_key(&target_id) {
        if inner.booting.contains(&target_id) {
            return Err(format!(
                "Error: '{}' is still starting (connecting to its scene) — try again in a moment",
                inner.address(&target_id, from)
            ));
        }
        return Err(format!("Error: '{}' is not running — ask the user to restart it on the canvas", to));
    }
    // Each side sees the other the way it would address it back
    Ok((target_id.clone(), inner.address(from, &target_id), inner.address(&target_id, from)))
}

fn notice_ask_back(from_label: &str) -> String {
    format!(
        "'{}' responded by messaging you directly instead of finishing quietly. Their message arrives in your terminal as a new incoming prompt; treat it as the reply to this ask.",
        from_label
    )
}

fn notice_not_finished(to_label: &str) -> String {
    format!(
        "'{0}' has NOT finished yet: it received your prompt and keeps working; it will message you or you can run `narrater check \"{0}\"` to follow it. Do NOT re-send the prompt.",
        to_label
    )
}

fn notice_attention(to_label: &str, screen: &str) -> String {
    format!(
        "'{0}' stopped and is waiting for input (permission prompt or menu). Answer with `narrater ask \"{0}\" --raw \"...\"` or tell the user. Current screen:\n\n{1}",
        to_label, screen
    )
}

/// Starts an ask: checks the prompt and the target, records it and runs it in
/// the background. Returns its id at once; the outcome lands in the ask store
/// (`narrater wait`). `detached`: started with `--no-wait`, so a bare `wait`
/// collects it.
pub fn start_ask(
    state: &Arc<Mutex<PtyStateInner>>,
    app: &AppHandle,
    from: &str,
    to: &str,
    msg: &str,
    timeout: Duration,
    detached: bool,
    check: Option<&str>,
) -> Result<String, String> {
    let check = check.map(str::trim).filter(|c| !c.is_empty()).map(str::to_string);
    if msg.trim().is_empty() {
        return Err("Error: empty prompt".into());
    }
    let (target_id, to_label, asks, from_label) = {
        let inner = state.lock().unwrap();
        let (target_id, to_label) = match resolve_target(&inner, from, to) {
            Ok((id, _, label)) => (id, label),
            Err(e) => {
                // A remote teammate still connecting (setup over SSH / docker
                // exec) is waited for in the background, like a local one booting
                match inner.names.resolve(from, to, |id| inner.connected(from, id)) {
                    Some(id) if inner.booting.contains(&id) => {
                        let label = inner.address(&id, from);
                        (id, label)
                    }
                    _ => return Err(e),
                }
            }
        };
        (target_id, to_label, Arc::clone(&inner.asks), inner.label_of(from))
    };
    let id = crate::asks::new_id();
    // The lead re-sending what it already asked: flagged, never blocked (a re-ask can be legitimate)
    let repeat = asks.repeat_of(from, &target_id, msg, now_ms());
    crate::activity::record(
        crate::activity::ActivityEvent::new("ask", from, &from_label)
            .peer(&target_id, &to_label)
            .ask(&id)
            .text(msg)
            .detail(match &repeat {
                Some(r) => format!("{} · repeats #{}", if detached { "no-wait" } else { "waits" }, r.id.trim_start_matches("ask-")),
                None => (if detached { "no-wait" } else { "waits" }).to_string(),
            }),
    );
    asks.insert(crate::asks::AskRecord {
        id: id.clone(),
        from: from.to_string(),
        to: target_id,
        to_label,
        prompt: msg.to_string(),
        state: AskState::Queued,
        result: None,
        created: now_ms(),
        delivered: None,
        finished: None,
        detached,
        reported: false,
        repeat_of: repeat.as_ref().map(|r| r.id.clone()),
    });
    let (state, app, from, to, msg, ask_id) =
        (Arc::clone(state), app.clone(), from.to_string(), to.to_string(), msg.to_string(), id.clone());
    let (target, target_label) = (asks.get(&id).map(|r| r.to).unwrap_or_default(), asks.get(&id).map(|r| r.to_label).unwrap_or_default());
    // Where the acceptance check runs: the project the target works on
    let project = check.as_ref().and_then(|_| state.lock().unwrap().sessions.get(&target).map(|s| s.project_dir.clone()));
    tokio::spawn(async move {
        let started = Instant::now();
        let (mut outcome, mut text) = match run_ask(&state, &app, &ask_id, &from, &to, &msg, timeout).await {
            Ok(r) => r,
            Err(e) => (AskState::Exited, e),
        };
        // The answer, as the activity log tells it: who, how, from where, how long
        let mut detail = format!("{:.1} s", started.elapsed().as_secs_f64());
        if let Some(src) = crate::activity::take_source(&ask_id) {
            detail = format!("{} · {}", detail, src);
        }
        if let Some(r) = &repeat {
            text = format!("{}\n\n{}", repeat_notice(r), text.trim_start());
        }
        // "Done" is the agent's word; the acceptance check is the environment's (MAST: false success)
        if let (AskState::Done, Some(cmd)) = (outcome, check.as_deref()) {
            let dir = project.clone().unwrap_or_else(|| std::env::temp_dir());
            let (passed, report) = run_check(cmd, &dir).await;
            detail = format!("{} · check {}", detail, if passed { "passed" } else { "failed" });
            if passed {
                text = format!("{}\n\n{}", text.trim_end(), report);
            } else {
                outcome = AskState::Failed;
                text = format!("{}\n\n--- the agent's answer ---\n{}", report, text.trim_end());
            }
        }
        crate::activity::record(
            crate::activity::ActivityEvent::new("answer", &target, &target_label)
                .peer(&from, &from_label)
                .ask(&ask_id)
                .status(outcome.as_str())
                .text(&text)
                .detail(detail),
        );
        asks.finish(&ask_id, outcome, text);
    });
    Ok(id)
}

/// Told to an asker repeating a prompt (see `AskStore::repeat_of`).
fn repeat_notice(r: &crate::asks::AskRecord) -> String {
    let mins = now_ms().saturating_sub(r.created) / 60_000;
    format!(
        "[narrater] This prompt repeats {} ({} min ago, {}). If its answer looked incomplete, read it again \
         with `narrater wait {}` and ask a precise follow-up instead of re-sending.",
        r.id, mins, r.state.as_str(), r.id
    )
}

/// The acceptance check outlives slow test suites, but not forever.
const CHECK_TIMEOUT: Duration = Duration::from_secs(600);
/// Tail of the check's output kept in the answer.
const CHECK_OUTPUT_CAP: usize = 3000;

/// Runs an acceptance check (`ask --check "CMD"`) with `sh -c` in `dir`.
/// Returns whether it passed (exit 0 within CHECK_TIMEOUT) and the report
/// line(s) for the answer. The agent never sees or runs it: the NarraTer does,
/// after the turn ends — no cooperation needed (D01).
pub async fn run_check(cmd: &str, dir: &std::path::Path) -> (bool, String) {
    let started = Instant::now();
    let child = crate::platform::shell_command_async(cmd)
        .current_dir(dir)
        .stdin(std::process::Stdio::null())
        .kill_on_drop(true)
        .output();
    let secs = || started.elapsed().as_secs_f64();
    match tokio::time::timeout(CHECK_TIMEOUT, child).await {
        Err(_) => (false, format!("[narrater] Acceptance check FAILED: `{}` did not finish in {} s.", cmd, CHECK_TIMEOUT.as_secs())),
        Ok(Err(e)) => (false, format!("[narrater] Acceptance check FAILED: could not run `{}` in {} ({}).", cmd, dir.display(), e)),
        Ok(Ok(out)) if out.status.success() => {
            (true, format!("[narrater] Acceptance check passed: `{}` (exit 0, {:.1} s).", cmd, secs()))
        }
        Ok(Ok(out)) => {
            let mut all = String::from_utf8_lossy(&out.stdout).into_owned();
            all.push_str(&String::from_utf8_lossy(&out.stderr));
            let n = all.chars().count();
            let tail: String = all.chars().skip(n.saturating_sub(CHECK_OUTPUT_CAP)).collect();
            let code = out.status.code().map(|c| c.to_string()).unwrap_or_else(|| "a signal".into());
            (
                false,
                format!(
                    "[narrater] Acceptance check FAILED: `{}` exited with {} after {:.1} s, in {}. The agent ended its turn, \
                     but the check says the task is not done.\n--- check output{} ---\n{}",
                    cmd, code, secs(), dir.display(), if n > CHECK_OUTPUT_CAP { " (tail)" } else { "" },
                    if tail.trim().is_empty() { "(no output)" } else { tail.trim_end() }
                ),
            )
        }
    }
}

/// `ask` without `--no-wait`: starts it and blocks until its outcome, then
/// prints it as it always did (the screen, or the error/notice).
pub async fn ask_one(
    state: &Arc<Mutex<PtyStateInner>>,
    app: &AppHandle,
    from: &str,
    to: &str,
    msg: &str,
    timeout: Duration,
    check: Option<&str>,
) -> Result<String, String> {
    let id = start_ask(state, app, from, to, msg, timeout, false, check)?;
    let asks = Arc::clone(&state.lock().unwrap().asks);
    // run_ask always finishes by `timeout` (plus the boot wait); the margin
    // only guards against a record that never settles
    let bound = timeout + BOOT_WAIT + Duration::from_secs(5);
    match asks.wait(from, std::slice::from_ref(&id), false, bound).await? {
        crate::asks::WaitOutcome::Finished(mut v) => {
            let r = v.remove(0);
            let text = r.result.unwrap_or_default();
            match r.state {
                AskState::Done | AskState::Attention | AskState::Answered | AskState::Failed => Ok(text),
                _ => Err(text),
            }
        }
        _ => Err(format!("Error: lost track of ask {} — run `narrater wait {}`", id, id)),
    }
}

/// The heart of the protocol, agnostic to which AI runs in the target:
/// type the prompt into its terminal when it's idle, wait until its screen
/// says the turn is over, and return what it shows. If the target messages the
/// caller back meanwhile (ask-back), that resolves this ask instead.
/// Ok carries the outcome; Err means the target was unreachable or went away.
async fn run_ask(
    state: &Arc<Mutex<PtyStateInner>>,
    app: &AppHandle,
    ask_id: &str,
    from: &str,
    to: &str,
    msg: &str,
    timeout: Duration,
) -> Result<(AskState, String), String> {
    let boot_deadline = tokio::time::Instant::now() + BOOT_WAIT;
    let (target_id, from_label, to_label) = loop {
        let starting = {
            let inner = state.lock().unwrap();
            match resolve_target(&inner, from, to) {
                Ok(r) => break r,
                Err(e) => {
                    let id = inner.names.resolve(from, to, |id| inner.connected(from, id));
                    if id.is_some_and(|id| inner.booting.contains(&id)) { e } else { return Err(e) }
                }
            }
        };
        if tokio::time::Instant::now() >= boot_deadline {
            return Err(starting);
        }
        tokio::time::sleep(Duration::from_millis(300)).await;
    };

    // Ask-back: the target of this ask is blocked waiting on *us* — this
    // message is its answer. Wake it now; the message itself still arrives
    // in its terminal in full as a new prompt.
    let backs: Vec<oneshot::Sender<String>> = {
        let mut inner = state.lock().unwrap();
        let keys: Vec<String> = inner
            .ask_waiters
            .iter()
            .filter(|(_, w)| w.asker_id == target_id && w.target_id == from)
            .map(|(k, _)| k.clone())
            .collect();
        keys.iter().filter_map(|k| inner.ask_waiters.remove(k)).map(|w| w.tx).collect()
    };
    for tx in backs {
        let _ = tx.send(notice_ask_back(&from_label));
    }

    // O5: before the prompt can reach the target, note where its transcripts
    // end — the answer is whatever comes after our prompt (screen = fallback)
    let anchor = {
        let inner = state.lock().unwrap();
        inner.sessions.get(&target_id).and_then(|s| {
            (s.transcript_dir.is_some() || s.transcript_hint.is_some())
                .then(|| (s.transcript_dir.clone(), s.transcript_hint.clone()))
        })
    }
    .map(|(dir, hint)| crate::transcript::Anchor::take(dir.as_deref(), hint.as_deref()));

    let (tx, mut rx) = oneshot::channel::<String>();
    let (delivered_tx, delivered_rx) = oneshot::channel::<()>();
    let asks = {
        let mut inner = state.lock().unwrap();
        inner.ask_waiters.insert(ask_id.to_string(), AskWaiter {
            asker_id: from.to_string(),
            target_id: target_id.clone(),
            tx,
        });
        Arc::clone(&inner.asks)
    };
    enqueue_message(state, app, &target_id, QueuedMsg {
        from_label: from_label.clone(),
        from_id: Some(from.to_string()),
        msg: msg.to_string(),
        delivered_tx: Some(delivered_tx),
    });
    record_msg(state, app, LedgerEntry {
        from: from.to_string(),
        to: target_id.clone(),
        from_label: from_label.clone(),
        to_label: to_label.clone(),
        kind: "ask".into(),
        msg: msg.to_string(),
        ts: now_ms(),
    });

    let deadline = Instant::now() + timeout;
    let cleanup = |state: &Arc<Mutex<PtyStateInner>>| {
        state.lock().unwrap().ask_waiters.remove(ask_id);
    };

    // Phase 1: the prompt waits in the queue until the target is idle.
    tokio::select! {
        r = delivered_rx => {
            if r.is_err() {
                cleanup(state);
                return Ok((AskState::Cancelled, format!("Error: the prompt to '{}' was cancelled before delivery", to_label)));
            }
        }
        back = &mut rx => {
            // Answered by ask-back before our prompt even went in — it stays
            // queued and will still be delivered.
            return back.map(|t| (AskState::Answered, t)).map_err(|_| format!("Error: '{}' exited", to_label));
        }
        _ = tokio::time::sleep_until(deadline.into()) => {
            cleanup(state);
            let me = from.to_string();
            let m = msg.to_string();
            withdraw_message(state, app, &target_id, move |q| q.from_id.as_deref() == Some(me.as_str()) && q.msg == m);
            return Ok((AskState::Timeout, format!("Error: '{}' stayed busy and never took the prompt; it was withdrawn from its queue — try again later", to_label)));
        }
    }
    let delivered_at = Instant::now();
    asks.delivered(ask_id);
    crate::activity::record(
        crate::activity::ActivityEvent::new("delivered", &target_id, &to_label).peer(from, &from_label).ask(ask_id),
    );

    // Phase 2: wait for the turn to end, read from the screen.
    let mut check = TranscriptCheck::default();
    let result = loop {
        tokio::select! {
            back = &mut rx => {
                break back.map(|t| (AskState::Answered, t)).map_err(|_| format!("Error: '{}' exited before finishing", to_label));
            }
            _ = tokio::time::sleep(POLL) => {
                let snapshot = {
                    let inner = state.lock().unwrap();
                    inner.sessions.get(&target_id).map(|s| (s.turn, s.screen.text(), s.last_idle.clone()))
                };
                let Some((turn, screen, last_idle)) = snapshot else {
                    break Err(format!("Error: '{}' exited before finishing", to_label));
                };
                if delivered_at.elapsed() >= MIN_TURN {
                    match turn {
                        TurnState::Idle => match check.settle(anchor.as_ref(), msg) {
                            Settle::Answer(a) => {
                                crate::activity::set_source(ask_id, "transcript");
                                break Ok((AskState::Done, a));
                            }
                            Settle::Screen => {
                                crate::activity::set_source(ask_id, "screen");
                                break Ok((AskState::Done, screen));
                            }
                            Settle::KeepWaiting => {
                                if check.pending_since.is_some() && !check.noted {
                                    check.noted = true;
                                    crate::activity::record(
                                        crate::activity::ActivityEvent::new("note", &target_id, &to_label)
                                            .peer(from, &from_label)
                                            .ask(ask_id)
                                            .detail("screen looks idle, transcript says the turn is still running — waiting"),
                                    );
                                }
                            }
                        },
                        TurnState::Attention => break Ok((AskState::Attention, notice_attention(&to_label, &screen))),
                        TurnState::Working => check.reset(),
                    }
                }
                // Our turn ended between polls and a queued prompt already
                // started the next one: answer with the screen at its end
                // (the settle window rules out an idle right after delivery)
                if let Some((_, text)) = last_idle.filter(|(at, _)| *at > delivered_at) {
                    match check.settle(anchor.as_ref(), msg) {
                        Settle::Answer(a) => {
                            crate::activity::set_source(ask_id, "transcript");
                            break Ok((AskState::Done, a));
                        }
                        Settle::Screen => {
                            crate::activity::set_source(ask_id, "screen");
                            break Ok((AskState::Done, text));
                        }
                        Settle::KeepWaiting => {}
                    }
                }
                if Instant::now() >= deadline {
                    break Ok((AskState::Timeout, notice_not_finished(&to_label)));
                }
            }
        }
    };
    cleanup(state);

    if let Ok((AskState::Done | AskState::Attention | AskState::Answered, text)) = &result {
        let mut shown: String = text.chars().take(LEDGER_REPLY_CAP).collect();
        if shown.len() < text.len() {
            shown.push('…');
        }
        record_msg(state, app, LedgerEntry {
            from: target_id.clone(),
            to: from.to_string(),
            from_label: to_label,
            to_label: from_label,
            kind: "reply".into(),
            msg: shown,
            ts: now_ms(),
        });
    }
    result
}

/// How long the transcript may lag behind the screen (our prompt not written
/// yet, or not a transcript we can read) before the screen answers.
const TRANSCRIPT_GRACE: Duration = Duration::from_secs(1);
/// The screen says idle but the transcript says the turn is still running:
/// trust the transcript this long (a premature "done" made the lead stop
/// trusting `ask` in the E benchmark), then fall back to the screen.
const TRANSCRIPT_OVERRIDE: Duration = Duration::from_secs(120);

/// What an ask does when the screen says the turn ended (O5).
enum Settle {
    Answer(String),
    Screen,
    KeepWaiting,
}

/// Reconciles the screen's "idle" with the transcript, when there is one.
#[derive(Default)]
struct TranscriptCheck {
    missing_since: Option<Instant>,
    pending_since: Option<Instant>,
    /// The activity log already says we're waiting on the transcript.
    noted: bool,
}

impl TranscriptCheck {
    fn settle(&mut self, anchor: Option<&crate::transcript::Anchor>, msg: &str) -> Settle {
        use crate::transcript::{final_answer, Found};
        let Some(anchor) = anchor else { return Settle::Screen };
        match final_answer(anchor, msg) {
            Found::Answer(a) => Settle::Answer(a),
            Found::Missing => {
                self.pending_since = None;
                let since = *self.missing_since.get_or_insert_with(Instant::now);
                if since.elapsed() >= TRANSCRIPT_GRACE { Settle::Screen } else { Settle::KeepWaiting }
            }
            Found::Pending => {
                self.missing_since = None;
                let since = *self.pending_since.get_or_insert_with(Instant::now);
                if since.elapsed() >= TRANSCRIPT_OVERRIDE { Settle::Screen } else { Settle::KeepWaiting }
            }
        }
    }

    /// The screen went back to working: start counting afresh next time.
    fn reset(&mut self) {
        let noted = self.noted;
        *self = TranscriptCheck { noted, ..Default::default() };
    }
}

/// `ask --batch`: every target in parallel; JSON array once all are done.
async fn handle_batch(req: &IpcRequest, app: &AppHandle, state: &Arc<Mutex<PtyStateInner>>) -> String {
    let Some(batch) = req.batch.clone().filter(|b| !b.is_empty()) else {
        return "Error: --batch takes a JSON object of agent name → prompt\n".into();
    };
    let timeout = req.timeout_secs.map(Duration::from_secs).unwrap_or(ASK_DEFAULT_TIMEOUT);
    if req.no_wait {
        let arr: Vec<serde_json::Value> = batch
            .into_iter()
            .map(|(name, prompt)| {
                let started = match prompt.as_str() {
                    Some(p) => start_ask(state, app, &req.from, &name, p, timeout, true, req.check.as_deref()),
                    None => Err("Error: the prompt must be a JSON string".into()),
                };
                match started {
                    Ok(id) => serde_json::json!({ "name": name, "id": id }),
                    Err(error) => serde_json::json!({ "name": name, "error": error.trim_start_matches("Error: ") }),
                }
            })
            .collect();
        return with_newline(serde_json::to_string_pretty(&arr).unwrap_or_default());
    }
    let mut set = tokio::task::JoinSet::new();
    for (i, (name, prompt)) in batch.into_iter().enumerate() {
        let (state, app, from, check) = (Arc::clone(state), app.clone(), req.from.clone(), req.check.clone());
        set.spawn(async move {
            let res = match prompt.as_str() {
                Some(p) => ask_one(&state, &app, &from, &name, p, timeout, check.as_deref()).await,
                None => Err("Error: the prompt must be a JSON string".into()),
            };
            (i, name, res)
        });
    }
    let mut out = Vec::new();
    while let Some(Ok(r)) = set.join_next().await {
        out.push(r);
    }
    out.sort_by_key(|(i, _, _)| *i);
    let arr: Vec<serde_json::Value> = out
        .into_iter()
        .map(|(_, name, res)| match res {
            Ok(output) => serde_json::json!({ "name": name, "output": output }),
            Err(error) => serde_json::json!({ "name": name, "error": error.trim_start_matches("Error: ") }),
        })
        .collect();
    with_newline(serde_json::to_string_pretty(&arr).unwrap_or_default())
}

fn age(ms: u64) -> String {
    let secs = now_ms().saturating_sub(ms) / 1000;
    match secs {
        0..=59 => format!("{}s ago", secs),
        60..=3599 => format!("{}m ago", secs / 60),
        3600..=86399 => format!("{}h ago", secs / 3600),
        _ => format!("{}d ago", secs / 86400),
    }
}

fn one_line(text: &str, max: usize) -> String {
    let flat: String = text.split_whitespace().collect::<Vec<_>>().join(" ");
    if flat.chars().count() <= max {
        flat
    } else {
        flat.chars().take(max).collect::<String>() + "…"
    }
}

/// `narrater wait [ids…] [--all] [--timeout S]`: the first ask to finish (or
/// all of them), with its outcome.
async fn handle_wait(req: &IpcRequest, state: &Arc<Mutex<PtyStateInner>>) -> String {
    use crate::asks::WaitOutcome;
    let timeout = req.timeout_secs.map(Duration::from_secs).unwrap_or(ASK_DEFAULT_TIMEOUT);
    let asks = Arc::clone(&state.lock().unwrap().asks);
    match asks.wait(&req.from, &req.ids, req.all, timeout).await {
        Err(e) => with_newline(e),
        Ok(WaitOutcome::Nothing) => {
            "Nothing to wait for: no uncollected asks. Start one with `narrater ask \"Agent\" \"…\" --no-wait`; `narrater asks` lists yours.\n".into()
        }
        Ok(WaitOutcome::Pending(pending)) => {
            let list: Vec<String> = pending
                .iter()
                .map(|r| format!("{} → {} ({}, sent {})", r.id, r.to_label, r.state.as_str(), age(r.created)))
                .collect();
            format!(
                "Nothing finished within {}s. Still running: {}. Run `narrater wait` again to keep waiting; do NOT re-send.\n",
                timeout.as_secs(),
                list.join("; ")
            )
        }
        Ok(WaitOutcome::Finished(done)) if req.all => {
            let arr: Vec<serde_json::Value> = done
                .into_iter()
                .map(|r| {
                    serde_json::json!({
                        "id": r.id, "name": r.to_label, "state": r.state.as_str(), "output": r.result.unwrap_or_default(),
                    })
                })
                .collect();
            with_newline(serde_json::to_string_pretty(&arr).unwrap_or_default())
        }
        Ok(WaitOutcome::Finished(mut done)) => {
            let r = done.remove(0);
            with_newline(format!("[{}] {} · {}\n{}", r.id, r.to_label, r.state.as_str(), r.result.unwrap_or_default()))
        }
    }
}

/// `narrater asks [--all]`: the caller's asks, newest first.
fn handle_asks(req: &IpcRequest, state: &Arc<Mutex<PtyStateInner>>) -> String {
    let asks = Arc::clone(&state.lock().unwrap().asks);
    let mine = asks.of(&req.from);
    if mine.is_empty() {
        return "You haven't asked anyone anything yet.\n".into();
    }
    let shown = if req.all { mine.len() } else { mine.len().min(15) };
    let mut out: Vec<String> = mine[..shown]
        .iter()
        .map(|r| {
            let uncollected = if r.detached && !r.reported && r.state.finished() { " · uncollected" } else { "" };
            format!(
                "{}  {}  {}{}  {}  \"{}\"",
                r.id,
                r.to_label,
                r.state.as_str(),
                uncollected,
                age(r.created),
                one_line(&r.prompt, 60)
            )
        })
        .collect();
    if shown < mine.len() {
        out.push(format!("… {} older — `narrater asks --all`", mine.len() - shown));
    }
    out.push("`narrater wait <id>` prints an ask's outcome (and waits if it is still running).".into());
    with_newline(out.join("\n"))
}

/// `ask --raw`: bytes straight into the target's terminal (menus, keys,
/// shell input); returns the resulting screen once it settles.
async fn handle_raw(req: &IpcRequest, app: &AppHandle, state: &Arc<Mutex<PtyStateInner>>) -> String {
    let data = req.msg.clone().unwrap_or_default();
    if data.is_empty() {
        return "Error: empty input\n".into();
    }
    let (target_id, from_label, to_label) = {
        let inner = state.lock().unwrap();
        match resolve_target(&inner, &req.from, req.to.as_deref().unwrap_or("")) {
            Ok(r) => r,
            Err(e) => return with_newline(e),
        }
    };
    write_to_pty(state, &target_id, &data);
    record_msg(state, app, LedgerEntry {
        from: req.from.clone(),
        to: target_id.clone(),
        from_label,
        to_label: to_label.clone(),
        kind: "raw".into(),
        msg: data.escape_debug().to_string(),
        ts: now_ms(),
    });
    let started = Instant::now();
    loop {
        tokio::time::sleep(POLL).await;
        let snapshot = {
            let inner = state.lock().unwrap();
            inner.sessions.get(&target_id).map(|s| (s.turn, s.screen.text()))
        };
        let Some((turn, screen)) = snapshot else {
            return format!("Error: '{}' exited\n", to_label);
        };
        if (started.elapsed() >= MIN_TURN && turn != TurnState::Working) || started.elapsed() >= RAW_MAX_WAIT {
            return with_newline(screen);
        }
    }
}

/// `check`: what the agent's terminal shows right now, nothing sent.
fn handle_check(req: &IpcRequest, state: &Arc<Mutex<PtyStateInner>>) -> String {
    let inner = state.lock().unwrap();
    let (target_id, _, _) = match resolve_target(&inner, &req.from, req.to.as_deref().unwrap_or("")) {
        Ok(r) => r,
        Err(e) => return with_newline(e),
    };
    let Some(s) = inner.sessions.get(&target_id) else { return "Error: not running\n".into() };
    let text = s.screen.text();
    let status = match s.turn {
        TurnState::Working => "working",
        TurnState::Idle => "idle",
        TurnState::Attention => "waiting for input",
    };
    format!("[{} · {}]\n{}\n", inner.label_of(&target_id), status, if text.is_empty() { "(empty screen)" } else { &text })
}

#[derive(Clone, serde::Serialize)]
struct CanvasRequestEvent {
    req_id: String,
    from: String,
    from_label: String,
    action: String,
    params: serde_json::Value,
}

/// CLI → canvas bridge (list, notes, connect): the frontend owns the canvas
/// graph, applies the action on its store and answers via canvas_respond.
async fn handle_canvas(req: &IpcRequest, app: &AppHandle, state: &Arc<Mutex<PtyStateInner>>) -> String {
    let action = match req.action.as_deref() {
        Some(a) if !a.is_empty() => a.to_string(),
        _ => return "Error: no canvas action given\n".to_string(),
    };

    let req_id = uuid::Uuid::new_v4().to_string();
    let (tx, rx) = oneshot::channel::<String>();
    let from_label = {
        let mut inner = state.lock().unwrap();
        inner.canvas_waiters.insert(req_id.clone(), tx);
        inner.label_of(&req.from)
    };

    let _ = app.emit("canvas_request", CanvasRequestEvent {
        req_id: req_id.clone(),
        from: req.from.clone(),
        from_label,
        action,
        params: req.params.clone().unwrap_or(serde_json::Value::Null),
    });

    match tokio::time::timeout(CANVAS_TIMEOUT, rx).await {
        Ok(Ok(result)) => with_newline(result),
        _ => {
            state.lock().unwrap().canvas_waiters.remove(&req_id);
            "Error: timeout waiting for the canvas\n".to_string()
        }
    }
}

fn write_file(path: &std::path::Path, content: &str, mode: u32) {
    if let Some(dir) = path.parent() {
        if let Err(e) = std::fs::create_dir_all(dir) {
            eprintln!("[NarraTer] Could not create {}: {}", dir.display(), e);
            return;
        }
    }
    if let Err(e) = std::fs::write(path, content) {
        eprintln!("[NarraTer] Failed to write {}: {}", path.display(), e);
        return;
    }
    crate::platform::set_mode(path, mode);
}

/// The `narrater` CLI every agent reaches through its shell tool: the
/// `narrater-cli` binary shipped next to the app, copied (not linked — an
/// AppImage's mount goes away) to ~/.local/bin/narrater. The copy goes
/// through a temp file + rename, so an agent running the old one mid-call
/// isn't disturbed ("text file busy").
fn install_cli() {
    use crate::platform::{local_bin, CLI_NAME, CLI_SOURCE};
    let Some(bin) = local_bin() else { return };
    let Some(src) = std::env::current_exe().ok().and_then(|exe| Some(exe.parent()?.join(CLI_SOURCE))) else { return };
    let dest = bin.join(CLI_NAME);
    if let Err(e) = install_binary(&src, &dest) {
        eprintln!("[NarraTer] Could not install the CLI from {} to {}: {}", src.display(), dest.display(), e);
    }
}

fn install_binary(src: &std::path::Path, dest: &std::path::Path) -> std::io::Result<()> {
    let bytes = std::fs::read(src)?;
    if std::fs::read(dest).is_ok_and(|old| old == bytes) {
        return Ok(());
    }
    let dir = dest.parent().unwrap_or(std::path::Path::new("."));
    std::fs::create_dir_all(dir)?;
    let tmp = dir.join(format!(".narrater-cli.{}.tmp", std::process::id()));
    std::fs::write(&tmp, &bytes)?;
    crate::platform::set_mode(&tmp, 0o755);
    // Windows can't replace an .exe that is running (an agent mid-call), but
    // can rename it: the old copy steps aside and is removed next time
    #[cfg(windows)]
    {
        for e in std::fs::read_dir(dir)?.flatten() {
            if e.file_name().to_string_lossy().starts_with(".narrater-cli.old.") {
                let _ = std::fs::remove_file(e.path());
            }
        }
        if dest.exists() {
            if std::fs::rename(&tmp, dest).is_ok() {
                return Ok(());
            }
            let aside = dir.join(format!(".narrater-cli.old.{}", uuid::Uuid::new_v4().simple()));
            std::fs::rename(dest, &aside)?;
        }
    }
    std::fs::rename(&tmp, dest).map_err(|e| {
        let _ = std::fs::remove_file(&tmp);
        e
    })
}

/// Teaches the protocol to any agent CLI that supports skills — no vendor
/// flags, no system prompt injection.
fn install_skills() {
    let Some(home) = dirs::home_dir() else { return };
    for base in SKILL_BASES {
        for (name, content) in SKILLS {
            write_file(&home.join(base).join(name).join("SKILL.md"), content, 0o644);
        }
        for name in RETIRED_SKILLS {
            let _ = std::fs::remove_dir_all(home.join(base).join(name));
        }
    }
}

/// Socket directories of NarraTer processes that are gone (crash, kill -9).
fn remove_stale_socket_dirs() {
    let Ok(entries) = std::fs::read_dir(std::env::temp_dir()) else { return };
    for entry in entries.flatten() {
        let name = entry.file_name();
        let Some(pid) = name.to_str().and_then(|n| n.strip_prefix("narrater-")) else { continue };
        if pid.parse::<i32>().is_ok_and(|p| !crate::platform::alive(p)) {
            let _ = std::fs::remove_dir_all(entry.path());
        }
    }
}

/// The MCP server and the Claude Stop hook settings are gone: the CLI +
/// skill + screen-state protocol replaced them. Remove our stale copies.
fn remove_legacy_files() {
    let Some(home) = dirs::home_dir() else { return };
    let mcp = home.join(".local").join("bin").join("narrater-mcp");
    if std::fs::read_to_string(&mcp).is_ok_and(|s| s.contains("narrater-mcp - MCP server")) {
        let _ = std::fs::remove_file(&mcp);
    }
    let _ = std::fs::remove_file(home.join(".local/share/narrater/claude-hooks.json"));
}

#[cfg(test)]
mod tests {
    #[cfg(unix)]
    #[test]
    fn me_checks_the_process_tree() {
        let me = std::process::id() as i32;
        let parent = std::os::unix::process::parent_id() as i32;
        assert!(super::descends_from(me, me));
        assert!(super::descends_from(me, parent));
        let mut child = std::process::Command::new("sleep").arg("5").spawn().unwrap();
        assert!(super::descends_from(child.id() as i32, me));
        // A sibling (or anything outside the terminal) is not
        assert!(!super::descends_from(parent, me));
        let _ = child.kill();
    }

    use super::*;
    use std::collections::{HashMap, HashSet, VecDeque};

    fn inner_with(labels: &[(&str, &str)], connections: &[(&str, &str)]) -> PtyStateInner {
        let mut inner = PtyStateInner {
            connections: connections.iter().map(|(a, b)| (a.to_string(), b.to_string())).collect::<HashSet<_>>(),
            ..Default::default()
        };
        for (id, label) in labels {
            // "Name@Scene" puts a terminal in another scene (default: "S")
            let (label, scene) = label.split_once('@').unwrap_or((label, "S"));
            inner.names.set(id, scene, label);
        }
        inner
    }

    #[tokio::test]
    async fn acceptance_check_passes_on_exit_zero_and_reports_failures() {
        let dir = std::env::temp_dir();
        let (ok, report) = run_check("true", &dir).await;
        assert!(ok, "{report}");
        assert!(report.contains("passed"));

        let (ok, report) = run_check("echo boom; echo err >&2; exit 3", &dir).await;
        assert!(!ok);
        assert!(report.contains("exited with 3"), "{report}");
        assert!(report.contains("boom") && report.contains("err"), "{report}");

        // Runs in the given directory, like the agent's project
        let (ok, report) = run_check("test \"$(pwd)\" = \"$PWD\" && test -d .", &dir).await;
        assert!(ok, "{report}");

        let (ok, report) = run_check("true", std::path::Path::new("/no/such/dir")).await;
        assert!(!ok && report.contains("could not run"), "{report}");
    }

    #[test]
    fn resolve_target_rejects_unknown_self_and_unconnected() {
        let inner = inner_with(&[("t1", "Lead"), ("t2", "Dev"), ("t3", "Ops")], &[("t2", "t1")]);
        assert!(resolve_target(&inner, "t1", "Nobody").unwrap_err().contains("no agent named"));
        assert!(resolve_target(&inner, "t1", "Lead").unwrap_err().contains("that's you"));
        assert!(resolve_target(&inner, "t1", "Ops").unwrap_err().contains("not connected"));
        // Connected (in either direction) but no live session
        assert!(resolve_target(&inner, "t1", "dev").unwrap_err().contains("not running"));
    }

    #[test]
    fn resolve_target_across_workspaces() {
        let mut inner = inner_with(&[("t1", "Lead"), ("t2", "Dev@Front"), ("t3", "Dev")], &[]);
        inner.links.add(
            crate::names::LinkEnd { id: "t1".into(), scene: "S".into(), label: "Lead".into() },
            crate::names::LinkEnd { id: "t2".into(), scene: "Front".into(), label: "Dev".into() },
        );
        // Bare "Dev" is this scene's Dev (not connected); the linked one is "Dev @ Front"
        assert!(resolve_target(&inner, "t1", "Dev").unwrap_err().contains("not connected"));
        let err = resolve_target(&inner, "t1", "Dev @ Front").unwrap_err();
        assert!(err.contains("not running"), "{}", err);
        // The linked end sees the caller across scenes, and vice versa
        assert_eq!(inner.address("t1", "t2"), "Lead @ S");
        assert_eq!(inner.address("t2", "t1"), "Dev @ Front");
        // From Front, its recruiter is reachable by bare name too
        assert!(resolve_target(&inner, "t2", "Lead").unwrap_err().contains("not running"));
    }

    #[test]
    fn cli_install_replaces_atomically_and_skips_identical() {
        let dir = std::env::temp_dir().join(format!("narrater-cli-test-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let (src, dest) = (dir.join("narrater-cli"), dir.join("bin/narrater"));
        std::fs::write(&src, b"v1").unwrap();
        install_binary(&src, &dest).unwrap();
        assert_eq!(std::fs::read(&dest).unwrap(), b"v1");
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(std::fs::metadata(&dest).unwrap().permissions().mode() & 0o777, 0o755);
        }
        // An old script in place (the Python CLI) is replaced
        std::fs::write(&dest, b"#!/usr/bin/env python3").unwrap();
        install_binary(&src, &dest).unwrap();
        assert_eq!(std::fs::read(&dest).unwrap(), b"v1");
        // Identical: untouched (same modification time)
        let mtime = std::fs::metadata(&dest).unwrap().modified().unwrap();
        std::thread::sleep(std::time::Duration::from_millis(20));
        install_binary(&src, &dest).unwrap();
        assert_eq!(std::fs::metadata(&dest).unwrap().modified().unwrap(), mtime);
        // No temp files left behind
        assert_eq!(std::fs::read_dir(dest.parent().unwrap()).unwrap().count(), 1);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn notices_tell_the_caller_what_to_do() {
        assert!(notice_not_finished("Dev").contains("narrater check \"Dev\""));
        assert!(notice_ask_back("Dev").contains("treat it as the reply"));
        assert!(notice_attention("Dev", "❯ 1. Yes").ends_with("❯ 1. Yes"));
    }
}
