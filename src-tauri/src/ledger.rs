//! The ledger: what each turn of each character cost (D40, backlog I9).
//!
//! At the end of every agent turn the backend reads the tokens of that turn
//! from the agent's own transcript (Claude Code today) and appends one line to
//! `~/.config/narrater/ledger.jsonl`. Nothing is asked of the agent (D01):
//! without a readable transcript the turn simply isn't in the ledger.
//!
//! Tokens, not dollars: prices change, and subscribers don't pay per token.
//! The file only grows; it is the history for the narrator's own analysis
//! (one agent against a cast, D22) and for whoever uses the app later.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::io::Write;
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};
use tauri::{AppHandle, Emitter};

use crate::transcript::{Tokens, TurnUsage};

/// How much of the prompt goes into the ledger (it's a label, not a record).
const PROMPT_CAP: usize = 200;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct LedgerEntry {
    /// Epoch milliseconds, when the turn ended.
    pub ts: u64,
    pub terminal: String,
    pub label: String,
    /// The scene (workspace) the character belongs to.
    pub scene: String,
    /// "claude", "codex"… (the terminal's agent type)
    pub agent: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub model: Option<String>,
    /// The start of the prompt that opened the turn.
    pub prompt: String,
    /// How long the turn ran, as the screen saw it.
    pub took_ms: u64,
    pub tokens: Tokens,
    /// Distinct model calls in the turn.
    pub calls: u32,
    /// The turn was an ask from another character (not the narrator).
    #[serde(default)]
    pub for_agent: bool,
    /// The transcript's id for the turn: each turn is recorded once.
    pub key: String,
}

impl LedgerEntry {
    #[allow(clippy::too_many_arguments)]
    pub fn of(turn: TurnUsage, terminal: &str, label: &str, scene: &str, agent: &str, took_ms: u64, for_agent: bool, ts: u64) -> Self {
        let prompt: String = squash(&turn.prompt).chars().take(PROMPT_CAP).collect();
        LedgerEntry {
            ts,
            terminal: terminal.into(),
            label: label.into(),
            scene: scene.into(),
            agent: agent.into(),
            model: turn.model,
            prompt,
            took_ms,
            tokens: turn.tokens,
            calls: turn.calls,
            for_agent,
            key: turn.key,
        }
    }
}

/// The narrator's frame `[narrater from X]: ` stays; whitespace collapses.
fn squash(s: &str) -> String {
    s.split_whitespace().collect::<Vec<_>>().join(" ")
}

struct Book {
    path: Option<PathBuf>,
    /// terminal → key of the last turn recorded (screens show several idles
    /// per turn; a turn still running is read again at the next one)
    last: HashMap<String, String>,
    app: Option<AppHandle>,
}

fn book() -> &'static Mutex<Book> {
    static BOOK: OnceLock<Mutex<Book>> = OnceLock::new();
    BOOK.get_or_init(|| {
        let path = if cfg!(test) { None } else { dirs::config_dir().map(|d| d.join("narrater").join("ledger.jsonl")) };
        let last = path.as_ref().map(|p| last_keys(&read_all(p))).unwrap_or_default();
        Mutex::new(Book { path, last, app: None })
    })
}

fn read_all(path: &std::path::Path) -> Vec<LedgerEntry> {
    std::fs::read_to_string(path)
        .map(|b| b.lines().filter_map(|l| serde_json::from_str(l).ok()).collect())
        .unwrap_or_default()
}

/// The last recorded turn of each terminal (so a restart doesn't record the
/// turn on screen again).
fn last_keys(entries: &[LedgerEntry]) -> HashMap<String, String> {
    entries.iter().map(|e| (e.terminal.clone(), e.key.clone())).collect()
}

/// Whether `key` is a new turn for `terminal` (and remember it).
fn is_new(last: &mut HashMap<String, String>, terminal: &str, key: &str) -> bool {
    if last.get(terminal).is_some_and(|k| k == key) {
        return false;
    }
    last.insert(terminal.to_string(), key.to_string());
    true
}

pub fn attach(app: &AppHandle) {
    book().lock().unwrap().app = Some(app.clone());
}

/// Appends the entry unless its turn is already in the ledger; tells the
/// frontend (`ledger_entry`).
pub fn record(entry: LedgerEntry) -> bool {
    let mut b = book().lock().unwrap();
    if !is_new(&mut b.last, &entry.terminal, &entry.key) {
        return false;
    }
    if let Some(path) = &b.path {
        if let Some(dir) = path.parent() {
            let _ = std::fs::create_dir_all(dir);
        }
        if let Ok(line) = serde_json::to_string(&entry) {
            if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(path) {
                let _ = writeln!(f, "{}", line);
            }
        }
    }
    if let Some(app) = &b.app {
        let _ = app.emit("ledger_entry", &entry);
    }
    true
}

/// The ledger, oldest first, optionally narrowed to a scene, a terminal or a
/// time (`since`, epoch ms).
#[tauri::command]
pub fn ledger_list(scene: Option<String>, terminal: Option<String>, since: Option<u64>) -> Vec<LedgerEntry> {
    let path = book().lock().unwrap().path.clone();
    let Some(path) = path else { return Vec::new() };
    read_all(&path)
        .into_iter()
        .filter(|e| scene.as_ref().is_none_or(|s| &e.scene == s))
        .filter(|e| terminal.as_ref().is_none_or(|t| &e.terminal == t))
        .filter(|e| since.is_none_or(|t| e.ts >= t))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn turn(key: &str) -> TurnUsage {
        TurnUsage {
            key: key.into(),
            prompt: "  melhore\n o   perfil ".into(),
            model: Some("claude-x".into()),
            tokens: Tokens { input: 1, cache_write: 2, cache_read: 3, output: 4 },
            calls: 2,
        }
    }

    #[test]
    fn each_turn_is_recorded_once() {
        let mut last = HashMap::new();
        assert!(is_new(&mut last, "t1", "u1"));
        assert!(!is_new(&mut last, "t1", "u1")); // another idle of the same turn
        assert!(is_new(&mut last, "t2", "u1")); // another terminal
        assert!(is_new(&mut last, "t1", "u2")); // the next turn
    }

    #[test]
    fn a_restart_remembers_the_last_turn() {
        let a = LedgerEntry::of(turn("u1"), "t1", "Redator", "default", "claude", 9000, false, 1);
        let b = LedgerEntry::of(turn("u2"), "t1", "Redator", "default", "claude", 9000, false, 2);
        let mut last = last_keys(&[a, b]);
        assert!(!is_new(&mut last, "t1", "u2"));
    }

    #[test]
    fn the_entry_keeps_a_short_prompt_and_round_trips() {
        let e = LedgerEntry::of(turn("u1"), "t1", "Redator", "default", "claude", 9000, false, 1);
        assert_eq!(e.prompt, "melhore o perfil");
        assert_eq!(e.tokens.total(), 10);
        let back: LedgerEntry = serde_json::from_str(&serde_json::to_string(&e).unwrap()).unwrap();
        assert_eq!(back, e);
    }
}
