//! Earlier drafts (D41, backlog I4): a copy of a character's folder at the
//! start of each of its turns, so a turn — or a whole scene that went the
//! wrong way — can be taken back.
//!
//! The copy is a git commit in a repository of NarraTer's own, outside the
//! folder (`<data>/narrater/drafts/<folder>`), used with `--git-dir` and
//! `--work-tree` and a private index. The folder's own git (HEAD, index,
//! branches, stash) is never touched, no `.git` is created in it, and it
//! works in folders that aren't repositories at all (personal scenes, D26).
//! The folder's `.gitignore` rules apply, so `node_modules` and the like stay
//! out. Nothing is asked of the agent (D01).
//!
//! What it can't take back, and the screen must say so: anything that left
//! the folder (a post, an e-mail, a push) and the agent's own memory.

use serde::Serialize;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::{Mutex, OnceLock};

use crate::floors::ChangedFile;

/// Folders bigger than this aren't copied (a home folder by mistake).
const MAX_FILES: usize = 20_000;
/// Drafts listed (the chain keeps all of them; git stores each file once).
const LIST_MAX: usize = 200;

/// One draft: the folder as it was at that moment.
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Draft {
    /// The commit.
    pub id: String,
    /// Epoch milliseconds.
    pub ts: u64,
    /// Which character's turn opened it ("" for a copy taken by the app,
    /// e.g. right before returning to an earlier draft).
    pub terminal: String,
    pub label: String,
    /// Why it was taken: the start of a turn, or "before returning to …".
    pub reason: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct DraftsView {
    pub dir: String,
    /// Why there are no drafts here, when there can't be (too big, remote…)
    pub unavailable: Option<String>,
    /// Newest first.
    pub drafts: Vec<Draft>,
}

/// Where the drafts of `folder` live.
fn store_of(folder: &Path) -> PathBuf {
    use std::hash::{Hash, Hasher};
    let mut h = std::collections::hash_map::DefaultHasher::new();
    folder.hash(&mut h);
    let name = folder.file_name().map(|n| crate::floors::slug(&n.to_string_lossy())).unwrap_or_default();
    dirs::data_local_dir()
        .unwrap_or_else(std::env::temp_dir)
        .join("narrater/drafts")
        .join(format!("{}-{:016x}", name, h.finish()))
}

/// One lock per store: two characters in one folder end turns together.
fn lock_of(store: &Path) -> std::sync::Arc<Mutex<()>> {
    static LOCKS: OnceLock<Mutex<HashMap<PathBuf, std::sync::Arc<Mutex<()>>>>> = OnceLock::new();
    LOCKS
        .get_or_init(Default::default)
        .lock()
        .unwrap()
        .entry(store.to_path_buf())
        .or_default()
        .clone()
}

struct Repo {
    store: PathBuf,
    work: PathBuf,
}

impl Repo {
    fn git(&self, args: &[&str]) -> Result<String, String> {
        let out = Command::new("git")
            .arg("--git-dir")
            .arg(&self.store)
            .arg("--work-tree")
            .arg(&self.work)
            .args(["-c", "core.autocrlf=false", "-c", "core.quotepath=false"])
            .args(args)
            .current_dir(&self.work)
            .env("GIT_INDEX_FILE", self.store.join("narrater-index"))
            .env_remove("GIT_DIR")
            .env_remove("GIT_WORK_TREE")
            .env("GIT_AUTHOR_NAME", "NarraTer")
            .env("GIT_AUTHOR_EMAIL", "drafts@narrater.local")
            .env("GIT_COMMITTER_NAME", "NarraTer")
            .env("GIT_COMMITTER_EMAIL", "drafts@narrater.local")
            .output()
            .map_err(|e| format!("git is not available: {}", e))?;
        if out.status.success() {
            Ok(String::from_utf8_lossy(&out.stdout).trim_end_matches('\n').to_string())
        } else {
            Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
        }
    }

    fn open(folder: &Path) -> Result<Repo, String> {
        let work = folder.canonicalize().map_err(|e| format!("{}: {}", folder.display(), e))?;
        if let Some(why) = refused(&work) {
            return Err(why);
        }
        Ok(Repo { store: store_of(&work), work })
    }

    fn init(&self) -> Result<(), String> {
        if self.store.join("HEAD").is_file() {
            return Ok(());
        }
        std::fs::create_dir_all(&self.store).map_err(|e| e.to_string())?;
        let out = Command::new("git")
            .args(["init", "-q", "--bare"])
            .arg(&self.store)
            .output()
            .map_err(|e| format!("git is not available: {}", e))?;
        if !out.status.success() {
            return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
        }
        // The app's own files and other repositories' metadata stay out
        let info = self.store.join("info");
        std::fs::create_dir_all(&info).map_err(|e| e.to_string())?;
        std::fs::write(info.join("exclude"), ".narrater/\n.git\n").map_err(|e| e.to_string())?;
        std::fs::write(self.store.join("narrater-folder"), self.work.display().to_string()).map_err(|e| e.to_string())?;
        Ok(())
    }

    fn head(&self) -> Option<String> {
        self.git(&["rev-parse", "-q", "--verify", "refs/heads/drafts"]).ok().filter(|s| !s.is_empty())
    }

    /// The folder's tree as it is now (staged in the private index).
    fn tree_now(&self) -> Result<String, String> {
        // Count first: refusing a huge folder must not cost a full copy
        let files = self.git(&["ls-files", "-z", "--cached", "--others", "--exclude-standard"])?;
        let n = files.split('\0').filter(|s| !s.is_empty()).count();
        if n > MAX_FILES {
            return Err(format!("too many files to keep drafts ({} > {})", n, MAX_FILES));
        }
        self.git(&["add", "-A", "--ignore-errors", "."]).or_else(|e| {
            // Unreadable files (sockets, permissions) are skipped, not fatal
            if e.contains("unable to") || e.contains("Permission denied") { Ok(String::new()) } else { Err(e) }
        })?;
        self.git(&["write-tree"])
    }

    /// Commits the folder as a new draft; None if nothing changed since the last one.
    fn snapshot(&self, meta: &Meta) -> Result<Option<String>, String> {
        self.init()?;
        let tree = self.tree_now()?;
        let parent = self.head();
        if let Some(p) = &parent {
            if self.git(&["rev-parse", &format!("{}^{{tree}}", p)])? == tree {
                return Ok(None);
            }
        }
        let msg = serde_json::to_string(meta).map_err(|e| e.to_string())?;
        let mut args = vec!["commit-tree", tree.as_str(), "-m", msg.as_str()];
        if let Some(p) = &parent {
            args.extend(["-p", p.as_str()]);
        }
        let id = self.git(&args)?;
        self.git(&["update-ref", "refs/heads/drafts", &id])?;
        Ok(Some(id))
    }

    fn list(&self) -> Result<Vec<Draft>, String> {
        if self.head().is_none() {
            return Ok(vec![]);
        }
        let out = self.git(&["log", "-z", &format!("-n{}", LIST_MAX), "--format=%H%x1f%B", "refs/heads/drafts"])?;
        Ok(out.split('\0').filter(|s| !s.trim().is_empty()).filter_map(parse_entry).collect())
    }

    /// Files that differ between two trees-ish (`to` None: the folder now).
    fn changes(&self, from: &str, to: Option<&str>) -> Result<Vec<ChangedFile>, String> {
        let to = match to {
            Some(t) => t.to_string(),
            None => self.tree_now()?,
        };
        let names = self.git(&["diff", "--name-status", "--no-renames", from, &to])?;
        let numstat = self.git(&["diff", "--numstat", "--no-renames", from, &to])?;
        Ok(parse_name_status(&names, &numstat))
    }

    /// Puts the folder back as it was in `id`. Files the drafts never had
    /// (ignored ones, the user's build output) are left alone; files added
    /// since `id` that a draft did keep are removed.
    fn restore(&self, id: &str, now_tree: &str) -> Result<usize, String> {
        let added = self.git(&["diff", "--name-only", "--no-renames", "--diff-filter=A", "-z", id, now_tree])?;
        self.git(&["read-tree", id])?;
        self.git(&["checkout-index", "-a", "-f"])?;
        let mut removed = 0;
        for rel in added.split('\0').filter(|s| !s.is_empty()) {
            let p = self.work.join(rel);
            if p.starts_with(&self.work) && std::fs::remove_file(&p).is_ok() {
                removed += 1;
                // Folders left empty by the removal go too
                let mut d = p.parent();
                while let Some(dir) = d {
                    if dir == self.work || std::fs::remove_dir(dir).is_err() {
                        break;
                    }
                    d = dir.parent();
                }
            }
        }
        Ok(removed)
    }
}

/// Folders never copied: the root, the home folder itself.
fn refused(dir: &Path) -> Option<String> {
    if dir.parent().is_none() {
        return Some("no drafts of the filesystem root".into());
    }
    if dirs::home_dir().and_then(|h| h.canonicalize().ok()).as_deref() == Some(dir) {
        return Some("no drafts of the home folder; start the character in a project folder".into());
    }
    None
}

#[derive(Serialize, serde::Deserialize, Default)]
struct Meta {
    ts: u64,
    #[serde(default)]
    terminal: String,
    #[serde(default)]
    label: String,
    #[serde(default)]
    reason: String,
}

fn parse_entry(s: &str) -> Option<Draft> {
    let (id, body) = s.trim_start_matches('\n').split_once('\x1f')?;
    let m: Meta = serde_json::from_str(body.trim()).ok()?;
    Some(Draft { id: id.to_string(), ts: m.ts, terminal: m.terminal, label: m.label, reason: m.reason })
}

/// `git diff --name-status` + `--numstat`, as the character page shows changes.
fn parse_name_status(names: &str, numstat: &str) -> Vec<ChangedFile> {
    let counts: HashMap<&str, (Option<u32>, Option<u32>)> = numstat
        .lines()
        .filter_map(|l| {
            let mut it = l.splitn(3, '\t');
            let (a, r, p) = (it.next()?, it.next()?, it.next()?);
            Some((p, (a.parse().ok(), r.parse().ok())))
        })
        .collect();
    names
        .lines()
        .filter_map(|l| {
            let (code, path) = l.split_once('\t')?;
            let status = match code.chars().next()? {
                'A' => "added",
                'D' => "deleted",
                _ => "modified",
            };
            let (added, removed) = counts.get(path).copied().unwrap_or((None, None));
            Some(ChangedFile { path: path.to_string(), status: status.into(), added, removed })
        })
        .collect()
}

// ── Used by the turn monitor ────────────────────────────────────────────────

/// Folders known to be unusable this run (too big…): not retried every turn.
fn skipped() -> &'static Mutex<HashMap<PathBuf, String>> {
    static S: OnceLock<Mutex<HashMap<PathBuf, String>>> = OnceLock::new();
    S.get_or_init(Default::default)
}

/// A turn of `terminal` starts in `folder`: keep the folder as it is.
/// Blocking; called off the monitor's tick. Errors only go to the log.
pub fn at_turn_start(folder: &Path, terminal: &str, label: &str, prompt: Option<&str>) {
    if skipped().lock().unwrap().contains_key(folder) {
        return;
    }
    let reason = match prompt {
        Some(p) => p.split_whitespace().collect::<Vec<_>>().join(" ").chars().take(160).collect(),
        None => String::new(),
    };
    let meta = Meta { ts: crate::pty::now_ms(), terminal: terminal.into(), label: label.into(), reason };
    let result = Repo::open(folder).and_then(|r| {
        let lock = lock_of(&r.store);
        let _g = lock.lock().unwrap();
        r.snapshot(&meta)
    });
    if let Err(e) = result {
        eprintln!("[NarraTer drafts] {}: {}", folder.display(), e);
        skipped().lock().unwrap().insert(folder.to_path_buf(), e);
    }
}

// ── Commands ────────────────────────────────────────────────────────────────

/// The folder a terminal works in, and whether that's this machine.
fn folder_of(state: &crate::pty::PtyState, terminal: &str) -> Result<PathBuf, String> {
    let inner = state.0.lock().unwrap();
    let s = inner.sessions.get(terminal).ok_or("That character isn't running")?;
    if s.remote.is_some() {
        return Err("Drafts are only kept for characters on this machine".into());
    }
    Ok(s.project_dir.clone())
}

/// Characters at work in `folder` right now (labels).
fn busy_in(state: &crate::pty::PtyState, folder: &Path) -> Vec<String> {
    let inner = state.0.lock().unwrap();
    inner
        .sessions
        .iter()
        .filter(|(_, s)| s.project_dir == folder && s.turn != crate::screen::TurnState::Idle)
        .map(|(id, _)| inner.label_of(id))
        .collect()
}

#[tauri::command]
pub fn drafts_list(terminal: String, state: tauri::State<'_, crate::pty::PtyState>) -> Result<DraftsView, String> {
    let folder = folder_of(&state, &terminal)?;
    let dir = folder.display().to_string();
    if let Some(why) = skipped().lock().unwrap().get(&folder) {
        return Ok(DraftsView { dir, unavailable: Some(why.clone()), drafts: vec![] });
    }
    let repo = match Repo::open(&folder) {
        Ok(r) => r,
        Err(e) => return Ok(DraftsView { dir, unavailable: Some(e), drafts: vec![] }),
    };
    Ok(DraftsView { dir, unavailable: None, drafts: repo.list()? })
}

/// What changed from draft `id` to the next one (or to now, for the newest).
#[tauri::command]
pub fn drafts_changes(terminal: String, id: String, state: tauri::State<'_, crate::pty::PtyState>) -> Result<Vec<ChangedFile>, String> {
    let repo = Repo::open(&folder_of(&state, &terminal)?)?;
    let lock = lock_of(&repo.store);
    let _g = lock.lock().unwrap();
    let list = repo.list()?;
    let pos = list.iter().position(|d| d.id == id).ok_or("No such draft")?;
    let next = pos.checked_sub(1).map(|i| list[i].id.clone());
    repo.changes(&id, next.as_deref())
}

/// Returns `folder` to draft `id`, keeping what's there now as a draft first.
fn restore_folder(repo: &Repo, id: &str, label: &str) -> Result<usize, String> {
    let lock = lock_of(&repo.store);
    let _g = lock.lock().unwrap();
    let target = repo.list()?.into_iter().find(|d| d.id == id).ok_or("No such draft")?;
    let meta = Meta {
        ts: crate::pty::now_ms(),
        terminal: String::new(),
        label: label.into(),
        reason: format!("before returning to the draft of {}", target.label),
    };
    repo.snapshot(&meta)?;
    let now = repo.head().ok_or("No drafts")?;
    repo.restore(id, &now)
}

#[tauri::command]
pub fn drafts_restore(terminal: String, id: String, state: tauri::State<'_, crate::pty::PtyState>) -> Result<String, String> {
    let folder = folder_of(&state, &terminal)?;
    let busy = busy_in(&state, &folder);
    if !busy.is_empty() {
        return Err(format!("{} still at work here; wait for the turn to end or stop it first", busy.join(", ")));
    }
    let repo = Repo::open(&folder)?;
    let removed = restore_folder(&repo, &id, "the narrator")?;
    Ok(format!("Back to that draft ({} new files removed). What was there is kept as a draft.", removed))
}

/// Returns every folder of `terminals` to its newest draft taken at or
/// before `at` (epoch ms): the scene as it was then.
#[tauri::command]
pub fn drafts_restore_scene(terminals: Vec<String>, at: u64, state: tauri::State<'_, crate::pty::PtyState>) -> Result<String, String> {
    let mut folders: Vec<PathBuf> = Vec::new();
    for t in &terminals {
        if let Ok(f) = folder_of(&state, t) {
            if !folders.contains(&f) {
                folders.push(f);
            }
        }
    }
    let busy: Vec<String> = folders.iter().flat_map(|f| busy_in(&state, f)).collect();
    if !busy.is_empty() {
        return Err(format!("{} still at work; wait for the turns to end or stop them first", busy.join(", ")));
    }
    let mut done = Vec::new();
    for f in folders {
        let Ok(repo) = Repo::open(&f) else { continue };
        let target = repo.list()?.into_iter().find(|d| d.ts <= at);
        if let Some(d) = target {
            restore_folder(&repo, &d.id, "the narrator")?;
            done.push(f.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default());
        }
    }
    if done.is_empty() {
        return Err("No drafts from that moment".into());
    }
    Ok(format!("The scene is back to that moment ({}).", done.join(", ")))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    /// A folder and a store in a temp dir (never the user's data dir).
    fn setup(name: &str) -> (PathBuf, Repo) {
        let base = std::env::temp_dir().join(format!("narrater-drafts-{}-{}", name, std::process::id()));
        let _ = fs::remove_dir_all(&base);
        let work = base.join("work");
        fs::create_dir_all(&work).unwrap();
        let work = work.canonicalize().unwrap();
        (base.clone(), Repo { store: base.join("store"), work })
    }

    fn meta(reason: &str) -> Meta {
        Meta { ts: crate::pty::now_ms(), terminal: "t1".into(), label: "Redator".into(), reason: reason.into() }
    }

    fn read(r: &Repo, p: &str) -> Option<String> {
        fs::read_to_string(r.work.join(p)).ok()
    }

    #[test]
    fn a_folder_without_git_goes_back_to_an_earlier_draft() {
        let (base, r) = setup("plain");
        fs::write(r.work.join("perfil.md"), "a\n").unwrap();
        fs::create_dir_all(r.work.join("sub")).unwrap();
        fs::write(r.work.join("sub/n.txt"), "x").unwrap();
        fs::write(r.work.join("img.bin"), [0u8, 159, 146, 150, 0, 1]).unwrap();
        let d1 = r.snapshot(&meta("turno 1")).unwrap().unwrap();

        // The turn: edits, deletes, adds (also in a new folder), renames
        fs::write(r.work.join("perfil.md"), "a\nb\n").unwrap();
        fs::remove_file(r.work.join("sub/n.txt")).unwrap();
        fs::write(r.work.join("extra.md"), "novo").unwrap();
        fs::create_dir_all(r.work.join("nova/funda")).unwrap();
        fs::write(r.work.join("nova/funda/f.txt"), "f").unwrap();
        fs::rename(r.work.join("img.bin"), r.work.join("img2.bin")).unwrap();

        let ch = r.changes(&d1, None).unwrap();
        let st = |p: &str| ch.iter().find(|c| c.path == p).map(|c| c.status.clone());
        assert_eq!(st("perfil.md").as_deref(), Some("modified"));
        assert_eq!(st("sub/n.txt").as_deref(), Some("deleted"));
        assert_eq!(st("extra.md").as_deref(), Some("added"));

        let now = r.snapshot(&meta("antes de voltar")).unwrap().unwrap();
        r.restore(&d1, &now).unwrap();
        assert_eq!(read(&r, "perfil.md").as_deref(), Some("a\n"));
        assert_eq!(read(&r, "sub/n.txt").as_deref(), Some("x"));
        assert_eq!(fs::read(r.work.join("img.bin")).unwrap(), vec![0u8, 159, 146, 150, 0, 1]);
        assert!(!r.work.join("extra.md").exists());
        assert!(!r.work.join("img2.bin").exists());
        assert!(!r.work.join("nova").exists(), "folders left empty go too");
        assert!(!r.work.join(".git").exists(), "no .git in the user's folder");

        // And forward again: nothing was lost
        r.restore(&now, &r.head().unwrap()).unwrap();
        assert_eq!(read(&r, "extra.md").as_deref(), Some("novo"));
        assert_eq!(read(&r, "nova/funda/f.txt").as_deref(), Some("f"));
        let _ = fs::remove_dir_all(base);
    }

    #[test]
    fn ignored_files_are_never_touched_and_the_users_git_stays_as_it_was() {
        let (base, r) = setup("repo");
        let g = |args: &[&str]| {
            Command::new("git").arg("-C").arg(&r.work).args(args).output().unwrap()
        };
        g(&["init", "-q"]);
        fs::write(r.work.join(".gitignore"), "build/\n").unwrap();
        fs::write(r.work.join("app.txt"), "v1").unwrap();
        g(&["add", "-A"]);
        g(&["-c", "user.name=u", "-c", "user.email=u@u", "commit", "-qm", "init"]);
        let head_before = String::from_utf8(g(&["rev-parse", "HEAD"]).stdout).unwrap();
        fs::write(r.work.join("staged.txt"), "s").unwrap();
        g(&["add", "staged.txt"]); // something staged by the user

        let d1 = r.snapshot(&meta("turno")).unwrap().unwrap();
        fs::create_dir_all(r.work.join("build")).unwrap();
        fs::write(r.work.join("build/out.o"), "bin").unwrap();
        fs::write(r.work.join("app.txt"), "v2").unwrap();
        let now = r.snapshot(&meta("antes de voltar")).unwrap().unwrap();
        r.restore(&d1, &now).unwrap();

        assert_eq!(read(&r, "app.txt").as_deref(), Some("v1"));
        assert_eq!(read(&r, "build/out.o").as_deref(), Some("bin"), "ignored output stays");
        assert_eq!(String::from_utf8(g(&["rev-parse", "HEAD"]).stdout).unwrap(), head_before);
        let staged = String::from_utf8(g(&["diff", "--cached", "--name-only"]).stdout).unwrap();
        assert_eq!(staged.trim(), "staged.txt", "the user's index is untouched");
        let _ = fs::remove_dir_all(base);
    }

    #[test]
    fn nothing_changed_means_no_new_draft_and_the_list_reads_back() {
        let (base, r) = setup("same");
        fs::write(r.work.join("a.txt"), "1").unwrap();
        assert!(r.snapshot(&meta("primeiro")).unwrap().is_some());
        assert!(r.snapshot(&meta("igual")).unwrap().is_none());
        fs::write(r.work.join("a.txt"), "2").unwrap();
        assert!(r.snapshot(&meta("segundo")).unwrap().is_some());
        let list = r.list().unwrap();
        assert_eq!(list.len(), 2);
        assert_eq!(list[0].reason, "segundo");
        assert_eq!(list[1].label, "Redator");
        let _ = fs::remove_dir_all(base);
    }

    #[test]
    fn the_home_folder_and_the_root_are_refused() {
        assert!(refused(Path::new("/")).is_some());
        if let Some(h) = dirs::home_dir().and_then(|h| h.canonicalize().ok()) {
            assert!(refused(&h).is_some());
        }
        assert!(refused(Path::new("/tmp/projeto")).is_none());
    }
}
