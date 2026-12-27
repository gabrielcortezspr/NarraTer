//! What differs between Linux and Windows, in one place: the process tree,
//! file modes, finding and starting programs, where the CLI lives. Linux reads
//! /proc and uses POSIX calls; Windows asks the Win32 API (Tool Help for the
//! process tree, IP Helper for sockets).

use std::collections::HashMap;
use std::ffi::OsString;
use std::path::{Path, PathBuf};

/// The CLI's file name in ~/.local/bin.
#[cfg(unix)]
pub const CLI_NAME: &str = "narrater";
#[cfg(windows)]
pub const CLI_NAME: &str = "narrater.exe";

/// The `narrater-cli` binary shipped next to the app.
#[cfg(unix)]
pub const CLI_SOURCE: &str = "narrater-cli";
#[cfg(windows)]
pub const CLI_SOURCE: &str = "narrater-cli.exe";

/// ~/.local/bin, where the CLI is installed and which goes first on the
/// terminals' PATH.
pub fn local_bin() -> Option<PathBuf> {
    dirs::home_dir().map(|h| h.join(".local").join("bin"))
}

/// The app's local (non-roaming) data: browser profile, branch checkouts,
/// drops. ~/.local/share/narrater on Linux. On Windows not
/// %LOCALAPPDATA%\narrater: paths ignore case there, and that is the folder
/// the installer puts the app in — an uninstall would take the data along.
/// `app.narrater` is the app identifier, where Tauri keeps app data.
pub fn local_data() -> PathBuf {
    let base = dirs::data_local_dir().unwrap_or_else(std::env::temp_dir);
    if cfg!(windows) { base.join("app.narrater") } else { base.join("narrater") }
}

/// $PATH with `dir` in front, joined with the platform's separator.
pub fn path_with(dir: &Path) -> OsString {
    let mut dirs = vec![dir.to_path_buf()];
    if let Some(path) = std::env::var_os("PATH") {
        dirs.extend(std::env::split_paths(&path));
    }
    std::env::join_paths(dirs).unwrap_or_else(|_| dir.as_os_str().to_owned())
}

/// Sets a Unix file mode; Windows keeps the default ACL (the user's profile
/// is already private to the user).
pub fn set_mode(path: &Path, mode: u32) {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(path, std::fs::Permissions::from_mode(mode));
    }
    #[cfg(windows)]
    let _ = (path, mode);
}

/// Can `p` be run as a program?
pub fn is_runnable(p: &Path) -> bool {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        p.is_file() && p.metadata().map(|m| m.permissions().mode() & 0o111 != 0).unwrap_or(false)
    }
    #[cfg(windows)]
    {
        p.is_file()
    }
}

/// Extensions a bare program name may have on Windows (%PATHEXT%).
#[cfg(windows)]
fn path_exts() -> Vec<String> {
    std::env::var("PATHEXT")
        .unwrap_or_else(|_| ".COM;.EXE;.BAT;.CMD".into())
        .split(';')
        .filter(|e| !e.is_empty())
        .map(|e| e.to_ascii_lowercase())
        .collect()
}

/// `name` as a runnable file in `dir` (on Windows, trying %PATHEXT%).
pub fn runnable_in(dir: &Path, name: &str) -> Option<PathBuf> {
    let p = dir.join(name);
    #[cfg(windows)]
    {
        if Path::new(name).extension().is_none() {
            return path_exts().iter().map(|e| dir.join(format!("{}{}", name, e))).find(|c| c.is_file());
        }
    }
    is_runnable(&p).then_some(p)
}

/// A program name looked up on $PATH.
pub fn find_on_path(name: &str) -> Option<PathBuf> {
    let path = std::env::var_os("PATH")?;
    std::env::split_paths(&path).find_map(|d| runnable_in(&d, name))
}

/// Windows: an agent CLI not on the app's PATH (a PATH changed after login,
/// or a package manager's link gone), looked up where installers put them:
/// ~/.local/bin (Claude Code's native installer), WinGet's links and
/// packages, npm's global bin, Scoop's shims.
#[cfg(windows)]
pub fn find_installed(name: &str) -> Option<PathBuf> {
    let home = dirs::home_dir()?;
    let local = dirs::data_local_dir()?;
    let mut dirs: Vec<PathBuf> = vec![
        home.join(".local").join("bin"),
        local.join("Microsoft").join("WinGet").join("Links"),
        home.join("scoop").join("shims"),
    ];
    if let Some(roaming) = dirs::data_dir() {
        dirs.push(roaming.join("npm"));
    }
    if let Some(found) = dirs.iter().find_map(|d| runnable_in(d, name)) {
        return Some(found);
    }
    // WinGet portable packages: Packages\<Publisher.Name>_<source>\<name>.exe
    let packages = local.join("Microsoft").join("WinGet").join("Packages");
    std::fs::read_dir(packages).ok()?.flatten().find_map(|e| runnable_in(&e.path(), name))
}

#[cfg(unix)]
pub fn find_installed(_name: &str) -> Option<PathBuf> {
    None
}

/// The shell a new "Shell" terminal runs: $SHELL on Linux (bash when unset);
/// on Windows $NARRATER_SHELL, else PowerShell 7, else Windows PowerShell.
pub fn default_shell() -> String {
    #[cfg(unix)]
    {
        std::env::var("SHELL").ok().filter(|s| !s.is_empty()).unwrap_or_else(|| "/bin/bash".into())
    }
    #[cfg(windows)]
    {
        if let Some(s) = std::env::var("NARRATER_SHELL").ok().filter(|s| !s.is_empty()) {
            return s;
        }
        find_on_path("pwsh")
            .or_else(|| find_on_path("powershell"))
            .map(|p| p.display().to_string())
            .unwrap_or_else(|| "cmd.exe".into())
    }
}

/// Git for Windows' bash (not WSL's System32\bash.exe), which runs the
/// `sh -c` commands of checks and routines the way they were written.
#[cfg(windows)]
pub fn git_bash() -> Option<PathBuf> {
    static FOUND: std::sync::OnceLock<Option<PathBuf>> = std::sync::OnceLock::new();
    FOUND
        .get_or_init(|| {
            let mut candidates: Vec<PathBuf> = Vec::new();
            for var in ["ProgramFiles", "ProgramW6432", "ProgramFiles(x86)", "LOCALAPPDATA"] {
                if let Some(base) = std::env::var_os(var) {
                    let base = PathBuf::from(base);
                    candidates.push(base.join("Git").join("bin").join("bash.exe"));
                    candidates.push(base.join("Programs").join("Git").join("bin").join("bash.exe"));
                }
            }
            // Next to git.exe on PATH (…\Git\cmd\git.exe → …\Git\bin\bash.exe)
            if let Some(git) = find_on_path("git") {
                if let Some(root) = git.parent().and_then(Path::parent) {
                    candidates.push(root.join("bin").join("bash.exe"));
                }
            }
            candidates.into_iter().find(|p| p.is_file())
        })
        .clone()
}

/// Git Bash's path on Windows; None elsewhere (sh is on PATH).
pub fn git_bash_path() -> Option<PathBuf> {
    #[cfg(windows)]
    return git_bash();
    #[cfg(not(windows))]
    None
}

/// A command line run by the shell: `sh -c CMD` on Linux; on Windows Git
/// Bash's `bash -c CMD` when installed, else `cmd /C CMD`.
pub fn shell_command(cmd: &str) -> std::process::Command {
    #[cfg(unix)]
    {
        let mut c = std::process::Command::new("sh");
        c.arg("-c").arg(cmd);
        c
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        match git_bash() {
            Some(bash) => {
                let mut c = std::process::Command::new(bash);
                c.arg("-c").arg(cmd);
                c.creation_flags(CREATE_NO_WINDOW);
                c
            }
            None => {
                let mut c = std::process::Command::new("cmd.exe");
                c.arg("/C").raw_arg(cmd);
                c.creation_flags(CREATE_NO_WINDOW);
                c
            }
        }
    }
}

/// The async form of [`shell_command`].
pub fn shell_command_async(cmd: &str) -> tokio::process::Command {
    tokio::process::Command::from(shell_command(cmd))
}

/// No console window flashes when the app starts a helper program.
#[cfg(windows)]
pub const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// Hides the console window of a helper program on Windows.
pub fn hide_window(cmd: &mut std::process::Command) -> &mut std::process::Command {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd
}

/// A helper program (git, ssh, docker…) the app runs in the background. Always
/// this and never `Command::new`: the app has no console, so on Windows each
/// console program it starts would open a window of its own.
pub fn command(program: impl AsRef<std::ffi::OsStr>) -> std::process::Command {
    let mut c = std::process::Command::new(program);
    hide_window(&mut c);
    c
}

/// The async form of [`command`].
pub fn command_async(program: impl AsRef<std::ffi::OsStr>) -> tokio::process::Command {
    tokio::process::Command::from(command(program))
}

/// Opens a file, folder or URL with the desktop's default program.
pub fn open_with_default(target: &str) -> Result<(), String> {
    #[cfg(unix)]
    {
        std::process::Command::new("xdg-open")
            .arg(target)
            .spawn()
            .map(|_| ())
            .map_err(|e| format!("xdg-open failed: {}", e))
    }
    #[cfg(windows)]
    {
        // explorer.exe opens files, folders and URLs with their default program
        std::process::Command::new("explorer.exe")
            .arg(target)
            .spawn()
            .map(|_| ())
            .map_err(|e| format!("explorer failed: {}", e))
    }
}

/// pid → (parent pid, program name) for every process.
#[cfg(target_os = "linux")]
pub fn process_table() -> HashMap<i32, (i32, String)> {
    let mut out = HashMap::new();
    let Ok(dir) = std::fs::read_dir("/proc") else { return out };
    for e in dir.flatten() {
        let Some(pid) = e.file_name().to_str().and_then(|s| s.parse::<i32>().ok()) else { continue };
        let Ok(stat) = std::fs::read_to_string(format!("/proc/{}/stat", pid)) else { continue };
        let (Some(open), Some(close)) = (stat.find('('), stat.rfind(')')) else { continue };
        let comm = stat[open + 1..close].to_string();
        let rest: Vec<&str> = stat[close + 1..].split_whitespace().collect();
        if let Some(ppid) = rest.get(1).and_then(|p| p.parse::<i32>().ok()) {
            out.insert(pid, (ppid, comm));
        }
    }
    out
}

#[cfg(windows)]
pub fn process_table() -> HashMap<i32, (i32, String)> {
    use windows_sys::Win32::Foundation::{CloseHandle, INVALID_HANDLE_VALUE};
    use windows_sys::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS,
    };
    let mut out = HashMap::new();
    // SAFETY: the snapshot handle is checked and closed; the entry is sized as the API asks
    unsafe {
        let snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
        if snap == INVALID_HANDLE_VALUE {
            return out;
        }
        let mut entry: PROCESSENTRY32W = std::mem::zeroed();
        entry.dwSize = std::mem::size_of::<PROCESSENTRY32W>() as u32;
        let mut ok = Process32FirstW(snap, &mut entry);
        while ok != 0 {
            let len = entry.szExeFile.iter().position(|&c| c == 0).unwrap_or(entry.szExeFile.len());
            let name = String::from_utf16_lossy(&entry.szExeFile[..len]);
            out.insert(entry.th32ProcessID as i32, (entry.th32ParentProcessID as i32, name));
            ok = Process32NextW(snap, &mut entry);
        }
        CloseHandle(snap);
    }
    out
}

/// The parent of `pid`, if it's running.
pub fn parent_of(pid: i32) -> Option<i32> {
    #[cfg(target_os = "linux")]
    {
        let stat = std::fs::read_to_string(format!("/proc/{}/stat", pid)).ok()?;
        // The command name may hold spaces or ')': the fields after the last ')'
        stat.rsplit(')').next().and_then(|r| r.split_whitespace().nth(1)).and_then(|p| p.parse().ok())
    }
    #[cfg(windows)]
    {
        process_table().get(&pid).map(|(ppid, _)| *ppid)
    }
}

/// Is `pid` `root` or one of its descendants? Walks up from `pid`.
pub fn descends_from(pid: i32, root: i32) -> bool {
    #[cfg(windows)]
    let table = process_table();
    let mut pid = pid;
    for _ in 0..64 {
        if pid == root {
            return true;
        }
        if pid <= 1 {
            return false;
        }
        #[cfg(target_os = "linux")]
        let next = parent_of(pid);
        #[cfg(windows)]
        let next = table.get(&pid).map(|(ppid, _)| *ppid);
        match next {
            // Windows reuses pids and keeps a dead parent's id: a loop ends here
            Some(ppid) if ppid != pid => pid = ppid,
            _ => return false,
        }
    }
    false
}

/// Is a process with this pid running?
pub fn alive(pid: i32) -> bool {
    #[cfg(unix)]
    {
        // SAFETY: signal 0 only checks that the process exists
        unsafe { libc::kill(pid, 0) == 0 }
    }
    #[cfg(windows)]
    {
        use windows_sys::Win32::Foundation::{CloseHandle, STILL_ACTIVE};
        use windows_sys::Win32::System::Threading::{GetExitCodeProcess, OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION};
        // SAFETY: the handle is checked and closed
        unsafe {
            let h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid as u32);
            if h.is_null() {
                return false;
            }
            let mut code = 0u32;
            let ok = GetExitCodeProcess(h, &mut code);
            CloseHandle(h);
            ok != 0 && code == STILL_ACTIVE as u32
        }
    }
}

/// Blocks until process `pid` exits (at once when it's already gone).
#[cfg(windows)]
pub fn wait_for_exit(pid: u32) {
    use windows_sys::Win32::Foundation::CloseHandle;
    use windows_sys::Win32::System::Threading::{OpenProcess, WaitForSingleObject, INFINITE, PROCESS_SYNCHRONIZE};
    // SAFETY: the handle is checked and closed
    unsafe {
        let h = OpenProcess(PROCESS_SYNCHRONIZE, 0, pid);
        if h.is_null() {
            return;
        }
        WaitForSingleObject(h, INFINITE);
        CloseHandle(h);
    }
}

/// Is a job other than the shell running in `shell_pid`'s terminal?
///
/// Linux: the terminal's foreground process group (`tpgid`) differs from the
/// shell's own group while a job runs; read from /proc, so it also works for
/// a shell inside tmux. Windows has no process groups on a console: the shell
/// is busy while it has a child other than the console host.
/// None when the process is gone.
pub fn foreground_busy(shell_pid: i32) -> Option<bool> {
    #[cfg(target_os = "linux")]
    {
        let stat = std::fs::read_to_string(format!("/proc/{}/stat", shell_pid)).ok()?;
        // Fields after the parenthesised command name: state ppid pgrp session tty_nr tpgid
        let rest = &stat[stat.rfind(')')? + 1..];
        let f: Vec<&str> = rest.split_whitespace().collect();
        let pgrp: i32 = f.get(2)?.parse().ok()?;
        let tpgid: i32 = f.get(5)?.parse().ok()?;
        Some(tpgid > 0 && tpgid != pgrp)
    }
    #[cfg(windows)]
    {
        let table = process_table();
        table.get(&shell_pid)?;
        Some(table.iter().any(|(pid, (ppid, name))| {
            *ppid == shell_pid && *pid != shell_pid && !is_console_host(name)
        }))
    }
}

/// conhost / OpenConsole: the console host Windows attaches to a shell, not a job.
#[cfg(windows)]
fn is_console_host(name: &str) -> bool {
    let n = name.to_ascii_lowercase();
    n == "conhost.exe" || n == "openconsole.exe"
}

/// TCP ports in LISTEN state, with the pid that holds each (Windows; Linux
/// reads /proc/net/tcp in `ports`).
#[cfg(windows)]
pub fn listening_ports() -> Vec<(u16, i32)> {
    use windows_sys::Win32::NetworkManagement::IpHelper::{
        MIB_TCP6ROW_OWNER_PID, MIB_TCPROW_OWNER_PID, TCP_TABLE_OWNER_PID_LISTENER,
    };
    use windows_sys::Win32::Networking::WinSock::{AF_INET, AF_INET6};
    let mut out = Vec::new();
    for v6 in [false, true] {
        let family = if v6 { AF_INET6 } else { AF_INET } as u32;
        let Some(buf) = tcp_table(family, TCP_TABLE_OWNER_PID_LISTENER) else { continue };
        // SAFETY: the buffer holds a MIB_TCP(6)TABLE_OWNER_PID: a u32 count, then the rows
        unsafe {
            let n = *(buf.as_ptr() as *const u32) as usize;
            let rows = (buf.as_ptr() as *const u8).add(4);
            for i in 0..n {
                let (port, pid) = if v6 {
                    let r = &*(rows as *const MIB_TCP6ROW_OWNER_PID).add(i);
                    (r.dwLocalPort, r.dwOwningPid)
                } else {
                    let r = &*(rows as *const MIB_TCPROW_OWNER_PID).add(i);
                    (r.dwLocalPort, r.dwOwningPid)
                };
                out.push((u16::from_be(port as u16), pid as i32));
            }
        }
    }
    out
}

/// The pid of the local process on the other end of a loopback TCP
/// connection to us: the connection whose local port is the peer's port and
/// whose remote port is ours.
#[cfg(windows)]
pub fn tcp_peer_pid(peer: std::net::SocketAddr, ours: std::net::SocketAddr) -> Option<i32> {
    use windows_sys::Win32::NetworkManagement::IpHelper::{
        MIB_TCP6ROW_OWNER_PID, MIB_TCPROW_OWNER_PID, TCP_TABLE_OWNER_PID_CONNECTIONS,
    };
    use windows_sys::Win32::Networking::WinSock::{AF_INET, AF_INET6};
    let v6 = peer.is_ipv6();
    let family = if v6 { AF_INET6 } else { AF_INET } as u32;
    let buf = tcp_table(family, TCP_TABLE_OWNER_PID_CONNECTIONS)?;
    // SAFETY: as in listening_ports
    unsafe {
        let n = *(buf.as_ptr() as *const u32) as usize;
        let rows = (buf.as_ptr() as *const u8).add(4);
        for i in 0..n {
            let (local, remote, pid) = if v6 {
                let r = &*(rows as *const MIB_TCP6ROW_OWNER_PID).add(i);
                (r.dwLocalPort, r.dwRemotePort, r.dwOwningPid)
            } else {
                let r = &*(rows as *const MIB_TCPROW_OWNER_PID).add(i);
                (r.dwLocalPort, r.dwRemotePort, r.dwOwningPid)
            };
            if u16::from_be(local as u16) == peer.port() && u16::from_be(remote as u16) == ours.port() {
                return Some(pid as i32);
            }
        }
    }
    None
}

/// GetExtendedTcpTable into a buffer (8-byte aligned), growing it as asked.
#[cfg(windows)]
fn tcp_table(family: u32, class: windows_sys::Win32::NetworkManagement::IpHelper::TCP_TABLE_CLASS) -> Option<Vec<u64>> {
    use windows_sys::Win32::NetworkManagement::IpHelper::GetExtendedTcpTable;
    const ERROR_INSUFFICIENT_BUFFER: u32 = 122;
    let mut size: u32 = 16 * 1024;
    for _ in 0..4 {
        let mut buf = vec![0u64; (size as usize).div_ceil(8)];
        // SAFETY: buf is `size` bytes (rounded up), as the call is told
        let r = unsafe { GetExtendedTcpTable(buf.as_mut_ptr().cast(), &mut size, 0, family, class, 0) };
        match r {
            0 => return Some(buf),
            ERROR_INSUFFICIENT_BUFFER => continue,
            _ => return None,
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_child_descends_from_us_and_is_alive() {
        let me = std::process::id() as i32;
        let mut child = shell_command("sleep 3 || ping -n 4 127.0.0.1 >NUL").spawn().unwrap();
        let pid = child.id() as i32;
        assert!(alive(pid));
        assert!(descends_from(pid, me));
        assert!(descends_from(me, me));
        assert!(!descends_from(me, pid));
        assert_eq!(parent_of(pid), Some(me));
        let _ = child.kill();
        let _ = child.wait();
    }

    #[test]
    fn the_path_gets_the_bin_dir_first() {
        let dir = std::env::temp_dir().join("narrater-bin-test");
        let joined = path_with(&dir);
        assert_eq!(std::env::split_paths(&joined).next().unwrap(), dir);
    }

    /// A `Command::new` in the app's code is a console window flashing on Windows.
    #[test]
    fn helpers_start_without_a_console_window() {
        fn walk(dir: &Path, out: &mut Vec<PathBuf>) {
            for e in std::fs::read_dir(dir).unwrap().flatten() {
                let p = e.path();
                if p.is_dir() {
                    // The CLI runs inside a terminal: it has a console already
                    if p.file_name().is_some_and(|n| n != "bin") {
                        walk(&p, out);
                    }
                } else if p.extension().is_some_and(|x| x == "rs") {
                    out.push(p);
                }
            }
        }
        // Linux only, or a program the user is meant to see
        let allowed = ["\"notify-send\"", "(&editor)", "\"powershell.exe\"", "let mut command = tokio::process::Command::new(bin)"];
        let mut files = Vec::new();
        walk(&Path::new(env!("CARGO_MANIFEST_DIR")).join("src"), &mut files);
        let mut bad = Vec::new();
        for f in files.iter().filter(|f| !f.ends_with("platform.rs")) {
            let text = std::fs::read_to_string(f).unwrap();
            let mut in_tests = false;
            for (i, l) in text.lines().enumerate() {
                // A top-level test module, up to its closing brace
                match l {
                    "#[cfg(test)]" => in_tests = true,
                    "}" => in_tests = false,
                    _ => {}
                }
                if !in_tests && l.contains("Command::new(") && !allowed.iter().any(|a| l.contains(a)) {
                    bad.push(format!("{}:{}: {}", f.display(), i + 1, l.trim()));
                }
            }
        }
        assert!(bad.is_empty(), "use platform::command:\n{}", bad.join("\n"));
    }

    #[test]
    fn there_is_a_default_shell() {
        assert!(!default_shell().is_empty());
    }

    #[cfg(windows)]
    #[test]
    fn finds_who_listens_and_who_connects() {
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let ours = listener.local_addr().unwrap();
        let me = std::process::id() as i32;
        assert!(listening_ports().contains(&(ours.port(), me)));
        let _client = std::net::TcpStream::connect(ours).unwrap();
        let (_server_side, peer) = listener.accept().unwrap();
        assert_eq!(tcp_peer_pid(peer, ours), Some(me));
    }
}
