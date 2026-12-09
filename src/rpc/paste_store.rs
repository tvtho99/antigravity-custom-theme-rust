use crate::config::{atomic_write, is_reparse_point};
use crate::paths::AppPaths;
use base64::Engine as _;
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

/// Capped at 8 MiB so double-escaped CDP `Runtime.bindingCalled` frames stay well below the 32 MiB WS limit.
pub const MAX_PASTE_BYTES: usize = 8 * 1024 * 1024;
const MAX_STORE_TOTAL_BYTES: u64 = 128 * 1024 * 1024;
const MAX_PASTE_AGE: Duration = Duration::from_secs(14 * 86_400);
static PASTE_SEQ: AtomicU64 = AtomicU64::new(0);

pub fn paste_store_dir(paths: &AppPaths) -> PathBuf {
    paths.root.join("pasted_text")
}

fn push_percent_encoded_segment(out: &mut String, seg: &str) {
    for b in seg.bytes() {
        if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~') {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{b:02X}"));
        }
    }
}

fn path_to_file_uri(path: &Path) -> String {
    let raw = path.to_string_lossy().replace('\\', "/");
    if let Some(unc) = raw.strip_prefix("//") {
        let mut parts = unc.split('/').filter(|s| !s.is_empty());
        if let Some(host) = parts.next() {
            let mut encoded = String::with_capacity(raw.len() + 12);
            encoded.push_str("file://");
            push_percent_encoded_segment(&mut encoded, host);
            for seg in parts {
                encoded.push('/');
                push_percent_encoded_segment(&mut encoded, seg);
            }
            return encoded;
        }
    }
    let mut encoded = String::with_capacity(raw.len() + 12);
    encoded.push_str("file:///");
    for (idx, seg) in raw.trim_start_matches('/').split('/').enumerate() {
        if idx > 0 {
            encoded.push('/');
        }
        if idx == 0
            && seg.len() == 2
            && seg.as_bytes()[0].is_ascii_alphabetic()
            && seg.as_bytes()[1] == b':'
        {
            encoded.push(seg.as_bytes()[0].to_ascii_lowercase() as char);
            encoded.push_str("%3A");
            continue;
        }
        push_percent_encoded_segment(&mut encoded, seg);
    }
    encoded
}

pub fn prune_paste_store(dir: &Path) -> usize {
    prune_paste_store_keeping(dir, None)
}

fn prune_paste_store_keeping(dir: &Path, keep_name: Option<&str>) -> usize {
    let Ok(entries) = fs::read_dir(dir) else {
        return 0;
    };
    let now = SystemTime::now();
    let mut files: Vec<(PathBuf, String, SystemTime, u64)> = Vec::new();
    let mut removed = 0usize;

    for entry in entries.flatten() {
        let path = entry.path();
        let Ok(meta) = fs::symlink_metadata(&path) else {
            continue;
        };
        if meta.file_type().is_symlink() || is_reparse_point(&meta) || !meta.is_file() {
            continue;
        }
        let name = entry.file_name().to_string_lossy().into_owned();
        if !name.starts_with("pasted-") || !name.ends_with(".txt") {
            continue;
        }
        let is_kept = keep_name.is_some_and(|k| k == name);
        let mtime = meta.modified().unwrap_or(UNIX_EPOCH);
        let expired = !is_kept
            && now
                .duration_since(mtime)
                .map(|age| age > MAX_PASTE_AGE)
                .unwrap_or(false);
        if expired {
            if fs::remove_file(&path).is_ok() {
                removed += 1;
            }
            continue;
        }
        files.push((path, name, mtime, meta.len()));
    }

    let mut total: u64 = files.iter().map(|(_, _, _, sz)| *sz).sum();
    if total > MAX_STORE_TOTAL_BYTES {
        files.sort_by_key(|(_, _, mtime, _)| *mtime);
        for (path, name, _, sz) in files {
            if total <= MAX_STORE_TOTAL_BYTES {
                break;
            }
            if keep_name.is_some_and(|k| k == name) {
                continue;
            }
            if fs::remove_file(&path).is_ok() {
                total = total.saturating_sub(sz);
                removed += 1;
            }
        }
    }
    removed
}

pub fn save_pasted_bytes(paths: &AppPaths, bytes: &[u8]) -> Result<Value, &'static str> {
    if bytes.is_empty() {
        return Err("empty_paste");
    }
    if bytes.len() > MAX_PASTE_BYTES {
        return Err("paste_too_large");
    }
    let dir = paste_store_dir(paths);
    fs::create_dir_all(&dir).map_err(|_| "mkdir_failed")?;

    let ts = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let pid = std::process::id();
    let seq = PASTE_SEQ.fetch_add(1, Ordering::Relaxed);
    let filename = format!("pasted-{ts}-{pid}-{seq}.txt");
    let path = dir.join(&filename);
    atomic_write(&path, bytes).map_err(|_| "write_failed")?;
    let _ = prune_paste_store_keeping(&dir, Some(&filename));
    let canon = fs::canonicalize(&path).unwrap_or(path);
    #[cfg(windows)]
    let clean_path = {
        let s = canon.to_string_lossy();
        if let Some(unc) = s.strip_prefix(r"\\?\UNC\") {
            PathBuf::from(format!(r"\\{unc}"))
        } else if let Some(stripped) = s.strip_prefix(r"\\?\") {
            PathBuf::from(stripped)
        } else {
            canon
        }
    };
    #[cfg(not(windows))]
    let clean_path = canon;

    Ok(json!({
        "ok": true,
        "filename": filename,
        "path": clean_path.to_string_lossy().into_owned(),
        "uri": path_to_file_uri(&clean_path),
        "bytes": bytes.len()
    }))
}

pub fn handle_request(req: &Value, paths: &AppPaths) -> Value {
    match req.get("action").and_then(Value::as_str) {
        Some("save") => {
            let owned_bytes;
            let slice: &[u8] = if let Some(text) = req.get("text").and_then(Value::as_str) {
                text.as_bytes()
            } else if let Some(b64) = req.get("base64").and_then(Value::as_str) {
                if b64.len() > (MAX_PASTE_BYTES / 3 + 4) * 4 {
                    return json!({ "ok": false, "error": "paste_too_large" });
                }
                match base64::engine::general_purpose::STANDARD.decode(b64.as_bytes()) {
                    Ok(decoded) => {
                        owned_bytes = decoded;
                        &owned_bytes
                    }
                    Err(_) => return json!({ "ok": false, "error": "invalid_base64" }),
                }
            } else {
                return json!({ "ok": false, "error": "missing_content" });
            };
            match save_pasted_bytes(paths, slice) {
                Ok(v) => v,
                Err(code) => json!({ "ok": false, "error": code }),
            }
        }
        Some("prune") => {
            let removed = prune_paste_store(&paste_store_dir(paths));
            json!({ "ok": true, "removed": removed })
        }
        _ => json!({ "ok": false, "error": "unknown_action" }),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn saves_pasted_text_and_produces_file_uri() {
        let dir = std::env::temp_dir().join(format!("agy-paste-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let paths = AppPaths::discover(Some(&dir));

        let res = handle_request(
            &json!({ "action": "save", "text": "hello huge paste" }),
            &paths,
        );
        assert_eq!(res["ok"], json!(true));
        let saved = PathBuf::from(res["path"].as_str().unwrap());
        assert!(saved.is_file());
        assert_eq!(fs::read_to_string(&saved).unwrap(), "hello huge paste");
        assert!(res["uri"].as_str().unwrap().starts_with("file:///"));

        let _ = fs::remove_dir_all(&dir);
    }
}
