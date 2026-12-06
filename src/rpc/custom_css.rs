use crate::config::{atomic_write, is_reparse_point};
use crate::paths::AppPaths;
use serde_json::{json, Value};
use std::fs::{self, File};
use std::io::{self, Read};
use std::path::PathBuf;

pub const MAX_CUSTOM_CSS_BYTES: usize = 256 * 1024;

pub fn custom_css_path(paths: &AppPaths) -> PathBuf {
    paths.root.join("custom.css")
}

pub fn load_custom_css(paths: &AppPaths) -> Result<String, &'static str> {
    let path = custom_css_path(paths);
    let meta = match fs::symlink_metadata(&path) {
        Ok(m) => m,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(String::new()),
        Err(_) => return Err("read_failed"),
    };
    if meta.file_type().is_symlink() || is_reparse_point(&meta) || !meta.is_file() {
        return Err("invalid_css_file");
    }
    if meta.len() > MAX_CUSTOM_CSS_BYTES as u64 {
        return Err("css_too_large");
    }
    let file = File::open(&path).map_err(|_| "read_failed")?;
    let opened = file.metadata().map_err(|_| "read_failed")?;
    if !opened.is_file() || is_reparse_point(&opened) {
        return Err("invalid_css_file");
    }
    if opened.len() > MAX_CUSTOM_CSS_BYTES as u64 {
        return Err("css_too_large");
    }
    let mut raw = String::new();
    file.take(MAX_CUSTOM_CSS_BYTES as u64 + 1)
        .read_to_string(&mut raw)
        .map_err(|_| "read_failed")?;
    if raw.len() > MAX_CUSTOM_CSS_BYTES {
        return Err("css_too_large");
    }
    Ok(raw)
}

pub fn save_custom_css(paths: &AppPaths, css: &str) -> Result<usize, &'static str> {
    if css.len() > MAX_CUSTOM_CSS_BYTES {
        return Err("css_too_large");
    }
    if css.contains('\0') {
        return Err("invalid_css_content");
    }
    let path = custom_css_path(paths);
    if let Ok(meta) = fs::symlink_metadata(&path) {
        if meta.file_type().is_symlink() || is_reparse_point(&meta) || !meta.is_file() {
            return Err("invalid_css_file");
        }
    }
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    atomic_write(&path, css.as_bytes()).map_err(|_| "write_failed")?;
    Ok(css.len())
}

pub fn handle_request(req: &Value, paths: &AppPaths) -> Value {
    match req.get("action").and_then(Value::as_str) {
        Some("load") => match load_custom_css(paths) {
            Ok(css) => json!({
                "ok": true,
                "css": css,
                "path": custom_css_path(paths).to_string_lossy().into_owned()
            }),
            Err(code) => json!({ "ok": false, "error": code }),
        },
        Some("save") => {
            let Some(css) = req.get("css").and_then(Value::as_str) else {
                return json!({ "ok": false, "error": "missing_css" });
            };
            match save_custom_css(paths, css) {
                Ok(bytes) => json!({
                    "ok": true,
                    "bytes": bytes,
                    "path": custom_css_path(paths).to_string_lossy().into_owned()
                }),
                Err(code) => json!({ "ok": false, "error": code }),
            }
        }
        Some("path") => json!({
            "ok": true,
            "path": custom_css_path(paths).to_string_lossy().into_owned()
        }),
        _ => json!({ "ok": false, "error": "unknown_action" }),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn custom_css_roundtrip_and_size_guard() {
        let dir = std::env::temp_dir().join(format!("agy-css-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let paths = AppPaths::discover(Some(&dir));

        assert_eq!(load_custom_css(&paths).unwrap(), "");
        let res = handle_request(
            &json!({ "action": "save", "css": "body { --test-var: 1; }" }),
            &paths,
        );
        assert_eq!(res["ok"], json!(true));
        let loaded = handle_request(&json!({ "action": "load" }), &paths);
        assert_eq!(loaded["css"], json!("body { --test-var: 1; }"));

        let huge = "a".repeat(MAX_CUSTOM_CSS_BYTES + 1);
        let err = handle_request(&json!({ "action": "save", "css": huge }), &paths);
        assert_eq!(err["ok"], json!(false));
        assert_eq!(err["error"], json!("css_too_large"));

        let _ = fs::remove_dir_all(&dir);
    }
}
