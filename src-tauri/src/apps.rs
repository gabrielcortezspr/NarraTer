//! Desktop programs as pages on the desk (D46): `narrater app open "gimp"`
//! (or *An app* on the shelf) starts the program on a screen of its own, out
//! of sight, and serves that screen as a web page; the canvas opens a portal
//! on it, so the narrator sees and uses the program on the desk and the
//! character wired to it drives it like any portal (screenshot, click at
//! coordinates, keys).
//!
//! Two ways, the first one installed wins:
//! - **xpra** 4 or later with its HTML5 client (`xpra start --html=on`): one
//!   program per session, good picture, clipboard;
//! - **Xvfb + x11vnc + websockify + noVNC**: a virtual X screen, served over
//!   VNC and shown by noVNC in the page. The packages every distribution has.
//!   With matchbox-window-manager installed, the program fills the screen.
//!
//! The program runs while its page is on the desk: closing the page stops
//! it, and when the program exits the screen and the servers stop too. They
//! all die with the app (PR_SET_PDEATHSIG): no Xvfb left behind.

use std::collections::HashMap;
use std::net::{TcpListener, TcpStream};
#[cfg(unix)]
use std::os::unix::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};

use serde::Serialize;

/// Size of the program's screen: the portal's default viewport.
const SCREEN: (u32, u32) = (1280, 800);
const NOVNC_DIRS: [&str; 3] = ["/usr/share/novnc", "/usr/share/webapps/novnc", "/usr/local/share/novnc"];

#[derive(Serialize, Clone, Debug)]
pub struct AppOpened {
    /// The page that shows the program
    pub url: String,
    /// The program's name (first word of the command, without its path)
    pub program: String,
    /// "xpra" or "vnc"
    pub via: String,
}

struct Running {
    procs: Vec<Child>,
}

impl Running {
    fn stop(&mut self) {
        // The program first, then what serves its screen
        for c in self.procs.iter_mut() {
            let _ = c.kill();
        }
        for c in self.procs.iter_mut() {
            let _ = c.wait();
        }
    }
}

/// Running programs by the URL of their page.
fn running() -> &'static Mutex<HashMap<String, Arc<Mutex<Running>>>> {
    static R: OnceLock<Mutex<HashMap<String, Arc<Mutex<Running>>>>> = OnceLock::new();
    R.get_or_init(Default::default)
}

fn which(bin: &str) -> Option<PathBuf> {
    std::env::var_os("PATH")?
        .to_str()?
        .split(':')
        .map(|d| Path::new(d).join(bin))
        .find(|p| p.is_file())
}

/// xpra 4+ with the HTML5 client (xpra 3, still in some distributions, has
/// no working server on current Python).
fn xpra() -> Option<PathBuf> {
    let bin = which("xpra")?;
    let out = crate::platform::command(&bin).arg("--version").stderr(Stdio::null()).output().ok()?;
    let v = String::from_utf8_lossy(&out.stdout);
    let major: u32 = v.split_whitespace().find_map(|w| w.strip_prefix('v'))?.split('.').next()?.parse().ok()?;
    let html = ["/usr/share/xpra/www", "/usr/local/share/xpra/www"].iter().any(|d| Path::new(d).join("index.html").is_file());
    (major >= 4 && html).then_some(bin)
}

fn novnc_dir() -> Option<&'static str> {
    NOVNC_DIRS.iter().copied().find(|d| Path::new(d).join("vnc.html").is_file())
}

/// What is missing to open programs, in the narrator's words (None: ready).
pub fn missing() -> Option<String> {
    // Both ways serve an X display: there is none for Windows programs
    if cfg!(windows) {
        return Some("opening desktop programs on the desk needs Linux (xpra or Xvfb); on Windows, use a Browser page instead".into());
    }
    if xpra().is_some() {
        return None;
    }
    let lack: Vec<&str> = [("Xvfb", "xvfb"), ("x11vnc", "x11vnc"), ("websockify", "websockify")]
        .iter()
        .filter(|(bin, _)| which(bin).is_none())
        .map(|(_, pkg)| *pkg)
        .chain(novnc_dir().is_none().then_some("novnc"))
        .collect();
    if lack.is_empty() {
        None
    } else {
        Some(format!(
            "to open programs on the desk, install xpra (4 or later, with xpra-html5) or these packages: {} \
             (Debian/Ubuntu: sudo apt install {})",
            lack.join(", "),
            lack.join(" ")
        ))
    }
}

fn free_port() -> Result<u16, String> {
    let l = TcpListener::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
    Ok(l.local_addr().map_err(|e| e.to_string())?.port())
}

/// A display number nobody uses (no lock file, no socket).
fn free_display() -> Result<u32, String> {
    (90..190)
        .find(|n| !Path::new(&format!("/tmp/.X{}-lock", n)).exists() && !Path::new(&format!("/tmp/.X11-unix/X{}", n)).exists())
        .ok_or_else(|| "no free X display between :90 and :189".into())
}

fn wait_until(what: &str, limit: Duration, mut ready: impl FnMut() -> bool) -> Result<(), String> {
    let start = Instant::now();
    while start.elapsed() < limit {
        if ready() {
            return Ok(());
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    Err(format!("{} didn't start in {} s", what, limit.as_secs()))
}

fn listening(port: u16) -> bool {
    TcpStream::connect_timeout(&([127, 0, 0, 1], port).into(), Duration::from_millis(200)).is_ok()
}

/// A helper process: quiet, without the parent session's markers, and dying
/// with the app.
fn helper(bin: impl AsRef<std::ffi::OsStr>) -> Command {
    let mut c = crate::platform::command(bin);
    c.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
    for (k, _) in std::env::vars() {
        if crate::pty::is_inherited_session_var(&k) {
            c.env_remove(k);
        }
    }
    #[cfg(target_os = "linux")]
    unsafe {
        c.pre_exec(|| {
            libc::prctl(libc::PR_SET_PDEATHSIG, libc::SIGTERM);
            Ok(())
        });
    }
    c
}

fn program_of(command: &str) -> String {
    let first = command.split_whitespace().find(|w| !w.contains('=')).unwrap_or(command);
    first.rsplit('/').next().unwrap_or(first).to_string()
}

fn open_with_xpra(bin: &Path, command: &str, cwd: &Path) -> Result<(String, Vec<Child>), String> {
    let display = free_display()?;
    let port = free_port()?;
    let child = helper(bin)
        .current_dir(cwd)
        .args([
            "start".to_string(),
            format!(":{}", display),
            format!("--bind-tcp=127.0.0.1:{}", port),
            "--html=on".into(),
            format!("--start-child=sh -c '{}'", command.replace('\'', r"'\''")),
            "--exit-with-children=yes".into(),
            "--daemon=no".into(),
            "--mdns=no".into(),
            "--pulseaudio=no".into(),
            "--notifications=no".into(),
            "--webcam=no".into(),
            "--speaker=off".into(),
            "--microphone=off".into(),
            format!("--resize-display={}x{}", SCREEN.0, SCREEN.1),
        ])
        .spawn()
        .map_err(|e| format!("xpra: {}", e))?;
    let mut procs = vec![child];
    if let Err(e) = wait_until("xpra", Duration::from_secs(15), || listening(port)) {
        Running { procs: std::mem::take(&mut procs) }.stop();
        return Err(e);
    }
    Ok((format!("http://127.0.0.1:{}/", port), procs))
}

fn open_with_vnc(command: &str, cwd: &Path) -> Result<(String, Vec<Child>), String> {
    let web = novnc_dir().ok_or("noVNC isn't installed")?;
    let display = free_display()?;
    let mut procs: Vec<Child> = Vec::new();
    let fail = |procs: &mut Vec<Child>, e: String| {
        Running { procs: std::mem::take(procs) }.stop();
        Err(e)
    };
    // The program's own screen, out of sight
    procs.push(
        helper("Xvfb")
            .args([format!(":{}", display), "-screen".into(), "0".into(), format!("{}x{}x24", SCREEN.0, SCREEN.1), "-nolisten".into(), "tcp".into()])
            .spawn()
            .map_err(|e| format!("Xvfb: {}", e))?,
    );
    let socket = format!("/tmp/.X11-unix/X{}", display);
    if let Err(e) = wait_until("the virtual screen (Xvfb)", Duration::from_secs(5), || Path::new(&socket).exists()) {
        return fail(&mut procs, e);
    }
    // A window manager that fills the screen with the program's window, when
    // there is one (without it the window sits small in a corner)
    if let Some(wm) = which("matchbox-window-manager") {
        if let Ok(c) = helper(wm).args(["-use_titlebar", "no", "-use_cursor", "yes"]).env("DISPLAY", format!(":{}", display)).spawn() {
            procs.push(c);
        }
    }
    // The program
    match helper("sh").args(["-c", command]).current_dir(cwd).env("DISPLAY", format!(":{}", display)).spawn() {
        Ok(c) => procs.insert(0, c),
        Err(e) => return fail(&mut procs, format!("{}: {}", program_of(command), e)),
    }
    // The screen served over VNC (only to this machine), then to the web
    let vnc = free_port()?;
    match helper("x11vnc")
        .args(["-display", &format!(":{}", display), "-rfbport", &vnc.to_string(), "-localhost", "-nopw", "-forever", "-shared", "-quiet"])
        .spawn()
    {
        Ok(c) => procs.push(c),
        Err(e) => return fail(&mut procs, format!("x11vnc: {}", e)),
    }
    if let Err(e) = wait_until("x11vnc", Duration::from_secs(8), || listening(vnc)) {
        return fail(&mut procs, e);
    }
    let port = free_port()?;
    match helper("websockify").args(["--web", web, &format!("127.0.0.1:{}", port), &format!("127.0.0.1:{}", vnc)]).spawn() {
        Ok(c) => procs.push(c),
        Err(e) => return fail(&mut procs, format!("websockify: {}", e)),
    }
    if let Err(e) = wait_until("websockify", Duration::from_secs(8), || listening(port)) {
        return fail(&mut procs, e);
    }
    Ok((
        format!("http://127.0.0.1:{}/vnc.html?autoconnect=true&resize=scale&reconnect=true&show_dot=true", port),
        procs,
    ))
}

/// Starts `command` on a screen of its own and returns the page that shows it.
pub fn open(command: &str, cwd: Option<&str>) -> Result<AppOpened, String> {
    let command = command.trim();
    if command.is_empty() {
        return Err("which program? e.g. narrater app open \"gimp\"".into());
    }
    let cwd = cwd
        .map(|c| crate::fsops::expand_tilde(c))
        .filter(|p| p.is_dir())
        .or_else(dirs::home_dir)
        .unwrap_or_else(|| PathBuf::from("/"));
    let (url, procs, via) = if let Some(why) = missing().filter(|_| cfg!(windows)) {
        return Err(why);
    } else if let Some(bin) = xpra() {
        let (u, p) = open_with_xpra(&bin, command, &cwd)?;
        (u, p, "xpra")
    } else if let Some(why) = missing() {
        return Err(why);
    } else {
        let (u, p) = open_with_vnc(command, &cwd)?;
        (u, p, "vnc")
    };
    let run = Arc::new(Mutex::new(Running { procs }));
    running().lock().unwrap().insert(url.clone(), Arc::clone(&run));
    // When the program exits, its screen and servers stop with it
    let watch_url = url.clone();
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_millis(1000));
        let mut r = run.lock().unwrap();
        let gone = match r.procs.first_mut() {
            Some(c) => !matches!(c.try_wait(), Ok(None)),
            None => true,
        };
        if gone {
            r.stop();
            drop(r);
            running().lock().unwrap().remove(&watch_url);
            return;
        }
    });
    Ok(AppOpened { url, program: program_of(command), via: via.into() })
}

/// Is `url` a page that shows a running program? (same origin as one)
pub fn is_app_page(url: &str) -> bool {
    let origin = |u: &str| u.splitn(4, '/').take(3).collect::<Vec<_>>().join("/");
    let o = origin(url);
    running().lock().unwrap().keys().any(|k| origin(k) == o)
}

/// Stops the program shown at `url` (its page left the desk).
pub fn close(url: &str) -> bool {
    let Some(run) = running().lock().unwrap().remove(url) else { return false };
    run.lock().unwrap().stop();
    true
}

#[tauri::command]
pub async fn app_open(command: String, cwd: Option<String>) -> Result<AppOpened, String> {
    tauri::async_runtime::spawn_blocking(move || open(&command, cwd.as_deref())).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn app_close(url: String) -> bool {
    close(&url)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_the_program() {
        assert_eq!(program_of("gimp"), "gimp");
        assert_eq!(program_of("/usr/bin/libreoffice --calc x.ods"), "libreoffice");
        assert_eq!(program_of("GDK_SCALE=2 xclock -digital"), "xclock");
    }

    /// The whole path on a machine that has it: a real program on its own
    /// screen, served as a page that answers, stopped by `close`.
    #[test]
    #[ignore = "needs xclock and Xvfb + x11vnc + websockify + noVNC (or xpra 4+)"]
    fn opens_a_real_program_and_closes_it() {
        let app = open("xclock", None).expect("opened");
        let port: u16 = app.url.split(':').nth(2).unwrap().split('/').next().unwrap().parse().unwrap();
        assert!(crate::ports::answers_http(port), "the page answers");
        assert!(close(&app.url));
        std::thread::sleep(Duration::from_millis(500));
        assert!(!listening(port), "its servers stopped");
    }
}
