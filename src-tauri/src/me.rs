//! Me (D48): the user's own information (facts, files, secrets and accounts)
//! kept in one encrypted vault that every agent reaches through `narrater me`,
//! whatever its vendor.
//!
//! Confidentiality rules, in the order they are checked:
//! 1. **Local only.** Terminals on an SSH server or in a container get nothing.
//! 2. **Scene.** An item is visible to a scene only when its scope says so
//!    (all scenes, or a list). Agents never learn what other scenes have.
//! 3. **Connection.** Public items: any agent of the scene. Private items and
//!    secrets: only agents connected to the scene's Me node on the canvas.
//! 4. **Secrets are used, never read.** `get` refuses them. `fill` types one
//!    into a password field of a browser on the canvas, only on the item's own
//!    site; `run` hands one to a command as an environment variable. Both ask
//!    the user first, every time (`fill` can be allowed for the rest of the
//!    scene's session).
//! 5. **Redaction.** Every CLI answer is scrubbed of the unlocked secret
//!    values before it reaches an agent.
//!
//! At rest: `<data>/narrater/me/vault.json` (0600) holds every item, encrypted
//! with XChaCha20-Poly1305 under a key derived from the user's password with
//! Argon2id; each file lives in `files/<id>`, encrypted the same way. The key
//! exists only in this process's memory while Me is unlocked: another program
//! running as the same user (an agent's shell included) can read the vault
//! file but not decrypt it. Files an agent asks for are decrypted into a
//! private directory under $XDG_RUNTIME_DIR, removed when Me locks.

use argon2::{Algorithm, Argon2, Params, Version};
use base64::{engine::general_purpose::STANDARD as B64, Engine};
use chacha20poly1305::aead::rand_core::RngCore;
use chacha20poly1305::aead::{Aead, AeadCore, KeyInit, OsRng, Payload};
use chacha20poly1305::{XChaCha20Poly1305, XNonce};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::future::Future;
use std::path::{Path, PathBuf};
use std::pin::Pin;
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use zeroize::{Zeroize, Zeroizing};

const VAULT_AAD: &[u8] = b"narrater-me-vault-v1";
/// How long an agent's request waits for the user's answer.
const APPROVAL_TIMEOUT: Duration = Duration::from_secs(120);
const MAX_FILE_BYTES: u64 = 50 * 1024 * 1024;
const MIN_PASSWORD: usize = 8;
/// Shorter values are not scrubbed from answers (they'd hit ordinary words).
const MIN_REDACT: usize = 4;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    #[default]
    Fact,
    File,
    Secret,
    Account,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Level {
    Public,
    Private,
    Secret,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Item {
    pub id: String,
    pub name: String,
    pub kind: Kind,
    /// Facts and files: only agents connected to Me read it
    #[serde(default)]
    pub private: bool,
    /// Fact text, secret value, account password
    #[serde(default)]
    pub value: String,
    #[serde(default)]
    pub username: String,
    /// The site a secret or account belongs to (linkedin.com)
    #[serde(default)]
    pub domain: String,
    /// What it is for, in the user's words: shown to agents
    #[serde(default)]
    pub about: String,
    #[serde(default)]
    pub file_name: String,
    #[serde(default)]
    pub mime: String,
    #[serde(default)]
    pub size: u64,
    /// None: every scene; otherwise only these
    #[serde(default)]
    pub scenes: Option<Vec<String>>,
    #[serde(default)]
    pub updated: u64,
}

impl Drop for Item {
    fn drop(&mut self) {
        self.value.zeroize();
    }
}

impl Item {
    pub fn level(&self) -> Level {
        match self.kind {
            Kind::Secret | Kind::Account => Level::Secret,
            _ if self.private => Level::Private,
            _ => Level::Public,
        }
    }

    fn in_scene(&self, scene: &str) -> bool {
        self.scenes.as_ref().map_or(true, |s| s.iter().any(|x| x == scene))
    }

    fn kind_word(&self) -> &'static str {
        match self.kind {
            Kind::Fact => "fact",
            Kind::File => "file",
            Kind::Secret => "secret",
            Kind::Account => "account",
        }
    }
}

/// What the Me panel shows: secret values stay in the backend.
#[derive(Serialize, Clone)]
pub struct ItemView {
    pub id: String,
    pub name: String,
    pub kind: Kind,
    pub private: bool,
    pub level: Level,
    /// Facts only
    pub value: Option<String>,
    pub has_value: bool,
    pub username: String,
    pub domain: String,
    pub about: String,
    pub file_name: String,
    pub mime: String,
    pub size: u64,
    pub scenes: Option<Vec<String>>,
    pub updated: u64,
}

impl From<&Item> for ItemView {
    fn from(i: &Item) -> Self {
        ItemView {
            id: i.id.clone(),
            name: i.name.clone(),
            kind: i.kind,
            private: i.private,
            level: i.level(),
            value: (i.kind == Kind::Fact).then(|| i.value.clone()),
            has_value: !i.value.is_empty(),
            username: i.username.clone(),
            domain: i.domain.clone(),
            about: i.about.clone(),
            file_name: i.file_name.clone(),
            mime: i.mime.clone(),
            size: i.size,
            scenes: i.scenes.clone(),
            updated: i.updated,
        }
    }
}

/// An item as the Me panel sends it. `value` None keeps the stored one.
#[derive(Deserialize, Default)]
pub struct ItemInput {
    #[serde(default)]
    pub id: Option<String>,
    pub name: String,
    pub kind: Kind,
    #[serde(default)]
    pub private: bool,
    #[serde(default)]
    pub value: Option<String>,
    #[serde(default)]
    pub username: String,
    #[serde(default)]
    pub domain: String,
    #[serde(default)]
    pub about: String,
    #[serde(default)]
    pub scenes: Option<Vec<String>>,
}

#[derive(Serialize)]
pub struct Status {
    pub exists: bool,
    pub unlocked: bool,
    pub items: usize,
}

#[derive(Serialize, Deserialize, Clone)]
struct Kdf {
    alg: String,
    m: u32,
    t: u32,
    p: u32,
    salt: String,
}

#[derive(Serialize, Deserialize)]
struct VaultFile {
    v: u32,
    kdf: Kdf,
    nonce: String,
    data: String,
}

#[derive(Serialize, Deserialize, Default)]
struct Contents {
    items: Vec<Item>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Decision {
    Once,
    Scene,
    Deny,
}

impl Decision {
    pub fn parse(s: &str) -> Option<Decision> {
        match s {
            "once" => Some(Decision::Once),
            "scene" => Some(Decision::Scene),
            "deny" => Some(Decision::Deny),
            _ => None,
        }
    }
}

#[derive(Default)]
struct Inner {
    key: Option<Zeroizing<[u8; 32]>>,
    kdf: Option<Kdf>,
    items: Vec<Item>,
    /// (scene, item id): `fill` allowed for the rest of this session
    grants: HashSet<(String, String)>,
    waiters: HashMap<String, tokio::sync::oneshot::Sender<Decision>>,
    /// Terminals connected to a Me node in their scene (mirrored from the canvas)
    wired: HashSet<String>,
}

pub struct Me {
    dir: PathBuf,
    /// Where files are decrypted for agents (tmpfs when there is one)
    exposed: PathBuf,
    kdf_cost: (u32, u32, u32),
    approval_timeout: Duration,
    inner: Mutex<Inner>,
}

/// The agent asking, as the backend knows it (never as the CLI says it).
pub struct Caller {
    pub id: String,
    pub label: String,
    pub scene: String,
    /// Some(where) when the terminal runs on another machine
    pub remote: Option<String>,
}

/// A secret to type into a browser on the canvas.
pub struct FillReq {
    pub from: String,
    pub browser: String,
    pub target: String,
    pub value: Zeroizing<String>,
    pub domain: String,
    /// "password" or "username": the kind of field it may go into
    pub field: &'static str,
    /// Only check the page (site, https, field, no agent script): nothing is typed
    pub probe: bool,
}

pub type BoxFut<T> = Pin<Box<dyn Future<Output = T> + Send>>;

/// What the CLI handler needs from the app (closures, so tests can fake it).
pub struct Host<'a> {
    pub emit: &'a (dyn Fn(&str, Value) + Send + Sync),
    /// One line in Activity about the caller
    pub record: &'a (dyn Fn(&str) + Send + Sync),
    pub fill: &'a (dyn Fn(FillReq) -> BoxFut<Result<String, String>> + Send + Sync),
}

fn now_ms() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

pub fn default_dir() -> PathBuf {
    dirs::data_dir().unwrap_or_else(|| PathBuf::from(".")).join("narrater/me")
}

fn exposed_root() -> PathBuf {
    dirs::runtime_dir().unwrap_or_else(std::env::temp_dir)
}

/// The app's Me.
pub fn me() -> &'static Me {
    static ME: OnceLock<Me> = OnceLock::new();
    ME.get_or_init(|| Me::new(default_dir(), exposed_root().join(format!("narrater-me-{}", std::process::id()))))
}

/// Removes files decrypted by earlier runs that didn't get to clean up.
pub fn cleanup_stale() {
    let Ok(rd) = std::fs::read_dir(exposed_root()) else { return };
    for e in rd.flatten() {
        let name = e.file_name().to_string_lossy().into_owned();
        let Some(pid) = name.strip_prefix("narrater-me-").and_then(|p| p.parse::<i32>().ok()) else { continue };
        if pid != std::process::id() as i32 && !crate::platform::alive(pid) {
            let _ = std::fs::remove_dir_all(e.path());
        }
    }
}

/// "https://www.LinkedIn.com/login" → "linkedin.com".
pub fn normalize_domain(raw: &str) -> String {
    let t = raw.trim().to_lowercase();
    let t = t.split("://").last().unwrap_or("");
    let host = t.split(['/', '?', '#']).next().unwrap_or("");
    let host = host.rsplit('@').next().unwrap_or("");
    let host = host.split(':').next().unwrap_or("");
    host.strip_prefix("www.").unwrap_or(host).trim_matches('.').to_string()
}

/// A page on `host` may receive a secret of `domain` (the site or a subdomain).
pub fn host_matches(host: &str, domain: &str) -> bool {
    let host = host.trim().trim_end_matches('.').to_lowercase();
    !domain.is_empty() && (host == domain || host.ends_with(&format!(".{}", domain)))
}

fn seal(key: &[u8; 32], plain: &[u8], aad: &[u8]) -> Vec<u8> {
    let cipher = XChaCha20Poly1305::new(key.into());
    let nonce = XChaCha20Poly1305::generate_nonce(&mut OsRng);
    let ct = cipher.encrypt(&nonce, Payload { msg: plain, aad }).expect("encryption never fails");
    let mut out = nonce.to_vec();
    out.extend(ct);
    out
}

fn open(key: &[u8; 32], blob: &[u8], aad: &[u8]) -> Result<Zeroizing<Vec<u8>>, ()> {
    if blob.len() < 24 {
        return Err(());
    }
    let cipher = XChaCha20Poly1305::new(key.into());
    let (nonce, ct) = blob.split_at(24);
    cipher.decrypt(XNonce::from_slice(nonce), Payload { msg: ct, aad }).map(Zeroizing::new).map_err(|_| ())
}

fn derive(password: &str, kdf: &Kdf) -> Result<Zeroizing<[u8; 32]>, String> {
    let salt = B64.decode(&kdf.salt).map_err(|_| "the vault is damaged (salt)")?;
    let params = Params::new(kdf.m, kdf.t, kdf.p, Some(32)).map_err(|e| e.to_string())?;
    let mut key = Zeroizing::new([0u8; 32]);
    Argon2::new(Algorithm::Argon2id, Version::V0x13, params)
        .hash_password_into(password.as_bytes(), &salt, key.as_mut())
        .map_err(|e| e.to_string())?;
    Ok(key)
}

fn file_aad(id: &str) -> Vec<u8> {
    format!("narrater-me-file:{}", id).into_bytes()
}

/// Writes `bytes` to `path` (0600) through a temporary file, so a crash never
/// leaves half a vault.
fn write_private(path: &Path, bytes: &[u8]) -> Result<(), String> {
    use std::io::Write;
    let tmp = path.with_extension("tmp");
    let mut opts = std::fs::OpenOptions::new();
    opts.write(true).create(true).truncate(true);
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut opts, 0o600);
    let mut f = opts.open(&tmp).map_err(|e| e.to_string())?;
    f.write_all(bytes).map_err(|e| e.to_string())?;
    f.sync_all().map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, path).map_err(|e| e.to_string())
}

fn private_dir(dir: &Path) -> Result<(), String> {
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        std::fs::set_permissions(dir, std::fs::Permissions::from_mode(0o700)).map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn size_text(n: u64) -> String {
    if n >= 1024 * 1024 {
        format!("{:.1} MB", n as f64 / 1048576.0)
    } else {
        format!("{} KB", (n + 1023) / 1024)
    }
}

fn mime_of(name: &str) -> &'static str {
    match name.rsplit('.').next().unwrap_or("").to_lowercase().as_str() {
        "pdf" => "application/pdf",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "gif" => "image/gif",
        "svg" => "image/svg+xml",
        "md" => "text/markdown",
        "txt" => "text/plain",
        "json" => "application/json",
        "doc" => "application/msword",
        "docx" => "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "odt" => "application/vnd.oasis.opendocument.text",
        _ => "application/octet-stream",
    }
}

const LOCKED: &str = "Error: Me is locked — ask the user to unlock it (sidebar → Me). Nothing was read.";
const MISSING: &str = "Error: Me isn't set up yet — the user creates it in the sidebar (Me).";

impl Me {
    pub fn new(dir: PathBuf, exposed: PathBuf) -> Me {
        Me { dir, exposed, kdf_cost: (64 * 1024, 3, 1), approval_timeout: APPROVAL_TIMEOUT, inner: Mutex::new(Inner::default()) }
    }

    /// Cheap key derivation, for tests only.
    #[cfg(test)]
    fn for_tests(dir: PathBuf) -> Me {
        let exposed = dir.join("exposed");
        Me { dir, exposed, kdf_cost: (64, 1, 1), approval_timeout: Duration::from_millis(300), inner: Mutex::new(Inner::default()) }
    }

    fn vault_path(&self) -> PathBuf {
        self.dir.join("vault.json")
    }

    fn files_dir(&self) -> PathBuf {
        self.dir.join("files")
    }

    fn renames_path(&self) -> PathBuf {
        self.dir.join("renames.json")
    }

    pub fn status(&self) -> Status {
        let inner = self.inner.lock().unwrap();
        Status { exists: self.vault_path().exists(), unlocked: inner.key.is_some(), items: inner.items.len() }
    }

    fn persist(&self, inner: &Inner) -> Result<(), String> {
        let (Some(key), Some(kdf)) = (&inner.key, &inner.kdf) else { return Err("Me is locked".into()) };
        let plain = Zeroizing::new(serde_json::to_vec(&Contents { items: inner.items.clone() }).map_err(|e| e.to_string())?);
        let blob = seal(key, &plain, VAULT_AAD);
        let (nonce, data) = blob.split_at(24);
        let file = VaultFile { v: 1, kdf: kdf.clone(), nonce: B64.encode(nonce), data: B64.encode(data) };
        private_dir(&self.dir)?;
        write_private(&self.vault_path(), serde_json::to_string_pretty(&file).map_err(|e| e.to_string())?.as_bytes())
    }

    pub fn create(&self, password: &str) -> Result<(), String> {
        if self.vault_path().exists() {
            return Err("Me already exists — unlock it".into());
        }
        if password.chars().count() < MIN_PASSWORD {
            return Err(format!("use at least {} characters", MIN_PASSWORD));
        }
        let mut salt = [0u8; 16];
        OsRng.fill_bytes(&mut salt);
        let (m, t, p) = self.kdf_cost;
        let kdf = Kdf { alg: "argon2id".into(), m, t, p, salt: B64.encode(salt) };
        let key = derive(password, &kdf)?;
        let mut inner = self.inner.lock().unwrap();
        *inner = Inner { wired: std::mem::take(&mut inner.wired), ..Default::default() };
        inner.key = Some(key);
        inner.kdf = Some(kdf);
        self.persist(&inner)
    }

    pub fn unlock(&self, password: &str) -> Result<(), String> {
        let text = std::fs::read_to_string(self.vault_path()).map_err(|_| "Me isn't set up yet".to_string())?;
        let file: VaultFile = serde_json::from_str(&text).map_err(|_| "the vault is damaged")?;
        let key = derive(password, &file.kdf)?;
        let mut blob = B64.decode(&file.nonce).map_err(|_| "the vault is damaged")?;
        blob.extend(B64.decode(&file.data).map_err(|_| "the vault is damaged")?);
        let plain = open(&key, &blob, VAULT_AAD).map_err(|_| "wrong password".to_string())?;
        let contents: Contents = serde_json::from_slice(&plain).map_err(|_| "the vault is damaged")?;
        let mut inner = self.inner.lock().unwrap();
        inner.items = contents.items;
        inner.key = Some(key);
        inner.kdf = Some(file.kdf);
        // Scenes renamed while Me was locked
        if let Ok(text) = std::fs::read_to_string(self.renames_path()) {
            let renames: Vec<(String, String)> = serde_json::from_str(&text).unwrap_or_default();
            for (old, new) in renames {
                rename_in(&mut inner.items, &old, &new);
            }
            self.persist(&inner)?;
            let _ = std::fs::remove_file(self.renames_path());
        }
        Ok(())
    }

    /// Forgets the key and every decrypted value; removes files handed to agents.
    pub fn lock(&self) {
        let mut inner = self.inner.lock().unwrap();
        inner.key = None;
        inner.items.clear();
        inner.grants.clear();
        for (_, tx) in inner.waiters.drain() {
            let _ = tx.send(Decision::Deny);
        }
        drop(inner);
        let _ = std::fs::remove_dir_all(&self.exposed);
    }

    pub fn change_password(&self, old: &str, new: &str) -> Result<(), String> {
        if new.chars().count() < MIN_PASSWORD {
            return Err(format!("use at least {} characters", MIN_PASSWORD));
        }
        let mut inner = self.inner.lock().unwrap();
        let (Some(key), Some(kdf)) = (&inner.key, &inner.kdf) else { return Err("Me is locked".into()) };
        if derive(old, kdf)?.as_ref() != key.as_ref() {
            return Err("the current password is wrong".into());
        }
        let old_key = key.clone();
        let mut salt = [0u8; 16];
        OsRng.fill_bytes(&mut salt);
        let (m, t, p) = self.kdf_cost;
        let kdf = Kdf { alg: "argon2id".into(), m, t, p, salt: B64.encode(salt) };
        let new_key = derive(new, &kdf)?;
        // Files are re-encrypted under the new key first: a crash in between
        // leaves the old vault readable with the old password
        for item in inner.items.iter().filter(|i| i.kind == Kind::File) {
            let path = self.files_dir().join(&item.id);
            let blob = std::fs::read(&path).map_err(|e| e.to_string())?;
            let plain = open(&old_key, &blob, &file_aad(&item.id)).map_err(|_| "a file in Me is damaged")?;
            write_private(&path.with_extension("new"), &seal(&new_key, &plain, &file_aad(&item.id)))?;
        }
        for item in inner.items.iter().filter(|i| i.kind == Kind::File) {
            let path = self.files_dir().join(&item.id);
            std::fs::rename(path.with_extension("new"), &path).map_err(|e| e.to_string())?;
        }
        inner.key = Some(new_key);
        inner.kdf = Some(kdf);
        self.persist(&inner)
    }

    pub fn views(&self) -> Result<Vec<ItemView>, String> {
        let inner = self.inner.lock().unwrap();
        if inner.key.is_none() {
            return Err("Me is locked".into());
        }
        Ok(inner.items.iter().map(ItemView::from).collect())
    }

    pub fn save(&self, input: ItemInput) -> Result<ItemView, String> {
        let name = input.name.trim().to_string();
        if name.is_empty() {
            return Err("give it a name".into());
        }
        let domain = normalize_domain(&input.domain);
        let mut inner = self.inner.lock().unwrap();
        if inner.key.is_none() {
            return Err("Me is locked".into());
        }
        let id = input.id.clone().filter(|i| !i.is_empty());
        if inner.items.iter().any(|i| i.name.to_lowercase() == name.to_lowercase() && Some(&i.id) != id.as_ref()) {
            return Err(format!("there's already an item named '{}'", name));
        }
        let idx = match &id {
            Some(id) => inner.items.iter().position(|i| &i.id == id).ok_or("no such item")?,
            None => {
                if input.kind == Kind::File {
                    return Err("add files by dropping them".into());
                }
                inner.items.push(Item {
                    id: uuid::Uuid::new_v4().to_string(),
                    name: String::new(),
                    kind: input.kind,
                    private: false,
                    value: String::new(),
                    username: String::new(),
                    domain: String::new(),
                    about: String::new(),
                    file_name: String::new(),
                    mime: String::new(),
                    size: 0,
                    scenes: None,
                    updated: 0,
                });
                inner.items.len() - 1
            }
        };
        let item = &mut inner.items[idx];
        item.name = name;
        item.private = input.private;
        if let Some(mut v) = input.value {
            if item.kind != Kind::File {
                item.value.zeroize();
                item.value = std::mem::take(&mut v);
            }
        }
        item.username = input.username.trim().to_string();
        item.domain = domain;
        item.about = input.about.trim().to_string();
        item.scenes = input.scenes.map(|s| s.into_iter().filter(|x| !x.is_empty()).collect());
        item.updated = now_ms();
        let view = ItemView::from(&*item);
        self.persist(&inner)?;
        Ok(view)
    }

    pub fn add_file(&self, path: &Path, name: Option<String>, private: bool, scenes: Option<Vec<String>>) -> Result<ItemView, String> {
        let meta = std::fs::metadata(path).map_err(|e| format!("{}: {}", path.display(), e))?;
        if !meta.is_file() {
            return Err("only files can go into Me".into());
        }
        if meta.len() > MAX_FILE_BYTES {
            return Err(format!("files in Me are limited to {}", size_text(MAX_FILE_BYTES)));
        }
        let file_name = path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_else(|| "file".into());
        let bytes = Zeroizing::new(std::fs::read(path).map_err(|e| e.to_string())?);
        let mut inner = self.inner.lock().unwrap();
        let Some(key) = inner.key.clone() else { return Err("Me is locked".into()) };
        let base = name
            .map(|n| n.trim().to_string())
            .filter(|n| !n.is_empty())
            .unwrap_or_else(|| file_name.rsplit_once('.').map(|(b, _)| b.to_string()).unwrap_or(file_name.clone()));
        let mut label = base.clone();
        let mut n = 2;
        while inner.items.iter().any(|i| i.name.to_lowercase() == label.to_lowercase()) {
            label = format!("{} {}", base, n);
            n += 1;
        }
        let id = uuid::Uuid::new_v4().to_string();
        private_dir(&self.files_dir())?;
        write_private(&self.files_dir().join(&id), &seal(&key, &bytes, &file_aad(&id)))?;
        let item = Item {
            id,
            name: label,
            kind: Kind::File,
            private,
            value: String::new(),
            username: String::new(),
            domain: String::new(),
            about: String::new(),
            mime: mime_of(&file_name).into(),
            file_name,
            size: meta.len(),
            scenes,
            updated: now_ms(),
        };
        let view = ItemView::from(&item);
        inner.items.push(item);
        self.persist(&inner)?;
        Ok(view)
    }

    pub fn delete(&self, id: &str) -> Result<(), String> {
        let mut inner = self.inner.lock().unwrap();
        if inner.key.is_none() {
            return Err("Me is locked".into());
        }
        let before = inner.items.len();
        inner.items.retain(|i| i.id != id);
        if inner.items.len() == before {
            return Err("no such item".into());
        }
        inner.grants.retain(|(_, i)| i != id);
        let _ = std::fs::remove_file(self.files_dir().join(id));
        self.persist(&inner)
    }

    /// The user asked to see a secret in the Me panel.
    pub fn reveal(&self, id: &str) -> Result<String, String> {
        let inner = self.inner.lock().unwrap();
        if inner.key.is_none() {
            return Err("Me is locked".into());
        }
        inner.items.iter().find(|i| i.id == id).map(|i| i.value.clone()).ok_or_else(|| "no such item".into())
    }

    /// A file's bytes, for the user's own preview.
    pub fn file_bytes(&self, id: &str) -> Result<Zeroizing<Vec<u8>>, String> {
        let key = self.inner.lock().unwrap().key.clone().ok_or("Me is locked")?;
        let blob = std::fs::read(self.files_dir().join(id)).map_err(|e| e.to_string())?;
        open(&key, &blob, &file_aad(id)).map_err(|_| "the file is damaged".into())
    }

    pub fn set_wired(&self, ids: Vec<String>) {
        self.inner.lock().unwrap().wired = ids.into_iter().collect();
    }

    pub fn decide(&self, ask: &str, decision: Decision) -> Result<(), String> {
        let tx = self.inner.lock().unwrap().waiters.remove(ask).ok_or("that request is gone")?;
        tx.send(decision).map_err(|_| "that request is gone".into())
    }

    pub fn scene_renamed(&self, old: &str, new: &str) {
        let mut inner = self.inner.lock().unwrap();
        if inner.key.is_some() {
            rename_in(&mut inner.items, old, new);
            let grants: Vec<_> = inner.grants.drain().collect();
            inner.grants = grants.into_iter().map(|(s, i)| (if s == old { new.to_string() } else { s }, i)).collect();
            let _ = self.persist(&inner);
        } else if self.vault_path().exists() {
            // Applied at the next unlock (only scene names are written)
            let mut renames: Vec<(String, String)> = std::fs::read_to_string(self.renames_path())
                .ok()
                .and_then(|t| serde_json::from_str(&t).ok())
                .unwrap_or_default();
            renames.push((old.to_string(), new.to_string()));
            let _ = write_private(&self.renames_path(), serde_json::to_string(&renames).unwrap_or_default().as_bytes());
        }
    }

    /// Scrubs every unlocked secret value out of `text`.
    pub fn redact(&self, text: &str) -> String {
        let inner = self.inner.lock().unwrap();
        if inner.key.is_none() {
            return text.to_string();
        }
        let mut out = text.to_string();
        let mut secrets: Vec<&Item> = inner
            .items
            .iter()
            .filter(|i| matches!(i.kind, Kind::Secret | Kind::Account) && i.value.chars().count() >= MIN_REDACT)
            .collect();
        // Longest first, so a secret containing another is scrubbed whole
        secrets.sort_by_key(|i| std::cmp::Reverse(i.value.len()));
        for i in secrets {
            // Also as a URL or a form or JSON would carry it (a GET form puts it in the address)
            for form in encodings(&i.value) {
                if out.contains(form.as_str()) {
                    out = out.replace(form.as_str(), &format!("[secret: {}]", i.name));
                }
            }
        }
        out
    }

    // ---- `narrater me …` ------------------------------------------------

    /// The item `name` as `who` may see it.
    fn find(&self, who: &Caller, name: &str) -> Result<Item, String> {
        let inner = self.inner.lock().unwrap();
        let wanted = name.trim().to_lowercase();
        let Some(item) = inner.items.iter().find(|i| i.in_scene(&who.scene) && i.name.to_lowercase() == wanted) else {
            return Err(format!("Error: no item named '{}' in Me for this scene — `narrater me list`", name.trim()));
        };
        if item.level() != Level::Public && !inner.wired.contains(&who.id) {
            return Err(format!(
                "Error: '{}' is private — ask the user to connect you to the Me node on the canvas",
                item.name
            ));
        }
        Ok(item.clone())
    }

    fn list(&self, who: &Caller) -> String {
        let inner = self.inner.lock().unwrap();
        let wired = inner.wired.contains(&who.id);
        let in_scene: Vec<&Item> = inner.items.iter().filter(|i| i.in_scene(&who.scene)).collect();
        let shown: Vec<&&Item> = in_scene.iter().filter(|i| wired || i.level() == Level::Public).collect();
        let hidden = in_scene.len() - shown.len();
        if shown.is_empty() && hidden == 0 {
            return "Me has nothing for this scene yet — the user adds items in the sidebar (Me).".into();
        }
        let mut out = vec![format!("Me — the user's own information this scene can use ({}):", shown.len())];
        for i in shown {
            let level = match i.level() {
                Level::Public => "public",
                Level::Private => "private",
                Level::Secret => "secret",
            };
            let how = match i.kind {
                Kind::Fact => format!("`narrater me get \"{}\"`", i.name),
                Kind::File => format!("{}, {} — `narrater me file \"{}\"`", i.file_name, size_text(i.size), i.name),
                Kind::Account => format!(
                    "{}{} — `narrater me get \"{}\"` for the username; `narrater me fill \"{}\" \"Browser\" @ref` types the password",
                    if i.domain.is_empty() { "no site" } else { &i.domain },
                    if i.username.is_empty() { "" } else { ", has a username" },
                    i.name,
                    i.name
                ),
                Kind::Secret => {
                    let site = if i.domain.is_empty() { String::new() } else { format!("{} — ", i.domain) };
                    format!("{}never shown; `narrater me run \"{}\" --env VAR -- command` or `narrater me fill`", site, i.name)
                }
            };
            let about = if i.about.is_empty() { String::new() } else { format!(" ({})", i.about) };
            out.push(format!("  {} · {} · {}{}: {}", i.name, i.kind_word(), level, about, how));
        }
        if hidden > 0 {
            out.push(format!(
                "{} more private or secret item(s) need a connection: ask the user to connect you to the Me node.",
                hidden
            ));
        }
        out.join("\n")
    }

    /// Asks the user; Ok when allowed.
    async fn approve(&self, host: &Host<'_>, who: &Caller, item: &Item, action: &str, detail: String, scene_option: bool) -> Result<(), String> {
        if scene_option && self.inner.lock().unwrap().grants.contains(&(who.scene.clone(), item.id.clone())) {
            return Ok(());
        }
        let id = uuid::Uuid::new_v4().to_string();
        let (tx, rx) = tokio::sync::oneshot::channel();
        self.inner.lock().unwrap().waiters.insert(id.clone(), tx);
        (host.emit)(
            "me_ask",
            json!({ "id": id, "scene": who.scene, "terminal": who.id, "agent": who.label, "item": item.name,
                    "kind": item.kind, "action": action, "detail": detail, "scene_option": scene_option }),
        );
        let decision = tokio::time::timeout(self.approval_timeout, rx).await;
        self.inner.lock().unwrap().waiters.remove(&id);
        match decision {
            Ok(Ok(Decision::Once)) => Ok(()),
            Ok(Ok(Decision::Scene)) => {
                if scene_option {
                    self.inner.lock().unwrap().grants.insert((who.scene.clone(), item.id.clone()));
                }
                Ok(())
            }
            Ok(Ok(Decision::Deny)) => Err("Error: the user said no — nothing was used".into()),
            _ => {
                (host.emit)("me_ask_gone", json!({ "id": id }));
                Err("Error: the user didn't answer within 2 minutes — nothing was used. Don't retry on your own; tell the user".into())
            }
        }
    }

    /// The current value of an item (it may have changed or locked while the user decided).
    fn value_of(&self, id: &str) -> Result<Zeroizing<String>, String> {
        let inner = self.inner.lock().unwrap();
        if inner.key.is_none() {
            return Err(LOCKED.into());
        }
        inner.items.iter().find(|i| i.id == id).map(|i| Zeroizing::new(i.value.clone())).ok_or_else(|| "Error: the item is gone".into())
    }

    fn expose(&self, item: &Item) -> Result<PathBuf, String> {
        let bytes = self.file_bytes(&item.id)?;
        private_dir(&self.exposed)?;
        let dir = self.exposed.join(&uuid::Uuid::new_v4().to_string()[..8]);
        private_dir(&dir)?;
        let safe: String = item.file_name.chars().map(|c| if c == '/' || c == '\0' { '_' } else { c }).collect();
        let path = dir.join(if safe.is_empty() { "file".into() } else { safe });
        write_private(&path, &bytes)?;
        Ok(path)
    }

    /// One `narrater me <action>` from `who`. A `run` that is allowed
    /// answers `{"env": {VAR: value}}` for the CLI only (never redacted,
    /// never shown); everything else is text for the agent.
    pub async fn run_cli(&self, host: &Host<'_>, who: &Caller, p: &Value) -> String {
        let s = |k: &str| p[k].as_str().unwrap_or("").to_string();
        if let Some(r) = &who.remote {
            return format!(
                "Error: Me is only available to agents on this computer (this terminal runs on {}) — nothing was read",
                r
            );
        }
        let status = self.status();
        if !status.exists {
            return MISSING.into();
        }
        if !status.unlocked {
            (host.emit)("me_locked", json!({ "agent": who.label, "terminal": who.id }));
            return LOCKED.into();
        }
        let action = s("action");
        let name = s("name");
        if action == "list" || action.is_empty() {
            return self.list(who);
        }
        if action == "suggest" {
            return self.suggest(host, who, &name, &s("value")).await;
        }
        if name.trim().is_empty() {
            return format!("Error: which item? — `narrater me {} \"Name\"` (see `narrater me list`)", action);
        }
        let item = match self.find(who, &name) {
            Ok(i) => i,
            Err(e) => return e,
        };
        match action.as_str() {
            "get" => match item.kind {
                Kind::Fact => {
                    (host.record)(&format!("read {} from Me", item.name));
                    item.value.clone()
                }
                Kind::File => format!("'{}' is a file — `narrater me file \"{}\"` gives its path", item.name, item.name),
                Kind::Account => {
                    (host.record)(&format!("read {}'s username from Me", item.name));
                    format!(
                        "username: {}\nsite: {}\npassword: never shown — type it with `narrater me fill \"{}\" \"Browser\" @ref` on {}",
                        if item.username.is_empty() { "(none)" } else { &item.username },
                        if item.domain.is_empty() { "(none)" } else { &item.domain },
                        item.name,
                        if item.domain.is_empty() { "its site" } else { &item.domain }
                    )
                }
                Kind::Secret => format!(
                    "Error: '{}' is a secret and is never shown — use it with `narrater me run \"{}\" --env VAR -- command`{}",
                    item.name,
                    item.name,
                    if item.domain.is_empty() { String::new() } else { format!(" or `narrater me fill` on {}", item.domain) }
                ),
            },
            "file" => {
                if item.kind != Kind::File {
                    return format!("Error: '{}' is not a file — `narrater me get \"{}\"`", item.name, item.name);
                }
                match self.expose(&item) {
                    Ok(path) => {
                        (host.record)(&format!("opened {} from Me", item.name));
                        format!("{}\n(a private copy, removed when Me locks — copy it if the work needs to keep it)", path.display())
                    }
                    Err(e) => format!("Error: {}", e),
                }
            }
            "fill" => self.fill(host, who, &item, &s("browser"), &s("target"), p["username"].as_bool() == Some(true)).await,
            "run" => self.run(host, who, &item, p).await,
            other => format!("Error: unknown `narrater me {}` — run `narrater help me`", other),
        }
    }

    async fn fill(&self, host: &Host<'_>, who: &Caller, item: &Item, browser: &str, target: &str, username: bool) -> String {
        if browser.trim().is_empty() || target.trim().is_empty() {
            return "Usage: narrater me fill \"Item\" \"Browser\" @e3 [--username]".into();
        }
        let ok_kind = match (item.kind, username) {
            (Kind::Account, _) => true,
            (Kind::Secret, false) => true,
            _ => false,
        };
        if !ok_kind {
            return format!(
                "Error: '{}' is a {} — `fill` types accounts and secrets{}",
                item.name,
                item.kind_word(),
                if item.kind == Kind::Fact { "; for a fact, `narrater me get` it and use `narrater browser fill`" } else { "" }
            );
        }
        if item.domain.is_empty() {
            return format!(
                "Error: '{}' has no site, so it can't be typed into a page — the user can add its site in Me",
                item.name
            );
        }
        if username && item.username.is_empty() {
            return format!("Error: '{}' has no username", item.name);
        }
        let req = |value: Zeroizing<String>, probe: bool| FillReq {
            from: who.id.clone(),
            browser: browser.trim().to_string(),
            target: target.trim().to_string(),
            value,
            domain: item.domain.clone(),
            field: if username { "username" } else { "password" },
            probe,
        };
        // Check the page before asking: the user is never asked about a fill
        // that would be refused anyway (and the real fill checks again)
        if let Err(e) = (host.fill)(req(Zeroizing::new(String::new()), true)).await {
            return format!("Error: {} — nothing was typed", e.trim_start_matches("Error: "));
        }
        let value = if username {
            Zeroizing::new(item.username.clone())
        } else {
            let detail = format!("type the password into {} on {}", shown_arg(browser.trim()), item.domain);
            if let Err(e) = self.approve(host, who, item, "fill", detail, true).await {
                return e;
            }
            match self.value_of(&item.id) {
                Ok(v) => v,
                Err(e) => return e,
            }
        };
        let req = req(value, false);
        match (host.fill)(req).await {
            Ok(_) => {
                let what = if username { "username" } else { "password" };
                (host.record)(&format!("typed {}'s {} on {} (Me)", item.name, what, item.domain));
                format!("ok: typed {}'s {} into {} — the value is never shown to you", item.name, what, target.trim())
            }
            Err(e) => format!("Error: {} — nothing was typed", e.trim_start_matches("Error: ")),
        }
    }

    async fn run(&self, host: &Host<'_>, who: &Caller, item: &Item, p: &Value) -> String {
        if !matches!(item.kind, Kind::Secret | Kind::Account) {
            return format!("Error: '{}' is a {} — `run` takes secrets and accounts", item.name, item.kind_word());
        }
        let var = p["env"].as_str().unwrap_or("").trim().to_string();
        let valid = !var.is_empty()
            && var.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
            && !var.chars().next().unwrap_or('0').is_ascii_digit()
            && !FORBIDDEN_VARS.contains(&var.as_str())
            && !var.starts_with("LD_");
        if !valid {
            return "Usage: narrater me run \"Item\" --env VAR -- command [args…]".into();
        }
        let argv: Vec<String> = p["command"].as_array().map(|a| a.iter().filter_map(|v| v.as_str().map(String::from)).collect()).unwrap_or_default();
        if argv.is_empty() {
            return "Usage: narrater me run \"Item\" --env VAR -- command [args…]".into();
        }
        // The app runs the command itself: the value never reaches the agent's
        // process, and what runs is exactly what the user read. The program is
        // looked up on the app's own PATH (an agent can't put a look-alike first)
        // and the environment is the app's, not the agent's.
        let cwd = p["cwd"].as_str().map(PathBuf::from).filter(|d| d.is_absolute() && d.is_dir()).unwrap_or_else(|| dirs::home_dir().unwrap_or_else(|| PathBuf::from("/")));
        let Some(program) = resolve_program(&argv[0], &cwd) else {
            return format!("Error: no program '{}' found — nothing was used", argv[0]);
        };
        let shown: Vec<String> = std::iter::once(program.display().to_string()).chain(argv[1..].iter().cloned()).map(|a| shown_arg(&a)).collect();
        let detail = format!("run {} with ${} set to it, in {}", shown.join(" "), var, cwd.display());
        // A command can do anything with the value: never allowed for a whole scene
        if let Err(e) = self.approve(host, who, item, "run", detail, false).await {
            return e;
        }
        let value = match self.value_of(&item.id) {
            Ok(v) => v,
            Err(e) => return e,
        };
        (host.record)(&format!("ran `{}` with {} from Me", shown.join(" "), item.name));
        let mut cmd = crate::platform::command_async(&program);
        cmd.args(&argv[1..]).current_dir(&cwd).stdin(std::process::Stdio::null()).kill_on_drop(true);
        for (k, _) in std::env::vars_os() {
            if k.to_str().is_some_and(|k| crate::pty::is_inherited_session_var(k) || k.starts_with("NARRATER_")) {
                cmd.env_remove(k);
            }
        }
        cmd.env(&var, value.as_str());
        let out = match tokio::time::timeout(RUN_LIMIT, cmd.output()).await {
            Ok(Ok(o)) => o,
            Ok(Err(e)) => return format!("Error: can't run {}: {}", program.display(), e),
            Err(_) => return format!("Error: the command ran for more than {} minutes and was stopped", RUN_LIMIT.as_secs() / 60),
        };
        let clip = |b: &[u8]| {
            let t = String::from_utf8_lossy(&b[..b.len().min(RUN_OUTPUT)]).into_owned();
            let t = t.replace(value.as_str(), &format!("[secret: {}]", item.name));
            self.redact(&t)
        };
        json!({ "run": { "out": clip(&out.stdout), "err": clip(&out.stderr), "code": out.status.code().unwrap_or(1) } }).to_string()
    }

    async fn suggest(&self, host: &Host<'_>, who: &Caller, name: &str, value: &str) -> String {
        let (name, value) = (name.trim(), value.trim());
        if name.is_empty() || value.is_empty() {
            return "Usage: narrater me suggest \"Name\" \"value\"".into();
        }
        // Only what this agent may see: an item of another scene stays unknown
        let existing = match self.find(who, name) {
            Ok(i) if i.kind != Kind::Fact => {
                return format!("Error: '{}' already exists and isn't a fact — the user edits it in Me", name)
            }
            Ok(i) => Some(i),
            Err(e) if e.contains("is private") => return e,
            Err(_) => None,
        };
        let taken = existing.is_none() && self.inner.lock().unwrap().items.iter().any(|i| i.name.to_lowercase() == name.to_lowercase());
        if taken {
            return format!("Error: pick another name for '{}' — nothing was saved", name);
        }
        let probe = Item {
            id: existing.as_ref().map(|e| e.id.clone()).unwrap_or_default(),
            name: name.to_string(),
            kind: Kind::Fact,
            private: true,
            value: String::new(),
            username: String::new(),
            domain: String::new(),
            about: String::new(),
            file_name: String::new(),
            mime: String::new(),
            size: 0,
            scenes: None,
            updated: 0,
        };
        let detail = match &existing {
            Some(e) => format!("{} = {}\n(replaces: {})", shown_arg(name), shown_arg(value), shown_arg(&e.value)),
            None => format!("{} = {}\n(new, private, for this scene)", shown_arg(name), shown_arg(value)),
        };
        if let Err(e) = self.approve(host, who, &probe, "suggest", detail, false).await {
            return e.replace("nothing was used", "nothing was saved");
        }
        let input = match &existing {
            // An existing fact keeps its level, scope and description
            Some(e) => ItemInput {
                id: Some(e.id.clone()),
                name: e.name.clone(),
                kind: Kind::Fact,
                private: e.private,
                value: Some(value.to_string()),
                about: e.about.clone(),
                scenes: e.scenes.clone(),
                ..Default::default()
            },
            None => ItemInput {
                name: name.to_string(),
                kind: Kind::Fact,
                private: true,
                value: Some(value.to_string()),
                scenes: Some(vec![who.scene.clone()]),
                ..Default::default()
            },
        };
        match self.save(input) {
            Ok(_) => {
                (host.record)(&format!("saved {} in Me (you approved)", name));
                format!("ok: the user saved '{}' in Me (private, this scene)", name)
            }
            Err(e) => format!("Error: {}", e),
        }
    }
}

/// A secret as text may carry it: as is, percent-encoded (upper and lower
/// case hex, with %20 or + for spaces) and JSON-escaped.
fn encodings(v: &str) -> Vec<String> {
    let pct = |upper: bool, plus: bool| -> String {
        v.bytes()
            .map(|b| match b {
                b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => (b as char).to_string(),
                b' ' if plus => "+".into(),
                _ if upper => format!("%{:02X}", b),
                _ => format!("%{:02x}", b),
            })
            .collect()
    };
    let json = serde_json::to_string(v).unwrap_or_default();
    let mut all = vec![v.to_string(), pct(true, false), pct(true, true), pct(false, false), pct(false, true), json[1..json.len().saturating_sub(1)].to_string()];
    all.sort();
    all.dedup();
    // Longest first, so one form doesn't leave pieces of another
    all.sort_by_key(|f| std::cmp::Reverse(f.len()));
    all.into_iter().filter(|f| !f.is_empty()).collect()
}

/// How long an approved command may run, and how much of its output comes back.
const RUN_LIMIT: Duration = Duration::from_secs(600);
const RUN_OUTPUT: usize = 1 << 20;
/// Variables a secret may not be put in: they change how programs load code.
const FORBIDDEN_VARS: &[&str] = &["PATH", "HOME", "SHELL", "IFS", "ENV", "BASH_ENV", "PYTHONPATH", "PYTHONSTARTUP", "NODE_OPTIONS", "PERL5OPT", "RUBYOPT"];

/// The program the user approves: an absolute path, a path from `cwd`, or
/// a name on the app's own PATH.
fn resolve_program(name: &str, cwd: &Path) -> Option<PathBuf> {
    if name.contains('/') || (cfg!(windows) && name.contains('\\')) {
        let p = if Path::new(name).is_absolute() { PathBuf::from(name) } else { cwd.join(name) };
        return p.canonicalize().ok().filter(|p| crate::platform::is_runnable(p));
    }
    crate::platform::find_on_path(name)
}

/// An argument as the user reads it on the approval card: quoted when it has
/// spaces, with control characters (newlines that could push the rest out of
/// sight) written out.
fn shown_arg(a: &str) -> String {
    let esc: String = a.chars().map(|c| if c.is_control() { c.escape_default().to_string() } else { c.to_string() }).collect();
    if esc.is_empty() || esc.contains(' ') || esc.contains('"') { format!("{:?}", esc) } else { esc }
}

fn rename_in(items: &mut [Item], old: &str, new: &str) {
    for i in items.iter_mut() {
        if let Some(s) = i.scenes.as_mut() {
            for x in s.iter_mut().filter(|x| *x == old) {
                *x = new.to_string();
            }
        }
    }
}

// ---- Tauri commands (the Me panel) ----------------------------------------

#[tauri::command]
pub fn me_status() -> Status {
    me().status()
}

#[tauri::command]
pub async fn me_create(password: String) -> Result<(), String> {
    let mut password = password;
    let r = tauri::async_runtime::spawn_blocking({
        let pw = password.clone();
        move || {
            let mut pw = pw;
            let r = me().create(&pw);
            pw.zeroize();
            r
        }
    })
    .await
    .map_err(|e| e.to_string())?;
    password.zeroize();
    r
}

#[tauri::command]
pub async fn me_unlock(password: String) -> Result<(), String> {
    let mut password = password;
    let r = tauri::async_runtime::spawn_blocking({
        let pw = password.clone();
        move || {
            let mut pw = pw;
            let r = me().unlock(&pw);
            pw.zeroize();
            r
        }
    })
    .await
    .map_err(|e| e.to_string())?;
    password.zeroize();
    r
}

#[tauri::command]
pub fn me_lock() {
    me().lock()
}

#[tauri::command]
pub async fn me_change_password(old: String, new: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let (mut old, mut new) = (old, new);
        let r = me().change_password(&old, &new);
        old.zeroize();
        new.zeroize();
        r
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn me_items() -> Result<Vec<ItemView>, String> {
    me().views()
}

#[tauri::command]
pub fn me_save(item: ItemInput) -> Result<ItemView, String> {
    me().save(item)
}

#[tauri::command]
pub fn me_add_file(path: String, private: bool, scenes: Option<Vec<String>>) -> Result<ItemView, String> {
    me().add_file(&crate::fsops::expand_tilde(&path), None, private, scenes)
}

#[tauri::command]
pub fn me_delete(id: String) -> Result<(), String> {
    me().delete(&id)
}

#[tauri::command]
pub fn me_reveal(id: String) -> Result<String, String> {
    me().reveal(&id)
}

/// A file's preview for the Me panel, as a data URL (images only).
#[tauri::command]
pub fn me_preview(id: String) -> Result<String, String> {
    let mime = me().views()?.into_iter().find(|i| i.id == id).map(|i| i.mime).ok_or("no such item")?;
    if !mime.starts_with("image/") {
        return Err("no preview".into());
    }
    let bytes = me().file_bytes(&id)?;
    Ok(format!("data:{};base64,{}", mime, B64.encode(&*bytes)))
}

#[tauri::command]
pub fn me_sync(wired: Vec<String>) {
    me().set_wired(wired)
}

#[tauri::command]
pub fn me_decide(id: String, decision: String) -> Result<(), String> {
    me().decide(&id, Decision::parse(&decision).ok_or("unknown decision")?)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Arc;

    fn tmp() -> PathBuf {
        let d = std::env::temp_dir().join(format!("narrater-me-test-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    /// A POSIX sh for `me run`: `sh` on Linux, Git for Windows' bash by path.
    fn test_sh() -> String {
        if cfg!(windows) {
            crate::platform::git_bash_path().expect("Git for Windows").display().to_string()
        } else {
            "sh".into()
        }
    }

    fn test_cwd() -> String {
        std::env::temp_dir().display().to_string()
    }

    fn caller(id: &str, scene: &str) -> Caller {
        Caller { id: id.into(), label: id.into(), scene: scene.into(), remote: None }
    }

    fn fact(name: &str, value: &str, private: bool, scenes: Option<Vec<&str>>) -> ItemInput {
        ItemInput {
            name: name.into(),
            kind: Kind::Fact,
            private,
            value: Some(value.into()),
            scenes: scenes.map(|s| s.into_iter().map(String::from).collect()),
            ..Default::default()
        }
    }

    /// A host that answers every approval with `decision` and records what happened.
    struct Fake {
        emitted: Arc<Mutex<Vec<(String, Value)>>>,
        records: Arc<Mutex<Vec<String>>>,
        filled: Arc<Mutex<Vec<(String, String, String)>>>,
    }

    impl Fake {
        fn new() -> Fake {
            Fake { emitted: Default::default(), records: Default::default(), filled: Default::default() }
        }
    }

    async fn cli(me: &'static Me, fake: &Fake, who: &Caller, p: Value, decision: Option<Decision>) -> String {
        let emitted = Arc::clone(&fake.emitted);
        let emit = move |ev: &str, v: Value| {
            emitted.lock().unwrap().push((ev.to_string(), v.clone()));
            if ev == "me_ask" {
                if let Some(d) = decision {
                    let id = v["id"].as_str().unwrap().to_string();
                    tokio::spawn(async move {
                        tokio::time::sleep(Duration::from_millis(5)).await;
                        let _ = me.decide(&id, d);
                    });
                }
            }
        };
        let records = Arc::clone(&fake.records);
        let record = move |t: &str| records.lock().unwrap().push(t.to_string());
        let filled = Arc::clone(&fake.filled);
        let fill = move |r: FillReq| -> BoxFut<Result<String, String>> {
            if !r.probe { filled.lock().unwrap().push((r.browser.clone(), r.value.to_string(), r.domain.clone())); }
            Box::pin(async { Ok("ok".to_string()) })
        };
        let host = Host { emit: &emit, record: &record, fill: &fill };
        me.run_cli(&host, who, &p).await
    }

    fn leak(me: Me) -> &'static Me {
        Box::leak(Box::new(me))
    }

    #[test]
    fn vault_is_encrypted_and_reopens_only_with_the_password() {
        let dir = tmp();
        let me = Me::for_tests(dir.clone());
        assert!(me.create("short").is_err());
        me.create("correct horse").unwrap();
        me.save(fact("Address", "Rua das Flores 12", true, None)).unwrap();
        me.save(ItemInput { name: "GitHub".into(), kind: Kind::Secret, value: Some("ghp_SECRETVALUE123".into()), ..Default::default() })
            .unwrap();
        let raw = std::fs::read_to_string(dir.join("vault.json")).unwrap();
        assert!(!raw.contains("Rua das Flores") && !raw.contains("ghp_SECRET") && !raw.contains("Address"), "{}", raw);
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mode = std::fs::metadata(dir.join("vault.json")).unwrap().permissions().mode() & 0o777;
            assert_eq!(mode, 0o600);
        }
        me.lock();
        assert!(me.views().is_err());
        assert_eq!(me.unlock("wrong horse").unwrap_err(), "wrong password");
        me.unlock("correct horse").unwrap();
        assert_eq!(me.views().unwrap().len(), 2);
        // The panel never gets secret values, only facts
        let views = me.views().unwrap();
        let secret = views.iter().find(|v| v.name == "GitHub").unwrap();
        assert!(secret.value.is_none() && secret.has_value);
        // Changing the password keeps everything readable with the new one only
        me.change_password("correct horse", "battery staple").unwrap();
        me.lock();
        assert!(me.unlock("correct horse").is_err());
        me.unlock("battery staple").unwrap();
        assert_eq!(me.reveal(&secret.id).unwrap(), "ghp_SECRETVALUE123");
    }

    #[test]
    fn files_are_encrypted_at_rest() {
        let dir = tmp();
        let me = Me::for_tests(dir.clone());
        me.create("correct horse").unwrap();
        let src = dir.join("cv.md");
        std::fs::write(&src, "Curriculum: Gabriel, engineer").unwrap();
        let v = me.add_file(&src, None, true, None).unwrap();
        assert_eq!(v.name, "cv");
        let stored = std::fs::read(dir.join("files").join(&v.id)).unwrap();
        assert!(!String::from_utf8_lossy(&stored).contains("Curriculum"));
        assert_eq!(&*me.file_bytes(&v.id).unwrap(), b"Curriculum: Gabriel, engineer");
        // Swapping two encrypted files is detected (the id is authenticated)
        let w = me.add_file(&src, Some("copy".into()), true, None).unwrap();
        std::fs::copy(dir.join("files").join(&w.id), dir.join("files").join(&v.id)).unwrap();
        assert!(me.file_bytes(&v.id).is_err());
    }

    #[tokio::test]
    async fn scene_and_connection_gate_every_read() {
        let me = leak(Me::for_tests(tmp()));
        let fake = Fake::new();
        me.create("correct horse").unwrap();
        me.save(fact("Name", "Gabriel", false, None)).unwrap();
        me.save(fact("Address", "Rua das Flores 12", true, Some(vec!["Moving"]))).unwrap();
        me.save(fact("Shoe size", "42", true, None)).unwrap();
        let dev = caller("t1", "Moving");
        let other = caller("t2", "Code");

        // Public: anyone in the scene
        assert_eq!(cli(me, &fake, &other, json!({"action": "get", "name": "name"}), None).await, "Gabriel");
        // Another scene never learns the item exists
        let out = cli(me, &fake, &other, json!({"action": "get", "name": "Address"}), None).await;
        assert!(out.starts_with("Error: no item named"), "{}", out);
        let list = cli(me, &fake, &other, json!({"action": "list"}), None).await;
        assert!(!list.contains("Address"), "{}", list);
        // Same scene, not connected: private is refused, and not listed
        let out = cli(me, &fake, &dev, json!({"action": "get", "name": "Address"}), None).await;
        assert!(out.contains("is private") && !out.contains("Rua"), "{}", out);
        let list = cli(me, &fake, &dev, json!({"action": "list"}), None).await;
        assert!(!list.contains("Address") && list.contains("2 more"), "{}", list);
        // Connected: read, and Activity says so
        me.set_wired(vec!["t1".into()]);
        assert_eq!(cli(me, &fake, &dev, json!({"action": "get", "name": "Address"}), None).await, "Rua das Flores 12");
        assert!(fake.records.lock().unwrap().iter().any(|r| r == "read Address from Me"));
        // Remote terminals get nothing
        let remote = Caller { remote: Some("ssh server".into()), ..caller("t1", "Moving") };
        assert!(cli(me, &fake, &remote, json!({"action": "get", "name": "Name"}), None).await.contains("only available"));
        // Locked: nothing, and the user is told someone asked
        me.lock();
        let out = cli(me, &fake, &dev, json!({"action": "get", "name": "Name"}), None).await;
        assert!(out.contains("locked") && !out.contains("Gabriel"));
        assert!(fake.emitted.lock().unwrap().iter().any(|(e, _)| e == "me_locked"));
    }

    #[tokio::test]
    async fn secrets_are_used_never_read() {
        let me = leak(Me::for_tests(tmp()));
        let fake = Fake::new();
        me.create("correct horse").unwrap();
        me.save(ItemInput {
            name: "LinkedIn".into(),
            kind: Kind::Account,
            value: Some("hunter2-linkedin".into()),
            username: "gabriel@example.com".into(),
            domain: "https://www.linkedin.com/login".into(),
            ..Default::default()
        })
        .unwrap();
        me.save(ItemInput { name: "GitHub token".into(), kind: Kind::Secret, value: Some("ghp_SECRETVALUE123".into()), ..Default::default() })
            .unwrap();
        let dev = caller("t1", "Profile");
        me.set_wired(vec!["t1".into()]);

        let out = cli(me, &fake, &dev, json!({"action": "get", "name": "LinkedIn"}), None).await;
        assert!(out.contains("gabriel@example.com") && out.contains("linkedin.com") && !out.contains("hunter2"), "{}", out);
        let out = cli(me, &fake, &dev, json!({"action": "get", "name": "GitHub token"}), None).await;
        assert!(out.starts_with("Error") && !out.contains("ghp_"), "{}", out);
        let list = cli(me, &fake, &dev, json!({"action": "list"}), None).await;
        assert!(!list.contains("hunter2") && !list.contains("ghp_"), "{}", list);

        // fill: denied → nothing typed
        let p = json!({"action": "fill", "name": "LinkedIn", "browser": "Login", "target": "@e3"});
        let out = cli(me, &fake, &dev, p.clone(), Some(Decision::Deny)).await;
        assert!(out.contains("said no") && fake.filled.lock().unwrap().is_empty(), "{}", out);
        // allowed once → typed, bound to the item's site, and the answer has no value
        let out = cli(me, &fake, &dev, p.clone(), Some(Decision::Once)).await;
        assert!(out.starts_with("ok") && !out.contains("hunter2"), "{}", out);
        assert_eq!(fake.filled.lock().unwrap()[0], ("Login".into(), "hunter2-linkedin".into(), "linkedin.com".into()));
        // "once" asked again; "scene" doesn't ask the next time
        let asks = |f: &Fake| f.emitted.lock().unwrap().iter().filter(|(e, _)| e == "me_ask").count();
        cli(me, &fake, &dev, p.clone(), Some(Decision::Scene)).await;
        let n = asks(&fake);
        assert!(cli(me, &fake, &dev, p.clone(), None).await.starts_with("ok"));
        assert_eq!(asks(&fake), n);
        // …but only in that scene
        let elsewhere = caller("t1", "Other");
        me.save(ItemInput { id: Some(me.views().unwrap()[0].id.clone()), name: "LinkedIn".into(), kind: Kind::Account,
            username: "gabriel@example.com".into(), domain: "linkedin.com".into(), ..Default::default() }).unwrap();
        let out = cli(me, &fake, &elsewhere, p.clone(), Some(Decision::Deny)).await;
        assert!(out.contains("said no"), "{}", out);
        // A secret without a site can't be typed anywhere
        let out = cli(me, &fake, &dev, json!({"action": "fill", "name": "GitHub token", "browser": "B", "target": "@e1"}), Some(Decision::Once)).await;
        assert!(out.contains("has no site"), "{}", out);

        // run: the app runs the approved command; only its scrubbed output comes back, never "for the scene"
        let p = json!({"action": "run", "name": "GitHub token", "env": "GH_TOKEN",
                       "command": [test_sh(), "-c", "echo got:$GH_TOKEN; echo err:$GH_TOKEN >&2; exit 3"], "cwd": test_cwd()});
        let out = cli(me, &fake, &dev, p.clone(), Some(Decision::Deny)).await;
        assert!(!out.contains("ghp_") && out.contains("said no"), "{}", out);
        let out = cli(me, &fake, &dev, p.clone(), Some(Decision::Once)).await;
        assert!(!out.contains("ghp_"), "{}", out);
        let v: Value = serde_json::from_str(&out).unwrap();
        assert_eq!(v["run"]["out"], "got:[secret: GitHub token]\n");
        assert_eq!(v["run"]["err"], "err:[secret: GitHub token]\n");
        assert_eq!(v["run"]["code"], 3);
        let ask = fake.emitted.lock().unwrap().iter().rev().find(|(e, _)| e == "me_ask").unwrap().1.clone();
        let detail = ask["detail"].as_str().unwrap();
        // The card names the real program (from the app's PATH) and shows hidden line breaks
        let shown = if cfg!(windows) { "bash.exe\" -c" } else { "/sh -c" };
        assert!(detail.contains(shown) && ask["scene_option"] == false, "{}", detail);
        let sneaky = json!({"action": "run", "name": "GitHub token", "env": "T", "command": ["whoami", "ok\n\n\n\nhidden"], "cwd": test_cwd()});
        cli(me, &fake, &dev, sneaky, Some(Decision::Deny)).await;
        let ask = fake.emitted.lock().unwrap().iter().rev().find(|(e, _)| e == "me_ask").unwrap().1.clone();
        assert!(!ask["detail"].as_str().unwrap().contains('\n') && ask["detail"].as_str().unwrap().contains("hidden"), "{}", ask["detail"]);
        for bad in [json!("X;rm"), json!("LD_PRELOAD"), json!("PATH"), json!("BASH_ENV")] {
            let p = json!({"action": "run", "name": "GitHub token", "env": bad, "command": ["true"]});
            assert!(cli(me, &fake, &dev, p, Some(Decision::Once)).await.starts_with("Usage"));
        }
        let p = json!({"action": "run", "name": "GitHub token", "env": "T", "command": ["no-such-program-xyz"]});
        assert!(cli(me, &fake, &dev, p, Some(Decision::Once)).await.contains("no program"));

        // Redaction scrubs any value that would reach an agent
        let text = "token ghp_SECRETVALUE123 and pass hunter2-linkedin";
        assert_eq!(me.redact(text), "token [secret: GitHub token] and pass [secret: LinkedIn]");
        // …also as a URL or JSON carries it
        me.save(ItemInput { name: "Bank".into(), kind: Kind::Secret, value: Some("p@ss w+rd\"x".into()), ..Default::default() }).unwrap();
        for leak in ["?p=p%40ss%20w%2Brd%22x", "?p=p%40ss+w%2Brd%22x", "?p=p%40ss%20w%2brd%22x", r#"{"p":"p@ss w+rd\"x"}"#] {
            let out = me.redact(leak);
            assert!(out.contains("[secret: Bank]") && !out.contains("ss"), "{} -> {}", leak, out);
        }
        me.lock();
        assert_eq!(me.redact(text), text);
    }

    #[tokio::test]
    async fn an_unanswered_request_uses_nothing() {
        let me = leak(Me::for_tests(tmp()));
        let fake = Fake::new();
        me.create("correct horse").unwrap();
        me.save(ItemInput { name: "Key".into(), kind: Kind::Secret, value: Some("sk-0123456789".into()), ..Default::default() }).unwrap();
        me.set_wired(vec!["t1".into()]);
        let p = json!({"action": "run", "name": "Key", "env": "KEY", "command": ["whoami"], "cwd": test_cwd()});
        let out = cli(me, &fake, &caller("t1", "S"), p, None).await;
        assert!(out.contains("didn't answer") && !out.contains("sk-"), "{}", out);
        assert!(fake.emitted.lock().unwrap().iter().any(|(e, _)| e == "me_ask_gone"));
    }

    #[tokio::test]
    async fn suggestions_need_the_user() {
        let me = leak(Me::for_tests(tmp()));
        let fake = Fake::new();
        me.create("correct horse").unwrap();
        let dev = caller("t1", "Moving");
        let p = json!({"action": "suggest", "name": "Phone", "value": "+55 11 9999-0000"});
        assert!(cli(me, &fake, &dev, p.clone(), Some(Decision::Deny)).await.contains("nothing was saved"));
        assert!(me.views().unwrap().is_empty());
        assert!(cli(me, &fake, &dev, p, Some(Decision::Once)).await.starts_with("ok"));
        let v = &me.views().unwrap()[0];
        assert!(v.private && v.scenes == Some(vec!["Moving".to_string()]));

        // Another scene can't learn of, or overwrite, what isn't open to it
        me.save(ItemInput { name: "Bank".into(), kind: Kind::Secret, value: Some("s3cr3t-bank".into()), scenes: Some(vec!["Money".into()]), ..Default::default() }).unwrap();
        let out = cli(me, &fake, &dev, json!({"action": "suggest", "name": "Bank", "value": "x"}), Some(Decision::Once)).await;
        assert!(!out.contains("isn't a fact") && !out.contains("s3cr3t") && out.contains("nothing was saved"), "{}", out);
        let other = caller("t2", "Elsewhere");
        let out = cli(me, &fake, &other, json!({"action": "suggest", "name": "Phone", "value": "0"}), Some(Decision::Once)).await;
        assert!(out.contains("nothing was saved"), "{}", out);
        assert_eq!(me.views().unwrap().iter().find(|i| i.name == "Phone").unwrap().value.as_deref(), Some("+55 11 9999-0000"));
        // In its scene, an update says what it replaces and keeps the scope
        me.set_wired(vec!["t1".into()]);
        let out = cli(me, &fake, &dev, json!({"action": "suggest", "name": "Phone", "value": "+55 11 1111-2222"}), Some(Decision::Once)).await;
        assert!(out.starts_with("ok"), "{}", out);
        let ask = fake.emitted.lock().unwrap().iter().rev().find(|(e, _)| e == "me_ask").unwrap().1.clone();
        assert!(ask["detail"].as_str().unwrap().contains("replaces: \"+55 11 9999-0000\""), "{}", ask["detail"]);
        let v = me.views().unwrap().into_iter().find(|i| i.name == "Phone").unwrap();
        assert!(v.value.as_deref() == Some("+55 11 1111-2222") && v.scenes == Some(vec!["Moving".to_string()]));
    }

    #[test]
    fn scenes_renamed_while_locked_follow_at_unlock() {
        let me = Me::for_tests(tmp());
        me.create("correct horse").unwrap();
        me.save(fact("Address", "x", true, Some(vec!["Moving"]))).unwrap();
        me.lock();
        me.scene_renamed("Moving", "House");
        me.unlock("correct horse").unwrap();
        assert_eq!(me.views().unwrap()[0].scenes, Some(vec!["House".to_string()]));
    }

    #[test]
    fn domains() {
        assert_eq!(normalize_domain("https://www.LinkedIn.com/login?x=1"), "linkedin.com");
        assert_eq!(normalize_domain("user@github.com:443"), "github.com");
        assert!(host_matches("www.linkedin.com", "linkedin.com"));
        assert!(host_matches("linkedin.com", "linkedin.com"));
        assert!(!host_matches("linkedin.com.evil.io", "linkedin.com"));
        assert!(!host_matches("evillinkedin.com", "linkedin.com"));
        assert!(!host_matches("anything", ""));
    }
}
