mod export;
mod io;
mod search;
mod stats;

pub use export::export_conversation_markdown;
pub use io::{
    default_app_data_dir, is_valid_conversation_id, resolve_conversation_id,
    MAX_EXPORT_TRANSCRIPT_BYTES, MAX_SEARCH_FILE_BYTES, TAIL_SEARCH_BYTES,
};
pub use search::search_transcripts;
pub use stats::{list_recent_conversations, session_stats};

use io::{full_transcript_path, is_safe_regular_file, transcript_path};
use search::DEFAULT_MAX_RESULTS;
use serde_json::{json, Value};
use std::path::Path;

pub fn handle_request(req: &Value) -> Value {
    let app_dir = default_app_data_dir();
    handle_request_at(req, &app_dir)
}

pub fn handle_request_at(req: &Value, app_data_dir: &Path) -> Value {
    match req.get("action").and_then(Value::as_str) {
        Some("search") => {
            let query = req.get("query").and_then(Value::as_str).unwrap_or("");
            let scope = req.get("scope").and_then(Value::as_str).unwrap_or("all");
            let max_results = req
                .get("maxResults")
                .and_then(Value::as_u64)
                .map(|n| n as usize)
                .unwrap_or(DEFAULT_MAX_RESULTS);
            search_transcripts(query, scope, max_results, app_data_dir)
        }
        Some("export") => {
            let cid = req
                .get("conversationId")
                .and_then(Value::as_str)
                .unwrap_or("latest");
            let include_tools = req
                .get("includeTools")
                .and_then(Value::as_bool)
                .unwrap_or(false);
            let include_thinking = req
                .get("includeThinking")
                .and_then(Value::as_bool)
                .unwrap_or(false);
            let title = req.get("title").and_then(Value::as_str);
            export_conversation_markdown(cid, include_tools, include_thinking, title, app_data_dir)
        }
        Some("stats") => {
            let cid = req
                .get("conversationId")
                .and_then(Value::as_str)
                .unwrap_or("latest");
            session_stats(cid, app_data_dir)
        }
        Some("recent") => {
            let limit = req
                .get("limit")
                .and_then(Value::as_u64)
                .map(|n| n as usize)
                .unwrap_or(12);
            list_recent_conversations(limit, app_data_dir)
        }
        Some("path") => {
            let cid = req
                .get("conversationId")
                .and_then(Value::as_str)
                .unwrap_or("latest");
            match resolve_conversation_id(cid, app_data_dir) {
                Some(id) => {
                    let p = {
                        let p1 = transcript_path(app_data_dir, &id);
                        if is_safe_regular_file(&p1) {
                            p1
                        } else {
                            full_transcript_path(app_data_dir, &id)
                        }
                    };
                    json!({
                        "ok": true,
                        "conversationId": id,
                        "path": p.to_string_lossy().into_owned()
                    })
                }
                None => json!({ "ok": false, "error": "invalid_or_missing_conversation" }),
            }
        }
        _ => json!({ "ok": false, "error": "unknown_action" }),
    }
}

#[cfg(test)]
mod tests {
    use super::export::close_unbalanced_fences;
    use super::io::transcript_logs_dir;
    use super::*;
    use std::fs;

    fn write_fixture_transcript(root: &Path, id: &str, lines: &[Value]) {
        let dir = transcript_logs_dir(root, id);
        fs::create_dir_all(&dir).unwrap();
        let body: String = lines
            .iter()
            .map(|v| serde_json::to_string(v).unwrap())
            .collect::<Vec<_>>()
            .join("\n");
        fs::write(dir.join("transcript.jsonl"), body).unwrap();
    }

    #[test]
    fn validates_conversation_ids_and_rejects_traversal() {
        assert!(is_valid_conversation_id(
            "cf535a1d-fe80-46ae-9790-f85ef200cfcd"
        ));
        assert!(!is_valid_conversation_id(""));
        assert!(!is_valid_conversation_id("../etc/passwd"));
        assert!(!is_valid_conversation_id("-leading-dash"));
        assert!(!is_valid_conversation_id("bad/slash"));
    }

    #[test]
    fn searches_exports_and_computes_consistent_stats_from_jsonl() {
        let root = std::env::temp_dir().join(format!("agy-tr-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        let cid = "11111111-2222-3333-4444-555555555555";
        write_fixture_transcript(
            &root,
            cid,
            &[
                json!({
                    "step_index": 1,
                    "type": "USER_INPUT",
                    "content": "<USER_REQUEST>Build pure Rust proxy scanner</USER_REQUEST>"
                }),
                json!({
                    "step_index": 2,
                    "type": "PLANNER_RESPONSE",
                    "thinking": "Check local ports on 127.0.0.1",
                    "content": "Implemented scanner:\n```rust\nfn detect_proxy() {}\n```",
                    "tool_calls": [
                        { "name": "run_command", "args": { "CommandLine": "cargo test --release" } },
                        { "name": "read_file", "args": { "Path": "src/main.rs" } },
                        {
                            "name": "update_steps",
                            "args": {
                                "steps": [
                                    { "title": "Write scanner", "status": "done" },
                                    { "title": "Verify CLI", "status": "in_progress" }
                                ]
                            }
                        }
                    ]
                }),
                json!({
                    "step_index": 3,
                    "type": "GENERIC",
                    "content": "Command output: huge tool log that should not inflate conversation tokens"
                }),
            ],
        );

        let search_all = search_transcripts("detect_proxy", "code", 10, &root);
        assert_eq!(search_all["ok"], json!(true));
        assert_eq!(search_all["results"].as_array().unwrap().len(), 1);
        assert_eq!(search_all["results"][0]["kind"], json!("code"));

        let search_cmd = search_transcripts("cargo test", "code", 10, &root);
        assert_eq!(search_cmd["results"][0]["kind"], json!("command"));

        let exported = export_conversation_markdown(cid, true, true, None, &root);
        assert_eq!(exported["ok"], json!(true));
        let md = exported["markdown"].as_str().unwrap();
        assert!(md.contains("# Build pure Rust proxy scanner"));
        assert!(md.contains("<details><summary>Thinking</summary>"));
        assert!(md.contains("### Tools"));
        assert!(md.contains("`run_command`"));

        let stats = session_stats(cid, &root);
        assert_eq!(stats["ok"], json!(true));
        assert_eq!(stats["turnCount"], json!(1));
        assert_eq!(stats["tools"]["commands"], json!(1));
        assert_eq!(stats["tools"]["reads"], json!(1));
        assert_eq!(stats["tasks"].as_array().unwrap().len(), 2);
        // Token count must match between export and stats.
        assert_eq!(exported["estTokens"], stats["estTotalTokens"]);

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn list_recent_extracts_title_even_for_files_over_256kib() {
        let root = std::env::temp_dir().join(format!("agy-tr-large-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        let cid = "22222222-3333-4444-5555-666666666666";
        let padding = "x".repeat(300 * 1024);
        write_fixture_transcript(
            &root,
            cid,
            &[
                json!({
                    "step_index": 1,
                    "type": "USER_INPUT",
                    "content": "<USER_REQUEST>Large transcript title test</USER_REQUEST>"
                }),
                json!({
                    "step_index": 2,
                    "type": "PLANNER_RESPONSE",
                    "content": padding
                }),
            ],
        );

        let recent = list_recent_conversations(5, &root);
        assert_eq!(recent["ok"], json!(true));
        let convs = recent["conversations"].as_array().unwrap();
        assert_eq!(convs.len(), 1);
        assert_eq!(convs[0]["title"], json!("Large transcript title test"));

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn closes_unbalanced_code_fences_cleanly() {
        let broken = "Here is code:\n```rust\nfn main() {}";
        let fixed = close_unbalanced_fences(broken);
        assert!(fixed.ends_with("\n```"));
    }
}
