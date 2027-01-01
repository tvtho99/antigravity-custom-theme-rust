use crate::config::is_safe_local_video_path;
use crate::media_server::{verify_magic_bytes, MAX_VIDEO_BYTES};
use crate::rpc::inline_diff::is_sensitive_path;
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PickVideoOutcome {
    Selected(String),
    Canceled,
    Error(String),
}

impl PickVideoOutcome {
    pub fn into_json(self) -> Value {
        match self {
            Self::Selected(path) => json!({ "ok": true, "canceled": false, "path": path }),
            Self::Canceled => json!({ "ok": true, "canceled": true, "path": "" }),
            Self::Error(error) => json!({ "ok": false, "error": error }),
        }
    }
}

/// Resolves a safe, existing initial directory from the user's current video path input.
pub(crate) fn initial_video_dir(current_path: Option<&str>) -> Option<PathBuf> {
    let raw = current_path?.trim();
    if raw.is_empty()
        || raw.len() > 512
        || raw.chars().any(char::is_control)
        || raw.starts_with(r"\\")
        || raw.starts_with("//")
    {
        return None;
    }
    let path = Path::new(raw);
    let candidate = if path.is_dir() { path } else { path.parent()? };
    if candidate.as_os_str().is_empty() {
        return None;
    }
    let canon = fs::canonicalize(candidate).ok()?;
    if is_sensitive_path(&canon) || !canon.is_dir() {
        return None;
    }
    Some(candidate.to_path_buf())
}

/// Validates a path chosen via the native file dialog while preserving the non-verbatim string
/// expected by `config::is_safe_local_video_path` (avoiding Windows `\\?\` canonical prefixes).
pub(crate) fn validate_picked_video_path(raw: &str) -> Result<String, &'static str> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("empty_path");
    }
    if trimmed.starts_with(r"\\") || trimmed.starts_with("//") {
        return Err("unc_path");
    }
    if trimmed.len() > 512 || trimmed.chars().any(char::is_control) {
        return Err("invalid_video_path");
    }
    let lower = trimmed.to_ascii_lowercase();
    let mime = if lower.ends_with(".mp4") {
        "video/mp4"
    } else if lower.ends_with(".webm") {
        "video/webm"
    } else {
        return Err("unsupported_extension");
    };
    if !is_safe_local_video_path(trimmed) {
        return Err("invalid_video_path");
    }
    let canon = fs::canonicalize(Path::new(trimmed)).map_err(|_| "file_not_found")?;
    if is_sensitive_path(&canon) {
        return Err("blocked_path");
    }
    let meta = fs::metadata(&canon).map_err(|_| "file_not_found")?;
    if !meta.is_file() {
        return Err("invalid_media_file");
    }
    if meta.len() == 0 {
        return Err("invalid_media_file");
    }
    if meta.len() > MAX_VIDEO_BYTES {
        return Err("media_too_large");
    }
    verify_magic_bytes(&canon, mime).map_err(|_| "invalid_video_header")?;
    Ok(trimmed.to_string())
}

/// Opens the native OS file explorer dialog filtered to `.mp4` and `.webm` videos.
pub fn pick_video_file(current_path: Option<&str>) -> PickVideoOutcome {
    let initial_dir = initial_video_dir(current_path);
    match open_native_video_dialog(initial_dir.as_deref()) {
        PickVideoOutcome::Selected(raw) => match validate_picked_video_path(&raw) {
            Ok(valid) => PickVideoOutcome::Selected(valid),
            Err(code) => PickVideoOutcome::Error(code.to_string()),
        },
        other => other,
    }
}

pub fn pick_video_response(current_path: Option<&str>) -> Value {
    pick_video_file(current_path).into_json()
}

#[cfg(windows)]
fn open_native_video_dialog(initial_dir: Option<&Path>) -> PickVideoOutcome {
    use std::ffi::OsStr;
    use std::iter::once;
    use std::mem::{size_of, zeroed};
    use std::os::windows::ffi::OsStrExt;
    use std::ptr;
    use windows_sys::Win32::Foundation::{HWND, RECT};
    use windows_sys::Win32::System::Com::{
        CoInitializeEx, CoUninitialize, COINIT_APARTMENTTHREADED, COINIT_DISABLE_OLE1DDE,
    };
    use windows_sys::Win32::UI::Controls::Dialogs::{
        CommDlgExtendedError, GetOpenFileNameW, OFN_DONTADDTORECENT, OFN_EXPLORER,
        OFN_FILEMUSTEXIST, OFN_HIDEREADONLY, OFN_NOCHANGEDIR, OFN_PATHMUSTEXIST, OPENFILENAMEW,
    };
    use windows_sys::Win32::UI::HiDpi::{
        SetThreadDpiAwarenessContext, DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DestroyWindow, GetForegroundWindow, GetWindowRect, WS_EX_TOOLWINDOW,
        WS_EX_TOPMOST, WS_POPUP,
    };

    const S_OK: i32 = 0;
    const S_FALSE: i32 = 1;

    struct ComGuard(bool);
    impl Drop for ComGuard {
        fn drop(&mut self) {
            if self.0 {
                unsafe { CoUninitialize() };
            }
        }
    }

    struct OwnerGuard(HWND);
    impl Drop for OwnerGuard {
        fn drop(&mut self) {
            if !self.0.is_null() {
                unsafe {
                    DestroyWindow(self.0);
                }
            }
        }
    }

    fn to_wide_null(s: &str) -> Vec<u16> {
        OsStr::new(s).encode_wide().chain(once(0)).collect()
    }

    unsafe {
        // Render the Explorer dialog crisply at per-monitor DPI on this picker thread only.
        SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);

        let hr = CoInitializeEx(
            ptr::null(),
            (COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE) as u32,
        );
        let _com = ComGuard(hr == S_OK || hr == S_FALSE);

        // Use a local invisible topmost owner positioned over the active window so the dialog
        // appears reliably above Antigravity on Windows 11 without disabling a foreign HWND.
        let (mut cx, mut cy) = (0i32, 0i32);
        let fg = GetForegroundWindow();
        if !fg.is_null() {
            let mut rect: RECT = zeroed();
            if GetWindowRect(fg, &mut rect) != 0 {
                cx = rect.left + (rect.right - rect.left) / 2;
                cy = rect.top + (rect.bottom - rect.top) / 2;
            }
        }
        let class_name = to_wide_null("STATIC");
        let empty = to_wide_null("");
        let owner = CreateWindowExW(
            WS_EX_TOPMOST | WS_EX_TOOLWINDOW,
            class_name.as_ptr(),
            empty.as_ptr(),
            WS_POPUP,
            cx,
            cy,
            0,
            0,
            ptr::null_mut(),
            ptr::null_mut(),
            ptr::null_mut(),
            ptr::null(),
        );
        let _owner_guard = OwnerGuard(owner);

        // Double-null-terminated Win32 filter string.
        let filter: Vec<u16> = "Video files (*.mp4;*.webm)\0*.mp4;*.webm\0\0"
            .encode_utf16()
            .collect();
        let title = to_wide_null("Select Video Wallpaper (.mp4 / .webm)");
        let initial_dir_w = initial_dir.map(|d| {
            d.as_os_str()
                .encode_wide()
                .chain(once(0))
                .collect::<Vec<u16>>()
        });
        let mut file_buf = vec![0u16; 4096];

        let mut ofn: OPENFILENAMEW = zeroed();
        ofn.lStructSize = size_of::<OPENFILENAMEW>() as u32;
        ofn.hwndOwner = owner;
        ofn.lpstrFilter = filter.as_ptr();
        ofn.nFilterIndex = 1;
        ofn.lpstrFile = file_buf.as_mut_ptr();
        ofn.nMaxFile = file_buf.len() as u32;
        ofn.lpstrTitle = title.as_ptr();
        ofn.lpstrInitialDir = initial_dir_w
            .as_ref()
            .map_or(ptr::null(), |buf| buf.as_ptr());
        ofn.Flags = OFN_EXPLORER
            | OFN_FILEMUSTEXIST
            | OFN_PATHMUSTEXIST
            | OFN_NOCHANGEDIR
            | OFN_HIDEREADONLY
            | OFN_DONTADDTORECENT;

        if GetOpenFileNameW(&mut ofn) != 0 {
            let end = file_buf
                .iter()
                .position(|&ch| ch == 0)
                .unwrap_or(file_buf.len());
            match String::from_utf16(&file_buf[..end]) {
                Ok(path) if !path.trim().is_empty() => PickVideoOutcome::Selected(path),
                Ok(_) => PickVideoOutcome::Canceled,
                Err(_) => PickVideoOutcome::Error("invalid_video_path".to_string()),
            }
        } else {
            let err = CommDlgExtendedError();
            if err == 0 {
                PickVideoOutcome::Canceled
            } else {
                PickVideoOutcome::Error(format!("dialog_failed_{err:#x}"))
            }
        }
    }
}

#[cfg(target_os = "macos")]
fn open_native_video_dialog(initial_dir: Option<&Path>) -> PickVideoOutcome {
    use std::process::Command;

    let mut cmd = Command::new("osascript");
    if let Some(dir) = initial_dir {
        cmd.args([
            "-e",
            "on run argv",
            "-e",
            "set startDir to POSIX file (item 1 of argv)",
            "-e",
            "POSIX path of (choose file with prompt \"Select Video Wallpaper (.mp4 / .webm)\" default location startDir of type {\"public.mpeg-4\", \"org.webmproject.webm\"})",
            "-e",
            "end run",
            "--",
        ])
        .arg(dir);
    } else {
        cmd.args([
            "-e",
            "POSIX path of (choose file with prompt \"Select Video Wallpaper (.mp4 / .webm)\" of type {\"public.mpeg-4\", \"org.webmproject.webm\"})",
        ]);
    }

    match cmd.output() {
        Ok(out) if out.status.success() => {
            let path = String::from_utf8_lossy(&out.stdout).trim().to_string();
            if path.is_empty() {
                PickVideoOutcome::Canceled
            } else {
                PickVideoOutcome::Selected(path)
            }
        }
        Ok(out) => {
            let stderr = String::from_utf8_lossy(&out.stderr);
            if stderr.contains("-128") || stderr.to_ascii_lowercase().contains("canceled") {
                PickVideoOutcome::Canceled
            } else {
                PickVideoOutcome::Error("dialog_failed".to_string())
            }
        }
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
            PickVideoOutcome::Error("file_dialog_unavailable".to_string())
        }
        Err(_) => PickVideoOutcome::Error("dialog_failed".to_string()),
    }
}

#[cfg(all(unix, not(target_os = "macos")))]
fn open_native_video_dialog(initial_dir: Option<&Path>) -> PickVideoOutcome {
    use std::process::Command;

    let mut zenity = Command::new("zenity");
    zenity
        .arg("--file-selection")
        .arg("--title=Select Video Wallpaper (.mp4 / .webm)")
        .arg("--file-filter=Video files (*.mp4 *.webm) | *.mp4 *.webm *.MP4 *.WEBM");
    if let Some(dir) = initial_dir {
        let mut prefix = dir.as_os_str().to_os_string();
        if !dir.to_string_lossy().ends_with('/') {
            prefix.push("/");
        }
        let mut flag = std::ffi::OsString::from("--filename=");
        flag.push(prefix);
        zenity.arg(flag);
    }

    match zenity.output() {
        Ok(out) if out.status.success() => {
            let path = String::from_utf8_lossy(&out.stdout).trim().to_string();
            return if path.is_empty() {
                PickVideoOutcome::Canceled
            } else {
                PickVideoOutcome::Selected(path)
            };
        }
        Ok(out) if out.status.code() == Some(1) => return PickVideoOutcome::Canceled,
        Ok(_) => return PickVideoOutcome::Error("dialog_failed".to_string()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
        Err(_) => return PickVideoOutcome::Error("dialog_failed".to_string()),
    }

    let mut kdialog = Command::new("kdialog");
    kdialog.arg("--getopenfilename");
    if let Some(dir) = initial_dir {
        kdialog.arg(dir);
    } else if let Some(home) = std::env::var_os("HOME") {
        kdialog.arg(home);
    } else {
        kdialog.arg(".");
    }
    kdialog.arg("*.mp4 *.webm *.MP4 *.WEBM|Video files (*.mp4, *.webm)");

    match kdialog.output() {
        Ok(out) if out.status.success() => {
            let path = String::from_utf8_lossy(&out.stdout).trim().to_string();
            if path.is_empty() {
                PickVideoOutcome::Canceled
            } else {
                PickVideoOutcome::Selected(path)
            }
        }
        Ok(out) if out.status.code() == Some(1) => PickVideoOutcome::Canceled,
        Ok(_) => PickVideoOutcome::Error("dialog_failed".to_string()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
            PickVideoOutcome::Error("file_dialog_unavailable".to_string())
        }
        Err(_) => PickVideoOutcome::Error("dialog_failed".to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("agy-picker-{tag}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn validates_local_video_files_and_preserves_non_verbatim_path() {
        let dir = temp_dir("valid");
        let mp4 = dir.join("clip.MP4");
        let mut mp4_bytes = vec![0x00, 0x00, 0x00, 0x18, b'f', b't', b'y', b'p'];
        mp4_bytes.extend_from_slice(b"isom0123456789");
        fs::write(&mp4, &mp4_bytes).unwrap();

        let webm = dir.join("loop.webm");
        fs::write(
            &webm,
            [0x1A, 0x45, 0xDF, 0xA3, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00],
        )
        .unwrap();

        let fake = dir.join("fake.mp4");
        fs::write(&fake, b"not a real mp4 file").unwrap();

        let txt = dir.join("notes.txt");
        fs::write(&txt, b"hello world").unwrap();

        let empty = dir.join("empty.mp4");
        fs::write(&empty, b"").unwrap();

        let raw_mp4 = mp4.to_string_lossy().into_owned();
        let ok_mp4 = validate_picked_video_path(&format!("  {raw_mp4}  ")).unwrap();
        assert_eq!(ok_mp4, raw_mp4);
        assert!(!ok_mp4.starts_with(r"\\?\"));

        let raw_webm = webm.to_string_lossy().into_owned();
        assert_eq!(validate_picked_video_path(&raw_webm).unwrap(), raw_webm);

        assert_eq!(
            validate_picked_video_path(fake.to_str().unwrap()),
            Err("invalid_video_header")
        );
        assert_eq!(
            validate_picked_video_path(txt.to_str().unwrap()),
            Err("unsupported_extension")
        );
        assert_eq!(
            validate_picked_video_path(empty.to_str().unwrap()),
            Err("invalid_media_file")
        );
        assert_eq!(validate_picked_video_path(""), Err("empty_path"));
        assert_eq!(
            validate_picked_video_path(r"\\evil\share\bg.mp4"),
            Err("unc_path")
        );
        assert_eq!(
            validate_picked_video_path("//evil/share/bg.mp4"),
            Err("unc_path")
        );
        assert_eq!(
            validate_picked_video_path("C:\\a\nb.mp4"),
            Err("invalid_video_path")
        );
        let missing = dir.join("missing.mp4");
        assert_eq!(
            validate_picked_video_path(missing.to_str().unwrap()),
            Err("file_not_found")
        );

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn resolves_initial_dir_safely() {
        let dir = temp_dir("initdir");
        let mp4 = dir.join("bg.mp4");
        fs::write(&mp4, b"0000ftypisom").unwrap();

        assert_eq!(initial_video_dir(mp4.to_str()), Some(dir.clone()));
        assert_eq!(initial_video_dir(dir.to_str()), Some(dir.clone()));
        assert_eq!(initial_video_dir(Some("")), None);
        assert_eq!(initial_video_dir(None), None);
        assert_eq!(initial_video_dir(Some(r"\\evil\share\bg.mp4")), None);
        assert_eq!(initial_video_dir(Some("//evil/share/bg.mp4")), None);
        assert_eq!(initial_video_dir(Some("C:\\a\nb.mp4")), None);
        let missing = dir.join("nope").join("bg.mp4");
        assert_eq!(initial_video_dir(missing.to_str()), None);

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn outcome_json_matches_rpc_contract() {
        assert_eq!(
            PickVideoOutcome::Selected("D:\\bg.mp4".into()).into_json(),
            json!({ "ok": true, "canceled": false, "path": "D:\\bg.mp4" })
        );
        assert_eq!(
            PickVideoOutcome::Canceled.into_json(),
            json!({ "ok": true, "canceled": true, "path": "" })
        );
        assert_eq!(
            PickVideoOutcome::Error("dialog_already_open".into()).into_json(),
            json!({ "ok": false, "error": "dialog_already_open" })
        );
    }
}
