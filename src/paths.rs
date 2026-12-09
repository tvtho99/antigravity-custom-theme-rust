use crate::Result;
use serde::{Deserialize, Serialize};
use std::env;
use std::fs;
use std::io::Read;
use std::net::TcpStream;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

#[derive(Debug, Clone)]
pub struct AppPaths {
    pub root: PathBuf,
    pub themes_json: PathBuf,
    pub engine_js: PathBuf,
    pub engine_channels_dir: PathBuf,
    pub dist_dir: PathBuf,
    pub dist_channels_dir: PathBuf,
    pub payload_js: PathBuf,
    pub config_json: PathBuf,
    pub pid_file: PathBuf,
    pub log_file: PathBuf,
    pub legacy_vbs: PathBuf,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PortInfo {
    pub port: u16,
    pub token: String,
    pub port_file: PathBuf,
}

fn looks_like_repo_root(dir: &Path) -> bool {
    dir.join("themes").join("themes.json").is_file()
        || dir.join("engine").join("core.js").is_file()
        || dir.join("dist").join("theme_payload.js").is_file()
}

impl AppPaths {
    pub fn discover(explicit_root: Option<&Path>) -> Self {
        let root = resolve_root_dir(explicit_root);
        let config_json = env::var_os("AGY_CONFIG_PATH")
            .filter(|v| !v.is_empty())
            .map(PathBuf::from)
            .unwrap_or_else(|| root.join("theme_config.json"));
        let dist_dir = root.join("dist");
        let source = if root.join("themes").join("themes.json").is_file()
            && root.join("engine").join("core.js").is_file()
        {
            root.clone()
        } else {
            env::var_os("AGY_THEME_SOURCE_DIR")
                .map(PathBuf::from)
                .filter(|path| path.is_absolute())
                .map(normalize_path)
                .unwrap_or_else(|| root.clone())
        };
        Self {
            themes_json: source.join("themes").join("themes.json"),
            engine_js: source.join("engine").join("core.js"),
            engine_channels_dir: source.join("engine").join("channels"),
            payload_js: dist_dir.join("theme_payload.js"),
            dist_channels_dir: dist_dir.join("channels"),
            dist_dir,
            config_json,
            pid_file: root.join("daemon.pid"),
            log_file: root.join("daemon.log"),
            legacy_vbs: root.join("silent-start.vbs"),
            root,
        }
    }
}

fn normalize_path(p: PathBuf) -> PathBuf {
    #[cfg(windows)]
    {
        let s = p.to_string_lossy();
        if let Some(stripped) = s.strip_prefix(r"\\?\") {
            if !stripped.starts_with("UNC\\") {
                return PathBuf::from(stripped);
            }
        }
    }
    p
}

pub fn resolve_root_dir(explicit_root: Option<&Path>) -> PathBuf {
    if let Some(p) = explicit_root {
        let resolved = fs::canonicalize(p).unwrap_or_else(|_| p.to_path_buf());
        return normalize_path(resolved);
    }

    if let Some(env_root) = env::var_os("AGY_ROOT_DIR").filter(|v| !v.is_empty()) {
        let p = PathBuf::from(env_root);
        let resolved = fs::canonicalize(&p).unwrap_or(p);
        return normalize_path(resolved);
    }

    // 1. Check current working directory and its immediate ancestors.
    if let Ok(cwd) = env::current_dir() {
        for ancestor in cwd.ancestors().take(4) {
            if looks_like_repo_root(ancestor) {
                return normalize_path(ancestor.to_path_buf());
            }
        }
    }

    // 2. Walk up from the executable path (handles target/release/agy-theme-daemon.exe, bin/, etc.).
    if let Ok(exe) = env::current_exe() {
        if let Some(exe_dir) = exe.parent() {
            for ancestor in exe_dir.ancestors().take(5) {
                if looks_like_repo_root(ancestor) {
                    return normalize_path(ancestor.to_path_buf());
                }
            }
            return normalize_path(exe_dir.to_path_buf());
        }
    }

    normalize_path(env::current_dir().unwrap_or_else(|_| PathBuf::from(".")))
}

pub fn resolve_daemon_exe() -> PathBuf {
    let daemon_name = if cfg!(windows) {
        "agy-theme-daemon.exe"
    } else {
        "agy-theme-daemon"
    };

    if let Ok(exe) = env::current_exe() {
        if let Some(dir) = exe.parent() {
            let sibling = dir.join(daemon_name);
            if sibling.is_file() {
                return sibling;
            }
        }
        return exe;
    }

    PathBuf::from(daemon_name)
}

pub fn resolve_port_file() -> PathBuf {
    if let Some(custom) = env::var_os("AGY_PORT_FILE").filter(|v| !v.is_empty()) {
        return PathBuf::from(custom);
    }

    let candidates = default_port_file_candidates();
    candidates
        .iter()
        .find(|p| p.is_file())
        .cloned()
        .unwrap_or_else(|| {
            candidates
                .into_iter()
                .next()
                .unwrap_or_else(|| PathBuf::from("DevToolsActivePort"))
        })
}

fn default_port_file_candidates() -> Vec<PathBuf> {
    #[cfg(windows)]
    {
        let base = env::var_os("APPDATA")
            .map(PathBuf::from)
            .or_else(|| {
                env::var_os("USERPROFILE").map(|h| PathBuf::from(h).join("AppData").join("Roaming"))
            })
            .unwrap_or_else(|| PathBuf::from("."));
        vec![
            base.join("antigravity").join("DevToolsActivePort"),
            base.join("Antigravity").join("DevToolsActivePort"),
        ]
    }
    #[cfg(target_os = "macos")]
    {
        let home = env::var_os("HOME")
            .map(PathBuf::from)
            .unwrap_or_else(|| PathBuf::from("."));
        let app_support = home.join("Library").join("Application Support");
        vec![
            app_support.join("antigravity").join("DevToolsActivePort"),
            app_support.join("Antigravity").join("DevToolsActivePort"),
        ]
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let xdg = env::var_os("XDG_CONFIG_HOME")
            .filter(|v| !v.is_empty())
            .map(PathBuf::from)
            .unwrap_or_else(|| {
                env::var_os("HOME")
                    .map(|h| PathBuf::from(h).join(".config"))
                    .unwrap_or_else(|| PathBuf::from(".config"))
            });
        vec![
            xdg.join("antigravity").join("DevToolsActivePort"),
            xdg.join("Antigravity").join("DevToolsActivePort"),
        ]
    }
}

pub fn read_port_info() -> Option<PortInfo> {
    read_port_info_from(resolve_port_file())
}

fn read_port_info_from(port_file: PathBuf) -> Option<PortInfo> {
    let mut content = String::new();
    fs::File::open(&port_file)
        .ok()?
        .take(1025)
        .read_to_string(&mut content)
        .ok()?;
    if content.len() > 1024 {
        return None;
    }
    let mut lines = content.lines().map(str::trim).filter(|l| !l.is_empty());
    let port: u16 = lines.next()?.parse().ok()?;
    if port == 0 {
        return None;
    }
    let token = lines.next().unwrap_or("").to_string();
    Some(PortInfo {
        port,
        token,
        port_file,
    })
}

#[derive(PartialEq, Eq)]
pub(crate) struct VerifiedSession {
    pub(crate) port: u16,
    pub(crate) port_file: PathBuf,
    pub(crate) token: String,
    origin: OnceLock<String>,
    browser_pid: OnceLock<u32>,
    executable: PathBuf,
    language_server: Option<PathBuf>,
}

impl VerifiedSession {
    pub(crate) fn origin(&self) -> Option<&str> {
        self.origin.get().map(String::as_str)
    }

    pub(crate) fn allows_origin(&self, origin: &str) -> bool {
        self.origin() == Some(origin)
    }

    pub(crate) fn allows_url(&self, url: &str) -> bool {
        self.origin.get().is_some_and(|origin| {
            url.strip_prefix(origin)
                .is_some_and(|rest| rest.is_empty() || rest.starts_with('/'))
        })
    }

    pub(crate) fn verify_peer(&self, stream: &TcpStream) -> Result<()> {
        self.peer_pid(stream).map(|_| ())
    }

    pub(crate) fn peer_pid(&self, stream: &TcpStream) -> Result<u32> {
        let pid = crate::cdp_peer::verify_peer(stream, self.port, &self.executable)?;
        if self
            .browser_pid
            .get()
            .is_some_and(|expected| *expected != pid)
        {
            return Err("CDP browser process changed during discovery".into());
        }
        Ok(pid)
    }

    pub(crate) fn pin_browser(&self, pid: u32) -> Result<()> {
        let _ = self.browser_pid.set(pid);
        if self.browser_pid.get() != Some(&pid) {
            return Err("CDP browser process changed during discovery".into());
        }
        Ok(())
    }

    pub(crate) fn language_server(&self) -> Option<&Path> {
        self.language_server.as_deref()
    }

    pub(crate) fn pin_managed_origin(&self, origin: String) -> Result<()> {
        if let Err(origin) = self.origin.set(origin) {
            if self.origin.get() != Some(&origin) {
                return Err("Antigravity UI origin changed during discovery".into());
            }
        }

        Ok(())
    }
}

#[derive(Serialize, Deserialize)]
struct SessionSettings {
    port_file: PathBuf,
    origin: String,
    executable: PathBuf,
    #[serde(default)]
    managed: bool,
}

const SESSION_SETTINGS_FILE: &str = "agy-cdp-session.json";

fn session_from_environment() -> Result<Option<SessionSettings>> {
    let port_file = env::var_os("AGY_PORT_FILE").filter(|value| !value.is_empty());
    let executable = env::var_os("AGY_CDP_EXECUTABLE").filter(|value| !value.is_empty());
    let origin = env::var_os("AGY_CDP_APP_ORIGIN").filter(|value| !value.is_empty());
    match (port_file, executable, origin) {
        (None, None, None) => Ok(None),
        (Some(port_file), Some(executable), Some(origin)) => Ok(Some(SessionSettings {
            port_file: port_file.into(),
            executable: executable.into(),
            managed: false,
            origin: origin
                .into_string()
                .map_err(|_| "App origin must be valid UTF-8")?,
        })),
        _ => Err("Set AGY_PORT_FILE, AGY_CDP_EXECUTABLE and AGY_CDP_APP_ORIGIN together".into()),
    }
}

fn validate_session_settings(settings: SessionSettings) -> Result<SessionSettings> {
    if !settings.port_file.is_absolute()
        || !settings.executable.is_absolute()
        || settings
            .port_file
            .file_name()
            .and_then(|name| name.to_str())
            != Some("DevToolsActivePort")
    {
        return Err("Specify absolute Antigravity executable and DevToolsActivePort paths".into());
    }
    let profile = fs::canonicalize(
        settings
            .port_file
            .parent()
            .ok_or("Missing profile directory")?,
    )?;
    if default_port_file_candidates().iter().any(|default| {
        default
            .parent()
            .and_then(|parent| fs::canonicalize(parent).ok())
            .as_deref()
            == Some(&profile)
    }) {
        return Err("CDP requires a separate Antigravity profile directory".into());
    }
    let port_file = profile.join("DevToolsActivePort");
    if let Ok(actual) = fs::canonicalize(&port_file) {
        if actual != port_file {
            return Err("DevToolsActivePort must be located inside the selected profile".into());
        }
    }
    let executable = fs::canonicalize(settings.executable)?;
    let binary_name = executable
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("");
    if !executable.is_file()
        || !["Antigravity", "Antigravity.exe"]
            .iter()
            .any(|name| binary_name.eq_ignore_ascii_case(name))
    {
        return Err("CDP executable must point to the installed Antigravity application".into());
    }
    if settings.managed {
        if !settings.origin.is_empty() {
            return Err(
                "Managed sessions discover their origin from the bundled language server".into(),
            );
        }
        managed_language_server(&executable)?;
    } else if !valid_app_origin(&settings.origin) {
        return Err(
            "AGY_CDP_APP_ORIGIN must be an HTTP(S) origin on 127.0.0.1 with an explicit port"
                .into(),
        );
    }
    Ok(SessionSettings {
        port_file,
        executable,
        origin: settings.origin,
        managed: settings.managed,
    })
}

pub fn configure_session(paths: &AppPaths) -> Result<()> {
    let settings = session_from_environment()?
        .ok_or("Set the three CDP environment variables before running configure-session")?;
    save_session_settings(paths, settings)
}

pub fn configure_managed_session(
    paths: &AppPaths,
    port_file: &Path,
    executable: &Path,
) -> Result<()> {
    save_session_settings(
        paths,
        SessionSettings {
            port_file: port_file.into(),
            origin: String::new(),
            executable: executable.into(),
            managed: true,
        },
    )
}

fn managed_language_server(executable: &Path) -> Result<PathBuf> {
    if !cfg!(windows) {
        return Err(
            "Managed Antigravity session discovery is currently supported on Windows".into(),
        );
    }
    let install_dir = executable
        .parent()
        .ok_or("Missing Antigravity installation directory")?;
    let expected = install_dir
        .join("resources")
        .join("bin")
        .join("language_server.exe");
    let server = fs::canonicalize(&expected)?;
    if server != expected || !server.is_file() {
        return Err("Managed CDP requires Antigravity's bundled language server".into());
    }
    Ok(server)
}

fn save_session_settings(paths: &AppPaths, settings: SessionSettings) -> Result<()> {
    let validated = validate_session_settings(settings)?;
    crate::config::atomic_write(
        &paths.root.join(SESSION_SETTINGS_FILE),
        &serde_json::to_vec_pretty(&validated)?,
    )
}

fn saved_session_settings(paths: &AppPaths) -> Result<Option<SessionSettings>> {
    let path = paths.root.join(SESSION_SETTINGS_FILE);
    if !path.is_file() {
        return Ok(None);
    }
    Ok(Some(serde_json::from_slice(
        &crate::builder::read_bounded_file(&path, 16 * 1024)?,
    )?))
}

pub(crate) fn read_verified_session(paths: &AppPaths) -> Result<Option<VerifiedSession>> {
    let settings = match session_from_environment()? {
        Some(value) => Some(value),
        None => saved_session_settings(paths)?,
    };
    let Some(settings) = settings else {
        return Ok(None);
    };
    let validated = validate_session_settings(settings)?;
    let language_server = validated
        .managed
        .then(|| managed_language_server(&validated.executable))
        .transpose()?;
    let Some(info) = read_port_info_from(validated.port_file) else {
        return Ok(None);
    };
    if !valid_browser_token(&info.token) {
        return Err("Invalid isolated Antigravity DevToolsActivePort record".into());
    }
    Ok(Some(VerifiedSession {
        port: info.port,
        port_file: info.port_file,
        token: info.token,
        origin: if validated.managed {
            OnceLock::new()
        } else {
            OnceLock::from(validated.origin)
        },
        browser_pid: OnceLock::new(),
        language_server,
        executable: validated.executable,
    }))
}

fn valid_app_origin(origin: &str) -> bool {
    origin
        .strip_prefix("https://127.0.0.1:")
        .or_else(|| origin.strip_prefix("http://127.0.0.1:"))
        .filter(|port| port.bytes().all(|byte| byte.is_ascii_digit()))
        .and_then(|port| port.parse::<u16>().ok())
        .is_some_and(|port| port != 0)
}

fn valid_browser_token(token: &str) -> bool {
    token.strip_prefix("/devtools/browser/").is_some_and(|id| {
        (1..=128).contains(&id.len())
            && id
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-')
    })
}

#[cfg(test)]
pub(crate) fn with_source_dir_env<R>(value: Option<&Path>, f: impl FnOnce() -> R) -> R {
    use std::ffi::OsString;
    use std::sync::Mutex;

    static LOCK: Mutex<()> = Mutex::new(());
    struct Restore(Option<OsString>);
    impl Drop for Restore {
        fn drop(&mut self) {
            match self.0.take() {
                Some(prev) => env::set_var("AGY_THEME_SOURCE_DIR", prev),
                None => env::remove_var("AGY_THEME_SOURCE_DIR"),
            }
        }
    }

    let _mutex = LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let _restore = Restore(env::var_os("AGY_THEME_SOURCE_DIR"));
    match value {
        Some(path) => env::set_var("AGY_THEME_SOURCE_DIR", path),
        None => env::remove_var("AGY_THEME_SOURCE_DIR"),
    }
    f()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn requires_a_loopback_origin_without_a_path() {
        assert!(valid_app_origin("https://127.0.0.1:3000"));
        for origin in [
            "https://localhost:3000",
            "https://127.0.0.1:3000/app",
            "https://127.0.0.1:0",
        ] {
            assert!(!valid_app_origin(origin));
        }
    }

    #[test]
    fn selected_profile_settings_can_be_loaded_after_restart() {
        let root = std::env::temp_dir().join(format!("agy-session-{}", std::process::id()));
        fs::create_dir(&root).unwrap();
        let paths = AppPaths::discover(Some(&root));
        assert!(saved_session_settings(&paths).unwrap().is_none());
        let executable = root.join("Antigravity.exe");
        fs::write(&executable, b"fixture").unwrap();
        let settings = validate_session_settings(SessionSettings {
            port_file: root.join("DevToolsActivePort"),
            origin: "https://127.0.0.1:4400".into(),
            managed: false,
            executable: executable.clone(),
        })
        .unwrap();
        let saved = paths.root.join(SESSION_SETTINGS_FILE);
        crate::config::atomic_write(&saved, &serde_json::to_vec(&settings).unwrap()).unwrap();
        let restored = saved_session_settings(&paths).unwrap().unwrap();
        assert_eq!(restored.origin, settings.origin);
        assert_eq!(restored.port_file, settings.port_file);
        assert_eq!(restored.executable, settings.executable);
        fs::remove_file(saved).unwrap();
        fs::remove_file(executable).unwrap();
        fs::remove_dir(root).unwrap();
    }

    #[test]
    #[cfg(windows)]
    fn managed_settings_pin_the_bundled_language_server() {
        let root = std::env::temp_dir().join(format!("agy-managed-{}", std::process::id()));
        let profile = root.join("profile");
        let bin = root.join("resources").join("bin");
        fs::create_dir(&root).unwrap();
        fs::create_dir(&profile).unwrap();
        fs::create_dir_all(&bin).unwrap();
        let paths = AppPaths::discover(Some(&root));
        let executable = root.join("Antigravity.exe");
        let language_server = bin.join("language_server.exe");
        fs::write(&executable, b"fixture").unwrap();
        assert!(configure_managed_session(
            &paths,
            &profile.join("DevToolsActivePort"),
            &executable
        )
        .is_err());
        fs::write(&language_server, b"fixture").unwrap();
        configure_managed_session(&paths, &profile.join("DevToolsActivePort"), &executable)
            .unwrap();
        let saved = saved_session_settings(&paths).unwrap().unwrap();
        assert!(saved.managed);
        assert!(saved.origin.is_empty());
        assert_eq!(
            saved.port_file,
            fs::canonicalize(&profile)
                .unwrap()
                .join("DevToolsActivePort")
        );
        fs::remove_file(paths.root.join(SESSION_SETTINGS_FILE)).unwrap();
        fs::remove_file(language_server).unwrap();
        fs::remove_file(executable).unwrap();
        fs::remove_dir(bin).unwrap();
        fs::remove_dir(root.join("resources")).unwrap();
        fs::remove_dir(profile).unwrap();
        fs::remove_dir(root).unwrap();
    }

    #[test]
    fn target_origin_has_an_exact_boundary() {
        let session = VerifiedSession {
            port: 9000,
            port_file: PathBuf::new(),
            token: String::new(),
            origin: OnceLock::from("https://127.0.0.1:3000".to_owned()),
            browser_pid: OnceLock::new(),
            language_server: None,
            executable: PathBuf::new(),
        };
        assert!(session.allows_url("https://127.0.0.1:3000/workbench"));
        assert!(!session.allows_url("https://127.0.0.1:30000/workbench"));
    }

    #[test]
    fn worktree_root_with_own_sources_ignores_inherited_source_env() {
        let base = std::env::temp_dir().join(format!("agy-src-env-{}", std::process::id()));
        let _ = fs::remove_dir_all(&base);
        let worktree = base.join("worktree");
        let runtime_only = base.join("runtime");
        let inherited = base.join("inherited");
        fs::create_dir_all(worktree.join("themes")).unwrap();
        fs::create_dir_all(worktree.join("engine")).unwrap();
        fs::create_dir_all(&runtime_only).unwrap();
        fs::create_dir_all(&inherited).unwrap();
        fs::write(worktree.join("themes").join("themes.json"), b"{}").unwrap();
        fs::write(worktree.join("engine").join("core.js"), b"").unwrap();

        let inherited_canon = fs::canonicalize(&inherited).unwrap();
        with_source_dir_env(Some(&inherited_canon), || {
            let wt_paths = AppPaths::discover(Some(&worktree));
            assert_eq!(
                wt_paths.themes_json,
                wt_paths.root.join("themes").join("themes.json")
            );

            let rt_paths = AppPaths::discover(Some(&runtime_only));
            assert_eq!(
                rt_paths.themes_json,
                normalize_path(inherited_canon.clone())
                    .join("themes")
                    .join("themes.json")
            );
        });
        let _ = fs::remove_dir_all(&base);
    }
}
