use base64::Engine;
use serde::Serialize;
use std::path::PathBuf;

// Huge directories (node_modules…) get truncated; the tree is lazy per
// directory, so this only limits the current level.
const MAX_ENTRIES: usize = 2000;
const MAX_FILE_BYTES: u64 = 10 * 1024 * 1024;

#[derive(Debug, Serialize, Clone)]
pub struct FsEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
}

#[derive(Debug, Serialize, Clone)]
pub struct FileBlob {
    pub base64: String,
    pub mime: String,
    pub size: u64,
}

pub fn expand_tilde(path: &str) -> PathBuf {
    if path == "~" {
        return dirs::home_dir().unwrap_or_else(|| PathBuf::from("/"));
    }
    if let Some(rest) = path.strip_prefix("~/") {
        return dirs::home_dir()
            .unwrap_or_else(|| PathBuf::from("/"))
            .join(rest);
    }
    PathBuf::from(path)
}

/// Creates a directory (and its parents) for a scene that has none yet and
/// returns its absolute path. A scene set from a premise works in its own
/// folder, so a personal task (D26) never lands inside some repository.
#[tauri::command]
pub fn fs_make_dir(path: String) -> Result<String, String> {
    let dir = expand_tilde(path.trim());
    if !dir.is_absolute() {
        return Err(format!("{}: not an absolute path", dir.display()));
    }
    std::fs::create_dir_all(&dir).map_err(|e| format!("{}: {}", dir.display(), e))?;
    Ok(dir.to_string_lossy().to_string())
}

#[tauri::command]
pub fn fs_list_dir(path: String) -> Result<Vec<FsEntry>, String> {
    let dir = expand_tilde(&path);
    let read = std::fs::read_dir(&dir).map_err(|e| format!("{}: {}", dir.display(), e))?;
    let mut entries: Vec<FsEntry> = read
        .filter_map(|e| e.ok())
        .map(|e| {
            let is_dir = e.file_type().map(|t| t.is_dir()).unwrap_or(false);
            FsEntry {
                name: e.file_name().to_string_lossy().to_string(),
                path: e.path().to_string_lossy().to_string(),
                is_dir,
            }
        })
        .collect();
    entries.sort_by(|a, b| {
        b.is_dir
            .cmp(&a.is_dir)
            .then(a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });
    entries.truncate(MAX_ENTRIES);
    Ok(entries)
}

fn mime_for(path: &std::path::Path) -> String {
    let ext = path
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    match ext.as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "svg" => "image/svg+xml",
        "bmp" => "image/bmp",
        _ => "application/octet-stream",
    }
    .to_string()
}

#[tauri::command]
pub fn fs_read_file_base64(path: String) -> Result<FileBlob, String> {
    let file = expand_tilde(&path);
    let meta = std::fs::metadata(&file).map_err(|e| format!("{}: {}", file.display(), e))?;
    if meta.len() > MAX_FILE_BYTES {
        return Err(format!(
            "File too large ({:.1} MB, 10 MB max)",
            meta.len() as f64 / 1_048_576.0
        ));
    }
    let bytes = std::fs::read(&file).map_err(|e| format!("{}: {}", file.display(), e))?;
    Ok(FileBlob {
        base64: base64::engine::general_purpose::STANDARD.encode(&bytes),
        mime: mime_for(&file),
        size: meta.len(),
    })
}

#[tauri::command]
pub async fn pick_file(app: tauri::AppHandle) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt;
    let file = app.dialog().file().blocking_pick_file();
    Ok(file
        .and_then(|f| f.into_path().ok())
        .map(|p| p.to_string_lossy().to_string()))
}

#[tauri::command]
pub fn open_url(url: String) -> Result<(), String> {
    if !url.starts_with("http://") && !url.starts_with("https://") {
        return Err("Invalid URL — http(s) only".to_string());
    }
    crate::platform::open_with_default(&url)
}

/// Desktop notification (`narrater notify`), via libnotify's notify-send.
#[cfg(unix)]
#[tauri::command]
pub fn system_notify(title: String, body: String) -> Result<(), String> {
    std::process::Command::new("notify-send")
        .args(["--app-name=NarraTer", "--", &title, &body])
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("notify-send failed: {}", e))
}

/// Desktop notification (`narrater notify`): a Windows toast, shown by
/// Windows PowerShell through the WinRT notification API. Title and body go
/// in as environment variables, never as script text.
#[cfg(windows)]
#[tauri::command]
pub fn system_notify(title: String, body: String) -> Result<(), String> {
    const TOAST: &str = "\
[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null;\
$t = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02);\
$n = $t.GetElementsByTagName('text');\
$n.Item(0).AppendChild($t.CreateTextNode($env:NARRATER_TOAST_TITLE)) | Out-Null;\
$n.Item(1).AppendChild($t.CreateTextNode($env:NARRATER_TOAST_BODY)) | Out-Null;\
$app = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe';\
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($app).Show([Windows.UI.Notifications.ToastNotification]::new($t))";
    let mut cmd = std::process::Command::new("powershell.exe");
    cmd.args(["-NoProfile", "-NonInteractive", "-Command", TOAST])
        .env("NARRATER_TOAST_TITLE", format!("NarraTer · {}", title))
        .env("NARRATER_TOAST_BODY", body);
    crate::platform::hide_window(&mut cmd)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("notification failed: {}", e))
}

/// Opens a local file with the desktop's default app (chat attachments).
#[tauri::command]
pub fn open_path(path: String) -> Result<(), String> {
    let p = std::path::PathBuf::from(&path);
    if !p.is_absolute() || !p.exists() {
        return Err(format!("{} doesn't exist", path));
    }
    crate::platform::open_with_default(&p.display().to_string())
}

/// A frame the camera page took for a character (`narrater camera look`, D43):
/// the PNG is written where portal screenshots go, and its path is the answer.
#[tauri::command]
pub fn camera_save_frame(label: String, png_base64: String) -> Result<String, String> {
    use base64::Engine;
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(png_base64.trim_start_matches("data:image/png;base64,"))
        .map_err(|e| e.to_string())?;
    let dir = std::env::temp_dir().join(format!("narrater-{}", std::process::id())).join("camera");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let safe: String = label.chars().map(|c| if c.is_ascii_alphanumeric() { c } else { '-' }).collect();
    let path = dir.join(format!("{}-{}.png", safe, crate::pty::now_ms()));
    std::fs::write(&path, bytes).map_err(|e| e.to_string())?;
    Ok(path.display().to_string())
}
