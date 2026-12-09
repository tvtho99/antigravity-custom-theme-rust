use super::io::{
    collect_transcript_entries, extract_prompt_title, extract_user_prompt, is_interrupted_prompt,
    parse_tool_arg_string, read_tail_utf8, MAX_SEARCH_FILE_BYTES, TAIL_SEARCH_BYTES,
};
use serde_json::{json, Value};
use std::path::Path;

const DEFAULT_MAX_CONVERSATIONS: usize = 250;
pub(crate) const DEFAULT_MAX_RESULTS: usize = 40;
const HARD_MAX_RESULTS: usize = 100;
const DEFAULT_MAX_PER_CONVERSATION: usize = 3;

fn json_escape_inner(s: &str) -> String {
    match serde_json::to_string(s) {
        Ok(quoted) if quoted.len() >= 2 => quoted[1..quoted.len() - 1].to_string(),
        _ => s.to_string(),
    }
}

fn make_prefilter_needles(needle_lower: &str) -> Vec<String> {
    let mut forms = Vec::with_capacity(3);
    forms.push(needle_lower.to_string());
    let esc1 = json_escape_inner(needle_lower);
    if !forms.contains(&esc1) {
        forms.push(esc1.clone());
    }
    let esc2 = json_escape_inner(&esc1);
    if !forms.contains(&esc2) {
        forms.push(esc2);
    }
    forms
}

/// Zero-allocation ASCII case-insensitive substring check.
fn contains_ascii_ci(haystack: &[u8], needle_lower: &[u8]) -> bool {
    if needle_lower.is_empty() {
        return true;
    }
    if haystack.len() < needle_lower.len() {
        return false;
    }
    let first = needle_lower[0];
    let first_upper = first.to_ascii_uppercase();
    let end = haystack.len() - needle_lower.len();
    for i in 0..=end {
        let b = haystack[i];
        if (b == first || b == first_upper)
            && haystack[i..i + needle_lower.len()]
                .iter()
                .zip(needle_lower.iter())
                .all(|(h, n)| h.to_ascii_lowercase() == *n)
        {
            return true;
        }
    }
    false
}

fn line_matches_prefilter(
    raw: &str,
    forms: &[String],
    ascii_only: bool,
    check_unicode_escape: bool,
) -> bool {
    if ascii_only {
        let h = raw.as_bytes();
        if forms.iter().any(|f| contains_ascii_ci(h, f.as_bytes())) {
            return true;
        }
        return check_unicode_escape && raw.contains("\\u");
    }
    let lower = raw.to_lowercase();
    if forms.iter().any(|f| lower.contains(f.as_str())) {
        return true;
    }
    raw.contains("\\u")
}

fn find_code_block(source: &str, needle_lower: &str) -> Option<(String, String)> {
    let mut pos = 0;
    while let Some(rel_start) = source[pos..].find("```") {
        let start = pos + rel_start;
        let after_fence = start + 3;
        let Some(rel_nl) = source[after_fence..].find('\n') else {
            break;
        };
        let body_start = after_fence + rel_nl + 1;
        let Some(rel_end) = source[body_start..].find("```") else {
            break;
        };
        let body_end = body_start + rel_end;
        let code = source[body_start..body_end].trim();
        if code.to_lowercase().contains(needle_lower) {
            let copy_text: String = code.chars().take(600).collect();
            return Some((code.to_string(), copy_text));
        }
        pos = body_end + 3;
    }
    None
}

fn build_snippet(
    source: &str,
    needle_lower: &str,
    max_chars: usize,
) -> Option<(String, usize, usize)> {
    let clean = source.trim();
    if clean.is_empty() {
        return None;
    }
    let chars: Vec<char> = clean.chars().collect();
    let needle_chars: Vec<char> = needle_lower.chars().collect();
    if needle_chars.is_empty() {
        return None;
    }

    let mut lower_chars: Vec<char> = Vec::with_capacity(chars.len());
    let mut orig_idx: Vec<usize> = Vec::with_capacity(chars.len());
    for (idx, ch) in chars.iter().enumerate() {
        for lc in ch.to_lowercase() {
            lower_chars.push(lc);
            orig_idx.push(idx);
        }
    }
    if lower_chars.len() < needle_chars.len() {
        return None;
    }

    let mut found_lower = None;
    let limit = lower_chars.len() - needle_chars.len();
    for i in 0..=limit {
        if lower_chars[i..i + needle_chars.len()] == needle_chars[..] {
            found_lower = Some(i);
            break;
        }
    }
    let fl = found_lower?;
    let match_start = orig_idx[fl];
    let match_end = orig_idx[fl + needle_chars.len() - 1] + 1;
    let match_len = match_end.saturating_sub(match_start);

    let half = (max_chars.saturating_sub(match_len) / 2).max(24);
    let mut start = match_start.saturating_sub(half);
    let end = (start + max_chars).min(chars.len());
    if end.saturating_sub(start) < max_chars && start > 0 {
        start = end.saturating_sub(max_chars);
    }

    let mut snippet = String::with_capacity(max_chars + 8);
    let mut prefix_chars = 0usize;
    if start > 0 {
        snippet.push('…');
        prefix_chars = 1;
    }
    for ch in &chars[start..end] {
        snippet.push(*ch);
    }
    if end < chars.len() {
        snippet.push('…');
    }
    let match_index = prefix_chars + match_start.saturating_sub(start);
    Some((snippet, match_index, match_len))
}

struct CandidateMatch {
    kind: &'static str,
    text: String,
    copy_text: Option<String>,
}

fn extract_candidate(step: &Value, needle_lower: &str, scope: &str) -> Option<CandidateMatch> {
    let step_type = step.get("type")?.as_str()?;
    let want_text = scope != "code";
    let want_code = scope != "text";

    match step_type {
        "USER_INPUT" => {
            let raw = step.get("content").and_then(Value::as_str).unwrap_or("");
            let prompt = extract_user_prompt(raw);
            if prompt.is_empty() || is_interrupted_prompt(prompt) {
                return None;
            }
            if want_code {
                if let Some((text, copy)) = find_code_block(prompt, needle_lower) {
                    return Some(CandidateMatch {
                        kind: "code",
                        text,
                        copy_text: Some(copy),
                    });
                }
            }
            if want_text && prompt.to_lowercase().contains(needle_lower) {
                return Some(CandidateMatch {
                    kind: "prompt",
                    text: prompt.to_string(),
                    copy_text: None,
                });
            }
        }
        "PLANNER_RESPONSE" => {
            if want_code {
                if let Some(calls) = step.get("tool_calls").and_then(Value::as_array) {
                    for call in calls {
                        let name = call.get("name").and_then(Value::as_str).unwrap_or("");
                        if name.contains("run_command") {
                            let cmd = parse_tool_arg_string(
                                call.get("args").and_then(|a| a.get("CommandLine")),
                            );
                            let trimmed = cmd.trim();
                            if !trimmed.is_empty() && trimmed.to_lowercase().contains(needle_lower)
                            {
                                let copy: String = trimmed.chars().take(600).collect();
                                return Some(CandidateMatch {
                                    kind: "command",
                                    text: trimmed.to_string(),
                                    copy_text: Some(copy),
                                });
                            }
                        }
                    }
                }
            }
            let content = step.get("content").and_then(Value::as_str).unwrap_or("");
            if want_code {
                if let Some((text, copy)) = find_code_block(content, needle_lower) {
                    return Some(CandidateMatch {
                        kind: "code",
                        text,
                        copy_text: Some(copy),
                    });
                }
            }
            if want_text && content.to_lowercase().contains(needle_lower) {
                return Some(CandidateMatch {
                    kind: "response",
                    text: content.to_string(),
                    copy_text: None,
                });
            }
        }
        "GENERIC" if want_code => {
            let content = step.get("content").and_then(Value::as_str).unwrap_or("");
            let text = match content.find("Command output:") {
                Some(idx) => content[idx + "Command output:".len()..].trim(),
                None => content.trim(),
            };
            if !text.is_empty() && text.to_lowercase().contains(needle_lower) {
                let copy: String = text.chars().take(600).collect();
                return Some(CandidateMatch {
                    kind: "output",
                    text: text.to_string(),
                    copy_text: Some(copy),
                });
            }
        }
        _ => {}
    }
    None
}

pub fn search_transcripts(
    raw_query: &str,
    scope: &str,
    max_results: usize,
    app_data_dir: &Path,
) -> Value {
    let query = raw_query.trim();
    let scope = match scope {
        "text" | "code" => scope,
        _ => "all",
    };
    let has_non_ascii = query.bytes().any(|b| b >= 0x80);
    if query.len() < 2 && !has_non_ascii {
        return json!({
            "ok": true,
            "query": query,
            "scope": scope,
            "results": [],
            "scannedConversations": 0,
            "truncated": false
        });
    }

    let max_results = max_results.clamp(1, HARD_MAX_RESULTS);
    let needle_lower = query.to_lowercase();
    let ascii_only = !has_non_ascii && needle_lower.is_ascii();
    // HTML/angle-bracket ASCII chars like `<`, `>`, `&` may be JSON-escaped as `\u003c` in logs.
    let check_unicode_escape = !ascii_only
        || query
            .bytes()
            .any(|b| matches!(b, b'<' | b'>' | b'&' | b'\''));
    let prefilter_forms = make_prefilter_needles(&needle_lower);

    let all_entries = collect_transcript_entries(app_data_dir);
    let mut truncated = all_entries.len() > DEFAULT_MAX_CONVERSATIONS;
    let entries = &all_entries[..all_entries.len().min(DEFAULT_MAX_CONVERSATIONS)];

    let mut results = Vec::new();
    let mut scanned = 0usize;

    for entry in entries {
        if results.len() >= max_results {
            truncated = true;
            break;
        }
        scanned += 1;
        let Some((content, _tail_trimmed)) =
            read_tail_utf8(&entry.path, MAX_SEARCH_FILE_BYTES, TAIL_SEARCH_BYTES)
        else {
            continue;
        };

        let mut turn_number = 0usize;
        let mut step_index = 0i64;
        let mut title = String::new();
        let mut conv_hits = 0usize;

        for line in content.lines() {
            if line.is_empty() {
                continue;
            }
            let has_match_hint =
                line_matches_prefilter(line, &prefilter_forms, ascii_only, check_unicode_escape);
            let maybe_user = line.contains("\"USER_INPUT\"");
            if !has_match_hint && !maybe_user {
                continue;
            }
            let Ok(step) = serde_json::from_str::<Value>(line) else {
                continue;
            };
            if step.get("type").and_then(Value::as_str) == Some("USER_INPUT") {
                let raw = step.get("content").and_then(Value::as_str).unwrap_or("");
                if !is_interrupted_prompt(raw) {
                    turn_number += 1;
                    step_index = step.get("step_index").and_then(Value::as_i64).unwrap_or(0);
                    if title.is_empty() {
                        if let Some(t) = extract_prompt_title(raw, 80) {
                            title = t;
                        }
                    }
                }
            }
            if !has_match_hint {
                continue;
            }
            let Some(cand) = extract_candidate(&step, &needle_lower, scope) else {
                continue;
            };
            let Some((snippet, match_index, match_length)) =
                build_snippet(&cand.text, &needle_lower, 200)
            else {
                continue;
            };

            results.push(json!({
                "conversationId": entry.id,
                "title": if title.is_empty() { entry.id.clone() } else { title.clone() },
                "kind": cand.kind,
                "turnNumber": turn_number.max(1),
                "stepIndex": step_index,
                "snippet": snippet,
                "matchIndex": match_index,
                "matchLength": match_length,
                "copyText": cand.copy_text,
                "updatedAtMs": entry.mtime_ms
            }));
            conv_hits += 1;
            if conv_hits >= DEFAULT_MAX_PER_CONVERSATION || results.len() >= max_results {
                break;
            }
        }
    }

    json!({
        "ok": true,
        "query": query,
        "scope": scope,
        "results": results,
        "scannedConversations": scanned,
        "truncated": truncated
    })
}
