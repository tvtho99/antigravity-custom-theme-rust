use super::io::{
    estimate_tokens, extract_user_prompt, full_transcript_path, is_interrupted_prompt,
    parse_jsonl_steps, parse_tool_arg_string, read_regular_file_bounded, resolve_conversation_id,
    transcript_path, MAX_EXPORT_TRANSCRIPT_BYTES,
};
use crate::utc_timestamp;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::Path;

pub(crate) fn close_unbalanced_fences(text: &str) -> String {
    let mut open_fence: Option<(char, usize)> = None;
    for line in text.lines() {
        let trimmed = line.trim_start();
        let first = trimmed.chars().next();
        if let Some(ch @ ('`' | '~')) = first {
            let run = trimmed.chars().take_while(|&c| c == ch).count();
            if run >= 3 {
                match open_fence {
                    None => open_fence = Some((ch, run)),
                    Some((oc, orun))
                        if oc == ch && run >= orun && trimmed[run..].trim().is_empty() =>
                    {
                        open_fence = None;
                    }
                    _ => {}
                }
            }
        }
    }
    if let Some((ch, run)) = open_fence {
        let mut out = text.to_string();
        if !out.ends_with('\n') {
            out.push('\n');
        }
        for _ in 0..run {
            out.push(ch);
        }
        out
    } else {
        text.to_string()
    }
}

fn sanitize_filename_segment(raw: &str) -> String {
    let mut out = String::new();
    let mut prev_dash = false;
    for ch in raw.chars() {
        if ch.is_alphanumeric() {
            for lc in ch.to_lowercase() {
                out.push(lc);
            }
            prev_dash = false;
        } else if !prev_dash && !out.is_empty() {
            out.push('-');
            prev_dash = true;
        }
        if out.len() >= 48 {
            break;
        }
    }
    let trimmed = out.trim_matches('-').to_string();
    if trimmed.is_empty() {
        "conversation".to_string()
    } else {
        trimmed
    }
}

fn format_tool_summary_line(call: &Value) -> Option<String> {
    let name = call.get("name").and_then(Value::as_str)?.trim();
    if name.is_empty() {
        return None;
    }
    let args = call.get("args").and_then(Value::as_object);
    let mut detail = String::new();
    if let Some(map) = args {
        for key in [
            "Path",
            "AbsolutePath",
            "TargetFile",
            "DirectoryPath",
            "CommandLine",
            "toolSummary",
            "query",
            "pattern",
        ] {
            if let Some(v) = map.get(key) {
                let s = parse_tool_arg_string(Some(v));
                if !s.trim().is_empty() {
                    detail = s.trim().replace('\n', " ").chars().take(120).collect();
                    break;
                }
            }
        }
    }
    if detail.is_empty() {
        Some(format!("- `{name}`"))
    } else {
        let safe_detail = detail.replace('`', "'");
        Some(format!("- `{name}`: `{safe_detail}`"))
    }
}

fn hydrate_truncated_steps(steps: &mut [Value], full_path: &Path) {
    let needs_hydration = steps.iter().any(|s| {
        s.get("truncated_fields")
            .and_then(Value::as_array)
            .is_some_and(|a| !a.is_empty())
    });
    if !needs_hydration {
        return;
    }
    let Ok(Some(full_bytes)) = read_regular_file_bounded(full_path, MAX_EXPORT_TRANSCRIPT_BYTES)
    else {
        return;
    };
    let full_steps = parse_jsonl_steps(&full_bytes);
    let mut by_index: HashMap<i64, Value> = HashMap::new();
    for fs_step in full_steps {
        if let Some(idx) = fs_step.get("step_index").and_then(Value::as_i64) {
            by_index.insert(idx, fs_step);
        }
    }
    for step in steps.iter_mut() {
        let has_trunc = step
            .get("truncated_fields")
            .and_then(Value::as_array)
            .is_some_and(|a| !a.is_empty());
        if !has_trunc {
            continue;
        }
        if let Some(idx) = step.get("step_index").and_then(Value::as_i64) {
            if let Some(full) = by_index.remove(&idx) {
                *step = full;
            }
        }
    }
}

pub fn export_conversation_markdown(
    conversation_id: &str,
    include_tools: bool,
    include_thinking: bool,
    title_override: Option<&str>,
    app_data_dir: &Path,
) -> Value {
    let Some(resolved_id) = resolve_conversation_id(conversation_id, app_data_dir) else {
        return json!({ "ok": false, "error": "invalid_or_missing_conversation" });
    };
    let compact = transcript_path(app_data_dir, &resolved_id);
    let full = full_transcript_path(app_data_dir, &resolved_id);

    let mut steps = match read_regular_file_bounded(&compact, MAX_EXPORT_TRANSCRIPT_BYTES) {
        Ok(Some(bytes)) => {
            let mut s = parse_jsonl_steps(&bytes);
            hydrate_truncated_steps(&mut s, &full);
            s
        }
        Ok(None) => match read_regular_file_bounded(&full, MAX_EXPORT_TRANSCRIPT_BYTES) {
            Ok(Some(bytes)) => parse_jsonl_steps(&bytes),
            Ok(None) => return json!({ "ok": false, "error": "empty_conversation" }),
            Err(code) => return json!({ "ok": false, "error": code }),
        },
        Err(code) => return json!({ "ok": false, "error": code }),
    };

    if steps.is_empty() {
        return json!({ "ok": false, "error": "empty_conversation" });
    }

    struct ExportTurn {
        prompt: String,
        messages: Vec<String>,
        thinking: Vec<String>,
        tools: Vec<String>,
        errors: Vec<String>,
    }

    let mut turns: Vec<ExportTurn> = Vec::new();
    let mut est_total_tokens = 0usize;

    for step in steps.drain(..) {
        let kind = step.get("type").and_then(Value::as_str).unwrap_or("");
        let content = step.get("content").and_then(Value::as_str).unwrap_or("");

        match kind {
            "USER_INPUT" => {
                let prompt = extract_user_prompt(content);
                if prompt.is_empty() || is_interrupted_prompt(prompt) {
                    continue;
                }
                est_total_tokens += estimate_tokens(prompt);
                turns.push(ExportTurn {
                    prompt: prompt.to_string(),
                    messages: Vec::new(),
                    thinking: Vec::new(),
                    tools: Vec::new(),
                    errors: Vec::new(),
                });
            }
            "PLANNER_RESPONSE" => {
                est_total_tokens += estimate_tokens(content);
                if turns.is_empty() {
                    turns.push(ExportTurn {
                        prompt: String::new(),
                        messages: Vec::new(),
                        thinking: Vec::new(),
                        tools: Vec::new(),
                        errors: Vec::new(),
                    });
                }
                let turn = turns.last_mut().unwrap();
                if include_thinking {
                    for tk in ["thinking", "thought", "reasoning"] {
                        if let Some(t) = step.get(tk).and_then(Value::as_str) {
                            let tt = t.trim();
                            if !tt.is_empty() {
                                turn.thinking.push(tt.to_string());
                            }
                        }
                    }
                }
                if include_tools {
                    if let Some(calls) = step.get("tool_calls").and_then(Value::as_array) {
                        for call in calls {
                            if let Some(line) = format_tool_summary_line(call) {
                                turn.tools.push(line);
                            }
                        }
                    }
                }
                let msg = content.trim();
                if !msg.is_empty() {
                    turn.messages.push(msg.to_string());
                }
            }
            "ERROR" | "ERROR_MESSAGE" => {
                if let Some(turn) = turns.last_mut() {
                    let msg = content.trim();
                    if !msg.is_empty() {
                        turn.errors.push(msg.to_string());
                    }
                }
            }
            _ => {}
        }
    }

    if turns.is_empty() {
        return json!({ "ok": false, "error": "empty_conversation" });
    }

    let raw_title = title_override
        .map(str::trim)
        .filter(|t| !t.is_empty() && *t != resolved_id)
        .map(str::to_string)
        .or_else(|| {
            turns
                .first()
                .and_then(|t| t.prompt.lines().next())
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(str::to_string)
        })
        .unwrap_or_else(|| "Conversation".to_string());

    let clean_title: String = raw_title
        .chars()
        .map(|c| if c.is_control() { ' ' } else { c })
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .chars()
        .take(140)
        .collect();

    let mut blocks = Vec::new();
    blocks.push(format!("# {clean_title}"));
    blocks.push(format!(
        "Exported: {} | Conversation: `{}` | Turns: {} | Est. Tokens: ~{}",
        utc_timestamp(),
        resolved_id,
        turns.len(),
        est_total_tokens
    ));

    for turn in &turns {
        blocks.push("---".to_string());
        if !turn.prompt.is_empty() {
            blocks.push("## User".to_string());
            blocks.push(close_unbalanced_fences(&turn.prompt));
        }

        let mut assistant_parts = Vec::new();
        if !turn.thinking.is_empty() {
            let safe_think = close_unbalanced_fences(
                &turn
                    .thinking
                    .join("\n\n")
                    .replace("</details>", "&lt;/details&gt;")
                    .replace("</DETAILS>", "&lt;/details&gt;"),
            );
            assistant_parts.push(format!(
                "<details><summary>Thinking</summary>\n\n{safe_think}\n\n</details>"
            ));
        }
        if !turn.tools.is_empty() {
            assistant_parts.push(format!("### Tools\n\n{}", turn.tools.join("\n")));
        }
        for m in &turn.messages {
            assistant_parts.push(close_unbalanced_fences(m));
        }
        for e in &turn.errors {
            assistant_parts.push(format!("> Error: {}", e.replace('\n', "\n> ")));
        }
        if !assistant_parts.is_empty() {
            blocks.push("## Assistant".to_string());
            blocks.extend(assistant_parts);
        }
    }

    let markdown = format!("{}\n", blocks.join("\n\n"));
    let short_id: String = resolved_id.chars().take(8).collect();
    let filename = format!(
        "{}-{}.md",
        sanitize_filename_segment(&clean_title),
        short_id
    );

    json!({
        "ok": true,
        "conversationId": resolved_id,
        "title": clean_title,
        "filename": filename,
        "turnCount": turns.len(),
        "estTokens": est_total_tokens,
        "markdown": markdown
    })
}
