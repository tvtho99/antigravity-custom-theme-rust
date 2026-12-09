use crate::config::atomic_write;
use crate::paths::AppPaths;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

const MAX_DRAFT_BYTES: usize = 64 * 1024;
const MAX_DRAFTS: usize = 64;
const MAX_STORE_BYTES: usize = 2 * 1024 * 1024;

#[derive(Debug, Clone, Serialize, Deserialize)]
struct DraftEntry {
    text: String,
    updated_at: u64,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
struct DraftStore {
    version: u32,
    drafts: BTreeMap<String, DraftEntry>,
}

fn drafts_path(paths: &AppPaths) -> PathBuf {
    paths.root.join("composer_drafts.json")
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn sanitize_scope_key(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.len() > 128 {
        return None;
    }
    if trimmed
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | ':' | '.'))
    {
        Some(trimmed.to_ascii_lowercase())
    } else {
        None
    }
}

fn load_store(path: &PathBuf) -> DraftStore {
    let Ok(meta) = fs::symlink_metadata(path) else {
        return DraftStore {
            version: 1,
            drafts: BTreeMap::new(),
        };
    };
    if !meta.is_file() || meta.len() as usize > MAX_STORE_BYTES {
        return DraftStore {
            version: 1,
            drafts: BTreeMap::new(),
        };
    }
    fs::read(path)
        .ok()
        .and_then(|b| serde_json::from_slice::<DraftStore>(&b).ok())
        .unwrap_or(DraftStore {
            version: 1,
            drafts: BTreeMap::new(),
        })
}

fn save_store(path: &Path, store: &mut DraftStore) -> Result<(), String> {
    store.version = 1;
    // Evict oldest drafts beyond LRU cap
    while store.drafts.len() > MAX_DRAFTS {
        let oldest = store
            .drafts
            .iter()
            .min_by_key(|(_, v)| v.updated_at)
            .map(|(k, _)| k.clone());
        if let Some(k) = oldest {
            store.drafts.remove(&k);
        } else {
            break;
        }
    }
    let bytes = serde_json::to_vec_pretty(store).map_err(|e| e.to_string())?;
    atomic_write(path, &bytes).map_err(|e| e.to_string())
}

pub fn handle_request(req: &Value, paths: &AppPaths) -> Value {
    let action = req.get("action").and_then(Value::as_str).unwrap_or("");
    let path = drafts_path(paths);
    match action {
        "get" => {
            let Some(scope) = req
                .get("scope")
                .and_then(Value::as_str)
                .and_then(sanitize_scope_key)
            else {
                return json!({ "ok": false, "error": "invalid_scope" });
            };
            let store = load_store(&path);
            if let Some(entry) = store.drafts.get(&scope) {
                json!({ "ok": true, "text": entry.text, "updatedAt": entry.updated_at })
            } else {
                json!({ "ok": true, "text": "", "updatedAt": 0 })
            }
        }
        "set" => {
            let Some(scope) = req
                .get("scope")
                .and_then(Value::as_str)
                .and_then(sanitize_scope_key)
            else {
                return json!({ "ok": false, "error": "invalid_scope" });
            };
            let Some(text) = req.get("text").and_then(Value::as_str) else {
                return json!({ "ok": false, "error": "missing_text" });
            };
            if text.len() > MAX_DRAFT_BYTES {
                return json!({ "ok": false, "error": "draft_too_large" });
            }
            let mut store = load_store(&path);
            if text.trim().is_empty() {
                store.drafts.remove(&scope);
            } else {
                store.drafts.insert(
                    scope,
                    DraftEntry {
                        text: text.to_string(),
                        updated_at: now_ms(),
                    },
                );
            }
            match save_store(&path, &mut store) {
                Ok(()) => json!({ "ok": true }),
                Err(e) => json!({ "ok": false, "error": e }),
            }
        }
        "delete" => {
            let Some(scope) = req
                .get("scope")
                .and_then(Value::as_str)
                .and_then(sanitize_scope_key)
            else {
                return json!({ "ok": false, "error": "invalid_scope" });
            };
            let mut store = load_store(&path);
            store.drafts.remove(&scope);
            match save_store(&path, &mut store) {
                Ok(()) => json!({ "ok": true }),
                Err(e) => json!({ "ok": false, "error": e }),
            }
        }
        "list" => {
            let store = load_store(&path);
            json!({ "ok": true, "count": store.drafts.len() })
        }
        _ => json!({ "ok": false, "error": "unknown_drafts_action" }),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn saves_loads_and_deletes_draft_atomically() {
        let dir = std::env::temp_dir().join(format!("agy-drafts-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let paths = AppPaths::discover(Some(&dir));

        let set_res = handle_request(
            &json!({ "action": "set", "scope": "conv-1234", "text": "Half typed prompt" }),
            &paths,
        );
        assert_eq!(set_res["ok"].as_bool(), Some(true));

        let get_res = handle_request(&json!({ "action": "get", "scope": "conv-1234" }), &paths);
        assert_eq!(get_res["text"].as_str(), Some("Half typed prompt"));

        let del_res = handle_request(&json!({ "action": "delete", "scope": "conv-1234" }), &paths);
        assert_eq!(del_res["ok"].as_bool(), Some(true));

        let empty_res = handle_request(&json!({ "action": "get", "scope": "conv-1234" }), &paths);
        assert_eq!(empty_res["text"].as_str(), Some(""));

        let _ = fs::remove_dir_all(&dir);
    }
}
