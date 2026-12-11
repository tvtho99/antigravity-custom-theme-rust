use crate::rpc::telemetry_metrics::{
    compute_snapshot_sig, compute_trajectory_metrics, normalize_quota_sources,
};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::{Read, Write};
use std::net::{SocketAddr, TcpStream};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

const MAX_LS_RESPONSE_BYTES: usize = 6 * 1024 * 1024;
const FORCE_QUOTA_COOLDOWN: Duration = Duration::from_secs(60);
const IDLE_CACHE_TTL: Duration = Duration::from_secs(60);

#[derive(Debug, Default)]
struct TelemetryState {
    last_activity: Option<Instant>,
    last_force_quota_at: Option<Instant>,
    last_quota_groups: Vec<Value>,
    last_legacy_quota: Option<Value>,
    last_quota_updated_ms: u64,
    last_quota_from_summary: bool,
    last_speed_by_cid: HashMap<String, Value>,
    last_sig_by_cid: HashMap<String, String>,
}

static STATE: OnceLock<Mutex<TelemetryState>> = OnceLock::new();

fn state_lock() -> &'static Mutex<TelemetryState> {
    STATE.get_or_init(|| Mutex::new(TelemetryState::default()))
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/// Releases cached telemetry snapshots if idle for >= 60s (keeps daemon RAM flat).
pub fn maybe_reclaim_idle_cache() -> bool {
    let mut st = state_lock().lock().unwrap();
    let Some(last) = st.last_activity else {
        return false;
    };
    if last.elapsed() < IDLE_CACHE_TTL {
        return false;
    }
    st.last_speed_by_cid.clear();
    st.last_sig_by_cid.clear();
    st.last_activity = None;
    true
}

/// Returns the most recent quota cache produced via LS RPC or Renderer Proxy along with its age.
pub fn latest_ls_quota() -> Option<(Value, u64)> {
    let st = state_lock().lock().unwrap();
    st.last_legacy_quota
        .clone()
        .map(|q| (q, st.last_quota_updated_ms))
}

/// Returns true when fresh authoritative LS/Proxy quota was received recently enough to skip
/// spawning the heavy hidden Electron Settings window in `daemon.rs`.
/// Partial single-window `GetUserStatus` fallbacks return `false` so Settings sync can still fill missing windows.
pub fn has_fresh_ls_quota(max_age: Duration) -> bool {
    let st = state_lock().lock().unwrap();
    if st.last_legacy_quota.is_none() || st.last_quota_updated_ms == 0 {
        return false;
    }
    let has_complete = st.last_quota_from_summary
        || st.last_quota_groups.iter().any(|g| {
            g.get("fiveHour").is_some_and(Value::is_object)
                && g.get("weekly").is_some_and(Value::is_object)
        });
    if !has_complete {
        return false;
    }
    let age_ms = now_ms().saturating_sub(st.last_quota_updated_ms);
    age_ms <= max_age.as_millis() as u64
}

/// Pure-Rust HTTP/1.1 Connect-JSON POST helper for local Antigravity Language Server (127.0.0.1 only).
pub fn call_local_ls_rpc(
    port: u16,
    csrf_token: &str,
    method: &str,
    body: &Value,
    timeout: Duration,
) -> Result<Value, String> {
    if port == 0 {
        return Err("invalid_ls_port".into());
    }
    if !matches!(
        method,
        "GetUserStatus"
            | "RetrieveUserQuotaSummary"
            | "GetAllCascadeTrajectories"
            | "GetCascadeTrajectory"
            | "GetCascadeTrajectoryGeneratorMetadata"
            | "GetCascadeTrajectorySteps"
    ) {
        return Err("disallowed_ls_method".into());
    }

    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    let mut stream =
        TcpStream::connect_timeout(&addr, timeout).map_err(|e| format!("ls_connect: {e}"))?;
    let _ = stream.set_read_timeout(Some(timeout));
    let _ = stream.set_write_timeout(Some(timeout));

    let payload = serde_json::to_vec(body).map_err(|e| format!("ls_encode: {e}"))?;
    let req = format!(
        "POST /exa.language_server_pb.LanguageServerService/{method} HTTP/1.1\r\n\
         Host: 127.0.0.1:{port}\r\n\
         Content-Type: application/json\r\n\
         Connect-Protocol-Version: 1\r\n\
         x-codeium-csrf-token: {csrf_token}\r\n\
         Content-Length: {}\r\n\
         Connection: close\r\n\r\n",
        payload.len()
    );
    stream
        .write_all(req.as_bytes())
        .and_then(|_| stream.write_all(&payload))
        .map_err(|e| format!("ls_write: {e}"))?;

    let mut raw = Vec::new();
    stream
        .take((MAX_LS_RESPONSE_BYTES + 1) as u64)
        .read_to_end(&mut raw)
        .map_err(|e| format!("ls_read: {e}"))?;
    if raw.len() > MAX_LS_RESPONSE_BYTES {
        return Err("ls_response_too_large".into());
    }

    let Some(split) = raw.windows(4).position(|w| w == b"\r\n\r\n") else {
        return Err("ls_malformed_http".into());
    };
    let head = String::from_utf8_lossy(&raw[..split]);
    let status_line = head.lines().next().unwrap_or("");
    if !status_line.contains(" 200 ") {
        return Err(format!("ls_http_error: {status_line}"));
    }
    let body_bytes = &raw[split + 4..];
    let is_chunked = head.lines().any(|l| {
        l.to_ascii_lowercase()
            .contains("transfer-encoding: chunked")
    });
    let json_bytes = if is_chunked {
        decode_chunked_body(body_bytes).ok_or_else(|| "ls_bad_chunked".to_string())?
    } else {
        body_bytes.to_vec()
    };
    serde_json::from_slice(&json_bytes).map_err(|e| format!("ls_json: {e}"))
}

fn decode_chunked_body(mut data: &[u8]) -> Option<Vec<u8>> {
    let mut out = Vec::new();
    while !data.is_empty() {
        let crlf = data.windows(2).position(|w| w == b"\r\n")?;
        let size_str = std::str::from_utf8(&data[..crlf]).ok()?.trim();
        let hex = size_str.split(';').next()?.trim();
        let size = usize::from_str_radix(hex, 16).ok()?;
        data = &data[crlf + 2..];
        if size == 0 {
            break;
        }
        if data.len() < size + 2 {
            return None;
        }
        out.extend_from_slice(&data[..size]);
        data = &data[size + 2..];
    }
    Some(out)
}

/// Dispatches `agyTelemetryCall` RPC requests from `telemetry_bar.js`.
/// Returns `(response_json, optional_new_legacy_quota_to_broadcast)`.
pub fn handle_request(req: &Value) -> (Value, Option<Value>) {
    let action = req
        .get("action")
        .and_then(Value::as_str)
        .unwrap_or("compute");
    match action {
        "compute" => handle_compute(req),
        "status" => {
            let st = state_lock().lock().unwrap();
            (
                json!({
                    "ok": true,
                    "quotaUpdatedAt": st.last_quota_updated_ms,
                    "cachedConversations": st.last_speed_by_cid.len(),
                    "hasQuota": !st.last_quota_groups.is_empty(),
                }),
                None,
            )
        }
        "canForceQuota" => {
            let mut st = state_lock().lock().unwrap();
            let allowed = st
                .last_force_quota_at
                .is_none_or(|t| t.elapsed() >= FORCE_QUOTA_COOLDOWN);
            if allowed && req.get("consume").and_then(Value::as_bool) == Some(true) {
                st.last_force_quota_at = Some(Instant::now());
            }
            let retry_after_sec = if allowed {
                0
            } else {
                FORCE_QUOTA_COOLDOWN
                    .saturating_sub(st.last_force_quota_at.unwrap().elapsed())
                    .as_secs()
            };
            (
                json!({ "ok": true, "allowed": allowed, "retryAfterSec": retry_after_sec }),
                None,
            )
        }
        "reset" => {
            let mut st = state_lock().lock().unwrap();
            st.last_speed_by_cid.clear();
            st.last_sig_by_cid.clear();
            st.last_activity = None;
            (json!({ "ok": true }), None)
        }
        _ => (
            json!({ "ok": false, "error": "unknown_telemetry_action" }),
            None,
        ),
    }
}

fn handle_compute(req: &Value) -> (Value, Option<Value>) {
    let now = now_ms();
    let cid = req
        .get("conversationId")
        .and_then(Value::as_str)
        .unwrap_or("")
        .trim()
        .to_ascii_lowercase();
    let last_sig = req
        .get("lastSig")
        .and_then(Value::as_str)
        .unwrap_or("")
        .trim();
    let force = req.get("force").and_then(Value::as_bool).unwrap_or(false);
    let connection = req
        .get("connection")
        .and_then(Value::as_str)
        .unwrap_or("renderer-proxy");

    let mut st = state_lock().lock().unwrap();
    st.last_activity = Some(Instant::now());

    // 1. Update quota pools if new quotaSummary or userStatus was supplied
    let mut broadcast_legacy: Option<Value> = None;
    let quota_summary = req.get("quotaSummary").filter(|v| v.is_object());
    let user_status = req.get("userStatus").filter(|v| v.is_object());
    if quota_summary.is_some() || user_status.is_some() {
        let summary_has_groups = quota_summary
            .and_then(|v| v.get("response").or(Some(v)))
            .and_then(|v| v.get("groups"))
            .and_then(Value::as_array)
            .is_some_and(|arr| !arr.is_empty());
        let (groups, legacy) = normalize_quota_sources(quota_summary, user_status, now);
        if !groups.is_empty() {
            // Do not overwrite a recent authoritative quotaSummary (both 5h & weekly)
            // with a partial single-window GetUserStatus fallback.
            let keep_recent_summary = !summary_has_groups
                && st.last_quota_from_summary
                && now.saturating_sub(st.last_quota_updated_ms) < 10 * 60 * 1000;
            if !keep_recent_summary {
                st.last_quota_groups = groups;
                st.last_quota_updated_ms = now;
                st.last_quota_from_summary = summary_has_groups;
                if let Some(leg) = legacy {
                    st.last_legacy_quota = Some(leg.clone());
                    broadcast_legacy = Some(leg);
                }
            }
        }
    }

    // 2. Compute trajectory speed & context if trajectory payload was supplied
    let speed = if let Some(traj_resp) = req.get("trajectoryResponse").filter(|v| v.is_object()) {
        if traj_resp.get("unchanged").and_then(Value::as_bool) == Some(true) {
            st.last_speed_by_cid
                .get(&cid)
                .cloned()
                .unwrap_or(Value::Null)
        } else {
            let computed = compute_trajectory_metrics(traj_resp);
            if !cid.is_empty() {
                if st.last_speed_by_cid.len() >= 32 && !st.last_speed_by_cid.contains_key(&cid) {
                    if let Some(first_key) = st.last_speed_by_cid.keys().next().cloned() {
                        st.last_speed_by_cid.remove(&first_key);
                        st.last_sig_by_cid.remove(&first_key);
                    }
                }
                st.last_speed_by_cid.insert(cid.clone(), computed.clone());
            }
            computed
        }
    } else if !cid.is_empty() {
        st.last_speed_by_cid
            .get(&cid)
            .cloned()
            .unwrap_or(Value::Null)
    } else {
        Value::Null
    };

    let snapshot = json!({
        "ok": true,
        "connection": connection,
        "quotaUpdatedAt": st.last_quota_updated_ms,
        "groups": st.last_quota_groups,
        "speed": speed,
    });
    let sig = compute_snapshot_sig(&snapshot);
    if !cid.is_empty() {
        st.last_sig_by_cid.insert(cid, sig.clone());
    }

    if !force && !last_sig.is_empty() && last_sig == sig {
        return (
            json!({
                "ok": true,
                "unchanged": true,
                "sig": sig,
                "quotaUpdatedAt": st.last_quota_updated_ms,
            }),
            broadcast_legacy,
        );
    }

    let mut out = snapshot;
    if let Some(obj) = out.as_object_mut() {
        obj.insert("sig".to_string(), Value::String(sig));
    }
    (out, broadcast_legacy)
}

#[cfg(test)]
mod tests {
    use super::*;

    static TEST_LOCK: Mutex<()> = Mutex::new(());

    #[test]
    fn delta_sig_short_circuits_unchanged_polls() {
        let _guard = TEST_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        *state_lock().lock().unwrap() = TelemetryState::default();

        let req = json!({
            "action": "compute",
            "conversationId": "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
            "connection": "renderer-proxy",
            "quotaSummary": {
                "response": {
                    "groups": [{
                        "displayName": "Gemini Models",
                        "buckets": [{ "bucketId": "5h", "displayName": "5h", "remainingFraction": 0.85 }]
                    }]
                }
            },
            "trajectoryResponse": {
                "trajectory": {
                    "cascadeId": "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
                    "steps": [{ "type": "CORTEX_STEP_TYPE_USER_INPUT" }],
                    "generatorMetadata": [{
                        "stepIndices": [0],
                        "chatModel": {
                            "modelDisplayName": "Gemini 4 Neon",
                            "streamingDuration": "2.0s",
                            "timeToFirstToken": "0.4s",
                            "usage": { "responseId": "x1", "inputTokens": "100", "cacheReadTokens": "900", "outputTokens": "100" }
                        }
                    }]
                }
            }
        });
        let (first, legacy) = handle_request(&req);
        assert_eq!(first["ok"].as_bool(), Some(true));
        assert!(legacy.is_some());
        let sig = first["sig"].as_str().unwrap().to_string();
        assert_eq!(first["speed"]["windowTps"].as_f64(), Some(50.0));

        let mut req2 = req.clone();
        req2["lastSig"] = Value::String(sig.clone());
        let (second, _) = handle_request(&req2);
        assert_eq!(second["unchanged"].as_bool(), Some(true));
        assert_eq!(second["sig"].as_str(), Some(sig.as_str()));
    }

    #[test]
    fn partial_user_status_does_not_clobber_recent_quota_summary() {
        let _guard = TEST_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        *state_lock().lock().unwrap() = TelemetryState::default();

        let summary_req = json!({
            "action": "compute",
            "conversationId": "bbbbbbbb-bbbb-cccc-dddd-eeeeeeeeeeee",
            "connection": "renderer-proxy",
            "force": true,
            "quotaSummary": {
                "response": {
                    "groups": [{
                        "displayName": "Gemini Models",
                        "buckets": [
                            { "bucketId": "gemini-5h", "window": "5h", "remainingFraction": 0.89 },
                            { "bucketId": "gemini-weekly", "window": "weekly", "remainingFraction": 0.21 }
                        ]
                    }]
                }
            }
        });
        let (r1, leg1) = handle_request(&summary_req);
        assert!(leg1.is_some());
        assert_eq!(r1["groups"][0]["fiveHour"]["pct"].as_u64(), Some(89));
        assert_eq!(r1["groups"][0]["weekly"]["pct"].as_u64(), Some(21));
        assert!(has_fresh_ls_quota(Duration::from_secs(60)));

        // Subsequent partial GetUserStatus-only poll must not wipe the recent full summary
        let fallback_req = json!({
            "action": "compute",
            "conversationId": "bbbbbbbb-bbbb-cccc-dddd-eeeeeeeeeeee",
            "connection": "renderer-proxy",
            "force": true,
            "userStatus": {
                "userStatus": {
                    "cascadeModelConfigData": {
                        "clientModelConfigs": [{
                            "label": "Gemini 4 Neon (High)",
                            "quotaInfo": {
                                "remainingFraction": 0.21,
                                "resetTime": "2030-12-13T13:00:00.000Z"
                            }
                        }]
                    }
                }
            }
        });
        let (r2, leg2) = handle_request(&fallback_req);
        assert!(leg2.is_none());
        assert_eq!(r2["groups"][0]["fiveHour"]["pct"].as_u64(), Some(89));
        assert_eq!(r2["groups"][0]["weekly"]["pct"].as_u64(), Some(21));
    }
}
