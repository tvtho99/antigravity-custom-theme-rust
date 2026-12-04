use crate::config::atomic_write;
use crate::paths::AppPaths;
use serde_json::{json, Map, Value};
use std::fs::{self, File};
use std::io::{self, Read};
use std::path::PathBuf;

const MAX_PARTITIONS_BYTES: usize = 512 * 1024;
const MAX_PARTITIONS_COUNT: usize = 64;
const MAX_MAPPINGS_COUNT: usize = 512;

pub fn partitions_file_path(paths: &AppPaths) -> PathBuf {
    paths.root.join("project_partitions.json")
}

fn default_state() -> Value {
    json!({
        "version": 1,
        "partitions": [],
        "projectToPartition": {},
        "expandedProjects": {}
    })
}

fn sanitize_key(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty()
        || trimmed.len() > 128
        || trimmed.chars().any(char::is_control)
        || matches!(trimmed, "__proto__" | "constructor" | "prototype")
    {
        return None;
    }
    Some(trimmed.to_string())
}

pub fn validate_partitions_state(val: &Value) -> Result<Value, &'static str> {
    let obj = val.as_object().ok_or("invalid_state")?;
    let mut clean_parts = Vec::new();
    if let Some(parts) = obj.get("partitions").and_then(Value::as_array) {
        if parts.len() > MAX_PARTITIONS_COUNT {
            return Err("too_many_partitions");
        }
        for item in parts {
            let p = item.as_object().ok_or("invalid_partition")?;
            let id = p
                .get("id")
                .and_then(Value::as_str)
                .and_then(sanitize_key)
                .ok_or("invalid_partition_id")?;
            let name = p
                .get("name")
                .and_then(Value::as_str)
                .map(str::trim)
                .filter(|s| !s.is_empty() && s.len() <= 64 && !s.chars().any(char::is_control))
                .ok_or("invalid_partition_name")?;
            let collapsed = p.get("collapsed").and_then(Value::as_bool).unwrap_or(false);
            let color = p
                .get("color")
                .and_then(Value::as_str)
                .filter(|c| {
                    c.len() <= 24
                        && c.bytes()
                            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'#' | b'-'))
                })
                .unwrap_or("");
            clean_parts.push(json!({
                "id": id,
                "name": name,
                "collapsed": collapsed,
                "color": color
            }));
        }
    }

    let mut clean_map = Map::new();
    if let Some(map) = obj.get("projectToPartition").and_then(Value::as_object) {
        if map.len() > MAX_MAPPINGS_COUNT {
            return Err("too_many_mappings");
        }
        for (k, v) in map {
            if let (Some(ck), Some(cv)) = (sanitize_key(k), v.as_str().and_then(sanitize_key)) {
                clean_map.insert(ck, Value::String(cv));
            }
        }
    }

    let mut clean_exp = Map::new();
    if let Some(exp) = obj.get("expandedProjects").and_then(Value::as_object) {
        if exp.len() > MAX_MAPPINGS_COUNT {
            return Err("too_many_expanded");
        }
        for (k, v) in exp {
            if let (Some(ck), Some(b)) = (sanitize_key(k), v.as_bool()) {
                clean_exp.insert(ck, Value::Bool(b));
            }
        }
    }

    Ok(json!({
        "version": 1,
        "partitions": clean_parts,
        "projectToPartition": clean_map,
        "expandedProjects": clean_exp
    }))
}

pub fn load_partitions(paths: &AppPaths) -> Value {
    let path = partitions_file_path(paths);
    let file = match File::open(&path) {
        Ok(f) => f,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return default_state(),
        Err(_) => return default_state(),
    };
    let mut raw = String::new();
    if file
        .take(MAX_PARTITIONS_BYTES as u64 + 1)
        .read_to_string(&mut raw)
        .is_err()
        || raw.len() > MAX_PARTITIONS_BYTES
    {
        return default_state();
    }
    serde_json::from_str::<Value>(&raw)
        .ok()
        .and_then(|v| validate_partitions_state(&v).ok())
        .unwrap_or_else(default_state)
}

pub fn handle_request(req: &Value, paths: &AppPaths) -> Value {
    match req.get("action").and_then(Value::as_str) {
        Some("load") => json!({ "ok": true, "state": load_partitions(paths) }),
        Some("save") => {
            let Some(incoming) = req.get("state") else {
                return json!({ "ok": false, "error": "missing_state" });
            };
            let clean = match validate_partitions_state(incoming) {
                Ok(v) => v,
                Err(code) => return json!({ "ok": false, "error": code }),
            };
            let Ok(bytes) = serde_json::to_vec_pretty(&clean) else {
                return json!({ "ok": false, "error": "encode_failed" });
            };
            if bytes.len() > MAX_PARTITIONS_BYTES {
                return json!({ "ok": false, "error": "state_too_large" });
            }
            let path = partitions_file_path(paths);
            if let Some(parent) = path.parent() {
                let _ = fs::create_dir_all(parent);
            }
            match atomic_write(&path, &bytes) {
                Ok(()) => json!({ "ok": true, "state": clean }),
                Err(_) => json!({ "ok": false, "error": "write_failed" }),
            }
        }
        _ => json!({ "ok": false, "error": "unknown_action" }),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn partitions_roundtrip_and_rejects_prototype_pollution() {
        let dir = std::env::temp_dir().join(format!("agy-part-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let paths = AppPaths::discover(Some(&dir));

        let save_req = json!({
            "action": "save",
            "state": {
                "partitions": [{"id": "p1", "name": "Work", "collapsed": false, "color": "#38bdf8"}],
                "projectToPartition": {"proj-a": "p1", "__proto__": "p1"},
                "expandedProjects": {"proj-a": true}
            }
        });
        let res = handle_request(&save_req, &paths);
        assert_eq!(res["ok"], json!(true));
        let loaded = handle_request(&json!({"action": "load"}), &paths);
        assert_eq!(loaded["state"]["partitions"][0]["name"], json!("Work"));
        assert!(loaded["state"]["projectToPartition"]
            .as_object()
            .unwrap()
            .get("__proto__")
            .is_none());
        assert_eq!(loaded["state"]["projectToPartition"]["proj-a"], json!("p1"));

        let _ = fs::remove_dir_all(&dir);
    }
}
