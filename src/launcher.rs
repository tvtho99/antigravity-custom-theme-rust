use crate::builder::{build_payload, payload_needs_rebuild, BuildOptions, DEFAULT_MAX_DIM};
use crate::config::is_reparse_point;
use crate::installer::{read_running_pid, start_daemon, stop_daemon};
use crate::paths::{configure_managed_session, AppPaths};
use crate::Result;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

const SETTINGS_FILE: &str = "agy-launcher.json";

#[derive(Deserialize, Serialize)]
struct Launcher {
    owner_sid: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    test_sid: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    user: Option<String>,
    executable: PathBuf,
}

#[derive(Deserialize)]
struct Account {
    machine: String,
    sid: String,
    target_sid: String,
    local_data: PathBuf,
}

fn system_program(program: &str) -> Result<PathBuf> {
    let windows =
        std::env::var_os("SystemRoot").ok_or("Windows system directory is unavailable")?;
    Ok(PathBuf::from(windows).join("System32").join(program))
}

fn account(username: &str) -> Result<Account> {
    let script = r#"
$ErrorActionPreference = 'Stop'
$machine = [Environment]::MachineName
$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$target = ''
if ($env:AGY_EXPECTED_LOCAL_USER) {
    $selected = [Security.Principal.NTAccount]::new($machine, $env:AGY_EXPECTED_LOCAL_USER)
    $target = $selected.Translate([Security.Principal.SecurityIdentifier]).Value
}
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
@{ machine = $machine; sid = $identity.User.Value; target_sid = $target;
    local_data = [Environment]::GetFolderPath('LocalApplicationData') } | ConvertTo-Json -Compress
"#;
    let mut command = Command::new(system_program("WindowsPowerShell/v1.0/powershell.exe")?);
    use std::os::windows::process::CommandExt;
    command.creation_flags(0x0800_0000);
    let result = command
        .args(["-NoProfile", "-NonInteractive", "-Command", script])
        .env("AGY_EXPECTED_LOCAL_USER", username)
        .output()?;
    if !result.status.success() {
        return Err("Unable to resolve the current or selected local Windows account".into());
    }
    Ok(serde_json::from_slice(&result.stdout)?)
}

fn qualified_user(machine: &str, username: &str) -> Option<String> {
    if !(1..=64).contains(&username.len())
        || username.trim() != username
        || !username
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b' ' | b'-' | b'_' | b'.'))
        || !username.bytes().any(|byte| byte.is_ascii_alphanumeric())
        || machine.is_empty()
        || !machine
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-')
    {
        return None;
    }
    Some(format!(r"{machine}\{username}"))
}

fn valid_sid(sid: &str) -> bool {
    sid.strip_prefix("S-1-").is_some_and(|rest| {
        rest.split('-')
            .all(|part| !part.is_empty() && part.bytes().all(|byte| byte.is_ascii_digit()))
    })
}

fn quote_windows_path(path: &str) -> String {
    let trailing = path.bytes().rev().take_while(|byte| *byte == b'\\').count();
    format!("\"{path}{}\"", "\\".repeat(trailing))
}

fn has_bettergravity_runtime(directory: &Path) -> Result<bool> {
    let metadata = match fs::symlink_metadata(directory) {
        Ok(metadata) => metadata,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(false),
        Err(error) => return Err(error.into()),
    };
    if !metadata.is_dir() || is_reparse_point(&metadata) {
        return Ok(true);
    }
    // BetterGravity's uninstaller can leave its original-app backups here.
    for entry in fs::read_dir(directory)? {
        let entry = entry?;
        if entry.file_name() != "backups" {
            return Ok(true);
        }
        let metadata = entry.metadata()?;
        if !metadata.is_dir() || is_reparse_point(&metadata) {
            return Ok(true);
        }
    }
    Ok(false)
}

fn clean_executable(executable: &Path) -> Result<PathBuf> {
    if !executable.is_absolute() {
        return Err("Specify an absolute path to a clean Antigravity.exe installation".into());
    }
    let executable = fs::canonicalize(executable)?;
    if !executable.is_file()
        || !executable
            .file_name()
            .and_then(|name| name.to_str())
            .is_some_and(|name| name.eq_ignore_ascii_case("Antigravity.exe"))
    {
        return Err("The selected executable must be Antigravity.exe".into());
    }
    let resources = executable
        .parent()
        .ok_or("The executable has no installation directory")?
        .join("resources");
    if !resources.join("app.asar").is_file()
        || !resources.join("bin/language_server.exe").is_file()
        || resources.join("_app.asar").exists()
        || has_bettergravity_runtime(&resources.join(".bettergravity"))?
    {
        return Err("Select a clean Antigravity installation with its bundled language server; wrapped packages are unsupported".into());
    }
    Ok(executable)
}

pub fn configure_launcher(paths: &AppPaths, username: &str, executable: &Path) -> Result<()> {
    qualified_user("LOCAL", username)
        .ok_or("Specify an unqualified local Windows test username")?;
    let identity = account(username)?;
    let user =
        qualified_user(&identity.machine, username).ok_or("Invalid local Windows username")?;
    if !valid_sid(&identity.sid)
        || !valid_sid(&identity.target_sid)
        || identity.sid == identity.target_sid
    {
        return Err(
            "Select a separate Windows test account from the account configuring the launcher"
                .into(),
        );
    }
    let settings = Launcher {
        owner_sid: identity.sid,
        test_sid: Some(identity.target_sid),
        user: Some(user),
        executable: clean_executable(executable)?,
    };
    save_launcher(paths, &settings)
}

pub fn configure_current_account_launcher(paths: &AppPaths, executable: &Path) -> Result<()> {
    let settings = Launcher {
        owner_sid: account("")?.sid,
        test_sid: None,
        user: None,
        executable: clean_executable(executable)?,
    };
    save_launcher(paths, &settings)
}

fn save_launcher(paths: &AppPaths, settings: &Launcher) -> Result<()> {
    crate::config::atomic_write(
        &paths.root.join(SETTINGS_FILE),
        &serde_json::to_vec_pretty(settings)?,
    )
}

fn run_as_user<'a>(
    settings: &'a Launcher,
    machine: &str,
    current_sid: &str,
) -> Result<Option<&'a str>> {
    if !valid_sid(&settings.owner_sid) {
        return Err("Invalid launcher owner SID".into());
    }
    match (settings.test_sid.as_deref(), settings.user.as_deref()) {
        (None, None) if current_sid == settings.owner_sid => Ok(None),
        (Some(test_sid), Some(user))
            if valid_sid(test_sid)
                && test_sid != settings.owner_sid
                && user
                    .split_once('\\')
                    .is_some_and(|(configured_machine, username)| {
                        configured_machine.eq_ignore_ascii_case(machine)
                            && qualified_user(machine, username).is_some()
                    }) =>
        {
            if current_sid == test_sid {
                Ok(None)
            } else if current_sid == settings.owner_sid {
                Ok(Some(user))
            } else {
                Err("Launcher configuration does not authorize this Windows account".into())
            }
        }
        _ => Err("Launcher configuration does not authorize this Windows account".into()),
    }
}

pub fn launch(paths: &AppPaths) -> Result<()> {
    let manifest = paths.root.join(SETTINGS_FILE);
    let identity = account("")?;
    let settings: Launcher = match fs::symlink_metadata(&manifest) {
        Ok(metadata) if metadata.is_file() && !is_reparse_point(&metadata) => {
            serde_json::from_slice(&crate::builder::read_bounded_file(&manifest, 16 * 1024)?)?
        }
        Ok(_) => return Err("Launcher settings must be a regular file".into()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            let executable = identity
                .local_data
                .join("Programs/antigravity/Antigravity.exe");
            if !executable.is_file() {
                return Err("Antigravity was not found in LocalAppData. Run configure-launcher --app <absolute path to Antigravity.exe>".into());
            }
            let executable = clean_executable(&executable)?;
            return launch_in_account(paths, &identity, &executable, false);
        }
        Err(error) => return Err(error.into()),
    };
    let user = run_as_user(&settings, &identity.machine, &identity.sid)?;
    let executable = clean_executable(&settings.executable)?;
    let Some(user) = user else {
        return launch_in_account(paths, &identity, &executable, settings.test_sid.is_some());
    };

    let cli = std::env::current_exe()?;
    let cli = cli
        .to_str()
        .ok_or("Launcher binary path must be valid Unicode")?;
    let root = paths
        .root
        .to_str()
        .ok_or("Launcher root path must be valid Unicode")?;
    let child_command = format!(
        "{} --root {} launch",
        quote_windows_path(cli),
        quote_windows_path(root)
    );
    let status = Command::new(system_program("runas.exe")?)
        .arg("/profile")
        .arg(format!("/user:{user}"))
        .arg(child_command)
        .status()?;
    if !status.success() {
        return Err("Windows could not start the launcher under the selected test account".into());
    }
    Ok(())
}

fn launch_in_account(
    paths: &AppPaths,
    account: &Account,
    executable: &Path,
    separate_account: bool,
) -> Result<()> {
    if !account.local_data.is_absolute() {
        return Err("The Windows account is missing its LocalAppData directory".into());
    }
    let local_data = fs::canonicalize(&account.local_data)?;
    let isolated = child_directory(&local_data, "AntigravityCustomTheme")?;
    let profile = child_directory(&isolated, "profile")?;
    let state = if separate_account {
        child_directory(&isolated, "runtime")?
    } else {
        paths.root.clone()
    };

    for key in [
        "AGY_PORT_FILE",
        "AGY_CDP_EXECUTABLE",
        "AGY_CDP_APP_ORIGIN",
        "AGY_CONFIG_PATH",
    ] {
        std::env::remove_var(key);
    }
    std::env::set_var("AGY_THEME_SOURCE_DIR", &paths.root);
    let runtime = AppPaths::discover(Some(&state));
    configure_managed_session(&runtime, &profile.join("DevToolsActivePort"), executable)?;

    let started_here = read_running_pid(&runtime).is_none();
    if started_here {
        start_daemon(&runtime, true)?;
    } else if runtime.themes_json.is_file()
        && runtime.engine_js.is_file()
        && payload_needs_rebuild(&runtime)
    {
        let rep = build_payload(&BuildOptions {
            themes_path: runtime.themes_json.clone(),
            engine_path: runtime.engine_js.clone(),
            out_path: runtime.payload_js.clone(),
            max_dim: DEFAULT_MAX_DIM,
        })?;
        println!(
            "[launch] Rebuilt stale payload ({:.1} KB + {} channels in {} ms).",
            rep.size_bytes as f64 / 1024.0,
            rep.channels.len(),
            rep.elapsed_ms
        );
    }
    if let Err(error) = ensure_default_sidebar_grouping(&profile) {
        eprintln!("[launch] Warning: could not seed default sidebar grouping: {error}");
    }
    let profile_argument = {
        let mut argument = std::ffi::OsString::from("--user-data-dir=");
        argument.push(profile);
        argument
    };
    let launched = Command::new(executable)
        .current_dir(&isolated)
        .arg(profile_argument)
        .arg("--remote-debugging-address=127.0.0.1")
        .arg("--remote-debugging-port=0")
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .spawn();
    if let Err(error) = launched {
        if started_here {
            stop_daemon(&runtime)?;
        }
        return Err(error.into());
    }
    println!("[launch] Opened Antigravity with the dedicated theme profile.");
    Ok(())
}

fn ensure_default_sidebar_grouping(profile: &Path) -> Result<()> {
    const STORAGE_FILE: &str = "app_storage.json";
    const GROUP_BY_KEY: &str = "projectsGroupBy";
    const DEFAULT_GROUP_BY: &str = "project";

    let storage_path = profile.join(STORAGE_FILE);
    let mut storage = match fs::symlink_metadata(&storage_path) {
        Ok(metadata) if metadata.is_file() && !is_reparse_point(&metadata) => {
            let raw = crate::builder::read_bounded_file(&storage_path, 16 * 1024 * 1024)?;
            let parsed: serde_json::Value = serde_json::from_slice(&raw)?;
            match parsed {
                serde_json::Value::Object(map) => map,
                _ => return Err("Theme profile app storage must be a JSON object".into()),
            }
        }
        Ok(_) => return Err("Theme profile app storage must be a regular file".into()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => serde_json::Map::new(),
        Err(error) => return Err(error.into()),
    };

    let has_grouping = storage
        .get(GROUP_BY_KEY)
        .and_then(serde_json::Value::as_str)
        .is_some_and(|value| !value.trim().is_empty());
    if has_grouping {
        return Ok(());
    }

    storage.insert(
        GROUP_BY_KEY.to_owned(),
        serde_json::Value::String(DEFAULT_GROUP_BY.to_owned()),
    );
    crate::config::atomic_write(&storage_path, &serde_json::to_vec(&storage)?)
}

fn child_directory(parent: &Path, name: &str) -> Result<PathBuf> {
    let path = parent.join(name);
    match fs::create_dir(&path) {
        Ok(()) => {}
        Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => {}
        Err(error) => return Err(error.into()),
    }
    let resolved = fs::canonicalize(&path)?;
    if resolved.parent() != Some(parent) || resolved != path || !resolved.is_dir() {
        return Err("Theme profile directories cannot be redirected".into());
    }
    Ok(resolved)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn launcher_authorizes_only_the_configured_accounts() {
        let owner = "S-1-5-21-10";
        let tester = "S-1-5-21-11";
        let mut settings = Launcher {
            owner_sid: owner.into(),
            test_sid: None,
            user: None,
            executable: PathBuf::new(),
        };
        assert_eq!(run_as_user(&settings, "TEST-PC", owner).unwrap(), None);
        assert!(run_as_user(&settings, "TEST-PC", tester).is_err());

        settings.test_sid = Some(tester.into());
        assert!(run_as_user(&settings, "TEST-PC", owner).is_err());
        settings.user = Some(r"TEST-PC\Tester".into());
        assert_eq!(
            run_as_user(&settings, "TEST-PC", owner).unwrap(),
            Some(r"TEST-PC\Tester")
        );
        assert_eq!(run_as_user(&settings, "TEST-PC", tester).unwrap(), None);
        assert!(run_as_user(&settings, "OTHER-PC", tester).is_err());
        assert!(run_as_user(&settings, "TEST-PC", "S-1-5-21-12").is_err());
        settings.test_sid = Some(owner.into());
        assert!(run_as_user(&settings, "TEST-PC", owner).is_err());
    }

    #[test]
    fn accepts_bettergravity_backups_and_refuses_a_wrapped_package() {
        let base =
            std::env::temp_dir().join(format!("agy-launcher-package-{}", std::process::id()));
        fs::create_dir(&base).unwrap();
        let resources = base.join("resources");
        let binary_dir = resources.join("bin");
        fs::create_dir_all(&binary_dir).unwrap();
        let exe = base.join("Antigravity.exe");
        let archive = resources.join("app.asar");
        let language_server = binary_dir.join("language_server.exe");
        for fixture in [&exe, &archive, &language_server] {
            fs::write(fixture, b"metadata fixture").unwrap();
        }
        assert!(clean_executable(&exe).is_ok());
        let bettergravity = resources.join(".bettergravity");
        let backups = bettergravity.join("backups");
        fs::create_dir_all(&backups).unwrap();
        let after_uninstall = clean_executable(&exe);
        let runtime = bettergravity.join("runtime");
        fs::create_dir(&runtime).unwrap();
        let with_runtime = clean_executable(&exe);
        fs::remove_dir(&runtime).unwrap();
        let wrapper = resources.join("_app.asar");
        fs::write(&wrapper, b"metadata fixture").unwrap();
        let with_wrapper = clean_executable(&exe);
        for fixture in [&wrapper, &language_server, &archive, &exe] {
            fs::remove_file(fixture).unwrap();
        }
        for directory in [&backups, &bettergravity, &binary_dir, &resources, &base] {
            fs::remove_dir(directory).unwrap();
        }
        assert!(after_uninstall.is_ok(), "{after_uninstall:?}");
        assert!(with_runtime.is_err());
        assert!(with_wrapper.is_err());
    }

    #[test]
    fn runas_only_accepts_a_local_user_and_quotes_paths() {
        assert_eq!(
            qualified_user("TEST-PC", "Test User").as_deref(),
            Some("TEST-PC\\Test User")
        );
        for user in [".\\Other", "Admin\" /savecred", "/netonly", " test", ""] {
            assert!(qualified_user("TEST-PC", user).is_none());
        }
        assert_eq!(
            quote_windows_path(r"C:\theme with spaces\"),
            "\"C:\\theme with spaces\\\\\""
        );
    }

    #[test]
    fn seeds_projects_sidebar_grouping_only_when_missing() {
        let base =
            std::env::temp_dir().join(format!("agy-launcher-sidebar-{}", std::process::id()));
        let _ = fs::remove_dir_all(&base);
        fs::create_dir_all(&base).unwrap();
        let storage_path = base.join("app_storage.json");

        ensure_default_sidebar_grouping(&base).unwrap();
        let created: serde_json::Value =
            serde_json::from_slice(&fs::read(&storage_path).unwrap()).unwrap();
        assert_eq!(created["projectsGroupBy"], "project");

        fs::write(&storage_path, r#"{"sidebarWidth":"269"}"#).unwrap();
        ensure_default_sidebar_grouping(&base).unwrap();
        let merged: serde_json::Value =
            serde_json::from_slice(&fs::read(&storage_path).unwrap()).unwrap();
        assert_eq!(merged["sidebarWidth"], "269");
        assert_eq!(merged["projectsGroupBy"], "project");

        fs::write(
            &storage_path,
            r#"{"projectsGroupBy":"status","sidebarWidth":"280"}"#,
        )
        .unwrap();
        ensure_default_sidebar_grouping(&base).unwrap();
        let preserved: serde_json::Value =
            serde_json::from_slice(&fs::read(&storage_path).unwrap()).unwrap();
        assert_eq!(preserved["projectsGroupBy"], "status");
        assert_eq!(preserved["sidebarWidth"], "280");

        let _ = fs::remove_dir_all(&base);
    }
}
