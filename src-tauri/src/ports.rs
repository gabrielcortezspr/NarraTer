//! Ports a terminal opened (D45): when a program started in a character's
//! terminal starts serving HTTP on this machine (`npm run dev`, Jupyter, a
//! dashboard), the app sees it and the canvas opens a page on it, wired to
//! that character. Read from /proc, like the turn state is read from the
//! screen (D01): the program doesn't have to cooperate or print its URL.
//!
//! Every tick: the listening TCP sockets (/proc/net/tcp, tcp6), the sockets
//! each process holds (/proc/<pid>/fd), and the process tree. A port belongs
//! to a terminal when the process listening on it descends from the
//! terminal's process root (the PTY's child, or the tmux pane's shell). A new
//! port is announced only once it answers HTTP; a port that stops listening
//! is announced as closed.

use std::collections::{HashMap, HashSet};
use std::io::{Read, Write};
use std::net::{SocketAddr, TcpStream};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::{AppHandle, Emitter};

use crate::pty::PtyStateInner;

const TICK: Duration = Duration::from_millis(1500);
/// A port that doesn't answer HTTP yet is asked again for this many ticks
/// (a dev server often listens a moment before it serves).
const HTTP_TRIES: u32 = 12;

#[derive(Clone, Serialize, Debug, PartialEq)]
pub struct PortEvent {
    /// The terminal whose program serves it
    pub id: String,
    pub port: u16,
    /// The program listening (its process name), for the page's name
    pub program: String,
}

/// Listening TCP ports by socket inode, from /proc/net/tcp-format text.
pub fn parse_listening(text: &str) -> HashMap<u64, u16> {
    let mut out = HashMap::new();
    for line in text.lines().skip(1) {
        let f: Vec<&str> = line.split_whitespace().collect();
        // sl local rem st tx:rx tr:when retrnsmt uid timeout inode
        if f.len() < 10 || f[3] != "0A" {
            continue;
        }
        let Some(port) = f[1].rsplit(':').next().and_then(|h| u16::from_str_radix(h, 16).ok()) else { continue };
        if let Ok(inode) = f[9].parse::<u64>() {
            if inode != 0 {
                out.insert(inode, port);
            }
        }
    }
    out
}

/// pid → parent pid, and pid → process name, for every process.
fn process_table() -> (HashMap<i32, i32>, HashMap<i32, String>) {
    let mut parent = HashMap::new();
    let mut name = HashMap::new();
    for (pid, (ppid, comm)) in crate::platform::process_table() {
        parent.insert(pid, ppid);
        // Windows names carry the extension: "node.exe" reads as "node"
        name.insert(pid, comm.strip_suffix(".exe").map(str::to_string).unwrap_or(comm));
    }
    (parent, name)
}

/// Which root (if any) `pid` descends from (itself included).
fn root_of(pid: i32, parent: &HashMap<i32, i32>, roots: &HashMap<i32, String>) -> Option<String> {
    let mut p = pid;
    for _ in 0..64 {
        if let Some(id) = roots.get(&p) {
            return Some(id.clone());
        }
        p = *parent.get(&p)?;
        if p <= 1 {
            return None;
        }
    }
    None
}

/// Socket inodes a process holds.
#[cfg(target_os = "linux")]
fn sockets_of(pid: i32) -> Vec<u64> {
    let Ok(dir) = std::fs::read_dir(format!("/proc/{}/fd", pid)) else { return vec![] };
    dir.flatten()
        .filter_map(|e| std::fs::read_link(e.path()).ok())
        .filter_map(|l| {
            let s = l.to_string_lossy().to_string();
            s.strip_prefix("socket:[")?.strip_suffix(']')?.parse().ok()
        })
        .collect()
}

/// Is this the start of an HTTP response a page can show? A page answers
/// 2xx or 3xx; a WebSocket-only server (Claude Code's IDE bridge, MCP over
/// websockets) answers 426 or 400, and an API may answer 404 at `/`.
pub fn is_page_response(head: &[u8]) -> bool {
    let line = String::from_utf8_lossy(head);
    let mut parts = line.split_whitespace();
    parts.next().is_some_and(|p| p.starts_with("HTTP/"))
        && parts.next().and_then(|c| c.parse::<u16>().ok()).is_some_and(|c| (200..400).contains(&c))
}

/// Does something on `port` answer HTTP with a page? (IPv4 first, then IPv6)
pub fn answers_http(port: u16) -> bool {
    for addr in [SocketAddr::from(([127, 0, 0, 1], port)), SocketAddr::from(([0u16, 0, 0, 0, 0, 0, 0, 1], port))] {
        let Ok(mut s) = TcpStream::connect_timeout(&addr, Duration::from_millis(300)) else { continue };
        let _ = s.set_read_timeout(Some(Duration::from_millis(1500)));
        let _ = s.set_write_timeout(Some(Duration::from_millis(300)));
        if s.write_all(b"GET / HTTP/1.0\r\nHost: localhost\r\nAccept: text/html\r\n\r\n").is_err() {
            continue;
        }
        let mut buf = [0u8; 16];
        let mut got = 0;
        while got < 12 {
            match s.read(&mut buf[got..]) {
                Ok(0) | Err(_) => break,
                Ok(n) => got += n,
            }
        }
        if is_page_response(&buf[..got]) {
            return true;
        }
    }
    false
}

/// The ports (with the program listening) each terminal serves right now.
/// Windows: IP Helper says which pid holds each listening socket.
#[cfg(windows)]
fn scan(roots: &HashMap<i32, String>) -> HashMap<(String, u16), String> {
    let mut out = HashMap::new();
    if roots.is_empty() {
        return out;
    }
    let listening = crate::platform::listening_ports();
    if listening.is_empty() {
        return out;
    }
    let (parent, name) = process_table();
    for (port, pid) in listening {
        let Some(id) = root_of(pid, &parent, roots) else { continue };
        let comm = name.get(&pid).cloned().unwrap_or_default();
        out.entry((id, port)).or_insert(comm);
    }
    out
}

/// The ports (with the program listening) each terminal serves right now.
#[cfg(target_os = "linux")]
fn scan(roots: &HashMap<i32, String>) -> HashMap<(String, u16), String> {
    let mut listening = HashMap::new();
    for f in ["/proc/net/tcp", "/proc/net/tcp6"] {
        if let Ok(t) = std::fs::read_to_string(f) {
            listening.extend(parse_listening(&t));
        }
    }
    let mut out = HashMap::new();
    if listening.is_empty() || roots.is_empty() {
        return out;
    }
    let (parent, name) = process_table();
    for (&pid, comm) in &name {
        let Some(id) = root_of(pid, &parent, roots) else { continue };
        for ino in sockets_of(pid) {
            if let Some(&port) = listening.get(&ino) {
                out.entry((id.clone(), port)).or_insert_with(|| comm.clone());
            }
        }
    }
    out
}

pub async fn start_port_watch(app: AppHandle, state: Arc<Mutex<PtyStateInner>>) {
    let mut interval = tokio::time::interval(TICK);
    // Announced ports, and ports waiting to answer HTTP (with tries left)
    let mut open: HashSet<(String, u16)> = HashSet::new();
    let mut pending: HashMap<(String, u16), u32> = HashMap::new();
    loop {
        interval.tick().await;
        let now = Instant::now();
        let roots: HashMap<i32, String> = {
            let mut g = state.lock().unwrap();
            g.sessions.iter_mut().filter_map(|(id, s)| Some((s.process_root(now)?, id.clone()))).collect()
        };
        let found = tokio::task::spawn_blocking(move || scan(&roots)).await.unwrap_or_default();

        for key in open.iter().filter(|k| !found.contains_key(*k)).cloned().collect::<Vec<_>>() {
            open.remove(&key);
            let _ = app.emit("port_closed", PortEvent { id: key.0, port: key.1, program: String::new() });
        }
        pending.retain(|k, _| found.contains_key(k));
        let fresh: Vec<((String, u16), String)> = found
            .into_iter()
            .filter(|(k, _)| !open.contains(k))
            .filter(|(k, _)| pending.get(k).map_or(true, |&n| n > 0))
            .collect();
        for (key, program) in fresh {
            let port = key.1;
            let http = tokio::task::spawn_blocking(move || answers_http(port)).await.unwrap_or(false);
            if http {
                pending.remove(&key);
                open.insert(key.clone());
                let _ = app.emit("port_opened", PortEvent { id: key.0, port, program });
            } else {
                let left = pending.entry(key).or_insert(HTTP_TRIES);
                *left = left.saturating_sub(1);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_listening_sockets_only() {
        let t = "  sl  local_address rem_address   st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode\n\
   0: 0100007F:1435 00000000:0000 0A 00000000:00000000 00:00000000 00000000  1000        0 123456 1 0000000000000000 100 0 0 10 0\n\
   1: 0100007F:1435 0100007F:A1B2 01 00000000:00000000 00:00000000 00000000  1000        0 777 1 0000000000000000 100 0 0 10 0\n";
        let m = parse_listening(t);
        assert_eq!(m.get(&123456), Some(&5173));
        assert_eq!(m.len(), 1);
    }

    #[test]
    fn only_pages_count() {
        assert!(is_page_response(b"HTTP/1.1 200 OK"));
        assert!(is_page_response(b"HTTP/1.0 302 Found"));
        assert!(!is_page_response(b"HTTP/1.1 426 Upgrade"));
        assert!(!is_page_response(b"HTTP/1.1 404 Not"));
        assert!(!is_page_response(b"SSH-2.0-OpenSSH"));
        assert!(!is_page_response(b""));
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn finds_a_server_started_under_a_root_and_its_http() {
        // A real HTTP server, child of a shell we treat as a terminal's root
        let mut sh = crate::platform::shell_command("exec python3 -m http.server 0 --bind 127.0.0.1")
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .spawn()
            .expect("python3");
        let root = sh.id() as i32;
        let roots = HashMap::from([(root, "T1".to_string())]);
        let mut seen = None;
        for _ in 0..50 {
            if let Some(((id, port), prog)) = scan(&roots).into_iter().next() {
                seen = Some((id, port, prog));
                break;
            }
            std::thread::sleep(Duration::from_millis(100));
        }
        let (id, port, prog) = seen.expect("the server's port");
        assert_eq!(id, "T1");
        assert!(prog.starts_with("python"));
        assert!(answers_http(port));
        // A process outside the roots isn't anyone's
        assert!(scan(&HashMap::from([(1_999_999, "X".to_string())])).is_empty());
        let _ = sh.kill();
        let _ = sh.wait();
    }
}
