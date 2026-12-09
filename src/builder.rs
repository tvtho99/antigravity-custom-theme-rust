use crate::channels::{build_channels, BuiltChannel};
use crate::config::atomic_write;
use crate::Result;
use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use image::codecs::jpeg::JpegEncoder;
use image::imageops::FilterType;
use image::{DynamicImage, ImageDecoder, ImageFormat, ImageReader, Limits};
use serde_json::{Map, Value};
use std::fs;
use std::io::{Cursor, Read};
use std::path::{Path, PathBuf};
use std::time::{Instant, SystemTime};

pub const PRELUDE_FILES: [&str; 4] = [
    "dom_bus.js",
    "host_selectors.js",
    "studio_meta.js",
    "studio_interactive.js",
];

pub const ASSET_KEYS: [&str; 5] = [
    "wallpaper",
    "sticker",
    "cornerSvg",
    "userAvatar",
    "agentAvatar",
];
pub const AVATAR_KEYS: [&str; 2] = ["userAvatar", "agentAvatar"];
pub const AVATAR_MAX_DIM: u32 = 256;
pub const DEFAULT_MAX_DIM: u32 = 2560;
pub const PLACEHOLDER: &str = "/*__THEMES_PLACEHOLDER__*/{}";
const WEBP_PASSTHROUGH_MAX_BYTES: usize = 1_200_000;
const JPEG_QUALITY: u8 = 88;
const MAX_IMAGE_URI_BYTES: usize = 8 * 1024 * 1024;
pub(crate) const MAX_PAYLOAD_BYTES: usize = 24 * 1024 * 1024;

#[derive(Debug, Clone)]
pub struct BuildOptions {
    pub themes_path: PathBuf,
    pub engine_path: PathBuf,
    pub out_path: PathBuf,
    pub max_dim: u32,
}

#[derive(Debug, Clone)]
pub struct BuildReport {
    pub out_path: PathBuf,
    pub size_bytes: usize,
    pub theme_names: Vec<String>,
    pub channels: Vec<BuiltChannel>,
    pub elapsed_ms: u128,
}

#[derive(Debug, Clone)]
pub struct ThemeSummary {
    pub name: String,
    pub concept: String,
    pub is_light: bool,
    pub has_wallpaper: bool,
    pub has_sticker: bool,
}

/// Percent-encodes UTF-8 SVG text matching Python `urllib.parse.quote` (`A-Za-z0-9_.-~/`).
pub fn percent_encode_svg(svg: &str) -> String {
    const HEX: &[u8; 16] = b"0123456789ABCDEF";
    let mut out = String::with_capacity(svg.len() + svg.len() / 2);
    out.push_str("data:image/svg+xml,");
    for &b in svg.as_bytes() {
        let is_safe = b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~' | b'/');
        if is_safe {
            out.push(b as char);
        } else {
            out.push('%');
            out.push(HEX[(b >> 4) as usize] as char);
            out.push(HEX[(b & 0x0F) as usize] as char);
        }
    }
    out
}

pub(crate) fn read_bounded_file(path: &Path, max_bytes: usize) -> Result<Vec<u8>> {
    let metadata = fs::metadata(path)?;
    if !metadata.is_file() || metadata.len() > max_bytes as u64 {
        return Err("Expected a regular file within the size limit".into());
    }
    let mut bytes = Vec::new();
    fs::File::open(path)?
        .take(max_bytes as u64 + 1)
        .read_to_end(&mut bytes)?;
    if bytes.len() > max_bytes {
        return Err("File exceeds the size limit".into());
    }
    Ok(bytes)
}

fn inspect_raster(bytes: &[u8]) -> Result<(ImageFormat, impl ImageDecoder + '_)> {
    let mut reader = ImageReader::new(Cursor::new(bytes)).with_guessed_format()?;
    let format = reader.format().ok_or("Unknown image format")?;
    if !matches!(
        format,
        ImageFormat::Png
            | ImageFormat::Jpeg
            | ImageFormat::WebP
            | ImageFormat::Gif
            | ImageFormat::Bmp
    ) {
        return Err("Unsupported raster image format".into());
    }
    let mut limits = Limits::default();
    limits.max_image_width = Some(16384);
    limits.max_image_height = Some(16384);
    limits.max_alloc = Some(320 * 1024 * 1024);
    reader.limits(limits);
    let decoder = reader.into_decoder()?;
    let (width, height) = decoder.dimensions();
    if width == 0 || height == 0 || u64::from(width) * u64::from(height) > 40_000_000 {
        return Err("Image exceeds the 40-megapixel limit".into());
    }
    Ok((format, decoder))
}

pub(crate) fn validate_raster_data_uri(uri: &str) -> Result<()> {
    if uri.len() > MAX_IMAGE_URI_BYTES {
        return Err("Embedded image exceeds 8 MiB".into());
    }
    let (header, data) = uri.split_once(',').ok_or("Invalid image data URI")?;
    let mime = header
        .strip_prefix("data:")
        .and_then(|mime| mime.strip_suffix(";base64"))
        .ok_or("Invalid image data URI")?;
    let bytes = BASE64.decode(data)?;
    let (format, _) = inspect_raster(&bytes)?;
    if mime != format.to_mime_type() && !(format == ImageFormat::Bmp && mime == "image/x-ms-bmp") {
        return Err("Embedded image type does not match its contents".into());
    }
    Ok(())
}

fn encode_raster(img_path: &Path, max_dim: u32) -> Result<String> {
    let raw_bytes = read_bounded_file(img_path, 32 * 1024 * 1024)?;
    let (format, mut decoder) = inspect_raster(&raw_bytes)?;
    let orientation = decoder.orientation().ok();
    let (raw_w, raw_h) = decoder.dimensions();
    let longest_raw = raw_w.max(raw_h);

    // Preserve already-compressed WebP files untouched when within dimension & byte budget.
    if format == ImageFormat::WebP
        && (max_dim == 0 || longest_raw <= max_dim)
        && raw_bytes.len() <= WEBP_PASSTHROUGH_MAX_BYTES
    {
        return Ok(format!(
            "data:image/webp;base64,{}",
            BASE64.encode(&raw_bytes)
        ));
    }

    let mut img = DynamicImage::from_decoder(decoder)?;
    if let Some(orient) = orientation {
        img.apply_orientation(orient);
    }

    let (w, h) = (img.width(), img.height());
    let longest = w.max(h);
    if max_dim > 0 && longest > max_dim {
        let scale = (max_dim as f64) / (longest as f64);
        let nw = ((w as f64) * scale).round().max(1.0) as u32;
        let nh = ((h as f64) * scale).round().max(1.0) as u32;
        img = img.resize_exact(nw, nh, FilterType::Lanczos3);
    }

    let has_alpha = img.color().has_alpha();
    if has_alpha {
        // Encode alpha assets as pure-Rust lossless WebP (fall back to PNG if smaller).
        let mut webp_buf = Cursor::new(Vec::new());
        let webp_ok = img.write_to(&mut webp_buf, ImageFormat::WebP).is_ok();
        let webp_bytes = webp_buf.into_inner();

        let mut png_buf = Cursor::new(Vec::new());
        img.write_to(&mut png_buf, ImageFormat::Png)?;
        let png_bytes = png_buf.into_inner();

        if webp_ok && !webp_bytes.is_empty() && webp_bytes.len() <= png_bytes.len() {
            Ok(format!(
                "data:image/webp;base64,{}",
                BASE64.encode(&webp_bytes)
            ))
        } else {
            Ok(format!(
                "data:image/png;base64,{}",
                BASE64.encode(&png_bytes)
            ))
        }
    } else {
        // Opaque wallpapers/avatars: compact quality-88 JPEG keeps 2K images ~200-400 KB in pure Rust.
        let rgb = img.to_rgb8();
        let mut jpeg_buf = Vec::with_capacity(64 * 1024);
        let mut enc = JpegEncoder::new_with_quality(&mut jpeg_buf, JPEG_QUALITY);
        enc.encode_image(&rgb)?;

        // If the original file wasn't resized and was already smaller (e.g. an optimized JPEG/WebP), keep it.
        if (max_dim == 0 || longest <= max_dim) && raw_bytes.len() < jpeg_buf.len() {
            let mime = format.to_mime_type();
            return Ok(format!("data:{mime};base64,{}", BASE64.encode(&raw_bytes)));
        }

        Ok(format!(
            "data:image/jpeg;base64,{}",
            BASE64.encode(&jpeg_buf)
        ))
    }
}

fn resolve_asset_value(value: &Value, themes_dir: &Path, max_dim: u32) -> Result<Value> {
    let trimmed = value.as_str().ok_or("Theme asset must be a string")?.trim();
    if trimmed.is_empty() {
        return Ok(Value::String(String::new()));
    }
    if trimmed.starts_with("data:") {
        if let Some(encoded) = trimmed.strip_prefix("data:image/svg+xml;base64,") {
            if encoded.len() > 1_400_000 {
                return Err("Embedded SVG image exceeds the size limit".into());
            }
            let svg = String::from_utf8(BASE64.decode(encoded)?)?;
            if !svg.contains("<svg") {
                return Err("Invalid embedded SVG image".into());
            }
            return Ok(Value::String(percent_encode_svg(&svg)));
        } else if let Some(encoded) = trimmed.strip_prefix("data:image/svg+xml,") {
            if !(encoded.starts_with("%3C") || encoded.starts_with("%3c"))
                || trimmed.len() > MAX_IMAGE_URI_BYTES
            {
                return Err("Invalid embedded SVG image".into());
            }
        } else {
            validate_raster_data_uri(trimmed)?;
        }
        return Ok(Value::String(trimmed.to_owned()));
    }
    if trimmed.starts_with("https://") {
        if trimmed.len() > 4096
            || trimmed.chars().any(|ch| {
                ch.is_whitespace() || ch.is_control() || matches!(ch, '"' | '\'' | '<' | '>' | '\\')
            })
        {
            return Err("Invalid HTTPS theme asset URL".into());
        }
        return Ok(Value::String(trimmed.to_owned()));
    }
    if trimmed.contains("://") {
        return Err("Theme asset URLs must use HTTPS".into());
    }

    let trusted_dir = fs::canonicalize(themes_dir)?;
    let asset_path = fs::canonicalize(trusted_dir.join(trimmed))?;
    if !asset_path.starts_with(&trusted_dir) || !asset_path.is_file() {
        return Err("Theme asset must be a file inside the selected theme directory".into());
    }
    let is_svg = asset_path
        .extension()
        .is_some_and(|ext| ext.eq_ignore_ascii_case("svg"));
    if is_svg {
        let svg = String::from_utf8(read_bounded_file(&asset_path, 1024 * 1024)?)?;
        if !svg.contains("<svg") {
            return Err("SVG asset is missing its root element".into());
        }
        return Ok(Value::String(percent_encode_svg(&svg)));
    }
    Ok(Value::String(encode_raster(&asset_path, max_dim)?))
}

pub fn build_payload(opts: &BuildOptions) -> Result<BuildReport> {
    let started = Instant::now();

    if !opts.themes_path.is_file() {
        return Err(format!("themes.json not found: {}", opts.themes_path.display()).into());
    }
    if !opts.engine_path.is_file() {
        return Err(format!("core.js not found: {}", opts.engine_path.display()).into());
    }

    let themes_text = String::from_utf8(read_bounded_file(&opts.themes_path, 32 * 1024 * 1024)?)?;
    let parsed: Value = serde_json::from_str(&themes_text)?;
    let themes_map = parsed
        .as_object()
        .filter(|m| !m.is_empty())
        .ok_or("themes.json must be a non-empty JSON object keyed by theme name.")?;

    let themes_dir = opts
        .themes_path
        .parent()
        .filter(|parent| !parent.as_os_str().is_empty())
        .unwrap_or_else(|| Path::new("."));
    let mut resolved_themes = Map::with_capacity(themes_map.len());
    let mut theme_names = Vec::with_capacity(themes_map.len());
    let mut embedded_bytes = 0usize;

    for (name, cfg_val) in themes_map {
        let cfg_obj = cfg_val
            .as_object()
            .ok_or_else(|| format!("Theme '{name}' must be a JSON object."))?;
        let mut copied = cfg_obj.clone();
        for key in ASSET_KEYS {
            if let Some(val) = copied.get(key) {
                let target_dim = if AVATAR_KEYS.contains(&key) {
                    if opts.max_dim == 0 {
                        AVATAR_MAX_DIM
                    } else {
                        opts.max_dim.min(AVATAR_MAX_DIM)
                    }
                } else {
                    opts.max_dim
                };
                let resolved = resolve_asset_value(val, themes_dir, target_dim)?;
                embedded_bytes += resolved.as_str().map_or(0, str::len);
                if embedded_bytes > MAX_PAYLOAD_BYTES {
                    return Err("Embedded theme assets exceed the payload size limit".into());
                }
                copied.insert(key.to_string(), resolved);
            }
        }
        theme_names.push(name.clone());
        resolved_themes.insert(name.clone(), Value::Object(copied));
    }

    let engine_dir = opts
        .engine_path
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .unwrap_or_else(|| Path::new("."));
    let mut prelude = String::new();
    for rel in PRELUDE_FILES {
        let p = engine_dir.join(rel);
        if p.is_file() {
            let src = String::from_utf8(read_bounded_file(&p, 256 * 1024)?)?;
            prelude.push_str(&src);
            prelude.push('\n');
        }
    }

    let engine_src = String::from_utf8(read_bounded_file(&opts.engine_path, 1024 * 1024)?)?;
    let matches = engine_src.matches(PLACEHOLDER).count();
    if matches != 1 {
        return Err(format!(
            "Expected exactly 1 '{PLACEHOLDER}' placeholder in {}, found {matches}.",
            opts.engine_path.display()
        )
        .into());
    }

    let themes_json = serde_json::to_string(&Value::Object(resolved_themes))?;
    let core_compiled = engine_src.replacen(PLACEHOLDER, &themes_json, 1);
    let compiled = if prelude.is_empty() {
        core_compiled
    } else {
        format!(
            "if (window.electronNative || document.querySelector('.agy-shell')) {{\n{prelude}}}\n{core_compiled}"
        )
    };
    let size_bytes = compiled.len();
    if size_bytes > MAX_PAYLOAD_BYTES {
        return Err("Compiled theme payload exceeds 24 MiB".into());
    }

    atomic_write(&opts.out_path, compiled.as_bytes())?;

    let src_channels = opts
        .engine_path
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .unwrap_or_else(|| Path::new("."))
        .join("channels");
    let dist_channels = opts
        .out_path
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .unwrap_or_else(|| Path::new("."))
        .join("channels");
    let channels = build_channels(&src_channels, &dist_channels)?;

    Ok(BuildReport {
        out_path: opts.out_path.clone(),
        size_bytes,
        theme_names,
        channels,
        elapsed_ms: started.elapsed().as_millis(),
    })
}

fn file_mtime(path: &Path) -> Option<SystemTime> {
    fs::metadata(path).ok()?.modified().ok()
}

fn any_file_newer_than(dir: &Path, baseline: SystemTime) -> bool {
    if !dir.is_dir() {
        return false;
    }
    let Ok(entries) = fs::read_dir(dir) else {
        return true;
    };
    for entry in entries.flatten() {
        let Ok(meta) = entry.metadata() else {
            continue;
        };
        if meta.is_dir() {
            if any_file_newer_than(&entry.path(), baseline) {
                return true;
            }
        } else if meta.is_file() && meta.modified().map_or(true, |t| t > baseline) {
            return true;
        }
    }
    false
}

/// Returns `true` when `dist/theme_payload.js` or any compiled `dist/channels/*.js`
/// bundle is missing or older than its corresponding source files.
pub fn payload_needs_rebuild(paths: &crate::paths::AppPaths) -> bool {
    if !paths.payload_js.is_file() {
        return true;
    }
    if !paths.themes_json.is_file() || !paths.engine_js.is_file() {
        return false;
    }
    let Some(payload_mtime) = file_mtime(&paths.payload_js) else {
        return true;
    };
    if file_mtime(&paths.themes_json).is_none_or(|t| t > payload_mtime)
        || file_mtime(&paths.engine_js).is_none_or(|t| t > payload_mtime)
    {
        return true;
    }

    let engine_dir = paths
        .engine_js
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .unwrap_or_else(|| Path::new("."));
    for rel in PRELUDE_FILES {
        let prelude_path = engine_dir.join(rel);
        if prelude_path.is_file() && file_mtime(&prelude_path).is_none_or(|t| t > payload_mtime) {
            return true;
        }
    }

    let themes_dir = paths
        .themes_json
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .unwrap_or_else(|| Path::new("."));
    if any_file_newer_than(&themes_dir.join("assets"), payload_mtime) {
        return true;
    }

    if paths.engine_channels_dir.is_dir() {
        let mut any_src_channel = false;
        for id in crate::channels::ChannelId::ALL {
            let src_files: Vec<PathBuf> = id
                .source_files()
                .iter()
                .map(|rel| paths.engine_channels_dir.join(rel))
                .filter(|p| p.is_file())
                .collect();
            if src_files.is_empty() {
                continue;
            }
            any_src_channel = true;
            let dist_file = crate::channels::channel_dist_path(&paths.dist_channels_dir, id);
            if !dist_file.is_file() {
                return true;
            }
            let Some(dist_mtime) = file_mtime(&dist_file) else {
                return true;
            };
            if src_files
                .iter()
                .any(|src| file_mtime(src).is_none_or(|t| t > dist_mtime))
            {
                return true;
            }
        }
        if any_src_channel
            && !crate::channels::channel_manifest_path(&paths.dist_channels_dir).is_file()
        {
            return true;
        }
    }

    false
}

pub fn list_themes(themes_path: &Path) -> Result<Vec<ThemeSummary>> {
    let text = String::from_utf8(read_bounded_file(themes_path, 32 * 1024 * 1024)?)?;
    let parsed: Value = serde_json::from_str(&text)?;
    let map = parsed
        .as_object()
        .ok_or("themes.json must be a JSON object.")?;
    let mut out = Vec::with_capacity(map.len());
    for (name, val) in map {
        let obj = val.as_object();
        let concept = obj
            .and_then(|o| o.get("concept"))
            .and_then(Value::as_str)
            .unwrap_or("")
            .to_string();
        let is_light = obj
            .and_then(|o| o.get("isLight"))
            .and_then(Value::as_bool)
            .unwrap_or(false);
        let has_wallpaper = obj
            .and_then(|o| o.get("wallpaper"))
            .and_then(Value::as_str)
            .map(|s| !s.trim().is_empty())
            .unwrap_or(false);
        let has_sticker = obj
            .and_then(|o| o.get("sticker"))
            .and_then(Value::as_str)
            .map(|s| !s.trim().is_empty())
            .unwrap_or(false);
        out.push(ThemeSummary {
            name: name.clone(),
            concept,
            is_light,
            has_wallpaper,
            has_sticker,
        });
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn normalizes_base64_svg_for_existing_preset_assets() {
        let svg = r#"<svg xmlns="http://www.w3.org/2000/svg"/>"#;
        let embedded = format!("data:image/svg+xml;base64,{}", BASE64.encode(svg));
        let encoded =
            resolve_asset_value(&json!(embedded), Path::new("."), DEFAULT_MAX_DIM).unwrap();
        assert_eq!(encoded, json!(percent_encode_svg(svg)));
    }

    #[test]
    fn asset_path_stays_in_selected_theme_directory() {
        let directory = std::env::temp_dir().join(format!("agy-asset-root-{}", std::process::id()));
        let selected = directory.join("themes");
        fs::create_dir_all(&selected).unwrap();
        let asset = directory.join("outside.svg");
        fs::write(&asset, r#"<svg xmlns="http://www.w3.org/2000/svg"/>"#).unwrap();
        let result = resolve_asset_value(&json!("../outside.svg"), &selected, DEFAULT_MAX_DIM);
        fs::remove_file(asset).unwrap();
        fs::remove_dir(selected).unwrap();
        fs::remove_dir(directory).unwrap();
        assert!(result.is_err());
    }

    #[test]
    fn payload_needs_rebuild_detects_missing_channels_and_newer_prelude_or_channel_sources() {
        let root = std::env::temp_dir().join(format!("agy-stale-check-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        fs::create_dir_all(root.join("themes").join("assets")).unwrap();
        fs::create_dir_all(root.join("engine").join("channels")).unwrap();

        fs::write(
            root.join("themes").join("themes.json"),
            r#"{"Sample":{"concept":"Test"}}"#,
        )
        .unwrap();
        fs::write(
            root.join("engine").join("core.js"),
            "const THEMES = /*__THEMES_PLACEHOLDER__*/{};",
        )
        .unwrap();
        fs::write(
            root.join("engine").join("studio_meta.js"),
            "window.__AGY_STUDIO_META__ = {};",
        )
        .unwrap();
        fs::write(
            root.join("engine").join("channels").join("mascot_hop.js"),
            "window.__AGY_MASCOT_HOP__ = true;",
        )
        .unwrap();

        let paths = crate::paths::AppPaths::discover(Some(&root));
        assert!(payload_needs_rebuild(&paths));

        let build_opts = BuildOptions {
            themes_path: paths.themes_json.clone(),
            engine_path: paths.engine_js.clone(),
            out_path: paths.payload_js.clone(),
            max_dim: DEFAULT_MAX_DIM,
        };
        build_payload(&build_opts).unwrap();
        assert!(!payload_needs_rebuild(&paths));

        // Deleting a compiled channel bundle triggers rebuild even when payload exists
        let mascot_dist = crate::channels::channel_dist_path(
            &paths.dist_channels_dir,
            crate::channels::ChannelId::Mascot,
        );
        fs::remove_file(&mascot_dist).unwrap();
        assert!(payload_needs_rebuild(&paths));

        build_payload(&build_opts).unwrap();
        assert!(!payload_needs_rebuild(&paths));

        // Older payload relative to prelude file triggers rebuild, and rebuilding clears it
        let past = SystemTime::now() - std::time::Duration::from_secs(60);
        fs::OpenOptions::new()
            .write(true)
            .open(&paths.payload_js)
            .unwrap()
            .set_modified(past)
            .unwrap();
        assert!(payload_needs_rebuild(&paths));

        build_payload(&build_opts).unwrap();
        assert!(!payload_needs_rebuild(&paths));

        // Older compiled channel bundle relative to channel source triggers rebuild
        fs::OpenOptions::new()
            .write(true)
            .open(&mascot_dist)
            .unwrap()
            .set_modified(past)
            .unwrap();
        assert!(payload_needs_rebuild(&paths));

        build_payload(&build_opts).unwrap();
        assert!(!payload_needs_rebuild(&paths));

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn payload_needs_rebuild_skips_when_only_prebuilt_payload_exists() {
        let root = std::env::temp_dir().join(format!("agy-prebuilt-only-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        fs::create_dir_all(root.join("dist")).unwrap();
        fs::write(root.join("dist").join("theme_payload.js"), "// prebuilt").unwrap();

        crate::paths::with_source_dir_env(None, || {
            let paths = crate::paths::AppPaths::discover(Some(&root));
            assert!(!payload_needs_rebuild(&paths));
        });

        let _ = fs::remove_dir_all(&root);
    }
}
