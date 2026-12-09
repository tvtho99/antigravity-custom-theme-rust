use crate::builder::{build_payload, payload_needs_rebuild, BuildOptions, DEFAULT_MAX_DIM};
use crate::cdp::{cleanup_open_pages_at, discover_session_pages};
use crate::channels::{channel_dist_path, ChannelId};
use crate::daemon_control::{check_legacy_pid, lock_command, request_stop, running_pid};
use crate::paths::{read_verified_session, resolve_daemon_exe, AppPaths};
use crate::sys::{process_memory_stats, spawn_detached};
use crate::Result;
use std::fs;
use std::path::Path;
#[cfg(unix)]
use std::process::Command;
use std::thread;
use std::time::Duration;

#[cfg(target_os = "macos")]
const SERVICE_LABEL: &str = "io.antigravity.custom-theme";
#[cfg(all(unix, not(target_os = "macos")))]
const SYSTEMD_UNIT: &str = "antigravity-custom-theme.service";

const INSTALL_MANIFEST: &str = "agy-installation.json";

#[cfg(any(unix, test))]
#[derive(serde::Serialize, serde::Deserialize)]
#[serde(deny_unknown_fields)]
struct NativeFileManifest {
    version: u8,
    kind: String,
    path: std::path::PathBuf,
    content: String,
}

#[cfg(any(unix, test))]
impl NativeFileManifest {
    fn new(kind: &str, path: &Path, content: &[u8]) -> Result<Self> {
        Ok(Self {
            version: 1,
            kind: kind.into(),
            path: path.into(),
            content: std::str::from_utf8(content)?.into(),
        })
    }

    fn owned_bytes(&self, kind: &str, path: &Path) -> Result<Option<Vec<u8>>> {
        if self.version != 1 || self.kind != kind || self.path != path {
            return Err("Installation manifest does not identify this service".into());
        }
        let content = read_registration_file(path)?;
        if content
            .as_ref()
            .is_some_and(|bytes| *bytes != self.content.as_bytes())
        {
            return Err("Service registration changed since installation and was preserved".into());
        }
        Ok(content)
    }
}

#[cfg(unix)]
fn installed_registration(
    paths: &AppPaths,
    kind: &str,
    path: &Path,
    expected_root: &[&str],
    marker: &str,
) -> Result<Option<Vec<u8>>> {
    match read_registration_file(&paths.root.join(INSTALL_MANIFEST))? {
        Some(json) => {
            let manifest: NativeFileManifest = serde_json::from_slice(&json)?;
            manifest.owned_bytes(kind, path)
        }
        None => read_owned_registration(path, expected_root, marker),
    }
}

#[cfg(unix)]
fn write_install_manifest(paths: &AppPaths, kind: &str, path: &Path, content: &[u8]) -> Result<()> {
    let record = NativeFileManifest::new(kind, path, content)?;
    crate::config::atomic_write(
        &paths.root.join(INSTALL_MANIFEST),
        &serde_json::to_vec_pretty(&record)?,
    )
}

#[cfg(any(unix, test))]
fn read_registration_file(path: &Path) -> Result<Option<Vec<u8>>> {
    match fs::symlink_metadata(path) {
        Ok(meta) if meta.is_file() && meta.len() <= 128 * 1024 => {}
        Ok(_) => return Err("Invalid service registration or installation manifest file".into()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(error.into()),
    }
    Ok(Some(crate::builder::read_bounded_file(path, 128 * 1024)?))
}

#[cfg(unix)]
fn restore_service_file(
    kind: &str,
    path: &Path,
    written: &[u8],
    previous: Option<&[u8]>,
) -> Result<()> {
    let replacement = NativeFileManifest::new(kind, path, written)?;
    if replacement.owned_bytes(kind, path)?.is_some() {
        if let Some(original) = previous {
            crate::config::atomic_write(path, original)?;
        } else {
            fs::remove_file(path)?;
        }
    }
    Ok(())
}

pub fn read_running_pid(paths: &AppPaths) -> Option<u32> {
    running_pid(paths).ok().flatten()
}

pub fn stop_daemon(paths: &AppPaths) -> Result<Option<u32>> {
    let _operation = lock_command(paths)?;
    request_stop(paths)
}

pub fn start_daemon(paths: &AppPaths, watch_themes: bool) -> Result<u32> {
    let _operation = lock_command(paths)?;
    start_daemon_inner(paths, watch_themes)
}

fn start_daemon_inner(paths: &AppPaths, watch_themes: bool) -> Result<u32> {
    check_legacy_pid(paths)?;
    if payload_needs_rebuild(paths) {
        println!("[agy-theme] Building dist/theme_payload.js and channel bundles...");
        let rep = build_payload(&BuildOptions {
            themes_path: paths.themes_json.clone(),
            engine_path: paths.engine_js.clone(),
            out_path: paths.payload_js.clone(),
            max_dim: DEFAULT_MAX_DIM,
        })?;
        println!(
            "[agy-theme] Built {} ({:.1} KB in {} ms) with {} theme(s) + {} channel(s).",
            rep.out_path.display(),
            rep.size_bytes as f64 / 1024.0,
            rep.elapsed_ms,
            rep.theme_names.len(),
            rep.channels.len()
        );
    }

    if let Some(old_pid) = request_stop(paths)? {
        println!("[agy-theme] Stopped previous daemon (PID {old_pid}).");
    }

    let daemon_exe = resolve_daemon_exe();
    let root_str = paths.root.to_string_lossy().to_string();
    let is_dedicated_daemon = daemon_exe
        .file_stem()
        .and_then(|s| s.to_str())
        .map(|s| s.eq_ignore_ascii_case("agy-theme-daemon"))
        .unwrap_or(false);

    let mut args: Vec<&str> = Vec::new();
    if !is_dedicated_daemon {
        args.push("daemon");
    }
    args.push("--root");
    args.push(&root_str);
    if watch_themes {
        args.push("--watch-themes");
    }

    let spawned_pid = spawn_detached(&daemon_exe, &args, &paths.root)?;

    for _ in 0..20 {
        thread::sleep(Duration::from_millis(150));
        if read_running_pid(paths) == Some(spawned_pid) {
            return Ok(spawned_pid);
        }
    }

    Err(format!(
        "Daemon did not write daemon.pid in time. Check {}",
        paths.log_file.display()
    )
    .into())
}

pub fn print_status(paths: &AppPaths) {
    println!("Root:        {}", paths.root.display());
    let payload_state = if let Ok(m) = fs::metadata(&paths.payload_js) {
        let stale_hint = if payload_needs_rebuild(paths) {
            ", stale (run 'agy-theme build' or 'agy-theme install')"
        } else {
            ""
        };
        format!("{:.1} KB{stale_hint}", m.len() as f64 / 1024.0)
    } else {
        "not built".to_string()
    };
    println!(
        "Payload:     {} ({payload_state})",
        paths.payload_js.display()
    );

    let built_channels = ChannelId::ALL
        .iter()
        .filter(|&&id| channel_dist_path(&paths.dist_channels_dir, id).is_file())
        .count();
    println!(
        "Channels:    {built_channels}/{} built",
        ChannelId::ALL.len()
    );

    let daemon = running_pid(paths);
    if let Ok(Some(pid)) = daemon {
        let mem_str = match process_memory_stats(pid) {
            Some(ms) => match ms.private_kb {
                Some(priv_kb) => format!(
                    "WorkingSet {:.2} MB | Private {:.2} MB",
                    ms.working_set_kb as f64 / 1024.0,
                    priv_kb as f64 / 1024.0
                ),
                None => format!("RSS {:.2} MB", ms.working_set_kb as f64 / 1024.0),
            },
            None => "RAM unavailable".to_string(),
        };
        println!("Daemon:      RUNNING (PID {pid} | {mem_str})");
    } else if let Err(error) = daemon {
        println!("Daemon:      {error}");
    } else {
        println!("Daemon:      STOPPED");
    }

    match read_verified_session(paths) {
        Ok(Some(info)) => match discover_session_pages(&info, Duration::from_millis(1200)) {
            Ok(pages) => println!(
                "Antigravity: CDP port {} verified ({} matching page(s))",
                info.port,
                pages.len()
            ),
            Err(_) => println!("Antigravity: waiting for the configured CDP process"),
        },
        Ok(None) => {
            println!("Antigravity: waiting for an isolated profile (see configure-session)")
        }
        Err(error) => println!("Antigravity: {error}"),
    }
}

pub fn install(paths: &AppPaths, no_startup: bool, watch_themes: bool) -> Result<()> {
    let _operation = lock_command(paths)?;
    check_legacy_pid(paths)?;
    if !paths.payload_js.is_file() || (paths.themes_json.is_file() && paths.engine_js.is_file()) {
        println!("[install] Building dist/theme_payload.js and channel bundles...");
        let rep = build_payload(&BuildOptions {
            themes_path: paths.themes_json.clone(),
            engine_path: paths.engine_js.clone(),
            out_path: paths.payload_js.clone(),
            max_dim: DEFAULT_MAX_DIM,
        })?;
        println!(
            "[install] Built {} ({:.1} KB in {} ms) with {} theme(s) + {} channel(s).",
            rep.out_path.display(),
            rep.size_bytes as f64 / 1024.0,
            rep.elapsed_ms,
            rep.theme_names.len(),
            rep.channels.len()
        );
    }

    #[cfg(windows)]
    {
        install_windows(paths, no_startup, watch_themes)?;
        report_legacy_debug_shortcuts();
    }

    #[cfg(target_os = "macos")]
    {
        install_macos(paths, no_startup, watch_themes)?;
    }

    #[cfg(all(unix, not(target_os = "macos")))]
    {
        install_linux(paths, no_startup, watch_themes)?;
    }

    Ok(())
}

pub fn uninstall(paths: &AppPaths) -> Result<()> {
    uninstall_with_options(paths, false)
}

pub fn uninstall_with_options(paths: &AppPaths, no_startup: bool) -> Result<()> {
    let _operation = lock_command(paths)?;
    check_legacy_pid(paths)?;
    if !no_startup {
        remove_autostart(paths)?;
    }
    let shutdown = request_stop(paths);
    #[cfg(unix)]
    if !no_startup {
        let record = paths.root.join(INSTALL_MANIFEST);
        if read_registration_file(&record)?.is_some() {
            fs::remove_file(record)?;
        }
    }

    if let Some(pid) = shutdown? {
        println!("[uninstall] Stopped daemon PID {pid}.");
    } else {
        println!("[uninstall] No active daemon running.");
    }

    match cleanup_open_pages_at(paths) {
        Ok(0) => println!("[uninstall] No open Antigravity CDP pages to clear."),
        Ok(n) => println!("[uninstall] Cleared theme from {n} open Antigravity page(s)."),
        Err(e) => println!("[uninstall] CDP cleanup skipped ({e})."),
    }

    #[cfg(windows)]
    report_legacy_debug_shortcuts();
    if no_startup {
        println!("[uninstall] Session removed. Existing startup registrations and theme settings were retained.");
    } else {
        println!("[uninstall] Daemon registration removed. Theme settings were retained.");
    }
    Ok(())
}

#[cfg(windows)]
fn report_legacy_debug_shortcuts() {
    let discovery = r#"
$ErrorActionPreference = 'Stop'
$wsh = New-Object -ComObject WScript.Shell
$places = @(
    [Environment]::GetFolderPath('DesktopDirectory'),
    [Environment]::GetFolderPath('Programs'),
    [Environment]::GetFolderPath('Startup'),
    (Join-Path ([Environment]::GetFolderPath('ApplicationData')) 'Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar')
)
foreach ($directory in ($places | Select-Object -Unique)) {
    if (!$directory -or !(Test-Path -LiteralPath $directory -PathType Container)) { continue }
    Get-ChildItem -LiteralPath $directory -Recurse -File -Filter '*.lnk' -ErrorAction SilentlyContinue | ForEach-Object {
        try {
            $shortcut = $wsh.CreateShortcut($_.FullName)
            if ([IO.Path]::GetFileName($shortcut.TargetPath) -ieq 'Antigravity.exe' -and $shortcut.Arguments -match '(?:^|\s)--remote-debugging-port=0(?:\s|$)') {
                [Console]::WriteLine($_.FullName)
            }
        } catch {}
    }
}
"#;
    if let Ok(output) = std::process::Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-Command", discovery])
        .output()
    {
        if output.status.success() {
            for shortcut in String::from_utf8_lossy(&output.stdout).lines() {
                println!(
                    "[Antigravity] Review previously enabled CDP flag on shortcut: {shortcut}"
                );
            }
        }
    }
}

#[cfg(windows)]
const WIN_TASK_NAME: &str = "AntigravityCustomTheme";

#[cfg(windows)]
fn install_windows(paths: &AppPaths, no_startup: bool, watch_themes: bool) -> Result<()> {
    if no_startup {
        let pid = start_daemon_inner(paths, watch_themes)?;
        println!(
            "[install] Daemon PID {pid}. Existing startup registrations were left as configured."
        );
        return Ok(());
    }

    let daemon = resolve_daemon_exe();
    let root = paths.root.to_string_lossy();
    let root_argument = root.replace('/', "\\");
    let trailing = root_argument.ends_with('\\');
    let escaped_root = if trailing {
        format!("{root_argument}\\")
    } else {
        root_argument
    };
    let prefix = daemon_command_prefix(&daemon);
    let watch = if watch_themes { " --watch-themes" } else { "" };
    let arguments = format!("{prefix}--root \"{escaped_root}\"{watch}");
    windows_registration(paths, "check", &daemon, &arguments, false)?;
    let was_running = request_stop(paths)?.is_some();
    let output = windows_registration(paths, "install", &daemon, &arguments, was_running)?;
    println!("[install] {output}");
    Ok(())
}

#[cfg(windows)]
fn windows_registration(
    paths: &AppPaths,
    mode: &str,
    daemon: &Path,
    arguments: &str,
    was_running: bool,
) -> Result<String> {
    let output = std::process::Command::new("powershell.exe")
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            include_str!("install-windows.ps1"),
        ])
        .env("AGY_INSTALL_TASK", WIN_TASK_NAME)
        .env("AGY_INSTALL_DAEMON", daemon)
        .env("AGY_INSTALL_ARGS", arguments)
        .env("AGY_INSTALL_ROOT", &paths.root)
        .env("AGY_INSTALL_MANIFEST", paths.root.join(INSTALL_MANIFEST))
        .env("AGY_INSTALL_MODE", mode)
        .env(
            "AGY_INSTALL_WAS_RUNNING",
            if was_running { "1" } else { "0" },
        )
        .output()?;
    if !output.status.success() {
        return Err(format!(
            "Windows startup {mode} failed: {}",
            String::from_utf8_lossy(&output.stderr).trim()
        )
        .into());
    }
    Ok(String::from_utf8_lossy(&output.stdout).trim().to_owned())
}

fn daemon_command_prefix(executable: &Path) -> &'static str {
    if executable
        .file_stem()
        .and_then(|s| s.to_str())
        .is_some_and(|name| name.eq_ignore_ascii_case("agy-theme-daemon"))
    {
        ""
    } else {
        "daemon "
    }
}

#[cfg(target_os = "macos")]
fn install_macos(paths: &AppPaths, no_startup: bool, watch_themes: bool) -> Result<()> {
    if no_startup {
        let pid = start_daemon_inner(paths, watch_themes)?;
        println!("[install] Rust daemon running (PID {pid}).");
        return Ok(());
    }
    let daemon_exe = resolve_daemon_exe();
    let prefix = daemon_command_prefix(&daemon_exe);
    let fallback_arg = if prefix.is_empty() {
        ""
    } else {
        "        <string>daemon</string>\n"
    };
    let home = std::env::var("HOME").unwrap_or_else(|_| ".".into());
    let plist_dir = Path::new(&home).join("Library").join("LaunchAgents");
    fs::create_dir_all(&plist_dir)?;
    let plist_path = plist_dir.join(format!("{SERVICE_LABEL}.plist"));
    let ownership = format!(
        "<string>{}</string>",
        xml_text(&paths.root.to_string_lossy())
    );
    let previous = installed_registration(
        paths,
        "launchd",
        &plist_path,
        &[&ownership],
        &format!("<string>{SERVICE_LABEL}</string>"),
    )?;

    let extra_arg = if watch_themes {
        "        <string>--watch-themes</string>\n"
    } else {
        ""
    };
    let plist = format!(
        r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>{SERVICE_LABEL}</string>
    <key>ProgramArguments</key>
    <array>
        <string>{}</string>
{fallback_arg}        <string>--root</string>
        <string>{}</string>
{extra_arg}    </array>
    <key>WorkingDirectory</key>
    <string>{}</string>
    <key>RunAtLoad</key>
    <true/>
    <key>KeepAlive</key>
    <dict><key>SuccessfulExit</key><false/></dict>
    <key>StandardOutPath</key>
    <string>{}</string>
    <key>StandardErrorPath</key>
    <string>{}</string>
</dict>
</plist>
"#,
        xml_text(&daemon_exe.to_string_lossy()),
        xml_text(&paths.root.to_string_lossy()),
        xml_text(&paths.root.to_string_lossy()),
        xml_text(&paths.log_file.to_string_lossy()),
        xml_text(&paths.log_file.to_string_lossy()),
    );
    let was_loaded = previous.is_some()
        && Command::new("launchctl")
            .args(["list", SERVICE_LABEL])
            .output()?
            .status
            .success();
    request_stop(paths)?;
    let plist_arg = plist_path.to_string_lossy();
    if was_loaded {
        require_success(
            Command::new("launchctl").args(["unload", &plist_arg]),
            "launchctl unload",
        )?;
    }
    let published = crate::config::atomic_write(&plist_path, plist.as_bytes());
    let result = match published {
        Ok(()) => {
            let result = require_success(
                Command::new("launchctl").args(["load", "-w", &plist_arg]),
                "launchctl load",
            )
            .and_then(|_| wait_for_daemon(paths))
            .and_then(|pid| {
                write_install_manifest(paths, "launchd", &plist_path, plist.as_bytes())?;
                Ok(pid)
            });
            if result.is_err() {
                NativeFileManifest::new("launchd", &plist_path, plist.as_bytes())?
                    .owned_bytes("launchd", &plist_path)?;
                if Command::new("launchctl")
                    .args(["list", SERVICE_LABEL])
                    .output()?
                    .status
                    .success()
                {
                    require_success(
                        Command::new("launchctl").args(["unload", &plist_arg]),
                        "launchctl rollback unload",
                    )?;
                }
                restore_service_file(
                    "launchd",
                    &plist_path,
                    plist.as_bytes(),
                    previous.as_deref(),
                )?;
            }
            result
        }
        Err(error) => Err(error),
    };
    match result {
        Ok(pid) => println!("[install] LaunchAgent started daemon PID {pid}"),
        Err(error) => {
            if previous.is_some() && was_loaded {
                require_success(
                    Command::new("launchctl").args(["load", "-w", &plist_arg]),
                    "launchctl rollback load",
                )?;
            }
            return Err(error);
        }
    }
    Ok(())
}

#[cfg(target_os = "macos")]
fn xml_text(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
}

#[cfg(unix)]
fn require_success(command: &mut std::process::Command, label: &str) -> Result<()> {
    let result = command.output()?;
    if !result.status.success() {
        return Err(format!(
            "{label} failed: {}",
            String::from_utf8_lossy(&result.stderr).trim()
        )
        .into());
    }
    Ok(())
}

#[cfg(any(unix, test))]
fn read_owned_registration(
    path: &Path,
    expected_root: &[&str],
    project_marker: &str,
) -> Result<Option<Vec<u8>>> {
    let Some(config) = read_registration_file(path)? else {
        return Ok(None);
    };
    let text = std::str::from_utf8(&config)?;
    let lines = || text.lines().map(str::trim);
    if !lines().any(|line| expected_root.contains(&line))
        || !lines().any(|line| line == project_marker)
    {
        return Err("Service registration belongs to another installation".into());
    }
    Ok(Some(config))
}

#[cfg(unix)]
fn wait_for_daemon(paths: &AppPaths) -> Result<u32> {
    for _ in 0..20 {
        if let Some(pid) = read_running_pid(paths) {
            return Ok(pid);
        }
        thread::sleep(Duration::from_millis(150));
    }
    Err("Service manager did not start a verified theme daemon".into())
}

#[cfg(all(unix, not(target_os = "macos")))]
fn unit_path() -> std::path::PathBuf {
    let xdg = std::env::var_os("XDG_CONFIG_HOME")
        .filter(|value| !value.is_empty())
        .map(std::path::PathBuf::from)
        .unwrap_or_else(|| {
            Path::new(&std::env::var_os("HOME").unwrap_or_default()).join(".config")
        });
    xdg.join("systemd").join("user").join(SYSTEMD_UNIT)
}

#[cfg(any(all(unix, not(target_os = "macos")), test))]
fn systemd_path(path: &Path) -> Result<String> {
    let value = path.to_str().ok_or("Service path must be valid UTF-8")?;
    if value.chars().any(char::is_control) {
        return Err("Service path contains a control character".into());
    }
    let value = value
        .replace('\\', "\\\\")
        .replace('"', "\\\"")
        .replace('%', "%%");
    Ok(format!("\"{value}\""))
}

#[cfg(any(all(unix, not(target_os = "macos")), test))]
fn systemd_working_directory(path: &Path) -> Result<String> {
    let value = path
        .to_str()
        .ok_or("Working directory must be valid UTF-8")?;
    if !value.starts_with('/') || value.chars().any(char::is_control) || value.trim() != value {
        return Err("Invalid systemd working directory".into());
    }
    Ok(value.replace('%', "%%"))
}

#[cfg(all(unix, not(target_os = "macos")))]
fn install_linux(paths: &AppPaths, no_startup: bool, watch_themes: bool) -> Result<()> {
    if no_startup {
        let pid = start_daemon_inner(paths, watch_themes)?;
        println!("[install] Rust daemon running (PID {pid}).");
        return Ok(());
    }
    let has_systemd = Command::new("systemctl")
        .args(["--user", "show-environment"])
        .output()
        .is_ok_and(|out| out.status.success());
    if !has_systemd {
        let pid = start_daemon_inner(paths, watch_themes)?;
        println!("[install] systemd --user unavailable; started detached Rust daemon (PID {pid}).");
        return Ok(());
    }

    let daemon_exe = resolve_daemon_exe();
    let prefix = daemon_command_prefix(&daemon_exe);
    let exe = systemd_path(&daemon_exe)?;
    let root = systemd_path(&paths.root)?;
    let working_directory = systemd_working_directory(&paths.root)?;
    let watch = if watch_themes { " --watch-themes" } else { "" };
    let unit = format!(
        "[Unit]\nDescription=Antigravity Custom Theme Rust Daemon\nAfter=graphical-session.target\n\n[Service]\nType=simple\nWorkingDirectory={working_directory}\nExecStart=:{exe} {prefix}--root {root}{watch}\nRestart=on-failure\nRestartSec=3\n\n[Install]\nWantedBy=default.target\n",
    );
    let unit_path = unit_path();
    let expected_root = format!("WorkingDirectory={working_directory}");
    let quoted_root = format!("WorkingDirectory={root}");
    let legacy_root = format!("WorkingDirectory={}", paths.root.display());
    let previous = installed_registration(
        paths,
        "systemd",
        &unit_path,
        &[&expected_root, &quoted_root, &legacy_root],
        "Description=Antigravity Custom Theme Rust Daemon",
    )?;
    let previously_running = previous.is_some()
        && Command::new("systemctl")
            .args(["--user", "is-active", "--quiet", SYSTEMD_UNIT])
            .status()
            .is_ok_and(|status| status.success());
    let previously_enabled = previous.is_some()
        && Command::new("systemctl")
            .args(["--user", "is-enabled", "--quiet", SYSTEMD_UNIT])
            .status()
            .is_ok_and(|status| status.success());
    request_stop(paths)?;
    if previous.is_some() {
        require_success(
            Command::new("systemctl").args(["--user", "stop", SYSTEMD_UNIT]),
            "systemctl stop",
        )?;
    }
    let published = crate::config::atomic_write(&unit_path, unit.as_bytes());
    let result = match published {
        Ok(()) => {
            let result = require_success(
                Command::new("systemctl").args(["--user", "daemon-reload"]),
                "systemctl daemon-reload",
            )
            .and_then(|_| {
                require_success(
                    Command::new("systemctl").args(["--user", "enable", "--now", SYSTEMD_UNIT]),
                    "systemctl enable --now",
                )
            })
            .and_then(|_| wait_for_daemon(paths))
            .and_then(|pid| {
                write_install_manifest(paths, "systemd", &unit_path, unit.as_bytes())?;
                Ok(pid)
            });
            if result.is_err() {
                NativeFileManifest::new("systemd", &unit_path, unit.as_bytes())?
                    .owned_bytes("systemd", &unit_path)?;
                let cleanup = require_success(
                    Command::new("systemctl").args(["--user", "disable", "--now", SYSTEMD_UNIT]),
                    "systemctl rollback disable --now",
                );
                restore_service_file("systemd", &unit_path, unit.as_bytes(), previous.as_deref())?;
                require_success(
                    Command::new("systemctl").args(["--user", "daemon-reload"]),
                    "systemctl rollback daemon-reload",
                )?;
                if previously_enabled {
                    require_success(
                        Command::new("systemctl").args(["--user", "enable", SYSTEMD_UNIT]),
                        "systemctl rollback enable",
                    )?;
                }
                cleanup?;
            }
            result
        }
        Err(error) => Err(error),
    };
    match result {
        Ok(pid) => println!("[install] systemd started daemon PID {pid}"),
        Err(error) => {
            if previous.is_some() && previously_running {
                require_success(
                    Command::new("systemctl").args(["--user", "start", SYSTEMD_UNIT]),
                    "systemctl rollback start",
                )?;
            }
            return Err(error);
        }
    }
    Ok(())
}

fn remove_autostart(paths: &AppPaths) -> Result<()> {
    #[cfg(windows)]
    windows_registration(paths, "uninstall", &resolve_daemon_exe(), "", false)?;
    #[cfg(target_os = "macos")]
    {
        use std::process::Command;
        let home = std::env::var("HOME").unwrap_or_else(|_| ".".into());
        let plist = Path::new(&home)
            .join("Library")
            .join("LaunchAgents")
            .join(format!("{SERVICE_LABEL}.plist"));
        let root = xml_text(&paths.root.to_string_lossy());
        if installed_registration(
            paths,
            "launchd",
            &plist,
            &[&format!("<string>{root}</string>")],
            &format!("<string>{SERVICE_LABEL}</string>"),
        )?
        .is_some()
        {
            let loaded = Command::new("launchctl")
                .args(["list", SERVICE_LABEL])
                .output()?
                .status
                .success();
            if loaded {
                require_success(
                    Command::new("launchctl").args(["unload", &plist.to_string_lossy()]),
                    "launchctl unload",
                )?;
            }
            fs::remove_file(plist)?;
        }
    }

    #[cfg(all(unix, not(target_os = "macos")))]
    {
        use std::process::Command;
        let unit = unit_path();
        let root = systemd_working_directory(&paths.root)?;
        let quoted_root = systemd_path(&paths.root)?;
        let legacy_root = format!("WorkingDirectory={}", paths.root.display());
        if installed_registration(
            paths,
            "systemd",
            &unit,
            &[
                &format!("WorkingDirectory={root}"),
                &format!("WorkingDirectory={quoted_root}"),
                &legacy_root,
            ],
            "Description=Antigravity Custom Theme Rust Daemon",
        )?
        .is_some()
        {
            require_success(
                Command::new("systemctl").args(["--user", "disable", "--now", SYSTEMD_UNIT]),
                "systemctl disable --now",
            )?;
            fs::remove_file(unit)?;
            require_success(
                Command::new("systemctl").args(["--user", "daemon-reload"]),
                "systemctl daemon-reload",
            )?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn systemd_paths_keep_spaces_and_escape_specifiers() {
        assert_eq!(
            systemd_path(Path::new("/some path/theme%copy")).unwrap(),
            r#""/some path/theme%%copy""#
        );
        assert!(systemd_path(Path::new("bad\npath")).is_err());
        assert_eq!(
            systemd_working_directory(Path::new("/some path/theme%copy")).unwrap(),
            "/some path/theme%%copy"
        );
    }

    #[test]
    fn ownership_requires_both_root_and_project_marker() {
        let location =
            std::env::temp_dir().join(format!("agy-service-test-{}.unit", std::process::id()));
        let own =
            b"Description=Antigravity Custom Theme Rust Daemon\nWorkingDirectory=/fixture/root\n";
        fs::write(&location, own).unwrap();
        let owned = read_owned_registration(
            &location,
            &["WorkingDirectory=/fixture/root"],
            "Description=Antigravity Custom Theme Rust Daemon",
        )
        .unwrap();
        assert_eq!(owned.as_deref(), Some(own.as_slice()));
        assert!(read_owned_registration(
            &location,
            &["WorkingDirectory=/fixture/root"],
            "Description=Another app"
        )
        .is_err());
        assert!(read_owned_registration(
            &location,
            &["WorkingDirectory=/different/root"],
            "Description=Antigravity Custom Theme Rust Daemon"
        )
        .is_err());
        fs::remove_file(location).unwrap();
    }

    #[test]
    fn legacy_pid_is_not_daemon_identity() {
        let root = std::env::temp_dir().join(format!("agy-legacy-pid-{}", std::process::id()));
        fs::create_dir(&root).unwrap();
        let mut paths = AppPaths::discover(Some(&root));
        paths.pid_file = root.join("daemon.pid");
        fs::write(&paths.pid_file, std::process::id().to_string()).unwrap();
        let actual = read_running_pid(&paths);
        fs::remove_file(&paths.pid_file).unwrap();
        fs::remove_dir(&root).unwrap();
        assert_eq!(actual, None);
    }

    #[test]
    fn recorded_service_contents_detect_argument_drift() {
        let location =
            std::env::temp_dir().join(format!("agy-manifest-drift-{}.unit", std::process::id()));
        let original = b"ExecStart=/usr/bin/theme --root /fixture/root\n";
        fs::write(&location, original).unwrap();
        let manifest = NativeFileManifest::new("systemd", &location, original).unwrap();
        assert_eq!(
            manifest
                .owned_bytes("systemd", &location)
                .unwrap()
                .as_deref(),
            Some(original.as_slice())
        );
        fs::write(
            &location,
            b"ExecStart=/usr/bin/theme --root /fixture/root --watch-themes\n",
        )
        .unwrap();
        assert!(manifest.owned_bytes("systemd", &location).is_err());
        assert!(location.exists());
        fs::remove_file(location).unwrap();
    }
}
