use crate::config::is_reparse_point;
use serde_json::Value;
use std::env;
use std::fs::{self, File};
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

pub const MAX_SEARCH_FILE_BYTES: u64 = 8 * 1024 * 1024;
pub const TAIL_SEARCH_BYTES: u64 = 4 * 1024 * 1024;
pub const MAX_EXPORT_TRANSCRIPT_BYTES: u64 = 32 * 1024 * 1024;

pub fn default_app_data_dir() -> PathBuf {
    if let Some(custom) = env::var_os("ANTIGRAVITY_APP_DATA_DIR").filter(|v| !v.is_empty()) {
        return PathBuf::from(custom);
    }
    let home = env::var_os("USERPROFILE")
        .or_else(|| env::var_os("HOME"))
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."));
    home.join(".gemini").join("antigravity")
}

pub fn is_valid_conversation_id(id: &str) -> bool {
    let bytes = id.as_bytes();
    if bytes.is_empty() || bytes.len() > 128 {
        return false;
    }
    if !bytes[0].is_ascii_alphanumeric() {
        return false;
    }
    bytes
        .iter()
        .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'_' | b'-'))
}

pub(crate) fn is_safe_regular_file(path: &Path) -> bool {
    fs::symlink_metadata(path)
        .is_ok_and(|m| !m.file_type().is_symlink() && !is_reparse_point(&m) && m.is_file())
}

pub(crate) fn transcript_logs_dir(app_data_dir: &Path, id: &str) -> PathBuf {
    app_data_dir
        .join("brain")
        .join(id)
        .join(".system_generated")
        .join("logs")
}

pub(crate) fn transcript_path(app_data_dir: &Path, id: &str) -> PathBuf {
    transcript_logs_dir(app_data_dir, id).join("transcript.jsonl")
}

pub(crate) fn full_transcript_path(app_data_dir: &Path, id: &str) -> PathBuf {
    transcript_logs_dir(app_data_dir, id).join("transcript_full.jsonl")
}

pub(crate) fn read_regular_file_bounded(
    path: &Path,
    max_bytes: u64,
) -> Result<Option<Vec<u8>>, &'static str> {
    let meta = match fs::symlink_metadata(path) {
        Ok(m) => m,
        Err(_) => return Ok(None),
    };
    if meta.file_type().is_symlink() || is_reparse_point(&meta) || !meta.is_file() {
        return Ok(None);
    }
    if meta.len() > max_bytes {
        return Err("transcript_too_large");
    }
    let mut file = File::open(path).map_err(|_| "read_failed")?;
    let opened = file.metadata().map_err(|_| "read_failed")?;
    if !opened.is_file() || is_reparse_point(&opened) {
        return Ok(None);
    }
    if opened.len() > max_bytes {
        return Err("transcript_too_large");
    }
    let mut buf = Vec::with_capacity(opened.len().min(1024 * 1024) as usize);
    (&mut file)
        .take(max_bytes.saturating_add(1))
        .read_to_end(&mut buf)
        .map_err(|_| "read_failed")?;
    if buf.len() as u64 > max_bytes {
        return Err("transcript_too_large");
    }
    Ok(Some(buf))
}

/// Reads up to `head_bytes` from the start of a regular file regardless of total file size.
pub(crate) fn read_regular_file_head(path: &Path, head_bytes: u64) -> Option<Vec<u8>> {
    let meta = fs::symlink_metadata(path).ok()?;
    if meta.file_type().is_symlink() || is_reparse_point(&meta) || !meta.is_file() {
        return None;
    }
    let mut file = File::open(path).ok()?;
    let opened = file.metadata().ok()?;
    if !opened.is_file() || is_reparse_point(&opened) {
        return None;
    }
    let mut buf = Vec::with_capacity(opened.len().min(head_bytes) as usize);
    (&mut file).take(head_bytes).read_to_end(&mut buf).ok()?;
    Some(buf)
}

pub(crate) fn read_tail_utf8(
    path: &Path,
    max_file_bytes: u64,
    tail_bytes: u64,
) -> Option<(String, bool)> {
    let meta = fs::symlink_metadata(path).ok()?;
    if meta.file_type().is_symlink() || is_reparse_point(&meta) || !meta.is_file() {
        return None;
    }
    let mut file = File::open(path).ok()?;
    let opened = file.metadata().ok()?;
    if !opened.is_file() || is_reparse_point(&opened) {
        return None;
    }
    let size = opened.len();
    let truncated_head = size > max_file_bytes;
    let offset = if truncated_head {
        size.saturating_sub(tail_bytes)
    } else {
        0
    };
    if offset > 0 {
        file.seek(SeekFrom::Start(offset)).ok()?;
    }
    let cap = if truncated_head {
        tail_bytes
    } else {
        max_file_bytes
    };
    let mut raw = Vec::new();
    (&mut file).take(cap).read_to_end(&mut raw).ok()?;
    let slice = if offset > 0 {
        let nl = raw.iter().position(|&b| b == b'\n')?;
        &raw[nl + 1..]
    } else {
        &raw[..]
    };
    Some((String::from_utf8_lossy(slice).into_owned(), truncated_head))
}

pub(crate) fn extract_user_prompt(raw: &str) -> &str {
    const OPEN: &str = "<USER_REQUEST>";
    const CLOSE: &str = "</USER_REQUEST>";
    if let Some(start) = raw.find(OPEN) {
        let body = start + OPEN.len();
        if let Some(rel_end) = raw[body..].find(CLOSE) {
            return raw[body..body + rel_end].trim();
        }
    }
    raw.trim()
}

pub(crate) fn is_interrupted_prompt(text: &str) -> bool {
    let trimmed = text.trim_start();
    trimmed.len() >= 31
        && trimmed
            .get(..31)
            .is_some_and(|p| p.eq_ignore_ascii_case("Error: The stream was interrupted"))
}

pub(crate) fn extract_prompt_title(raw: &str, max_chars: usize) -> Option<String> {
    let prompt = extract_user_prompt(raw);
    if prompt.is_empty() || is_interrupted_prompt(prompt) {
        return None;
    }
    let first = prompt.lines().next().unwrap_or("").trim();
    if first.is_empty() {
        return None;
    }
    Some(first.chars().take(max_chars).collect())
}

pub(crate) fn parse_tool_arg_string(val: Option<&Value>) -> String {
    let Some(s) = val.and_then(Value::as_str) else {
        return String::new();
    };
    if s.starts_with('"') {
        if let Ok(Value::String(decoded)) = serde_json::from_str::<Value>(s) {
            return decoded;
        }
    }
    s.to_string()
}

pub(crate) fn parse_jsonl_steps(bytes: &[u8]) -> Vec<Value> {
    let text = String::from_utf8_lossy(bytes);
    let mut steps = Vec::new();
    for line in text.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        if let Ok(val) = serde_json::from_str::<Value>(trimmed) {
            if val.get("type").and_then(Value::as_str).is_some() {
                steps.push(val);
            }
        }
    }
    steps
}

pub(crate) fn estimate_tokens(text: &str) -> usize {
    // Lightweight BPE approximation (~3.6-4 chars/token for mixed code/UTF-8).
    let chars = text.chars().count();
    chars.div_ceil(4)
}

fn system_time_ms(t: SystemTime) -> u64 {
    t.duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

pub(crate) struct TranscriptEntry {
    pub id: String,
    pub path: PathBuf,
    pub size: u64,
    pub mtime_ms: u64,
}

pub(crate) fn collect_transcript_entries(app_data_dir: &Path) -> Vec<TranscriptEntry> {
    let brain = app_data_dir.join("brain");
    let Ok(dir) = fs::read_dir(&brain) else {
        return Vec::new();
    };
    let mut entries = Vec::new();
    for item in dir.flatten() {
        let Ok(ft) = item.file_type() else {
            continue;
        };
        if !ft.is_dir() || ft.is_symlink() {
            continue;
        }
        let id = item.file_name().to_string_lossy().into_owned();
        if !is_valid_conversation_id(&id) {
            continue;
        }
        let path = transcript_path(app_data_dir, &id);
        let Ok(meta) = fs::symlink_metadata(&path) else {
            continue;
        };
        if meta.file_type().is_symlink()
            || is_reparse_point(&meta)
            || !meta.is_file()
            || meta.len() == 0
        {
            continue;
        }
        let mtime_ms = meta.modified().map(system_time_ms).unwrap_or(0);
        entries.push(TranscriptEntry {
            id,
            path,
            size: meta.len(),
            mtime_ms,
        });
    }
    entries.sort_by_key(|a| std::cmp::Reverse(a.mtime_ms));
    entries
}

pub fn resolve_conversation_id(requested: &str, app_data_dir: &Path) -> Option<String> {
    let trimmed = requested.trim();
    if trimmed.is_empty() || trimmed.eq_ignore_ascii_case("latest") {
        return collect_transcript_entries(app_data_dir)
            .into_iter()
            .next()
            .map(|e| e.id);
    }
    if !is_valid_conversation_id(trimmed) {
        return None;
    }
    let p1 = transcript_path(app_data_dir, trimmed);
    let p2 = full_transcript_path(app_data_dir, trimmed);
    if is_safe_regular_file(&p1) || is_safe_regular_file(&p2) {
        Some(trimmed.to_string())
    } else {
        None
    }
}
