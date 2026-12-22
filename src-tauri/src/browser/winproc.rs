//! Windows: starting the browser with its DevTools pipe. Chrome reads the
//! pipe from C runtime file descriptors 3 and 4 (`_get_osfhandle(3)`), which
//! a parent hands over in `STARTUPINFO.lpReserved2` — the table the CRT
//! reads at startup (what Node's `stdio: [.., 'pipe', 'pipe']` does for
//! Playwright). `std::process::Command` can't fill that table, so the
//! process is created here with `CreateProcessW`.
//!
//! The browser also goes into a job object that kills it when the app's
//! handle closes: the Windows counterpart of PR_SET_PDEATHSIG on Linux, so no
//! headless Chrome outlives a crashed app holding the profile lock.

use std::ffi::OsStr;
use std::os::windows::ffi::OsStrExt;
use std::os::windows::io::{AsRawHandle, OwnedHandle};
use std::path::Path;
use std::sync::OnceLock;

use windows_sys::Win32::Foundation::{CloseHandle, HANDLE, INVALID_HANDLE_VALUE, WAIT_OBJECT_0};
use windows_sys::Win32::System::JobObjects::{
    AssignProcessToJobObject, CreateJobObjectW, JobObjectExtendedLimitInformation, SetInformationJobObject,
    JOBOBJECT_EXTENDED_LIMIT_INFORMATION, JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
};
use windows_sys::Win32::System::Threading::{
    CreateProcessW, GetExitCodeProcess, ResumeThread, TerminateProcess, WaitForSingleObject, CREATE_SUSPENDED,
    CREATE_UNICODE_ENVIRONMENT, PROCESS_INFORMATION, STARTUPINFOW,
};

/// CRT flags of an inherited descriptor: open, and a pipe.
const FOPEN: u8 = 0x01;
const FPIPE: u8 = 0x08;

/// The browser process: what the code uses of `tokio::process::Child`
/// (`id` and `kill` only in tests).
#[cfg_attr(not(test), allow(dead_code))]
pub struct BrowserChild {
    process: OwnedHandle,
    pid: u32,
}

#[cfg_attr(not(test), allow(dead_code))]
impl BrowserChild {
    pub fn id(&self) -> Option<u32> {
        Some(self.pid)
    }

    /// Some(exit code) once it has exited.
    pub fn try_wait(&mut self) -> std::io::Result<Option<u32>> {
        let h = self.process.as_raw_handle() as HANDLE;
        // SAFETY: a live process handle we own
        unsafe {
            if WaitForSingleObject(h, 0) != WAIT_OBJECT_0 {
                return Ok(None);
            }
            let mut code = 0u32;
            if GetExitCodeProcess(h, &mut code) == 0 {
                return Err(std::io::Error::last_os_error());
            }
            Ok(Some(code))
        }
    }

    pub async fn kill(&mut self) -> std::io::Result<()> {
        // SAFETY: a live process handle we own
        if unsafe { TerminateProcess(self.process.as_raw_handle() as HANDLE, 1) } == 0 {
            return Err(std::io::Error::last_os_error());
        }
        Ok(())
    }
}

impl Drop for BrowserChild {
    /// As `kill_on_drop` on Linux.
    fn drop(&mut self) {
        // SAFETY: a live process handle we own
        unsafe { TerminateProcess(self.process.as_raw_handle() as HANDLE, 1) };
    }
}

/// The job every browser runs in; closed (and the browsers killed) when the app exits.
fn job() -> Option<HANDLE> {
    static JOB: OnceLock<usize> = OnceLock::new();
    let h = *JOB.get_or_init(|| {
        // SAFETY: plain Win32 calls; the handle lives as long as the app
        unsafe {
            let job = CreateJobObjectW(std::ptr::null(), std::ptr::null());
            if job.is_null() {
                return 0;
            }
            let mut info: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = std::mem::zeroed();
            info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
            SetInformationJobObject(
                job,
                JobObjectExtendedLimitInformation,
                &info as *const _ as *const core::ffi::c_void,
                std::mem::size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
            );
            job as usize
        }
    });
    (h != 0).then_some(h as HANDLE)
}

/// One argument quoted the way CommandLineToArgvW reads it back.
fn quote(arg: &str, out: &mut String) {
    if !arg.is_empty() && !arg.contains([' ', '\t', '"']) {
        out.push_str(arg);
        return;
    }
    out.push('"');
    let mut backslashes = 0;
    for c in arg.chars() {
        match c {
            '\\' => backslashes += 1,
            '"' => {
                out.extend(std::iter::repeat('\\').take(backslashes * 2 + 1));
                out.push('"');
                backslashes = 0;
            }
            _ => {
                out.extend(std::iter::repeat('\\').take(backslashes));
                out.push(c);
                backslashes = 0;
            }
        }
    }
    out.extend(std::iter::repeat('\\').take(backslashes * 2));
    out.push('"');
}

fn wide(s: &OsStr) -> Vec<u16> {
    s.encode_wide().chain(std::iter::once(0)).collect()
}

/// Starts `bin args…` with `read_end` as its fd 3 and `write_end` as its fd 4
/// (both inheritable), no console window, inside the app's browser job.
pub fn spawn_with_pipe(bin: &Path, args: &[String], read_end: &OwnedHandle, write_end: &OwnedHandle) -> std::io::Result<BrowserChild> {
    let mut cmdline = String::new();
    quote(&bin.display().to_string(), &mut cmdline);
    for a in args {
        cmdline.push(' ');
        quote(a, &mut cmdline);
    }
    let mut cmdline = wide(OsStr::new(&cmdline));
    let app = wide(bin.as_os_str());

    // The CRT's inherited-descriptor table: count, one flag byte per fd, then
    // one handle per fd (packed). 0–2 are left closed: no console.
    let handles: [HANDLE; 5] = [
        INVALID_HANDLE_VALUE,
        INVALID_HANDLE_VALUE,
        INVALID_HANDLE_VALUE,
        read_end.as_raw_handle() as HANDLE,
        write_end.as_raw_handle() as HANDLE,
    ];
    let flags: [u8; 5] = [0, 0, 0, FOPEN | FPIPE, FOPEN | FPIPE];
    let mut table: Vec<u8> = Vec::new();
    table.extend_from_slice(&(handles.len() as u32).to_le_bytes());
    table.extend_from_slice(&flags);
    for h in handles {
        table.extend_from_slice(&(h as usize).to_le_bytes());
    }

    // SAFETY: every pointer outlives the call; the handles we get back are owned below
    unsafe {
        let mut si: STARTUPINFOW = std::mem::zeroed();
        si.cb = std::mem::size_of::<STARTUPINFOW>() as u32;
        si.cbReserved2 = table.len() as u16;
        si.lpReserved2 = table.as_mut_ptr();
        let mut pi: PROCESS_INFORMATION = std::mem::zeroed();
        let ok = CreateProcessW(
            app.as_ptr(),
            cmdline.as_mut_ptr(),
            std::ptr::null(),
            std::ptr::null(),
            1,
            crate::platform::CREATE_NO_WINDOW | CREATE_UNICODE_ENVIRONMENT | CREATE_SUSPENDED,
            std::ptr::null(),
            std::ptr::null(),
            &si,
            &mut pi,
        );
        if ok == 0 {
            return Err(std::io::Error::last_os_error());
        }
        if let Some(job) = job() {
            AssignProcessToJobObject(job, pi.hProcess);
        }
        ResumeThread(pi.hThread);
        CloseHandle(pi.hThread);
        use std::os::windows::io::FromRawHandle;
        Ok(BrowserChild { process: OwnedHandle::from_raw_handle(pi.hProcess as _), pid: pi.dwProcessId })
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn arguments_survive_quoting() {
        let q = |a: &str| {
            let mut s = String::new();
            super::quote(a, &mut s);
            s
        };
        assert_eq!(q("--headless=new"), "--headless=new");
        assert_eq!(q(r"--user-data-dir=C:\Users\A B\p"), r#""--user-data-dir=C:\Users\A B\p""#);
        assert_eq!(q(r"C:\dir with space\"), r#""C:\dir with space\\""#);
        assert_eq!(q(r#"say "hi""#), r#""say \"hi\"""#);
        assert_eq!(q(""), r#""""#);
    }
}
