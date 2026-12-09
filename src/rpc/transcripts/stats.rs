use super::io::{
    collect_transcript_entries, estimate_tokens, extract_prompt_title, extract_user_prompt,
    full_transcript_path, is_interrupted_prompt, is_safe_regular_file, parse_jsonl_steps,
    read_regular_file_bounded, read_regular_file_head, resolve_conversation_id, transcript_path,
    MAX_EXPORT_TRANSCRIPT_BYTES,
};
use serde_json::{json, Value};
use std::collections::HashSet;
use std::path::Path;

const RECENT_TITLE_HEAD_BYTES: u64 = 256 * 1024;

fn classify_tool_bucket(name: &str) -> &'static str {
    let lower = name.to_ascii_lowercase();
    if lower.contains("run_command")
        || lower.contains("command_status")
        || lower.contains("run_checks")
    {
        "commands"
    } else if lower.contains("read_file")
        || lower.contains("view_file")
        || lower.contains("list_")
        || lower.contains("outline")
        || lower.contains("read_slices")
    {
        "reads"
    } else if lower.contains("write_file")
        || lower.contains("edit_file")
        || lower.contains("apply_edits")
    {
        "writes"
    } else if lower.contains("search") || lower.contains("grep") || lower.contains("find") {
        "search"
    } else {
        "other"
    }
}

pub fn list_recent_conversations(limit: usize, app_data_dir: &Path) -> Value {
    let limit = limit.clamp(1, 50);
    let entries = collect_transcript_entries(app_data_dir);
    let mut out = Vec::new();
    for entry in entries.into_iter().take(limit) {
        let mut title = String::new();
        if let Some(bytes) = read_regular_file_head(&entry.path, RECENT_TITLE_HEAD_BYTES) {
            let text = String::from_utf8_lossy(&bytes);
            for line in text.lines() {
                if !line.contains("USER_INPUT") {
                    continue;
                }
                if let Ok(step) = serde_json::from_str::<Value>(line) {
                    if step.get("type").and_then(Value::as_str) == Some("USER_INPUT") {
                        let raw = step.get("content").and_then(Value::as_str).unwrap_or("");
                        if let Some(t) = extract_prompt_title(raw, 80) {
                            title = t;
                            break;
                        }
                    }
                }
            }
        }
        out.push(json!({
            "conversationId": entry.id,
            "title": if title.is_empty() { entry.id.clone() } else { title },
            "updatedAtMs": entry.mtime_ms,
            "sizeBytes": entry.size,
            "path": entry.path.to_string_lossy().into_owned()
        }));
    }
    json!({ "ok": true, "conversations": out })
}

pub fn session_stats(conversation_id: &str, app_data_dir: &Path) -> Value {
    let Some(resolved_id) = resolve_conversation_id(conversation_id, app_data_dir) else {
        return json!({ "ok": false, "error": "invalid_or_missing_conversation" });
    };
    let path = {
        let p1 = transcript_path(app_data_dir, &resolved_id);
        if is_safe_regular_file(&p1) {
            p1
        } else {
            full_transcript_path(app_data_dir, &resolved_id)
        }
    };
    let bytes = match read_regular_file_bounded(&path, MAX_EXPORT_TRANSCRIPT_BYTES) {
        Ok(Some(b)) => b,
        Ok(None) => return json!({ "ok": false, "error": "not_found" }),
        Err(code) => return json!({ "ok": false, "error": code }),
    };

    let steps = parse_jsonl_steps(&bytes);
    let mut turn_count = 0usize;
    let mut thinking_count = 0usize;
    let mut error_count = 0usize;
    let mut est_user_tokens = 0usize;
    let mut est_assistant_tokens = 0usize;
    let mut reads = 0usize;
    let mut writes = 0usize;
    let mut commands = 0usize;
    let mut searches = 0usize;
    let mut other = 0usize;
    let mut title = String::new();
    let mut latest_tasks: Vec<Value> = Vec::new();
    let mut unique_tools: HashSet<String> = HashSet::new();

    for step in &steps {
        let kind = step.get("type").and_then(Value::as_str).unwrap_or("");
        let content = step.get("content").and_then(Value::as_str).unwrap_or("");
        match kind {
            "USER_INPUT" => {
                let prompt = extract_user_prompt(content);
                if !prompt.is_empty() && !is_interrupted_prompt(prompt) {
                    turn_count += 1;
                    est_user_tokens += estimate_tokens(prompt);
                    if title.is_empty() {
                        if let Some(t) = extract_prompt_title(content, 80) {
                            title = t;
                        }
                    }
                }
            }
            "PLANNER_RESPONSE" => {
                est_assistant_tokens += estimate_tokens(content);
                for tk in ["thinking", "thought", "reasoning"] {
                    if step
                        .get(tk)
                        .and_then(Value::as_str)
                        .is_some_and(|t| !t.trim().is_empty())
                    {
                        thinking_count += 1;
                        break;
                    }
                }
                if let Some(calls) = step.get("tool_calls").and_then(Value::as_array) {
                    for call in calls {
                        let name = call.get("name").and_then(Value::as_str).unwrap_or("tool");
                        unique_tools.insert(name.to_string());
                        match classify_tool_bucket(name) {
                            "reads" => reads += 1,
                            "writes" => writes += 1,
                            "commands" => commands += 1,
                            "search" => searches += 1,
                            _ => other += 1,
                        }
                        if name == "update_steps" {
                            if let Some(raw_steps) = call.get("args").and_then(|a| a.get("steps")) {
                                let parsed_arr = if let Some(arr) = raw_steps.as_array() {
                                    Some(arr.clone())
                                } else if let Some(s) = raw_steps.as_str() {
                                    serde_json::from_str::<Value>(s)
                                        .ok()
                                        .and_then(|v| v.as_array().cloned())
                                } else {
                                    None
                                };
                                if let Some(arr) = parsed_arr {
                                    latest_tasks = arr
                                        .into_iter()
                                        .filter_map(|item| {
                                            let t = item.get("title")?.as_str()?.trim();
                                            let st = item
                                                .get("status")
                                                .and_then(Value::as_str)
                                                .unwrap_or("pending");
                                            if t.is_empty() {
                                                None
                                            } else {
                                                Some(json!({ "title": t, "status": st }))
                                            }
                                        })
                                        .collect();
                                }
                            }
                        }
                    }
                }
            }
            "ERROR" | "ERROR_MESSAGE" => {
                error_count += 1;
            }
            _ => {}
        }
    }

    let tool_total = reads + writes + commands + searches + other;
    json!({
        "ok": true,
        "conversationId": resolved_id,
        "title": if title.is_empty() { resolved_id.clone() } else { title },
        "transcriptPath": path.to_string_lossy().into_owned(),
        "turnCount": turn_count,
        "stepCount": steps.len(),
        "thinkingCount": thinking_count,
        "errorCount": error_count,
        "estUserTokens": est_user_tokens,
        "estAssistantTokens": est_assistant_tokens,
        "estTotalTokens": est_user_tokens + est_assistant_tokens,
        "tools": {
            "total": tool_total,
            "reads": reads,
            "writes": writes,
            "commands": commands,
            "search": searches,
            "other": other,
            "uniqueCount": unique_tools.len()
        },
        "tasks": latest_tasks
    })
}
