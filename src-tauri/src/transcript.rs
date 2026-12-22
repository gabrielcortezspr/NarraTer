//! The answer of an `ask`, read from the agent's own transcript (backlog O5).
//!
//! The screen shows ~13 rows; a worker's report is often longer, so the lead
//! got it cut and had to ask again (benchmark of 2026-10-15,
//! docs/pesquisa/comparacao-versoes.md). Claude Code runs on the alternate
//! screen, so there is no scrollback to read either (docs/pesquisa/orca.md
//! §7.2). But it writes every turn to a JSON Lines transcript, which we can
//! read without the agent doing anything (D01): this is an optional
//! improvement, and the screen stays the fallback (D05).
//!
//! At delivery we remember the size of every transcript in the agent's project
//! folder (and of the one the status line reported, D17). At the end of the
//! turn, the file that received our prompt after that offset is the agent's;
//! its last assistant text after the last tool call is the answer.

use std::collections::HashMap;
use std::fs;
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};

/// Longest answer returned whole; longer ones keep the end (the conclusion).
pub const MAX_ANSWER_CHARS: usize = 20_000;
/// How far we read past the delivery offset (a long turn with big tool results).
const MAX_SCAN_BYTES: u64 = 16 * 1024 * 1024;

/// Where Claude Code keeps transcripts for a working directory:
/// `<config>/projects/<cwd with every non-alphanumeric char as '-'>/`.
pub fn claude_project_dir(cwd: &Path) -> Option<PathBuf> {
    let config = std::env::var_os("CLAUDE_CONFIG_DIR")
        .map(PathBuf::from)
        .or_else(|| dirs::home_dir().map(|h| h.join(".claude")))?;
    let escaped: String = cwd
        .to_string_lossy()
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '-' })
        .collect();
    Some(config.join("projects").join(escaped))
}

/// The transcripts that existed when the prompt went in, and their sizes.
#[derive(Debug, Clone, Default)]
pub struct Anchor {
    files: HashMap<PathBuf, u64>,
    dirs: Vec<PathBuf>,
    /// This terminal's own transcript (status line, D17): read first, it
    /// can't be another agent's.
    hint: Option<PathBuf>,
}

impl Anchor {
    /// `dir`: the agent's project folder in Claude's store; `hint`: the
    /// transcript the status line reported for this terminal, if any.
    pub fn take(dir: Option<&Path>, hint: Option<&Path>) -> Anchor {
        let mut a = Anchor::default();
        if let Some(d) = dir {
            a.dirs.push(d.to_path_buf());
            if let Ok(entries) = fs::read_dir(d) {
                for e in entries.flatten() {
                    let p = e.path();
                    if p.extension().is_some_and(|x| x == "jsonl") {
                        let len = file_len(&p);
                        a.files.insert(p, len);
                    }
                }
            }
        }
        if let Some(h) = hint {
            a.hint = Some(h.to_path_buf());
            let len = fs::metadata(h).map(|m| m.len()).unwrap_or(0);
            a.files.entry(h.to_path_buf()).or_insert(len);
            if let Some(parent) = h.parent() {
                if !a.dirs.iter().any(|d| d == parent) {
                    a.dirs.push(parent.to_path_buf());
                }
            }
        }
        a
    }

    /// Files that grew (or appeared) since the anchor, with the offset to read from.
    fn candidates(&self) -> Vec<(PathBuf, u64)> {
        let mut out = Vec::new();
        for d in &self.dirs {
            let Ok(entries) = fs::read_dir(d) else { continue };
            for e in entries.flatten() {
                let p = e.path();
                if !p.extension().is_some_and(|x| x == "jsonl") {
                    continue;
                }
                let len = file_len(&p);
                let from = self.files.get(&p).copied().unwrap_or(0);
                if len > from && !out.iter().any(|(q, _)| q == &p) {
                    out.push((p, from));
                }
            }
        }
        // The terminal's own transcript first
        if let Some(h) = &self.hint {
            out.sort_by_key(|(p, _)| p != h);
        }
        out
    }
}

/// A file's current size. Not the directory entry's (`DirEntry::metadata`):
/// on Windows, NTFS doesn't update that while the writer keeps the file open.
fn file_len(p: &Path) -> u64 {
    fs::metadata(p).map(|m| m.len()).unwrap_or(0)
}

/// What the transcript says about the turn that answers our prompt.
#[derive(Debug, PartialEq)]
pub enum Found {
    /// The agent's final answer for our prompt.
    Answer(String),
    /// Our prompt is there and the turn hasn't ended: the agent is still
    /// working, whatever the screen says.
    Pending,
    /// No transcript received our prompt.
    Missing,
}

/// The final answer to the prompt that contains `needle`, from the files that
/// grew since `anchor`.
pub fn final_answer(anchor: &Anchor, msg: &str) -> Found {
    let needle = needle_of(msg);
    if needle.is_empty() {
        return Found::Missing;
    }
    let mut pending = false;
    for (path, from) in anchor.candidates() {
        let Some(text) = read_from(&path, from) else { continue };
        match answer_in(&text, &needle) {
            Found::Answer(a) => return Found::Answer(a),
            Found::Pending => pending = true,
            Found::Missing => {}
        }
    }
    if pending { Found::Pending } else { Found::Missing }
}

fn read_from(path: &Path, from: u64) -> Option<String> {
    let mut f = fs::File::open(path).ok()?;
    f.seek(SeekFrom::Start(from)).ok()?;
    let mut buf = Vec::new();
    f.take(MAX_SCAN_BYTES).read_to_end(&mut buf).ok()?;
    // A partial last line (still being written) is dropped by the JSON parse
    Some(String::from_utf8_lossy(&buf).into_owned())
}

/// Whitespace collapsed: how we compare our prompt with the transcript's copy
/// (the paste may re-wrap it).
fn squash(s: &str) -> String {
    s.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// What identifies our prompt: the whole message we delivered. Only its
/// start isn't enough — an `ask --batch` often sends prompts that begin the
/// same way to two agents sharing a folder (real case, benchmark F, round 2).
fn needle_of(msg: &str) -> String {
    squash(msg)
}

/// A user record that is a typed/pasted prompt (not a tool result) and its text.
fn prompt_text(v: &serde_json::Value) -> Option<String> {
    if v.get("type")?.as_str()? != "user" || v.get("isMeta").and_then(|m| m.as_bool()) == Some(true) {
        return None;
    }
    match v.pointer("/message/content")? {
        serde_json::Value::String(s) => Some(s.clone()),
        serde_json::Value::Array(blocks) => {
            if blocks.iter().any(|b| b.get("type").and_then(|t| t.as_str()) == Some("tool_result")) {
                return None;
            }
            let t: Vec<&str> = blocks.iter().filter_map(|b| b.get("text").and_then(|t| t.as_str())).collect();
            (!t.is_empty()).then(|| t.join("\n"))
        }
        _ => None,
    }
}

/// How much of the end of a transcript `latest_answer` reads: the last turn
/// of a long session, without reading hundreds of MB.
const LATEST_TAIL_BYTES: u64 = 4 * 1024 * 1024;

/// What the agent said at the end of its latest turn, for the "finished"
/// report (D30), whoever typed the prompt. `hint` is this terminal's own
/// transcript (status line, D17); without it, the newest file in `dir`.
/// None when there is no transcript (other CLIs) or the turn left no text:
/// the report then just says the task ended, and the screen shows the rest.
pub fn latest_answer(dir: Option<&Path>, hint: Option<&Path>) -> Option<String> {
    let path = match hint.filter(|h| h.is_file()) {
        Some(h) => h.to_path_buf(),
        None => newest_jsonl(dir?)?,
    };
    let len = fs::metadata(&path).ok()?.len();
    let text = read_from(&path, len.saturating_sub(LATEST_TAIL_BYTES))?;
    match last_answer_in(&text) {
        Found::Answer(a) => Some(a),
        _ => None,
    }
}

/// Like `latest_answer`, but only from a transcript written after `after`
/// (the boot-turn report, D32: a fresh session's answer, not an old one).
pub fn latest_answer_since(dir: Option<&Path>, hint: Option<&Path>, after: std::time::SystemTime) -> Option<String> {
    let path = match hint.filter(|h| h.is_file()) {
        Some(h) => h.to_path_buf(),
        None => newest_jsonl(dir?)?,
    };
    let modified = fs::metadata(&path).and_then(|m| m.modified()).ok()?;
    if modified <= after {
        return None;
    }
    latest_answer(None, Some(&path))
}

fn newest_jsonl(dir: &Path) -> Option<PathBuf> {
    fs::read_dir(dir)
        .ok()?
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.extension().is_some_and(|x| x == "jsonl"))
        .max_by_key(|p| fs::metadata(p).and_then(|m| m.modified()).ok())
}

/// The answer to the LAST prompt in `jsonl` (same rules as `answer_in`).
pub fn last_answer_in(jsonl: &str) -> Found {
    let records: Vec<serde_json::Value> = jsonl.lines().filter_map(|l| serde_json::from_str(l).ok()).collect();
    match records.iter().rposition(|v| prompt_text(v).is_some()) {
        Some(start) => answer_after(&records, start),
        None => Found::Missing,
    }
}

/// The turn that answers the prompt containing `needle`: the assistant text
/// written after the turn's last tool call. Pending until the record that
/// ends the turn (`stop_reason: end_turn`) is there.
pub fn answer_in(jsonl: &str, needle: &str) -> Found {
    let records: Vec<serde_json::Value> = jsonl.lines().filter_map(|l| serde_json::from_str(l).ok()).collect();
    let Some(start) = records
        .iter()
        .position(|v| prompt_text(v).is_some_and(|t| squash(&t).contains(needle)))
    else {
        return Found::Missing;
    };
    answer_after(&records, start)
}

/// The answer of the turn whose prompt is `records[start]`.
fn answer_after(records: &[serde_json::Value], start: usize) -> Found {
    let mut texts: Vec<String> = Vec::new();
    let mut ended = false;
    for v in &records[start + 1..] {
        if prompt_text(v).is_some() {
            // The next prompt (or an interruption): our turn is over
            ended = true;
            break;
        }
        // Claude Code closes every turn with this record
        if v.get("type").and_then(|t| t.as_str()) == Some("system")
            && v.get("subtype").and_then(|t| t.as_str()) == Some("turn_duration")
        {
            ended = true;
            break;
        }
        if v.get("type").and_then(|t| t.as_str()) != Some("assistant") {
            continue;
        }
        let Some(blocks) = v.pointer("/message/content").and_then(|c| c.as_array()) else { continue };
        let mut has_text = false;
        for b in blocks {
            match b.get("type").and_then(|t| t.as_str()) {
                Some("tool_use") => texts.clear(), // narration before a tool isn't the answer
                Some("text") => {
                    if let Some(t) = b.get("text").and_then(|t| t.as_str()) {
                        if !t.trim().is_empty() {
                            texts.push(t.trim_end().to_string());
                            has_text = true;
                        }
                    }
                }
                _ => {}
            }
        }
        // Each block is its own record and all carry the message's stop
        // reason: the thinking block says end_turn ~15 s before the text is
        // written (real case, benchmark E). Only a text block with end_turn
        // counts, for versions that don't write turn_duration.
        if has_text && v.pointer("/message/stop_reason").and_then(|s| s.as_str()) == Some("end_turn") {
            ended = true;
        }
    }
    if !ended {
        return Found::Pending;
    }
    if texts.is_empty() {
        // Over, but with nothing to say (interrupted): the screen tells more
        return Found::Missing;
    }
    // Each block may be written several times while streaming: keep the last copy of each
    texts.dedup();
    let answer = texts.join("\n\n");
    Found::Answer(clip(&answer))
}

/// Tokens spent by one turn (D40): what costs.jsonl records. Cache writes and
/// reads are kept apart because they cost very differently.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct Tokens {
    pub input: u64,
    pub cache_write: u64,
    pub cache_read: u64,
    pub output: u64,
}

impl Tokens {
    pub fn total(&self) -> u64 {
        self.input + self.cache_write + self.cache_read + self.output
    }
    fn of(usage: &serde_json::Value) -> Tokens {
        let n = |k: &str| usage.get(k).and_then(|v| v.as_u64()).unwrap_or(0);
        Tokens {
            input: n("input_tokens"),
            cache_write: n("cache_creation_input_tokens"),
            cache_read: n("cache_read_input_tokens"),
            output: n("output_tokens"),
        }
    }
    fn add(&mut self, o: Tokens) {
        self.input += o.input;
        self.cache_write += o.cache_write;
        self.cache_read += o.cache_read;
        self.output += o.output;
    }
}

/// The latest finished turn of a transcript and what it spent.
#[derive(Debug, Clone, PartialEq)]
pub struct TurnUsage {
    /// Identifies the turn (the prompt record's uuid, or its timestamp): it
    /// is recorded once, however many idles the screen shows.
    pub key: String,
    pub prompt: String,
    pub model: Option<String>,
    pub tokens: Tokens,
    /// Distinct model calls in the turn.
    pub calls: u32,
}

/// What the LAST turn of `jsonl` spent. None while it is still running (the
/// same end rules as the answer) or when there is no prompt.
///
/// Claude Code writes one record per content block and repeats the message's
/// `usage` in each: measured 1061 records for 490 messages in a real session
/// (docs/pesquisa/ades.md §6.3). Summing records would count them again, so
/// usage is taken once per `message.id` (the last copy, the final count).
pub fn last_turn_usage_in(jsonl: &str) -> Option<TurnUsage> {
    let records: Vec<serde_json::Value> = jsonl.lines().filter_map(|l| serde_json::from_str(l).ok()).collect();
    let start = records.iter().rposition(|v| prompt_text(v).is_some())?;
    if answer_after(&records, start) == Found::Pending {
        return None;
    }
    let mut by_id: HashMap<String, Tokens> = HashMap::new();
    let mut loose = Tokens::default();
    let mut loose_calls = 0u32;
    let mut model = None;
    for v in &records[start + 1..] {
        if v.get("type").and_then(|t| t.as_str()) != Some("assistant") {
            continue;
        }
        let Some(usage) = v.pointer("/message/usage") else { continue };
        if let Some(m) = v.pointer("/message/model").and_then(|m| m.as_str()) {
            if !m.starts_with('<') {
                model = Some(m.to_string());
            }
        }
        match v.pointer("/message/id").and_then(|i| i.as_str()) {
            Some(id) => {
                by_id.insert(id.to_string(), Tokens::of(usage));
            }
            None => {
                loose.add(Tokens::of(usage));
                loose_calls += 1;
            }
        }
    }
    let mut tokens = loose;
    for t in by_id.values() {
        tokens.add(*t);
    }
    let p = &records[start];
    let key = p
        .get("uuid")
        .or_else(|| p.get("timestamp"))
        .and_then(|k| k.as_str())
        .map(str::to_string)
        .unwrap_or_else(|| format!("{}:{}", start, squash(&prompt_text(p).unwrap_or_default())));
    Some(TurnUsage {
        key,
        prompt: prompt_text(p).unwrap_or_default(),
        model,
        tokens,
        calls: by_id.len() as u32 + loose_calls,
    })
}

/// `last_turn_usage_in` on this terminal's transcript (see `latest_answer`).
pub fn latest_usage(dir: Option<&Path>, hint: Option<&Path>) -> Option<TurnUsage> {
    let path = match hint.filter(|h| h.is_file()) {
        Some(h) => h.to_path_buf(),
        None => newest_jsonl(dir?)?,
    };
    let len = fs::metadata(&path).ok()?.len();
    let text = read_from(&path, len.saturating_sub(LATEST_TAIL_BYTES))?;
    last_turn_usage_in(&text)
}

fn clip(s: &str) -> String {
    let n = s.chars().count();
    if n <= MAX_ANSWER_CHARS {
        return s.to_string();
    }
    let tail: String = s.chars().skip(n - MAX_ANSWER_CHARS).collect();
    format!("[… {} characters omitted from the start]\n{}", n - MAX_ANSWER_CHARS, tail)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn user(text: &str) -> String {
        serde_json::json!({"type": "user", "message": {"role": "user", "content": text}}).to_string()
    }
    fn tool_result() -> String {
        serde_json::json!({"type": "user", "message": {"role": "user", "content": [{"type": "tool_result", "tool_use_id": "t1", "content": "ok"}]}}).to_string()
    }
    fn assistant(id: &str, blocks: serde_json::Value, stop: Option<&str>) -> String {
        serde_json::json!({"type": "assistant", "message": {"id": id, "role": "assistant", "content": blocks, "stop_reason": stop}}).to_string()
    }

    #[test]
    fn the_answer_is_the_text_after_the_last_tool_call() {
        let t = [
            user("[narrater from Narrador]: rode os testes e me diga o resultado"),
            assistant("m1", serde_json::json!([{"type": "text", "text": "Vou rodar os testes."}, {"type": "tool_use", "id": "t1", "name": "Bash", "input": {}}]), Some("tool_use")),
            tool_result(),
            assistant("m2", serde_json::json!([{"type": "text", "text": "Ran 44 tests\n\nOK"}]), Some("end_turn")),
        ]
        .join("\n");
        assert_eq!(answer_in(&t, &needle_of("rode os testes e me diga o resultado")), Found::Answer("Ran 44 tests\n\nOK".into()));
    }

    #[test]
    fn a_turn_without_its_last_record_is_pending() {
        let t = [
            user("[narrater from Narrador]: faça X"),
            assistant("m1", serde_json::json!([{"type": "tool_use", "id": "t1", "name": "Bash", "input": {}}]), Some("tool_use")),
        ]
        .join("\n");
        assert_eq!(answer_in(&t, &needle_of("faça X")), Found::Pending);
    }

    #[test]
    fn another_prompt_is_missing_and_the_next_prompt_ends_the_turn() {
        let t = [
            user("[narrater from Narrador]: primeira"),
            assistant("m1", serde_json::json!([{"type": "text", "text": "resposta 1"}]), Some("end_turn")),
            user("[narrater from Narrador]: segunda"),
            assistant("m2", serde_json::json!([{"type": "text", "text": "resposta 2"}]), Some("end_turn")),
        ]
        .join("\n");
        assert_eq!(answer_in(&t, &needle_of("primeira")), Found::Answer("resposta 1".into()));
        assert_eq!(answer_in(&t, &needle_of("terceira")), Found::Missing);
    }

    #[test]
    fn long_answers_keep_the_end() {
        let long = "a".repeat(MAX_ANSWER_CHARS + 10) + "FIM";
        let c = clip(&long);
        assert!(c.starts_with("[… 13 characters omitted"));
        assert!(c.ends_with("FIM"));
    }

    #[test]
    fn the_anchor_reads_only_what_came_after_delivery() {
        let dir = std::env::temp_dir().join(format!("narrater-transcript-{}", std::process::id()));
        let _ = fs::create_dir_all(&dir);
        let f = dir.join("s.jsonl");
        // Same prompt text before the anchor: must not be taken as our turn
        fs::write(&f, [user("[narrater from Narrador]: status?"), assistant("m0", serde_json::json!([{"type": "text", "text": "antigo"}]), Some("end_turn"))].join("\n") + "\n").unwrap();
        let anchor = Anchor::take(Some(&dir), None);
        let mut more = fs::OpenOptions::new().append(true).open(&f).unwrap();
        use std::io::Write;
        writeln!(more, "{}", user("[narrater from Narrador]: status?")).unwrap();
        writeln!(more, "{}", assistant("m1", serde_json::json!([{"type": "text", "text": "novo"}]), Some("end_turn"))).unwrap();
        assert_eq!(final_answer(&anchor, "status?"), Found::Answer("novo".into()));
        let _ = fs::remove_dir_all(&dir);
    }

    /// Real case (benchmark E, round 2): the screen said DevA was idle at
    /// 15:40:37.7, 5 s after delivery; a thinking block with end_turn came at
    /// 15:40:47.7 and the answer text only at 15:41:03.1 (turn_duration right
    /// after). Pending at both earlier moments; whole, the answer.
    #[test]
    fn a_real_premature_idle_is_pending_in_the_transcript() {
        let path = concat!(env!("CARGO_MANIFEST_DIR"), "/tests/transcripts/claude-2.1.300-ask-prematuro.jsonl");
        let full = fs::read_to_string(path).unwrap();
        let needle = needle_of("Projeto: /home/user/bench/runs/vE-r2/work/pedidos. NÃO altere nada ainda.");
        let at_premature: String = full
            .lines()
            .filter(|l| {
                let v: serde_json::Value = serde_json::from_str(l).unwrap();
                v["timestamp"].as_str().unwrap() <= "2026-10-15T15:40:37.731Z"
            })
            .collect::<Vec<_>>()
            .join("\n");
        assert_eq!(answer_in(&at_premature, &needle), Found::Pending);
        let at_thinking: String = full
            .lines()
            .filter(|l| {
                let v: serde_json::Value = serde_json::from_str(l).unwrap();
                v["timestamp"].as_str().unwrap() <= "2026-10-15T15:40:50.000Z"
            })
            .collect::<Vec<_>>()
            .join("\n");
        assert_eq!(answer_in(&at_thinking, &needle), Found::Pending);
        match answer_in(&full, &needle) {
            Found::Answer(a) => assert!(a.len() > 200, "a resposta inteira: {a}"),
            other => panic!("esperava a resposta, veio {other:?}"),
        }
    }

    #[test]
    fn an_interrupted_turn_falls_back_to_the_screen() {
        let t = [
            user("[narrater from Narrador]: faça X"),
            assistant("m1", serde_json::json!([{"type": "tool_use", "id": "t1", "name": "Bash", "input": {}}]), Some("tool_use")),
            user("[Request interrupted by user]"),
        ]
        .join("\n");
        assert_eq!(answer_in(&t, &needle_of("faça X")), Found::Missing);
    }

    /// Real case (benchmark F, round 2): an `ask --batch` sent DevA and DevB
    /// prompts with the same first 100+ characters; both agents write to the
    /// same role folder. Each ask must get its own agent's answer.
    #[test]
    fn two_agents_in_one_folder_with_the_same_prompt_start() {
        let dir = std::env::temp_dir().join(format!("narrater-transcript-batch-{}", std::process::id()));
        let _ = fs::create_dir_all(&dir);
        let comum = "Projeto: /home/user/bench/runs/vF-r2/work/pedidos (leia REGRAS.md, docs/RECLAMACOES.md, docs/PEDIDO-MULTIMOEDA.md). ";
        let msg_a = format!("{comum}Sua parte: importação e a reclamação 2.");
        let msg_b = format!("{comum}Sua parte: preço, câmbio e a reclamação 1.");
        let anchor = Anchor::take(Some(&dir), None);
        fs::write(dir.join("a.jsonl"), [user(&format!("[narrater from Narrador]: {msg_a}")), assistant("a1", serde_json::json!([{"type": "text", "text": "resposta do DevA"}]), Some("end_turn"))].join("\n") + "\n").unwrap();
        fs::write(dir.join("b.jsonl"), [user(&format!("[narrater from Narrador]: {msg_b}")), assistant("b1", serde_json::json!([{"type": "text", "text": "resposta do DevB"}]), Some("end_turn"))].join("\n") + "\n").unwrap();
        assert_eq!(final_answer(&anchor, &msg_a), Found::Answer("resposta do DevA".into()));
        assert_eq!(final_answer(&anchor, &msg_b), Found::Answer("resposta do DevB".into()));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn project_dir_escapes_like_claude_code() {
        let d = claude_project_dir(Path::new("/home/user/proj/.narrater/roles/coder")).unwrap();
        assert!(d.ends_with("projects/-home-user-proj--narrater-roles-coder"));
    }

    #[test]
    fn the_latest_answer_is_the_one_of_the_last_prompt() {
        let t = [
            user("primeiro pedido"),
            assistant("m1", serde_json::json!([{"type": "text", "text": "feito o primeiro"}]), Some("end_turn")),
            user("melhore meu perfil do LinkedIn"),
            assistant("m2", serde_json::json!([{"type": "text", "text": "Vou abrir o portal."}, {"type": "tool_use", "id": "t1", "name": "Bash", "input": {}}]), Some("tool_use")),
            tool_result(),
            assistant("m3", serde_json::json!([{"type": "text", "text": "Reescrevi o Sobre e o título."}]), Some("end_turn")),
        ]
        .join("\n");
        assert_eq!(last_answer_in(&t), Found::Answer("Reescrevi o Sobre e o título.".into()));
    }

    #[test]
    fn the_latest_answer_waits_for_the_turn_to_end() {
        let t = [
            user("melhore meu perfil"),
            assistant("m1", serde_json::json!([{"type": "tool_use", "id": "t1", "name": "Bash", "input": {}}]), Some("tool_use")),
        ]
        .join("\n");
        assert_eq!(last_answer_in(&t), Found::Pending);
        assert_eq!(last_answer_in(""), Found::Missing);
    }

    #[test]
    fn latest_answer_reads_the_newest_transcript_of_the_folder() {
        let dir = std::env::temp_dir().join(format!("narrater-latest-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let old = [user("velho"), assistant("a", serde_json::json!([{"type": "text", "text": "resposta velha"}]), Some("end_turn"))].join("\n");
        fs::write(dir.join("a.jsonl"), old).unwrap();
        std::thread::sleep(std::time::Duration::from_millis(20));
        let new = [user("novo"), assistant("b", serde_json::json!([{"type": "text", "text": "resposta nova"}]), Some("end_turn"))].join("\n");
        fs::write(dir.join("b.jsonl"), new).unwrap();
        assert_eq!(latest_answer(Some(&dir), None).as_deref(), Some("resposta nova"));
        // The hint (this terminal's own transcript) wins over the newest file
        assert_eq!(latest_answer(Some(&dir), Some(&dir.join("a.jsonl"))).as_deref(), Some("resposta velha"));
        assert_eq!(latest_answer(None, None), None);
        // Boot turn (D32): only a transcript written after the spawn counts
        let before = std::time::SystemTime::now() - std::time::Duration::from_secs(60);
        assert_eq!(latest_answer_since(Some(&dir), None, before).as_deref(), Some("resposta nova"));
        let later = std::time::SystemTime::now() + std::time::Duration::from_secs(60);
        assert_eq!(latest_answer_since(Some(&dir), None, later), None);
        let _ = fs::remove_dir_all(&dir);
    }

    fn assistant_used(id: &str, blocks: serde_json::Value, stop: Option<&str>, out: u64) -> String {
        serde_json::json!({"type": "assistant", "message": {"id": id, "model": "claude-x", "role": "assistant", "content": blocks, "stop_reason": stop,
            "usage": {"input_tokens": 10, "cache_creation_input_tokens": 100, "cache_read_input_tokens": 1000, "output_tokens": out}}}).to_string()
    }

    #[test]
    fn a_turn_counts_each_message_once() {
        let t = [
            user("primeira"),
            assistant_used("m0", serde_json::json!([{"type": "text", "text": "velho"}]), Some("end_turn"), 5),
            serde_json::json!({"type": "user", "uuid": "u2", "message": {"role": "user", "content": "melhore o perfil"}}).to_string(),
            // m1 written twice (thinking block, then tool call): one message
            assistant_used("m1", serde_json::json!([{"type": "thinking", "thinking": "..."}]), Some("tool_use"), 20),
            assistant_used("m1", serde_json::json!([{"type": "tool_use", "id": "t1", "name": "Edit", "input": {}}]), Some("tool_use"), 20),
            tool_result(),
            assistant_used("m2", serde_json::json!([{"type": "text", "text": "Feito."}]), Some("end_turn"), 7),
        ]
        .join("\n");
        let u = last_turn_usage_in(&t).unwrap();
        assert_eq!(u.key, "u2");
        assert_eq!(u.prompt, "melhore o perfil");
        assert_eq!(u.calls, 2);
        assert_eq!(u.model.as_deref(), Some("claude-x"));
        assert_eq!(u.tokens, Tokens { input: 20, cache_write: 200, cache_read: 2000, output: 27 });
    }

    #[test]
    fn a_running_turn_has_no_usage_yet() {
        let t = [
            user("melhore o perfil"),
            assistant_used("m1", serde_json::json!([{"type": "tool_use", "id": "t1", "name": "Edit", "input": {}}]), Some("tool_use"), 20),
        ]
        .join("\n");
        assert_eq!(last_turn_usage_in(&t), None);
    }

}
