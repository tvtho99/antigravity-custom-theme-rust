use crate::builder::validate_raster_data_uri;
use crate::sys::try_exclusive_lock;
use crate::{utc_timestamp, Result};
use serde_json::{Map, Value};
use std::fs::{self, File, OpenOptions};
use std::io::{self, Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

const MAX_LOG_BYTES: u64 = 256 * 1024;
pub const MAX_CONFIG_BYTES: usize = 24 * 1024 * 1024;
static TEMP_SERIAL: AtomicU64 = AtomicU64::new(0);

fn is_boolean_field(key: &str) -> bool {
    matches!(
        key,
        "wpEnabled"
            | "showQuotaSidebar"
            | "showQuotaTitlebar"
            | "autoRotate"
            | "compactSidebar"
            | "showAiCard"
            | "mascotHabitat"
            | "mascotHop"
            | "mascotThemeTint"
            | "workbenchEnhancer"
            | "contextMenu"
            | "smoothCaret"
            | "streamFade"
            | "codeLigatures"
            | "projectPartitions"
            | "inlineDiff"
            | "periodicPicker"
            | "effortSlider"
            | "effortMemory"
            | "videoWallpaper"
            | "videoWallpaperHideStatic"
            | "contextVial"
            | "customCssEnabled"
            | "compactChat"
            | "userBubbleTint"
            | "composerWorkingBeam"
            | "composerQuotaHalo"
            | "sidebarRunningBeam"
            | "taskbarBadge"
            | "keepTurnOutline"
            | "pinOverview"
            | "strictInputFocus"
            | "sshCommandPaste"
            | "pasteCollapse"
            | "largeFileDrop"
            | "transcriptSearch"
            | "markdownExport"
            | "telemetryBar"
            | "telemetryShowTtft"
            | "hostPerf"
            | "batterySaver"
            | "contextGuard"
            | "composerDrafts"
            | "convWidthEnabled"
    )
}

fn is_hex_color(raw: &str) -> bool {
    let bytes = raw.trim().as_bytes();
    bytes.len() == 7 && bytes[0] == b'#' && bytes[1..].iter().all(u8::is_ascii_hexdigit)
}

/// Validates and canonicalizes a Pixel Companions roster spec:
/// `"off"`, `"crab"`, `"minis"`, `"quad"`, `"quad-minis"`, or `"r:[ckdw][0-4](,...) (+m)"`.
pub fn normalize_mascot_spec(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    if trimmed == "dual" {
        return Some("crab".to_string());
    }
    if matches!(trimmed, "off" | "crab" | "minis" | "quad" | "quad-minis") {
        return Some(trimmed.to_string());
    }
    let body = trimmed.strip_prefix("r:")?;
    if body.is_empty() || body.len() > 32 {
        return None;
    }
    let (species_part, has_minis) = match body.strip_suffix("+m") {
        Some(prefix) => (prefix, true),
        None => (body, false),
    };
    let mut counts = [0u8; 4]; // [c, k, d, w]
    let mut seen = [false; 4];
    let mut raw_total = 0u8;
    let mut total = 0u8;
    if !species_part.is_empty() {
        for tok in species_part.split(',') {
            let bytes = tok.as_bytes();
            if bytes.len() != 2 {
                return None;
            }
            let idx = match bytes[0] {
                b'c' => 0,
                b'k' => 1,
                b'd' => 2,
                b'w' => 3,
                _ => return None,
            };
            if seen[idx] || !bytes[1].is_ascii_digit() {
                return None;
            }
            let cnt = bytes[1] - b'0';
            if cnt > 4 {
                return None;
            }
            seen[idx] = true;
            raw_total = raw_total.saturating_add(cnt);
            let clamped = u8::from(cnt > 0);
            counts[idx] = clamped;
            total = total.saturating_add(clamped);
        }
    }
    if raw_total > 6 || total > 4 {
        return None;
    }
    if total == 0 && !has_minis {
        return Some("off".to_string());
    }
    if counts == [1, 1, 0, 0] {
        return Some(if has_minis { "minis" } else { "crab" }.to_string());
    }
    if counts == [1, 1, 1, 1] {
        return Some(if has_minis { "quad-minis" } else { "quad" }.to_string());
    }
    let mut parts = Vec::with_capacity(4);
    for (idx, code) in ['c', 'k', 'd', 'w'].iter().enumerate() {
        if counts[idx] > 0 {
            parts.push(format!("{code}{}", counts[idx]));
        }
    }
    let mut out = String::from("r:");
    out.push_str(&parts.join(","));
    if has_minis {
        out.push_str("+m");
    }
    Some(out)
}

/// Validates a custom CSS font-family list against CSS injection tokens.
pub fn is_safe_font_custom(raw: &str) -> bool {
    if raw.len() > 160 {
        return false;
    }
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return true;
    }
    let lower = trimmed.to_ascii_lowercase();
    if [
        "url(",
        "expression(",
        "@import",
        "@charset",
        "@font-face",
        "@media",
        "@layer",
        "javascript:",
        "data:",
    ]
    .iter()
    .any(|bad| lower.contains(bad))
    {
        return false;
    }
    if trimmed.chars().any(|ch| {
        ch.is_control()
            || matches!(
                ch,
                ';' | '{' | '}' | '(' | ')' | '\\' | '<' | '>' | '`' | '$' | '"' | '\''
            )
    }) {
        return false;
    }
    let mut count = 0usize;
    for seg in trimmed.split(',') {
        let item = seg.trim();
        if item.is_empty() {
            continue;
        }
        count += 1;
        if count > 8 || item.len() > 64 {
            return false;
        }
        if !item
            .chars()
            .all(|c| c.is_alphanumeric() || matches!(c, ' ' | '-' | '_' | '.'))
        {
            return false;
        }
    }
    true
}

pub(crate) fn is_safe_local_video_path(raw: &str) -> bool {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return true;
    }
    if trimmed.len() > 512 || trimmed.chars().any(char::is_control) {
        return false;
    }
    if trimmed.starts_with(r"\\") || trimmed.starts_with("//") {
        return false;
    }
    let lower = trimmed.to_ascii_lowercase();
    lower.ends_with(".mp4") || lower.ends_with(".webm")
}

fn validate_fields(fields: &Map<String, Value>, legacy: bool) -> Result<()> {
    for (key, value) in fields {
        let valid = match key.as_str() {
            "themeName" | "bubbleName" => value.as_str().is_some_and(|name| {
                !name.trim().is_empty() && name.len() <= 128 && !name.chars().any(char::is_control)
            }),
            "inputStyle" => matches!(
                value.as_str(),
                Some(
                    "sync"
                        | "double_gold"
                        | "glass"
                        | "minimal"
                        | "yn_kataware"
                        | "yn_tiamat"
                        | "yn_musubi"
                        | "yn_horizon"
                        | "yn_shrine"
                        | "yn_itomori"
                )
            ),
            "dimming" => matches!(value.as_u64(), Some(15..=92)),
            "glassBlur" => matches!(value.as_u64(), Some(0..=16)),
            "avatarSize" => matches!(value.as_u64(), Some(22..=52)),
            "avatarRadius" => matches!(value.as_u64(), Some(0..=50)),
            "autoRotateMin" => matches!(value.as_u64(), Some(0 | 2 | 5 | 10 | 15 | 30)),
            "quotaSyncSeconds" => matches!(value.as_u64(), Some(30 | 60 | 180 | 300 | 900 | 1800)),
            "mascot" => value
                .as_str()
                .is_some_and(|s| normalize_mascot_spec(s).is_some()),
            "mascotHabitatMode" => matches!(
                value.as_str(),
                Some(
                    "auto"
                        | "lamp"
                        | "lantern"
                        | "candle"
                        | "campfire"
                        | "crystal"
                        | "starjar"
                        | "cactus"
                        | "hourglass"
                        | "coffee"
                        | "books"
                        | "vinyl"
                )
            ),
            "mascotStickerMode" => matches!(value.as_str(), Some("coexist" | "replace")),
            "mascotScale" => matches!(value.as_u64(), Some(2..=4)),
            "chatFont" => matches!(
                value.as_str(),
                Some("default" | "system-sans" | "inter" | "noto-sans" | "custom")
            ),
            "codeFont" => matches!(
                value.as_str(),
                Some("default" | "jetbrains" | "cascadia" | "sfmono" | "custom")
            ),
            "chatFontCustom" | "codeFontCustom" => value.as_str().is_some_and(is_safe_font_custom),
            "cornerStyle" => matches!(value.as_str(), Some("sharp" | "balanced" | "soft")),
            "videoWallpaperPath" => value.as_str().is_some_and(is_safe_local_video_path),
            "convOverlay" => matches!(value.as_u64(), Some(0..=100)),
            "convWidth" => matches!(value.as_u64(), Some(30..=100)),
            "fontWeight" => matches!(value.as_u64(), Some(0 | 300 | 400 | 500 | 600 | 700)),
            "userBubblePreset" => matches!(
                value.as_str(),
                Some("accent" | "slate" | "ocean" | "sage" | "sand" | "plum" | "custom")
            ),
            "userBubbleColor" => value.as_str().is_some_and(is_hex_color),
            "userBubbleStrength" => matches!(value.as_u64(), Some(10..=100)),
            "composerWorkingBeamPalette" => matches!(
                value.as_str(),
                Some("gemini" | "aurora" | "colorful" | "neon" | "accent" | "quota")
            ),
            "composerWorkingBeamSpeed" => matches!(value.as_u64(), Some(25..=200)),
            "composerQuotaHaloWindow" => {
                matches!(value.as_str(), Some("auto" | "5h" | "weekly"))
            }
            "composerQuotaHaloTone" => matches!(value.as_str(), Some("semantic" | "monochrome")),
            "sidebarRunningBeamStyle" => matches!(
                value.as_str(),
                Some("sweep" | "pulse-inner" | "pulse-outside")
            ),
            "sidebarProjectLimit" => {
                matches!(value.as_i64(), Some(-1 | 0 | 1 | 2 | 3 | 4 | 5 | 10))
            }
            "pasteCollapseThreshold" => matches!(value.as_u64(), Some(200..=100_000)),
            "performanceMode" => matches!(
                value.as_str(),
                Some("auto" | "performance" | "balanced" | "quality")
            ),
            "telemetryQuotaMode" => matches!(value.as_str(), Some("compact" | "both")),
            "telemetryVialMode" => matches!(value.as_str(), Some("bar" | "vial")),
            "language" => matches!(value.as_str(), Some("en" | "vi")),
            "compactThreshold" => matches!(value.as_u64(), Some(60..=95)),
            "customWp" | "userAvatar" | "agentAvatar" => value.as_str().is_some_and(|image| {
                image.is_empty()
                    || (key != "customWp" && image == "none")
                    || (legacy && image.starts_with("https://"))
                    || validate_raster_data_uri(image).is_ok()
            }),
            _ if is_boolean_field(key) => value.is_boolean(),
            _ => return Err("Unknown theme configuration field".into()),
        };
        if !valid {
            return Err(format!("Invalid theme configuration field: {key}").into());
        }
    }
    Ok(())
}

fn parse_map(raw: &str, legacy: bool) -> Result<Map<String, Value>> {
    if raw.len() > MAX_CONFIG_BYTES {
        return Err("Theme configuration exceeds 24 MiB".into());
    }
    let Value::Object(mut fields) = serde_json::from_str(raw)? else {
        return Err("Theme configuration must be a JSON object".into());
    };
    if legacy {
        for (key, value) in &mut fields {
            let Some(text) = value.as_str() else {
                continue;
            };
            if matches!(
                key.as_str(),
                "dimming"
                    | "glassBlur"
                    | "avatarSize"
                    | "avatarRadius"
                    | "autoRotateMin"
                    | "quotaSyncSeconds"
                    | "mascotScale"
                    | "convOverlay"
                    | "convWidth"
                    | "fontWeight"
                    | "userBubbleStrength"
                    | "composerWorkingBeamSpeed"
                    | "pasteCollapseThreshold"
                    | "compactThreshold"
            ) {
                if let Ok(number) = text.parse::<u64>() {
                    *value = Value::from(number);
                }
            } else if key == "sidebarProjectLimit" {
                if let Ok(number) = text.parse::<i64>() {
                    *value = Value::from(number);
                }
            } else if is_boolean_field(key) {
                if let Ok(flag) = text.parse::<bool>() {
                    *value = Value::from(flag);
                }
            }
        }
    }
    validate_fields(&fields, legacy)?;
    Ok(fields)
}

pub fn parse_config_patch(raw: &str) -> Result<Map<String, Value>> {
    parse_map(raw, false)
}

pub fn load_config(path: &Path) -> Result<Map<String, Value>> {
    require_regular_destination(path)?;
    let file = match File::open(path) {
        Ok(file) => file,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(Map::new()),
        Err(error) => return Err(error.into()),
    };
    let mut raw = String::new();
    file.take(MAX_CONFIG_BYTES as u64 + 1)
        .read_to_string(&mut raw)?;
    parse_map(&raw, true)
}

pub fn read_config(path: &Path) -> Map<String, Value> {
    load_config(path).unwrap_or_default()
}

pub fn save_config_merge(path: &Path, incoming: &Map<String, Value>) -> Result<Map<String, Value>> {
    validate_fields(incoming, false)?;
    let path = normalized_output_path(path)?;
    let lock_path = add_suffix(&path, ".lock");
    require_regular_destination(&lock_path)?;
    let lock = OpenOptions::new()
        .create(true)
        .truncate(false)
        .read(true)
        .write(true)
        .open(lock_path)?;
    let deadline = Instant::now() + Duration::from_secs(2);
    while !try_exclusive_lock(&lock)? {
        if Instant::now() >= deadline {
            return Err("Timed out waiting for theme configuration lock".into());
        }
        std::thread::sleep(Duration::from_millis(15));
    }

    let mut merged = load_config(&path)?;
    merged.extend(
        incoming
            .iter()
            .map(|(key, value)| (key.clone(), value.clone())),
    );
    let json = serde_json::to_vec_pretty(&merged)?;
    if json.len() > MAX_CONFIG_BYTES {
        return Err("Theme configuration exceeds 24 MiB".into());
    }
    atomic_write(&path, &json)?;
    Ok(merged)
}

fn add_suffix(path: &Path, suffix: &str) -> PathBuf {
    let mut name = path.as_os_str().to_os_string();
    name.push(suffix);
    name.into()
}

fn normalized_output_path(path: &Path) -> Result<PathBuf> {
    let file = path
        .file_name()
        .ok_or("Output path must have a file name")?;
    let parent = path
        .parent()
        .filter(|parent| !parent.as_os_str().is_empty())
        .unwrap_or(Path::new("."));
    fs::create_dir_all(parent)?;
    Ok(fs::canonicalize(parent)?.join(file))
}

fn require_regular_destination(path: &Path) -> Result<()> {
    match fs::symlink_metadata(path) {
        Ok(metadata) if metadata.is_file() && !is_reparse_point(&metadata) => Ok(()),
        Ok(_) => Err("Output path must name a regular file".into()),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(error.into()),
    }
}

#[cfg(windows)]
pub(crate) fn is_reparse_point(metadata: &fs::Metadata) -> bool {
    use std::os::windows::fs::MetadataExt;
    const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x400;
    metadata.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT != 0
}

#[cfg(not(windows))]
pub(crate) fn is_reparse_point(_metadata: &fs::Metadata) -> bool {
    false
}

pub fn atomic_write(path: &Path, bytes: &[u8]) -> Result<()> {
    let path = normalized_output_path(path)?;
    require_regular_destination(&path)?;
    let serial = TEMP_SERIAL.fetch_add(1, Ordering::Relaxed);
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    let temporary = path.with_file_name(format!(
        ".agy-theme-{}-{stamp}-{serial}.tmp",
        std::process::id()
    ));
    let mut options = OpenOptions::new();
    options.write(true).create_new(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    let mut file = options.open(&temporary)?;
    let flushed = file.write_all(bytes).and_then(|()| file.sync_all());
    drop(file);
    if let Err(error) = flushed.and_then(|()| fs::rename(&temporary, &path)) {
        let _ = fs::remove_file(temporary);
        return Err(error.into());
    }
    Ok(())
}

pub fn append_log(log_file: &Path, msg: &str, echo_stdout: bool) {
    let line = format!("[{}] {}\n", utc_timestamp(), msg);
    if let Ok(meta) = fs::metadata(log_file) {
        if meta.len() > MAX_LOG_BYTES {
            let _ = fs::write(log_file, b"");
        }
    }
    if let Ok(mut f) = OpenOptions::new().create(true).append(true).open(log_file) {
        let _ = f.write_all(line.as_bytes());
    }
    if echo_stdout {
        let _ = std::io::stdout().write_all(line.as_bytes());
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn rejects_invalid_config_patch_before_writing() {
        let path =
            std::env::temp_dir().join(format!("agy-config-invalid-{}.json", std::process::id()));
        let invalid = json!({"wpEnabled": "yes", "avatarSize": 100});
        assert!(save_config_merge(&path, invalid.as_object().unwrap()).is_err());
        assert!(!path.exists());
    }

    #[test]
    fn keeps_existing_invalid_config_on_merge_error() {
        let path =
            std::env::temp_dir().join(format!("agy-config-corrupt-{}.json", std::process::id()));
        fs::write(&path, b"{").unwrap();
        let patch = json!({"dimming": 60});
        let result = save_config_merge(&path, patch.as_object().unwrap());
        let current = fs::read(&path).unwrap();
        fs::remove_file(&path).unwrap();
        assert!(result.is_err());
        assert_eq!(current, b"{");
    }

    #[test]
    fn concurrent_merges_preserve_different_fields() {
        let path =
            std::env::temp_dir().join(format!("agy-config-parallel-{}.json", std::process::id()));
        let barrier = std::sync::Barrier::new(2);
        std::thread::scope(|scope| {
            for patch in [json!({"dimming": 48}), json!({"glassBlur": 8})] {
                let path = &path;
                let barrier = &barrier;
                scope.spawn(move || {
                    barrier.wait();
                    save_config_merge(path, patch.as_object().unwrap()).unwrap();
                });
            }
        });
        let config = load_config(&path).unwrap();
        fs::remove_file(&path).unwrap();
        fs::remove_file(add_suffix(&path, ".lock")).unwrap();
        assert_eq!(config.get("dimming"), Some(&json!(48)));
        assert_eq!(config.get("glassBlur"), Some(&json!(8)));
    }

    #[test]
    fn keeps_legacy_https_image_during_unrelated_saves() {
        let path =
            std::env::temp_dir().join(format!("agy-config-legacy-url-{}.json", std::process::id()));
        let original = r#"{"customWp":"https://images.example.com/preset.png","dimming":48}"#;
        fs::write(&path, original).unwrap();
        let loaded = load_config(&path);
        let incoming = parse_config_patch(r#"{"dimming":60}"#).unwrap();
        let saved = save_config_merge(&path, &incoming);
        let _ = fs::remove_file(&path);
        let _ = fs::remove_file(add_suffix(&path, ".lock"));

        let url = json!("https://images.example.com/preset.png");
        assert_eq!(loaded.unwrap().get("customWp"), Some(&url));
        let saved = saved.unwrap();
        assert_eq!(saved.get("customWp"), Some(&url));
        assert_eq!(saved.get("dimming"), Some(&json!(60)));
        assert!(parse_config_patch(original).is_err());
    }

    #[test]
    fn ai_card_config_round_trips_as_a_boolean() {
        assert_eq!(
            parse_config_patch(r#"{"showAiCard":true}"#)
                .unwrap()
                .get("showAiCard"),
            Some(&json!(true))
        );
        assert_eq!(
            parse_map(r#"{"showAiCard":"false"}"#, true)
                .unwrap()
                .get("showAiCard"),
            Some(&json!(false))
        );
        assert!(parse_config_patch(r#"{"showAiCard":"false"}"#).is_err());
    }

    #[test]
    fn quota_sync_config_accepts_only_supported_intervals() {
        for seconds in [30, 60, 180, 300, 900, 1800] {
            let raw = json!({ "quotaSyncSeconds": seconds }).to_string();
            assert_eq!(
                parse_config_patch(&raw).unwrap()["quotaSyncSeconds"],
                seconds
            );
        }

        for invalid in [json!(0), json!(31), json!(1801), json!(0.5), json!("30")] {
            let raw = json!({ "quotaSyncSeconds": invalid }).to_string();
            assert!(parse_config_patch(&raw).is_err());
        }
        let legacy = parse_map(r#"{"quotaSyncSeconds":"30"}"#, true).unwrap();
        assert_eq!(legacy["quotaSyncSeconds"], 30);
    }

    #[test]
    fn legacy_scalar_values_migrate_but_binding_requires_typed_values() {
        let raw = r#"{"dimming":"60","wpEnabled":"false","autoRotateMin":"10"}"#;
        assert!(parse_config_patch(raw).is_err());
        let config = parse_map(raw, true).unwrap();
        assert_eq!(config.get("dimming"), Some(&json!(60)));
        assert_eq!(config.get("wpEnabled"), Some(&json!(false)));
        assert_eq!(config.get("autoRotateMin"), Some(&json!(10)));
    }

    #[test]
    fn validates_pixel_companions_and_typography_fields() {
        assert_eq!(normalize_mascot_spec("dual").as_deref(), Some("crab"));
        assert_eq!(
            normalize_mascot_spec("quad-minis").as_deref(),
            Some("quad-minis")
        );
        assert_eq!(normalize_mascot_spec("r:c1,k1").as_deref(), Some("crab"));
        assert_eq!(
            normalize_mascot_spec("r:c1,w1+m").as_deref(),
            Some("r:c1,w1+m")
        );
        assert!(normalize_mascot_spec("r:z1").is_none());
        assert!(normalize_mascot_spec("r:c9").is_none());

        let valid = json!({
            "mascot": "quad-minis",
            "mascotHabitat": true,
            "mascotHabitatMode": "campfire",
            "mascotHop": true,
            "mascotThemeTint": true,
            "mascotStickerMode": "coexist",
            "mascotScale": 3,
            "chatFont": "inter",
            "chatFontCustom": "Inter, Segoe UI",
            "codeFont": "jetbrains",
            "codeLigatures": true,
            "cornerStyle": "soft",
            "convOverlay": 25
        })
        .to_string();
        assert!(parse_config_patch(&valid).is_ok());

        // Reject CSS injection in custom font
        let bad_font = json!({"chatFontCustom": "Inter; background: url(http://evil)"}).to_string();
        assert!(parse_config_patch(&bad_font).is_err());

        // Reject UNC path for video wallpaper
        let bad_video = json!({"videoWallpaperPath": r"\\evil\share\bg.mp4"}).to_string();
        assert!(parse_config_patch(&bad_video).is_err());

        // Reject non-video extension
        let bad_ext = json!({"videoWallpaperPath": r"C:\Users\me\secret.txt"}).to_string();
        assert!(parse_config_patch(&bad_ext).is_err());

        // Validate videoWallpaperHideStatic boolean field
        let hide_static_ok = json!({"videoWallpaperHideStatic": true}).to_string();
        assert_eq!(
            parse_config_patch(&hide_static_ok)
                .unwrap()
                .get("videoWallpaperHideStatic"),
            Some(&json!(true))
        );
        let hide_static_bad = json!({"videoWallpaperHideStatic": "yes"}).to_string();
        assert!(parse_config_patch(&hide_static_bad).is_err());
    }

    #[test]
    fn language_config_accepts_only_en_or_vi() {
        assert_eq!(
            parse_config_patch(&json!({"language": "en"}).to_string())
                .unwrap()
                .get("language"),
            Some(&json!("en"))
        );
        assert_eq!(
            parse_config_patch(&json!({"language": "vi"}).to_string())
                .unwrap()
                .get("language"),
            Some(&json!("vi"))
        );
        assert!(parse_config_patch(&json!({"language": "fr"}).to_string()).is_err());
        assert!(parse_config_patch(&json!({"language": 123}).to_string()).is_err());
    }

    #[test]
    fn conversation_width_config_validates_range_and_toggle() {
        for pct in [30, 50, 75, 100] {
            let raw = json!({ "convWidthEnabled": true, "convWidth": pct }).to_string();
            let parsed = parse_config_patch(&raw).unwrap();
            assert_eq!(parsed["convWidthEnabled"], json!(true));
            assert_eq!(parsed["convWidth"], json!(pct));
        }
        assert_eq!(
            parse_config_patch(r#"{"convWidthEnabled":false}"#).unwrap()["convWidthEnabled"],
            json!(false)
        );
        for invalid in [
            json!({"convWidth": 0}),
            json!({"convWidth": 29}),
            json!({"convWidth": 101}),
            json!({"convWidth": 75.5}),
            json!({"convWidth": "75"}),
            json!({"convWidthEnabled": "true"}),
        ] {
            assert!(parse_config_patch(&invalid.to_string()).is_err());
        }
        let legacy = parse_map(r#"{"convWidthEnabled":"true","convWidth":"80"}"#, true).unwrap();
        assert_eq!(legacy["convWidthEnabled"], json!(true));
        assert_eq!(legacy["convWidth"], json!(80));
    }
}
