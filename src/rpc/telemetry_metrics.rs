use crate::channels::fnv1a_64_hex;
use serde_json::{json, Map, Value};
use std::collections::{HashMap, HashSet, VecDeque};

const WINDOW_5H_MS: f64 = 18_000_000.0;
const WINDOW_WEEKLY_MS: f64 = 604_800_000.0;
// A 5-hour quota window cannot reset more than ~5h (+clock skew) in the future;
// anything beyond 6h away belongs to a multi-day/weekly window.
const MAX_5H_RESET_HORIZON_MS: u64 = 6 * 3_600_000;

#[derive(Debug, Clone)]
struct Sample {
    decode_tokens: Option<u64>,
    response_tokens: Option<u64>,
    duration: Option<f64>,
    ttft: Option<f64>,
    tps: Option<f64>,
    model: String,
    profile: String,
    tool_only: bool,
    is_compaction: bool,
    status: &'static str,
    outlier: bool,
}

fn as_u64_lenient(v: Option<&Value>) -> Option<u64> {
    let val = v?;
    if let Some(n) = val.as_u64() {
        return Some(n);
    }
    if let Some(n) = val.as_i64() {
        return (n >= 0).then_some(n as u64);
    }
    if let Some(f) = val.as_f64() {
        return (f.is_finite() && f >= 0.0).then_some(f.round() as u64);
    }
    if let Some(s) = val.as_str() {
        let t = s.trim();
        if let Ok(n) = t.parse::<u64>() {
            return Some(n);
        }
        if let Ok(f) = t.parse::<f64>() {
            if f.is_finite() && f >= 0.0 {
                return Some(f.round() as u64);
            }
        }
    }
    None
}

fn parse_duration_seconds(v: Option<&Value>) -> Option<f64> {
    let val = v?;
    if let Some(f) = val.as_f64() {
        return (f.is_finite() && f >= 0.0).then_some(f);
    }
    if let Some(s) = val.as_str() {
        let trimmed = s.trim();
        let num_str = trimmed.strip_suffix('s').unwrap_or(trimmed);
        if let Ok(f) = num_str.parse::<f64>() {
            if f.is_finite() && f >= 0.0 {
                return Some(f);
            }
        }
        return None;
    }
    if let Some(obj) = val.as_object() {
        let sec = obj
            .get("seconds")
            .and_then(|x| as_u64_lenient(Some(x)))
            .unwrap_or(0) as f64;
        let nanos = obj
            .get("nanos")
            .and_then(|x| as_u64_lenient(Some(x)))
            .unwrap_or(0) as f64;
        let total = sec + nanos / 1_000_000_000.0;
        if total.is_finite() && total >= 0.0 {
            return Some(total);
        }
    }
    None
}

fn canonical_model_base(raw: &str) -> String {
    let mut s = raw.trim().to_ascii_lowercase();
    if let Some(idx) = s.find('(') {
        s.truncate(idx);
    }
    s.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn median(values: &[f64]) -> Option<f64> {
    if values.is_empty() {
        return None;
    }
    let mut sorted = values.to_vec();
    sorted.sort_by(|a, b| a.total_cmp(b));
    let mid = sorted.len() / 2;
    if sorted.len() % 2 == 1 {
        Some(sorted[mid])
    } else {
        Some((sorted[mid - 1] + sorted[mid]) * 0.5)
    }
}

fn classify_samples(samples: &mut [Sample]) {
    let mut by_profile: HashMap<String, Vec<f64>> = HashMap::new();
    for s in samples.iter_mut() {
        let Some(tok) = s.decode_tokens else {
            s.status = "missing";
            continue;
        };
        let Some(dur) = s.duration else {
            s.status = "missing";
            continue;
        };
        if tok == 0 || dur <= 0.0 {
            s.status = "missing";
            continue;
        }
        let tps = (tok as f64) / dur;
        s.tps = Some(tps);
        if !tps.is_finite() {
            s.status = "unreliable";
            continue;
        }
        // Quarantine burst / short-tool-window artifacts (ported from rate-quality.mjs)
        let ttft = s.ttft.unwrap_or(0.0);
        if dur < 1.0 && s.tool_only && ttft >= 2.0 && (ttft / dur) >= 20.0 {
            s.status = "unreliable";
            continue;
        }
        if dur < 1.0 && tps > 800.0 {
            s.outlier = true;
            s.status = "unreliable";
            continue;
        }
        if tps > 1500.0 {
            s.outlier = true;
            s.status = "unreliable";
            continue;
        }
        if dur < 0.5 && ttft > 0.0 && dur < 0.1 * (ttft + dur) && tok < 20 {
            s.status = "unreliable";
            continue;
        }
        s.status = "ok";
        if dur >= 1.0 {
            by_profile.entry(s.profile.clone()).or_default().push(tps);
        }
    }

    // Per-profile MAD outlier check for sub-1s samples
    let mut thresholds: HashMap<String, f64> = HashMap::new();
    for (prof, vals) in &by_profile {
        if vals.len() >= 5 {
            if let Some(med) = median(vals) {
                let devs: Vec<f64> = vals.iter().map(|v| (v - med).abs()).collect();
                let mad = median(&devs).unwrap_or(0.0);
                let bound = (med * 8.0).max(med + 12.0 * mad);
                thresholds.insert(prof.clone(), bound);
            }
        }
    }
    for s in samples.iter_mut() {
        if s.status == "ok" {
            let dur = s.duration.unwrap_or(0.0);
            if let (Some(tps), Some(&bound)) = (s.tps, thresholds.get(&s.profile)) {
                if (dur < 1.5 && tps > bound) || tps > (bound * 1.5).max(1000.0) {
                    s.outlier = true;
                    s.status = "unreliable";
                }
            }
        }
    }
}

fn push_ring<T>(ring: &mut VecDeque<T>, item: T, cap: usize) {
    if ring.len() >= cap {
        ring.pop_front();
    }
    ring.push_back(item);
}

fn round1(v: f64) -> f64 {
    (v * 10.0).round() / 10.0
}

fn round2(v: f64) -> f64 {
    (v * 100.0).round() / 100.0
}

fn round4(v: f64) -> f64 {
    (v * 10000.0).round() / 10000.0
}

fn default_max_context_for_model(model: &str) -> u64 {
    let low = model.to_ascii_lowercase();
    if low.contains("gemini")
        || low.contains("neon")
        || low.contains("carbon")
        || low.contains("argon")
    {
        1_000_000
    } else if low.contains("claude")
        || low.contains("sonnet")
        || low.contains("opus")
        || low.contains("gpt")
        || low.contains("codex")
        || low.contains("o3")
        || low.contains("o4")
    {
        200_000
    } else {
        512_000
    }
}

fn is_user_input_step(st: &Value) -> bool {
    let sc = st.get("stepCase").and_then(Value::as_str).unwrap_or("");
    if sc == "userInput" {
        return true;
    }
    if let Some(t) = st.get("type").and_then(Value::as_str) {
        return t.contains("USER_INPUT");
    }
    sc.is_empty() && st.get("type").and_then(Value::as_u64) == Some(14)
}

/// Computes normalized speed (windowTps / latestTps / sessionTps / peakTps),
/// TTFT, prompt cache hit rate + break detection, context window occupancy,
/// and current-turn token totals from a projected `GetCascadeTrajectory` response.
pub fn compute_trajectory_metrics(response: &Value) -> Value {
    let traj = response.get("trajectory").unwrap_or(response);
    let steps = traj
        .get("steps")
        .and_then(Value::as_array)
        .map(Vec::as_slice)
        .unwrap_or(&[]);
    let gms = traj
        .get("generatorMetadata")
        .and_then(Value::as_array)
        .map(Vec::as_slice)
        .unwrap_or(&[]);

    let mut samples: Vec<Sample> = Vec::with_capacity(gms.len());
    let mut seen_ids: HashSet<String> = HashSet::new();

    let last_user_idx = steps.iter().rposition(is_user_input_step);
    let mut in_current_turn = last_user_idx.is_none();

    let mut total_input: u64 = 0;
    let mut total_output: u64 = 0;
    let mut total_cache_read: u64 = 0;
    let mut total_cache_write: u64 = 0;
    let mut total_uncached: u64 = 0;
    let mut turn_input: u64 = 0;
    let mut turn_output: u64 = 0;
    let mut turn_cache_read: u64 = 0;
    let mut turn_cache_write: u64 = 0;
    let mut turn_uncached: u64 = 0;
    let mut turn_requests: u64 = 0;
    let mut ttft_sum: f64 = 0.0;
    let mut ttft_count: u64 = 0;
    let mut latest_ttft: Option<f64> = None;
    let mut model_seconds: f64 = 0.0;
    let mut active_model = String::new();

    let mut prev_cache: Option<(f64, u64)> = None;
    let mut latest_cache_hit: Option<f64> = None;
    let mut latest_cache_break = false;
    let mut cache_break_count: u64 = 0;

    let mut last_cw_used: Option<u64> = None;
    let mut last_cw_max: Option<u64> = None;
    let mut last_cw_source = "generatorMetadata";

    for (idx, g) in gms.iter().enumerate() {
        let Some(chat) = g.get("chatModel").and_then(Value::as_object) else {
            continue;
        };
        let step_indices: Vec<usize> = g
            .get("stepIndices")
            .and_then(Value::as_array)
            .map(|arr| {
                arr.iter()
                    .filter_map(|v| v.as_u64().map(|n| n as usize))
                    .collect()
            })
            .unwrap_or_default();

        let is_compaction = !step_indices.is_empty()
            && step_indices.iter().all(|&si| {
                steps.get(si).is_some_and(|st| {
                    let typ = st.get("type").and_then(Value::as_str).unwrap_or("");
                    let sc = st.get("stepCase").and_then(Value::as_str).unwrap_or("");
                    typ.contains("CHECKPOINT")
                        || typ.contains("COMPACT")
                        || sc == "checkpoint"
                        || st.get("checkpoint").is_some_and(Value::is_object)
                })
            });

        if !is_compaction {
            if let Some(cw) = chat
                .get("chatStartMetadata")
                .and_then(|m| m.get("contextWindowMetadata"))
                .and_then(Value::as_object)
            {
                if let Some(used) = as_u64_lenient(cw.get("estimatedTokensUsed")) {
                    last_cw_used = Some(used);
                    if let Some(mx) = as_u64_lenient(cw.get("maxContextTokens")).filter(|&m| m > 0)
                    {
                        last_cw_max = Some(mx);
                    }
                }
            }
        }

        let Some(usage) = chat.get("usage").and_then(Value::as_object) else {
            continue;
        };

        let dedup_id = usage
            .get("responseId")
            .and_then(Value::as_str)
            .filter(|s| !s.is_empty())
            .map(|r| format!("r:{r}"))
            .or_else(|| {
                usage
                    .get("messageId")
                    .and_then(Value::as_str)
                    .filter(|s| !s.is_empty())
                    .map(|m| format!("m:{m}"))
            })
            .unwrap_or_else(|| format!("i:{idx}"));
        if !seen_ids.insert(dedup_id) {
            continue;
        }

        let uncached = as_u64_lenient(usage.get("inputTokens")).unwrap_or(0);
        let cache_read = as_u64_lenient(usage.get("cacheReadTokens")).unwrap_or(0);
        let cache_write = as_u64_lenient(usage.get("cacheWriteTokens")).unwrap_or(0);
        let req_in = uncached
            .saturating_add(cache_read)
            .saturating_add(cache_write);
        total_uncached = total_uncached.saturating_add(uncached);
        total_cache_read = total_cache_read.saturating_add(cache_read);
        total_cache_write = total_cache_write.saturating_add(cache_write);
        total_input = total_input.saturating_add(req_in);

        if req_in > 0 && !is_compaction {
            let step_hit = (cache_read as f64) / (req_in as f64);
            let is_break = prev_cache.is_some_and(|(prev_hit, prev_cached)| {
                (prev_hit >= 0.5
                    && step_hit <= prev_hit - 0.25
                    && (cache_read as f64) < (prev_cached as f64) * 0.9)
                    || (prev_cached >= 20_000 && cache_read == 0)
            });
            if is_break {
                cache_break_count += 1;
            }
            latest_cache_hit = Some(step_hit);
            latest_cache_break = is_break;
            prev_cache = Some((step_hit, cache_read));
        }

        let output = as_u64_lenient(usage.get("outputTokens"));
        let visible = as_u64_lenient(usage.get("responseOutputTokens"));
        let thinking = as_u64_lenient(usage.get("thinkingOutputTokens"));
        let response_tokens = visible.or_else(|| match (output, thinking) {
            (Some(o), Some(th)) => Some(o.saturating_sub(th)),
            _ => output,
        });
        let decode_tokens = output.or(response_tokens);
        if let Some(o) = decode_tokens {
            total_output = total_output.saturating_add(o);
        }

        let belongs_to_turn = match last_user_idx {
            Some(u) if !step_indices.is_empty() => {
                let after = step_indices.iter().any(|&si| si > u);
                in_current_turn = after;
                after
            }
            Some(_) => in_current_turn,
            None => true,
        };
        if belongs_to_turn {
            turn_requests += 1;
            turn_uncached = turn_uncached.saturating_add(uncached);
            turn_cache_read = turn_cache_read.saturating_add(cache_read);
            turn_cache_write = turn_cache_write.saturating_add(cache_write);
            turn_input = turn_input.saturating_add(req_in);
            if let Some(o) = decode_tokens {
                turn_output = turn_output.saturating_add(o);
            }
        }

        let duration = parse_duration_seconds(chat.get("streamingDuration"));
        let ttft = parse_duration_seconds(chat.get("timeToFirstToken"));
        if let Some(t) = ttft {
            ttft_sum += t;
            ttft_count += 1;
            if !is_compaction {
                latest_ttft = Some(t);
            }
        }
        model_seconds += ttft.unwrap_or(0.0) + duration.unwrap_or(0.0);

        let sample_model = chat
            .get("modelDisplayName")
            .and_then(Value::as_str)
            .or_else(|| chat.get("responseModel").and_then(Value::as_str))
            .unwrap_or("")
            .trim()
            .to_string();
        if !is_compaction && !sample_model.is_empty() {
            active_model = sample_model.clone();
        }

        let tool_only = !step_indices.is_empty()
            && step_indices.iter().all(|&si| {
                steps.get(si).is_some_and(|st| {
                    st.get("hasToolCalls").and_then(Value::as_bool) == Some(true)
                        && st.get("hasResponseText").and_then(Value::as_bool) != Some(true)
                })
            });

        let provider = usage
            .get("apiProvider")
            .and_then(Value::as_str)
            .unwrap_or("");
        let profile = format!("{provider}|{}", canonical_model_base(&sample_model));

        samples.push(Sample {
            decode_tokens,
            response_tokens,
            duration,
            ttft,
            tps: None,
            model: sample_model,
            profile,
            tool_only,
            is_compaction,
            status: "missing",
            outlier: false,
        });
    }

    classify_samples(&mut samples);

    let active_base = canonical_model_base(&active_model);
    let mut win_model_rep: VecDeque<(u64, f64)> = VecDeque::with_capacity(5);
    let mut win_model_all: VecDeque<(u64, f64)> = VecDeque::with_capacity(5);
    let mut win_any_rep: VecDeque<(u64, f64)> = VecDeque::with_capacity(5);
    let mut win_any_all: VecDeque<(u64, f64)> = VecDeque::with_capacity(5);

    let mut streaming_seconds = 0.0;
    let mut sampled_tokens: u64 = 0;
    let mut peak_tps: Option<f64> = None;
    let mut latest_ok_tps: Option<f64> = None;
    let mut accepted_count: u64 = 0;

    for s in &samples {
        if s.status != "ok" {
            continue;
        }
        let Some(tok) = s.decode_tokens.or(s.response_tokens) else {
            continue;
        };
        let Some(dur) = s.duration else {
            continue;
        };
        accepted_count += 1;
        streaming_seconds += dur;
        sampled_tokens = sampled_tokens.saturating_add(tok);
        if let Some(tps) = s.tps {
            if !s.is_compaction && dur >= 0.5 && tok >= 25 {
                peak_tps = Some(peak_tps.map_or(tps, |cur| cur.max(tps)));
            }
            if !s.is_compaction || latest_ok_tps.is_none() {
                latest_ok_tps = Some(tps);
            }
        }
        push_ring(&mut win_any_all, (tok, dur), 5);
        if !s.is_compaction {
            if tok >= 25 {
                push_ring(&mut win_any_rep, (tok, dur), 5);
            }
            if active_base.is_empty()
                || s.model.is_empty()
                || canonical_model_base(&s.model) == active_base
            {
                push_ring(&mut win_model_all, (tok, dur), 5);
                if tok >= 25 {
                    push_ring(&mut win_model_rep, (tok, dur), 5);
                }
            }
        }
    }

    let chosen_win = if !win_model_rep.is_empty() {
        &win_model_rep
    } else if !win_model_all.is_empty() {
        &win_model_all
    } else if !win_any_rep.is_empty() {
        &win_any_rep
    } else {
        &win_any_all
    };
    let (win_tok, win_dur) = chosen_win.iter().fold((0u64, 0.0f64), |(t, d), &(st, sd)| {
        (t.saturating_add(st), d + sd)
    });
    let window_tps = (win_dur > 0.0).then_some((win_tok as f64) / win_dur);
    let session_tps =
        (streaming_seconds > 0.0).then_some((sampled_tokens as f64) / streaming_seconds);
    let headline_tps = window_tps.or(session_tps);

    let session_ttft = (ttft_count > 0).then_some(ttft_sum / (ttft_count as f64));
    let headline_ttft = latest_ttft.or(session_ttft);

    // Prefer live AgentState.contextWindowUsage if present
    let mut compacted_after = false;
    if let Some(cwu) = response
        .get("contextWindowUsage")
        .or_else(|| traj.get("contextWindowUsage"))
        .and_then(Value::as_object)
    {
        if let Some(used) = as_u64_lenient(cwu.get("estimatedTokensUsed")) {
            last_cw_used = Some(used);
            last_cw_source = "liveAgentState";
            if let Some(mx) = as_u64_lenient(cwu.get("maxContextTokens")).filter(|&m| m > 0) {
                last_cw_max = Some(mx);
            }
            compacted_after = cwu
                .get("estimatedAfterCompaction")
                .and_then(Value::as_bool)
                .unwrap_or(false);
        }
    }

    let compacted_indices = response
        .get("compactedAtStepIndices")
        .or_else(|| traj.get("compactedAtStepIndices"))
        .and_then(Value::as_array)
        .map(Vec::len)
        .unwrap_or(0);

    let max_tokens = last_cw_max.unwrap_or_else(|| default_max_context_for_model(&active_model));
    let context_obj = last_cw_used.map(|used| {
        let frac = ((used as f64) / (max_tokens.max(1) as f64)).clamp(0.0, 1.0);
        json!({
            "model": if active_model.is_empty() { Value::Null } else { Value::String(active_model.clone()) },
            "usedTokens": used,
            "maxTokens": max_tokens,
            "usedFraction": round4(frac),
            "usedPct": (frac * 100.0).round() as u64,
            "remainingTokens": max_tokens.saturating_sub(used),
            "compactedCount": compacted_indices,
            "estimatedAfterCompaction": compacted_after,
            "source": last_cw_source,
        })
    });

    let rounds = steps.iter().filter(|s| is_user_input_step(s)).count() as u64;

    let session_cache_hit =
        (total_input > 0).then_some((total_cache_read as f64) / (total_input as f64));
    let total_tokens = total_input.saturating_add(total_output);
    let turn_tokens = turn_input.saturating_add(turn_output);

    json!({
        "conversationId": traj.get("cascadeId").and_then(Value::as_str),
        "status": response.get("status").cloned().unwrap_or(Value::Null),
        "model": if active_model.is_empty() { Value::Null } else { Value::String(active_model) },
        "rounds": rounds,
        "steps": as_u64_lenient(response.get("numTotalSteps")).unwrap_or(steps.len() as u64),
        "requests": samples.len(),
        "measuredRequests": accepted_count,
        "tps": headline_tps.map(round1),
        "windowTps": window_tps.map(round1),
        "sessionTps": session_tps.map(round1),
        "latestTps": latest_ok_tps.map(round1),
        "peakTps": peak_tps.map(round1),
        "ttftSeconds": headline_ttft.map(round2),
        "sessionTtftSeconds": session_ttft.map(round2),
        "latestTtftSeconds": latest_ttft.map(round2),
        "modelSeconds": round2(model_seconds),
        "streamingSeconds": round2(streaming_seconds),
        "totalTokens": total_tokens,
        "turnTokens": turn_tokens,
        "tokens": {
            "inputTokens": total_input,
            "outputTokens": total_output,
            "uncachedTokens": total_uncached,
            "cachedTokens": total_cache_read,
            "cacheWriteTokens": total_cache_write,
            "totalTokens": total_tokens,
        },
        "currentTurn": {
            "turnIndex": rounds,
            "requests": turn_requests,
            "inputTokens": turn_input,
            "outputTokens": turn_output,
            "uncachedTokens": turn_uncached,
            "cachedTokens": turn_cache_read,
            "cacheWriteTokens": turn_cache_write,
            "totalTokens": turn_tokens,
        },
        "cache": {
            "hitRate": session_cache_hit.map(round4),
            "latestHitRate": latest_cache_hit.map(round4),
            "latestBreak": latest_cache_break,
            "breakCount": cache_break_count,
            "cachedTokens": total_cache_read,
        },
        "context": context_obj,
    })
}

fn parse_iso_ms(raw: Option<&Value>) -> Option<u64> {
    let val = raw?;
    if let Some(n) = val.as_u64() {
        return Some(if n > 100_000_000_000 { n } else { n * 1000 });
    }
    let s = val.as_str()?.trim();
    // Lightweight RFC3339 UTC parser: YYYY-MM-DDTHH:MM:SS(.fff)?Z
    if s.len() < 19 {
        return None;
    }
    let y: i64 = s.get(0..4)?.parse().ok()?;
    let mo: u64 = s.get(5..7)?.parse().ok()?;
    let d: u64 = s.get(8..10)?.parse().ok()?;
    let hh: u64 = s.get(11..13)?.parse().ok()?;
    let mm: u64 = s.get(14..16)?.parse().ok()?;
    let ss: u64 = s.get(17..19)?.parse().ok()?;
    if !(1..=12).contains(&mo) || !(1..=31).contains(&d) || hh > 23 || mm > 59 || ss > 59 {
        return None;
    }
    // Howard Hinnant's days-from-civil algorithm
    let y_adj = if mo <= 2 { y - 1 } else { y };
    let era = if y_adj >= 0 { y_adj } else { y_adj - 399 } / 400;
    let yoe = (y_adj - era * 400) as u64;
    let mp = if mo > 2 { mo - 3 } else { mo + 9 };
    let doy = (153 * mp + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    let days = era * 146_097 + (doe as i64) - 719_468;
    if days < 0 {
        return None;
    }
    let secs = (days as u64) * 86_400 + hh * 3600 + mm * 60 + ss;
    Some(secs * 1000)
}

fn classify_pace(
    remaining_frac: f64,
    reset_at_ms: Option<u64>,
    window_ms: f64,
    now_ms: u64,
) -> &'static str {
    let used = (1.0 - remaining_frac).clamp(0.0, 1.0);
    if remaining_frac <= 0.001 {
        return "exhaust";
    }
    let Some(reset) = reset_at_ms else {
        return if used < 0.02 { "idle" } else { "ok" };
    };
    if reset <= now_ms {
        return "ok";
    }
    let rem_ms = (reset - now_ms) as f64;
    let elapsed_frac = ((window_ms - rem_ms) / window_ms).clamp(0.05, 1.0);
    let pace = used / elapsed_frac;
    if used < 0.02 {
        "idle"
    } else if pace >= 1.45 || remaining_frac <= 0.15 {
        "exhaust"
    } else if pace >= 1.18 || remaining_frac <= 0.35 {
        "tight"
    } else {
        "ok"
    }
}

fn classify_quota_window(
    explicit_window: &str,
    hint: &str,
    reset_ms: Option<u64>,
    now_ms: u64,
    allow_5h_fallback: bool,
) -> Option<&'static str> {
    let win = explicit_window
        .trim()
        .to_ascii_lowercase()
        .trim_start_matches("quota_window_")
        .trim_start_matches("quota-window-")
        .to_string();
    if !win.is_empty() {
        if matches!(
            win.as_str(),
            "weekly" | "week" | "1w" | "7d" | "7_days" | "7-days"
        ) || win.contains("week")
            || win.contains("7d")
        {
            return Some("weekly");
        }
        if matches!(
            win.as_str(),
            "5h" | "5hr" | "5_hours" | "5-hours" | "five_hours" | "five-hours" | "fivehour"
        ) || win.contains("5h")
            || win.contains("five")
            || win.contains("hour")
        {
            return Some("5h");
        }
    }

    if hint.contains("week") || hint.contains("7d") || hint.contains("1w") {
        return Some("weekly");
    }
    if hint.contains("5h") || hint.contains("five") || hint.contains("hour") {
        return Some("5h");
    }
    if reset_ms.is_some_and(|r| r.saturating_sub(now_ms) > MAX_5H_RESET_HORIZON_MS) {
        return Some("weekly");
    }
    allow_5h_fallback.then_some("5h")
}

/// Normalizes `RetrieveUserQuotaSummary` and/or `GetUserStatus` into:
/// - `groups`: rich telemetry quota groups (with `pace`, `5h`, `weekly`)
/// - `legacyQuotaCache`: exact `agy_quota_cache_v1` schema compatible with `core.js` Sidebar/Titlebar/Halo.
pub fn normalize_quota_sources(
    quota_summary: Option<&Value>,
    user_status: Option<&Value>,
    now_ms: u64,
) -> (Vec<Value>, Option<Value>) {
    let mut rich_groups: Vec<Value> = Vec::new();
    let mut legacy_groups: Vec<Value> = Vec::new();

    if let Some(root) = quota_summary
        .and_then(|v| v.get("response").or(Some(v)))
        .and_then(|v| v.get("groups"))
        .and_then(Value::as_array)
    {
        for g in root {
            let name = g
                .get("displayName")
                .and_then(Value::as_str)
                .unwrap_or("Pool")
                .trim();
            let buckets = g
                .get("buckets")
                .and_then(Value::as_array)
                .map(Vec::as_slice)
                .unwrap_or(&[]);

            let mut win_5h: Option<Value> = None;
            let mut win_wk: Option<Value> = None;
            let mut leg_5h: Option<Value> = None;
            let mut leg_wk: Option<Value> = None;

            for b in buckets {
                let bname = b.get("displayName").and_then(Value::as_str).unwrap_or("");
                let bid = b.get("bucketId").and_then(Value::as_str).unwrap_or("");
                let bwin = b.get("window").and_then(Value::as_str).unwrap_or("");
                let hint = format!("{bname} {bid}").to_ascii_lowercase();
                let frac = b
                    .get("remainingFraction")
                    .and_then(Value::as_f64)
                    .or_else(|| {
                        let r = b.get("remaining")?;
                        if let Some(f) = r.get("remainingFraction").and_then(Value::as_f64) {
                            return Some(f);
                        }
                        if r.get("case")
                            .and_then(Value::as_str)
                            .is_some_and(|c| c != "remainingFraction")
                        {
                            return None;
                        }
                        r.get("value").and_then(Value::as_f64)
                    });
                let Some(frac) = frac.filter(|f| f.is_finite()) else {
                    continue;
                };
                let clamped = frac.clamp(0.0, 1.0);
                let pct = (clamped * 100.0).round() as u64;
                let reset_ms = parse_iso_ms(b.get("resetTime"));
                let kind = classify_quota_window(bwin, &hint, reset_ms, now_ms, win_5h.is_none());

                if kind == Some("weekly") {
                    let pace = classify_pace(clamped, reset_ms, WINDOW_WEEKLY_MS, now_ms);
                    win_wk = Some(json!({
                        "pct": pct,
                        "remaining": round4(clamped),
                        "refreshAt": reset_ms,
                        "pace": pace,
                        "disabled": b.get("disabled").and_then(Value::as_bool).unwrap_or(false),
                    }));
                    leg_wk = Some(json!({ "pct": pct, "refreshAt": reset_ms }));
                } else if kind == Some("5h") {
                    let pace = classify_pace(clamped, reset_ms, WINDOW_5H_MS, now_ms);
                    win_5h = Some(json!({
                        "pct": pct,
                        "remaining": round4(clamped),
                        "refreshAt": reset_ms,
                        "pace": pace,
                        "disabled": b.get("disabled").and_then(Value::as_bool).unwrap_or(false),
                    }));
                    leg_5h = Some(json!({ "pct": pct, "refreshAt": reset_ms }));
                }
            }

            if win_5h.is_some() || win_wk.is_some() {
                rich_groups.push(json!({
                    "name": name,
                    "fiveHour": win_5h,
                    "weekly": win_wk,
                }));
                legacy_groups.push(json!({
                    "fullLabel": name,
                    "label": name,
                    "fiveHour": leg_5h,
                    "weekly": leg_wk,
                }));
            }
        }
    }

    // Fallback to clientModelConfigs[].quotaInfo from GetUserStatus when summary is empty.
    // Note: GetUserStatus only reports each model's currently binding quota window (5h OR weekly),
    // so classify by explicit `window` or `resetTime` horizon (>6h => weekly) instead of hardcoding 5h.
    if rich_groups.is_empty() {
        if let Some(configs) = user_status
            .and_then(|u| u.pointer("/userStatus/cascadeModelConfigData/clientModelConfigs"))
            .and_then(Value::as_array)
        {
            let mut by_pool: Map<String, Value> = Map::new();
            for cfg in configs {
                let label = cfg.get("label").and_then(Value::as_str).unwrap_or("");
                let low = label.to_ascii_lowercase();
                let pool =
                    if low.contains("claude") || low.contains("sonnet") || low.contains("opus") {
                        "Claude Models"
                    } else if low.contains("gpt") || low.contains("codex") {
                        "OpenAI Models"
                    } else {
                        "Gemini Models"
                    };
                let Some(qi) = cfg.get("quotaInfo").and_then(Value::as_object) else {
                    continue;
                };
                let Some(frac) = qi
                    .get("remainingFraction")
                    .and_then(Value::as_f64)
                    .filter(|f| f.is_finite())
                else {
                    continue;
                };
                let clamped = frac.clamp(0.0, 1.0);
                let pct = (clamped * 100.0).round() as u64;
                let reset_ms = parse_iso_ms(qi.get("resetTime"));
                let qwin = qi.get("window").and_then(Value::as_str).unwrap_or("");
                let is_weekly =
                    classify_quota_window(qwin, "", reset_ms, now_ms, true) == Some("weekly");
                let slot = if is_weekly { "weekly" } else { "fiveHour" };
                let win_ms = if is_weekly {
                    WINDOW_WEEKLY_MS
                } else {
                    WINDOW_5H_MS
                };

                let entry = by_pool.entry(pool.to_string()).or_insert_with(|| {
                    json!({
                        "name": pool,
                        "fiveHour": Value::Null,
                        "weekly": Value::Null,
                    })
                });
                let replace = entry
                    .get(slot)
                    .and_then(|prev| prev.get("pct").and_then(Value::as_u64))
                    .is_none_or(|prev_pct| pct < prev_pct);
                if replace {
                    let pace = classify_pace(clamped, reset_ms, win_ms, now_ms);
                    if let Some(obj) = entry.as_object_mut() {
                        obj.insert(
                            slot.to_string(),
                            json!({
                                "pct": pct,
                                "remaining": round4(clamped),
                                "refreshAt": reset_ms,
                                "pace": pace,
                                "disabled": false,
                            }),
                        );
                    }
                }
            }
            for (name, entry) in by_pool {
                let leg_slot = |slot: &str| {
                    entry.get(slot).and_then(|v| {
                        v.get("pct").and_then(Value::as_u64).map(|pct| {
                            json!({
                                "pct": pct,
                                "refreshAt": v.get("refreshAt").cloned().unwrap_or(Value::Null),
                            })
                        })
                    })
                };
                legacy_groups.push(json!({
                    "fullLabel": name,
                    "label": name,
                    "fiveHour": leg_slot("fiveHour"),
                    "weekly": leg_slot("weekly"),
                }));
                rich_groups.push(entry);
            }
        }
    }

    let legacy_cache = if legacy_groups.is_empty() {
        None
    } else {
        Some(json!({
            "syncedAt": now_ms,
            "plan": "LS Live",
            "groups": legacy_groups,
        }))
    };
    (rich_groups, legacy_cache)
}

/// Computes a deterministic 16-hex FNV-1a semantic signature over the snapshot
/// (ignoring transient timestamps) for `{ unchanged: true, sig }` delta short-circuiting.
pub fn compute_snapshot_sig(snapshot: &Value) -> String {
    let core = json!({
        "conn": snapshot.get("connection"),
        "groups": snapshot.get("groups"),
        "speed": snapshot.get("speed"),
    });
    let bytes = serde_json::to_vec(&core).unwrap_or_default();
    fnv1a_64_hex(&bytes)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn computes_window_tps_and_quarantines_short_burst_outliers() {
        let traj = json!({
            "status": "CASCADE_RUN_STATUS_IDLE",
            "trajectory": {
                "cascadeId": "11111111-2222-3333-4444-555555555555",
                "steps": [
                    { "type": "CORTEX_STEP_TYPE_USER_INPUT" },
                    { "type": "CORTEX_STEP_TYPE_PLANNER_RESPONSE", "hasResponseText": true }
                ],
                "generatorMetadata": [
                    {
                        "stepIndices": [1],
                        "chatModel": {
                            "modelDisplayName": "Gemini 4 Neon (High)",
                            "streamingDuration": "2.0s",
                            "timeToFirstToken": "0.45s",
                            "usage": {
                                "responseId": "r1",
                                "inputTokens": "1000",
                                "cacheReadTokens": "9000",
                                "cacheWriteTokens": "0",
                                "outputTokens": "120",
                                "apiProvider": "GOOGLE"
                            },
                            "chatStartMetadata": {
                                "contextWindowMetadata": {
                                    "estimatedTokensUsed": 120000,
                                    "maxContextTokens": 1000000
                                }
                            }
                        }
                    },
                    {
                        "stepIndices": [1],
                        "chatModel": {
                            "modelDisplayName": "Gemini 4 Neon (High)",
                            "streamingDuration": "0.1s",
                            "timeToFirstToken": "0.3s",
                            "usage": {
                                "responseId": "r2-burst",
                                "inputTokens": "500",
                                "cacheReadTokens": "9500",
                                "outputTokens": "150",
                                "apiProvider": "GOOGLE"
                            }
                        }
                    },
                    {
                        "stepIndices": [1],
                        "chatModel": {
                            "modelDisplayName": "Gemini 4 Neon (High)",
                            "streamingDuration": "3.0s",
                            "timeToFirstToken": "0.55s",
                            "usage": {
                                "responseId": "r3",
                                "inputTokens": "8000",
                                "cacheReadTokens": "2000",
                                "outputTokens": "240",
                                "apiProvider": "GOOGLE"
                            }
                        }
                    }
                ]
            }
        });

        let m = compute_trajectory_metrics(&traj);
        // r2-burst has 150 / 0.1 = 1500 tok/s (<1s && >800) -> quarantined!
        // Remaining r1 (120/2s) + r3 (240/3s) => 360 / 5s = 72.0 tok/s
        assert_eq!(m["measuredRequests"].as_u64(), Some(2));
        assert_eq!(m["windowTps"].as_f64(), Some(72.0));
        assert_eq!(m["latestTps"].as_f64(), Some(80.0));
        assert_eq!(m["ttftSeconds"].as_f64(), Some(0.55));
        assert_eq!(m["cache"]["latestBreak"].as_bool(), Some(true));
        assert_eq!(m["cache"]["breakCount"].as_u64(), Some(1));
        assert_eq!(m["context"]["usedPct"].as_u64(), Some(12));
        assert_eq!(m["rounds"].as_u64(), Some(1));
        assert_eq!(m["turnTokens"].as_u64(), m["totalTokens"].as_u64());
        assert_eq!(m["currentTurn"]["requests"].as_u64(), Some(3));
    }

    #[test]
    fn current_turn_tokens_isolate_latest_user_prompt_and_reset_to_zero() {
        let base_gm = |rid: &str, si: Vec<u64>, inp: &str, cr: &str, cw: &str, out: &str| {
            json!({
                "stepIndices": si,
                "chatModel": {
                    "modelDisplayName": "Gemini 4 Neon (High)",
                    "streamingDuration": "1.0s",
                    "usage": {
                        "responseId": rid,
                        "inputTokens": inp,
                        "cacheReadTokens": cr,
                        "cacheWriteTokens": cw,
                        "outputTokens": out,
                    }
                }
            })
        };

        // Turn 1 finished (2 requests: 10,500 + 12,300 = 22,800)
        let turn1 = json!({
            "trajectory": {
                "steps": [
                    { "type": 14, "stepCase": "userInput" },
                    { "type": 15, "stepCase": "plannerResponse" },
                    { "type": 8, "stepCase": "viewFile" },
                    { "type": 15, "stepCase": "plannerResponse" }
                ],
                "generatorMetadata": [
                    base_gm("r1", vec![1, 2], "1000", "9000", "200", "300"),
                    base_gm("r2", vec![3], "800", "11000", "0", "500")
                ]
            }
        });
        let m1 = compute_trajectory_metrics(&turn1);
        assert_eq!(m1["rounds"].as_u64(), Some(1));
        assert_eq!(m1["totalTokens"].as_u64(), Some(22_800));
        assert_eq!(m1["turnTokens"].as_u64(), Some(22_800));
        assert_eq!(m1["currentTurn"]["requests"].as_u64(), Some(2));

        // User sends question 2 -> new userInput at index 4, no GM after it yet -> resets to 0
        let turn2_start = json!({
            "trajectory": {
                "steps": [
                    { "type": 14, "stepCase": "userInput" },
                    { "type": 15, "stepCase": "plannerResponse" },
                    { "type": 8, "stepCase": "viewFile" },
                    { "type": 15, "stepCase": "plannerResponse" },
                    { "type": 14, "stepCase": "userInput" }
                ],
                "generatorMetadata": [
                    base_gm("r1", vec![1, 2], "1000", "9000", "200", "300"),
                    base_gm("r2", vec![3], "800", "11000", "0", "500")
                ]
            }
        });
        let m2_start = compute_trajectory_metrics(&turn2_start);
        assert_eq!(m2_start["rounds"].as_u64(), Some(2));
        assert_eq!(m2_start["totalTokens"].as_u64(), Some(22_800));
        assert_eq!(m2_start["turnTokens"].as_u64(), Some(0));
        assert_eq!(m2_start["currentTurn"]["requests"].as_u64(), Some(0));
        assert_eq!(m2_start["currentTurn"]["turnIndex"].as_u64(), Some(2));

        // Turn 2 accumulates new requests (15,000 + 16,400 = 31,400), including trailing empty stepIndices
        let turn2_live = json!({
            "trajectory": {
                "steps": [
                    { "type": 14, "stepCase": "userInput" },
                    { "type": 15, "stepCase": "plannerResponse" },
                    { "type": 8, "stepCase": "viewFile" },
                    { "type": 15, "stepCase": "plannerResponse" },
                    { "type": 14, "stepCase": "userInput" },
                    { "type": 15, "stepCase": "plannerResponse" },
                    { "type": 15, "stepCase": "plannerResponse" }
                ],
                "generatorMetadata": [
                    base_gm("r1", vec![1, 2], "1000", "9000", "200", "300"),
                    base_gm("r2", vec![3], "800", "11000", "0", "500"),
                    base_gm("r3", vec![5], "1500", "13000", "100", "400"),
                    base_gm("r4", vec![], "1200", "14500", "0", "700")
                ]
            }
        });
        let m2_live = compute_trajectory_metrics(&turn2_live);
        assert_eq!(m2_live["rounds"].as_u64(), Some(2));
        assert_eq!(m2_live["totalTokens"].as_u64(), Some(54_200));
        assert_eq!(m2_live["turnTokens"].as_u64(), Some(31_400));
        assert_eq!(m2_live["currentTurn"]["inputTokens"].as_u64(), Some(30_300));
        assert_eq!(m2_live["currentTurn"]["outputTokens"].as_u64(), Some(1_100));
        assert_eq!(
            m2_live["currentTurn"]["cachedTokens"].as_u64(),
            Some(27_500)
        );
        assert_eq!(
            m2_live["currentTurn"]["uncachedTokens"].as_u64(),
            Some(2_700)
        );
        assert_eq!(
            m2_live["currentTurn"]["cacheWriteTokens"].as_u64(),
            Some(100)
        );
        assert_eq!(m2_live["currentTurn"]["requests"].as_u64(), Some(2));

        // Out-of-order pre-turn GM with empty trailing GM does not stick in_current_turn=true
        let out_of_order = json!({
            "trajectory": {
                "steps": [
                    { "type": 14, "stepCase": "userInput" },
                    { "type": 15, "stepCase": "plannerResponse" },
                    { "type": 14, "stepCase": "userInput" },
                    { "type": 15, "stepCase": "plannerResponse" }
                ],
                "generatorMetadata": [
                    base_gm("turn2", vec![3], "100", "900", "0", "50"),
                    base_gm("late-turn1", vec![1], "200", "1000", "0", "100"),
                    base_gm("trailing-turn1", vec![], "300", "1100", "0", "150")
                ]
            }
        });
        let moo = compute_trajectory_metrics(&out_of_order);
        assert_eq!(moo["turnTokens"].as_u64(), Some(1_050));
        assert_eq!(moo["currentTurn"]["requests"].as_u64(), Some(1));
    }

    #[test]
    fn normalizes_quota_summary_to_rich_and_legacy_cache() {
        let now_ms = 1_765_000_000_000u64;
        let summary = json!({
            "response": {
                "groups": [{
                    "displayName": "Gemini Models",
                    "buckets": [
                        { "bucketId": "5h", "displayName": "5-Hour", "remainingFraction": 0.72, "resetTime": "2026-12-07T14:00:00Z" },
                        { "bucketId": "weekly", "displayName": "Weekly", "remainingFraction": 0.91, "resetTime": "2026-12-12T00:00:00Z" }
                    ]
                }]
            }
        });
        let (rich, legacy) = normalize_quota_sources(Some(&summary), None, now_ms);
        assert_eq!(rich.len(), 1);
        assert_eq!(rich[0]["fiveHour"]["pct"].as_u64(), Some(72));
        assert_eq!(rich[0]["weekly"]["pct"].as_u64(), Some(91));
        let leg = legacy.expect("legacy quota cache should be emitted");
        assert_eq!(leg["groups"][0]["fiveHour"]["pct"].as_u64(), Some(72));
        assert_eq!(leg["groups"][0]["weekly"]["pct"].as_u64(), Some(91));
    }

    #[test]
    fn normalizes_user_status_fallback_weekly_by_reset_horizon_not_five_hour() {
        // Now = 2026-12-10T07:00:00Z (1_796_886_000_000 ms)
        let now_ms = 1_796_886_000_000u64;
        let user_status = json!({
            "userStatus": {
                "cascadeModelConfigData": {
                    "clientModelConfigs": [
                        {
                            "label": "Gemini 4 Neon (High)",
                            // ~3d 5h in the future -> weekly window, NOT 5h!
                            "quotaInfo": {
                                "remainingFraction": 0.21,
                                "resetTime": "2026-12-13T13:00:00.000Z"
                            }
                        },
                        {
                            "label": "Claude Opus 5.5 (High)",
                            // ~4h 30m in the future -> 5h window
                            "quotaInfo": {
                                "remainingFraction": 0.94,
                                "resetTime": "2026-12-10T11:30:00.000Z"
                            }
                        }
                    ]
                }
            }
        });
        let (rich, legacy) = normalize_quota_sources(None, Some(&user_status), now_ms);
        let gemini = rich
            .iter()
            .find(|g| g["name"] == "Gemini Models")
            .expect("gemini group");
        assert!(
            gemini["fiveHour"].is_null(),
            "weekly quotaInfo must not be mislabeled as fiveHour"
        );
        assert_eq!(gemini["weekly"]["pct"].as_u64(), Some(21));

        let claude = rich
            .iter()
            .find(|g| g["name"] == "Claude Models")
            .expect("claude group");
        assert_eq!(claude["fiveHour"]["pct"].as_u64(), Some(94));
        assert!(claude["weekly"].is_null());

        let leg = legacy.expect("legacy cache");
        let leg_gem = leg["groups"]
            .as_array()
            .unwrap()
            .iter()
            .find(|g| g["label"] == "Gemini Models")
            .unwrap();
        assert!(leg_gem["fiveHour"].is_null());
        assert_eq!(leg_gem["weekly"]["pct"].as_u64(), Some(21));
    }

    #[test]
    fn normalizes_proto_oneof_remaining_and_ignores_remaining_amount() {
        let now_ms = 1_796_886_000_000u64;
        let summary = json!({
            "response": {
                "groups": [{
                    "displayName": "Gemini Models",
                    "buckets": [
                        {
                            "bucketId": "gemini-weekly",
                            "displayName": "Weekly Limit Remaining",
                            "window": "weekly",
                            "remaining": { "case": "remainingFraction", "value": 0.1864 },
                            "resetTime": "2026-12-13T13:02:34.000Z"
                        },
                        {
                            "bucketId": "gemini-5h",
                            "displayName": "Five Hour Limit Remaining",
                            "window": "5h",
                            "remaining": { "case": "remainingFraction", "value": 0.8915 },
                            "resetTime": "2026-12-10T12:12:22.000Z"
                        },
                        {
                            "bucketId": "credits-extra",
                            "displayName": "Extra Credits",
                            "remaining": { "case": "remainingAmount", "value": 5000 }
                        }
                    ]
                }]
            }
        });
        let (rich, legacy) = normalize_quota_sources(Some(&summary), None, now_ms);
        assert_eq!(rich.len(), 1);
        assert_eq!(rich[0]["fiveHour"]["pct"].as_u64(), Some(89));
        assert_eq!(rich[0]["weekly"]["pct"].as_u64(), Some(19));
        let leg = legacy.expect("legacy cache");
        assert_eq!(leg["groups"][0]["fiveHour"]["pct"].as_u64(), Some(89));
        assert_eq!(leg["groups"][0]["weekly"]["pct"].as_u64(), Some(19));
    }
}
