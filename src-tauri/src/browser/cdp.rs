//! Minimal Chrome DevTools Protocol client over Chrome's private pipe
//! (`--remote-debugging-pipe`: fd 3 into the browser, fd 4 out of it,
//! messages separated by NUL). Pages are flattened sessions on the same pipe.
//!
//! Why a pipe and not `--remote-debugging-port` (D48): a DevTools port on
//! localhost is open to every process of the user, agents included, and
//! anyone connected can read any page (a password typed from Me, the
//! profile's cookies). The pipe is reachable only through the fds this
//! process holds.
//!
//! Calls are matched to responses by id; events go to the channel of their
//! session.

use std::collections::HashMap;
use std::io::{Read, Write};
#[cfg(unix)]
use std::os::fd::{FromRawFd, OwnedFd, RawFd};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde_json::{json, Value};
use tokio::sync::{mpsc, oneshot};

const CALL_TIMEOUT: Duration = Duration::from_secs(30);

type Pending = Arc<Mutex<HashMap<u64, oneshot::Sender<Result<Value, String>>>>>;
/// Event channels by session id ("" is the browser itself).
type Routes = Arc<Mutex<HashMap<String, mpsc::UnboundedSender<CdpEvent>>>>;

/// A CDP event: (method, params).
pub type CdpEvent = (String, Value);

struct Link {
    out: mpsc::UnboundedSender<String>,
    pending: Pending,
    routes: Routes,
    next_id: AtomicU64,
}

pub struct Cdp {
    link: Arc<Link>,
    /// The page session this handle talks to; None = the browser.
    session: Option<String>,
}

/// The two pipes Chrome talks on: what the child gets as fd 3 and fd 4, and
/// the ends this process keeps.
#[cfg(unix)]
pub struct PipeFds {
    pub child_in: RawFd,
    pub child_out: RawFd,
    ours_write: OwnedFd,
    ours_read: OwnedFd,
}

#[cfg(unix)]
fn pipe() -> std::io::Result<(OwnedFd, OwnedFd)> {
    let mut fds = [0; 2];
    // SAFETY: pipe2 fills two fds we then own; O_CLOEXEC keeps them out of
    // every other child (terminals, agents).
    if unsafe { libc::pipe2(fds.as_mut_ptr(), libc::O_CLOEXEC) } != 0 {
        return Err(std::io::Error::last_os_error());
    }
    Ok(unsafe { (OwnedFd::from_raw_fd(fds[0]), OwnedFd::from_raw_fd(fds[1])) })
}

/// Windows: the same two pipes, as handles. The child's ends are inheritable
/// and become its CRT fds 3 and 4 (browser/winproc.rs); the ends this
/// process keeps are not inheritable.
#[cfg(windows)]
pub struct PipeFds {
    ours_write: std::os::windows::io::OwnedHandle,
    ours_read: std::os::windows::io::OwnedHandle,
}

#[cfg(windows)]
impl PipeFds {
    pub fn new() -> std::io::Result<(PipeFds, std::os::windows::io::OwnedHandle, std::os::windows::io::OwnedHandle)> {
        use std::os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle};
        use windows_sys::Win32::Foundation::{SetHandleInformation, HANDLE_FLAG_INHERIT};
        use windows_sys::Win32::Security::SECURITY_ATTRIBUTES;
        use windows_sys::Win32::System::Pipes::CreatePipe;
        let pipe = || -> std::io::Result<(OwnedHandle, OwnedHandle)> {
            let sa = SECURITY_ATTRIBUTES {
                nLength: std::mem::size_of::<SECURITY_ATTRIBUTES>() as u32,
                lpSecurityDescriptor: std::ptr::null_mut(),
                bInheritHandle: 1,
            };
            let (mut r, mut w) = (std::ptr::null_mut(), std::ptr::null_mut());
            // SAFETY: CreatePipe fills two handles we then own
            if unsafe { CreatePipe(&mut r, &mut w, &sa, 0) } == 0 {
                return Err(std::io::Error::last_os_error());
            }
            Ok(unsafe { (OwnedHandle::from_raw_handle(r), OwnedHandle::from_raw_handle(w)) })
        };
        let (to_chrome_r, to_chrome_w) = pipe()?;
        let (from_chrome_r, from_chrome_w) = pipe()?;
        for ours in [&to_chrome_w, &from_chrome_r] {
            // SAFETY: a live handle we own
            if unsafe { SetHandleInformation(ours.as_raw_handle(), HANDLE_FLAG_INHERIT, 0) } == 0 {
                return Err(std::io::Error::last_os_error());
            }
        }
        let fds = PipeFds {
            ours_write: to_chrome_w,
            ours_read: from_chrome_r,
        };
        Ok((fds, to_chrome_r, from_chrome_w))
    }
}

#[cfg(unix)]
impl PipeFds {
    pub fn new() -> std::io::Result<(PipeFds, OwnedFd, OwnedFd)> {
        use std::os::fd::AsRawFd;
        let (to_chrome_r, to_chrome_w) = pipe()?;
        let (from_chrome_r, from_chrome_w) = pipe()?;
        let fds = PipeFds {
            child_in: to_chrome_r.as_raw_fd(),
            child_out: from_chrome_w.as_raw_fd(),
            ours_write: to_chrome_w,
            ours_read: from_chrome_r,
        };
        // The child's ends are returned too, so the caller closes them after spawning
        Ok((fds, to_chrome_r, from_chrome_w))
    }

    /// In the child, between fork and exec: the pipe ends become fd 3 and 4
    /// (dup2 clears close-on-exec on the copies).
    ///
    /// # Safety
    /// Only async-signal-safe calls; to be used from `pre_exec`.
    pub unsafe fn install(child_in: RawFd, child_out: RawFd) -> std::io::Result<()> {
        // Move them out of the way first, so dup2 onto 3/4 can't clobber the other
        let a = libc::fcntl(child_in, libc::F_DUPFD, 10);
        let b = libc::fcntl(child_out, libc::F_DUPFD, 10);
        if a < 0 || b < 0 || libc::dup2(a, 3) < 0 || libc::dup2(b, 4) < 0 {
            return Err(std::io::Error::last_os_error());
        }
        libc::close(a);
        libc::close(b);
        Ok(())
    }
}

impl Cdp {
    /// Talks to the browser over the pipe whose child ends were given to it.
    pub fn over_pipe(fds: PipeFds) -> (Arc<Cdp>, mpsc::UnboundedReceiver<CdpEvent>) {
        let PipeFds { ours_write, ours_read, .. } = fds;
        let (out_tx, mut out_rx) = mpsc::unbounded_channel::<String>();
        std::thread::Builder::new()
            .name("cdp-write".into())
            .spawn(move || {
                let mut w = std::fs::File::from(ours_write);
                while let Some(text) = out_rx.blocking_recv() {
                    let mut msg = text.into_bytes();
                    msg.push(0);
                    if w.write_all(&msg).is_err() {
                        break;
                    }
                }
            })
            .expect("cdp writer thread");

        let pending: Pending = Arc::new(Mutex::new(HashMap::new()));
        let routes: Routes = Arc::new(Mutex::new(HashMap::new()));
        let (ev_tx, ev_rx) = mpsc::unbounded_channel::<CdpEvent>();
        routes.lock().unwrap().insert(String::new(), ev_tx);
        let (pending_reader, routes_reader) = (Arc::clone(&pending), Arc::clone(&routes));
        std::thread::Builder::new()
            .name("cdp-read".into())
            .spawn(move || {
                let mut r = std::io::BufReader::new(std::fs::File::from(ours_read));
                let mut buf = Vec::new();
                let mut chunk = [0u8; 64 * 1024];
                loop {
                    let n = match r.read(&mut chunk) {
                        Ok(0) | Err(_) => break,
                        Ok(n) => n,
                    };
                    buf.extend_from_slice(&chunk[..n]);
                    while let Some(end) = buf.iter().position(|&b| b == 0) {
                        let msg: Vec<u8> = buf.drain(..=end).collect();
                        let Ok(v) = serde_json::from_slice::<Value>(&msg[..msg.len() - 1]) else { continue };
                        route(&v, &pending_reader, &routes_reader);
                    }
                }
                // Connection gone: every waiting call fails now instead of timing out
                for (_, tx) in pending_reader.lock().unwrap().drain() {
                    let _ = tx.send(Err("the browser connection closed".into()));
                }
                routes_reader.lock().unwrap().clear();
            })
            .expect("cdp reader thread");

        let link = Arc::new(Link { out: out_tx, pending, routes, next_id: AtomicU64::new(1) });
        (Arc::new(Cdp { link, session: None }), ev_rx)
    }

    /// Attaches to the page `target_id`: a handle for it on the same pipe, and its events.
    pub async fn attach(&self, target_id: &str) -> Result<(Arc<Cdp>, mpsc::UnboundedReceiver<CdpEvent>), String> {
        let r = self.call("Target.attachToTarget", json!({ "targetId": target_id, "flatten": true })).await?;
        let session = r["sessionId"].as_str().ok_or("no session id")?.to_string();
        let (tx, rx) = mpsc::unbounded_channel();
        self.link.routes.lock().unwrap().insert(session.clone(), tx);
        Ok((Arc::new(Cdp { link: Arc::clone(&self.link), session: Some(session) }), rx))
    }

    fn send(&self, id: u64, method: &str, params: Value) -> Result<(), String> {
        let mut msg = json!({ "id": id, "method": method, "params": params });
        if let Some(s) = &self.session {
            msg["sessionId"] = json!(s);
        }
        self.link.out.send(msg.to_string()).map_err(|_| "the browser connection closed".to_string())
    }

    /// Sends a command and waits for its result.
    pub async fn call(&self, method: &str, params: Value) -> Result<Value, String> {
        let id = self.link.next_id.fetch_add(1, Ordering::Relaxed);
        let (tx, rx) = oneshot::channel();
        self.link.pending.lock().unwrap().insert(id, tx);
        if let Err(e) = self.send(id, method, params) {
            self.link.pending.lock().unwrap().remove(&id);
            return Err(e);
        }
        match tokio::time::timeout(CALL_TIMEOUT, rx).await {
            Ok(Ok(res)) => res.map_err(|e| format!("{}: {}", method, e)),
            Ok(Err(_)) => Err("the browser connection closed".into()),
            Err(_) => {
                self.link.pending.lock().unwrap().remove(&id);
                Err(format!("{}: the browser did not answer in {}s", method, CALL_TIMEOUT.as_secs()))
            }
        }
    }

    /// Fire-and-forget command (screencast acks, input during drags).
    pub fn notify(&self, method: &str, params: Value) {
        let id = self.link.next_id.fetch_add(1, Ordering::Relaxed);
        let _ = self.send(id, method, params);
    }
}

impl Drop for Cdp {
    fn drop(&mut self) {
        // A page handle gone: its events have nowhere to go
        if let Some(s) = &self.session {
            self.link.routes.lock().unwrap().remove(s);
        }
    }
}

fn route(v: &Value, pending: &Pending, routes: &Routes) {
    if let Some(id) = v.get("id").and_then(Value::as_u64) {
        let tx = pending.lock().unwrap().remove(&id);
        if let Some(tx) = tx {
            let res = match v.get("error") {
                Some(err) => Err(err.get("message").and_then(Value::as_str).unwrap_or("CDP error").to_string()),
                None => Ok(v.get("result").cloned().unwrap_or(Value::Null)),
            };
            let _ = tx.send(res);
        }
    } else if let Some(method) = v.get("method").and_then(Value::as_str) {
        let session = v.get("sessionId").and_then(Value::as_str).unwrap_or("");
        let params = v.get("params").cloned().unwrap_or(Value::Null);
        // A page that closed or crashed reaches its own channel too
        let detached = (method == "Target.detachedFromTarget").then(|| params["sessionId"].as_str().map(String::from)).flatten();
        let mut routes = routes.lock().unwrap();
        if let Some(tx) = routes.get(session) {
            let _ = tx.send((method.to_string(), params));
        }
        if let Some(s) = detached {
            routes.remove(&s);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The real browser over the pipe: it answers, a page session works, and
    /// no DevTools port is listening (D48). Skipped without a Chrome.
    #[tokio::test]
    async fn chrome_over_a_private_pipe() {
        let Some(bin) = super::super::find_browser_for_tests() else { return };
        let profile = std::env::temp_dir().join(format!("narrater-cdp-test-{}", std::process::id()));
        let (mut child, cdp) = super::super::spawn_chrome_for_tests(&bin, &profile).await.expect("chrome starts");
        let t = cdp.call("Target.createTarget", json!({ "url": "data:text/html,<input type=password value=hunter2>" })).await.unwrap();
        let (page, _ev) = cdp.attach(t["targetId"].as_str().unwrap()).await.unwrap();
        let r = page.call("Runtime.evaluate", json!({ "expression": "1+1", "returnByValue": true })).await.unwrap();
        assert_eq!(r["result"]["value"], 2);
        // Nothing of the browser listens on TCP: no DevToolsActivePort in the profile
        assert!(!profile.join("DevToolsActivePort").exists());
        // …and none of its processes holds a listening TCP socket
        assert!(listening_sockets_of_tree(child.id().unwrap()).is_empty());
        let _ = child.kill().await;
        let _ = std::fs::remove_dir_all(&profile);
    }

    /// Ports in LISTEN state held by `root` or its descendants (Windows).
    #[cfg(windows)]
    fn listening_sockets_of_tree(root: u32) -> Vec<String> {
        let table = crate::platform::process_table();
        assert!(table.values().any(|(ppid, _)| *ppid == root as i32), "chrome should have child processes");
        crate::platform::listening_ports()
            .into_iter()
            .filter(|(_, pid)| crate::platform::descends_from(*pid, root as i32))
            .map(|(port, _)| port.to_string())
            .collect()
    }

    /// Inodes of TCP sockets in LISTEN state held by `root` or its descendants.
    #[cfg(unix)]
    fn listening_sockets_of_tree(root: u32) -> Vec<String> {
        let mut pids = vec![root];
        let mut i = 0;
        while i < pids.len() {
            let parent = pids[i];
            for e in std::fs::read_dir("/proc").unwrap().flatten() {
                let Ok(pid) = e.file_name().to_string_lossy().parse::<u32>() else { continue };
                let stat = std::fs::read_to_string(format!("/proc/{}/stat", pid)).unwrap_or_default();
                let ppid = stat.rsplit(')').next().and_then(|r| r.split_whitespace().nth(1)).and_then(|p| p.parse::<u32>().ok());
                if ppid == Some(parent) && !pids.contains(&pid) {
                    pids.push(pid);
                }
            }
            i += 1;
        }
        let mut listen = Vec::new();
        for f in ["/proc/net/tcp", "/proc/net/tcp6"] {
            for line in std::fs::read_to_string(f).unwrap_or_default().lines().skip(1) {
                let cols: Vec<&str> = line.split_whitespace().collect();
                if cols.get(3) == Some(&"0A") {
                    listen.push(cols[9].to_string());
                }
            }
        }
        let mut held = Vec::new();
        for pid in &pids {
            for fd in std::fs::read_dir(format!("/proc/{}/fd", pid)).into_iter().flatten().flatten() {
                let link = std::fs::read_link(fd.path()).map(|l| l.to_string_lossy().into_owned()).unwrap_or_default();
                if let Some(inode) = link.strip_prefix("socket:[").and_then(|r| r.strip_suffix(']')) {
                    if listen.iter().any(|l| l == inode) {
                        held.push(inode.to_string());
                    }
                }
            }
        }
        assert!(pids.len() > 1, "chrome should have child processes");
        held
    }
}
