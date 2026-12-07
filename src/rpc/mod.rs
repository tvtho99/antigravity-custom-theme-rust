pub mod custom_css;
pub mod drafts;
pub mod inline_diff;
pub mod partitions;
pub mod paste_store;
pub mod telemetry;
pub mod telemetry_metrics;
pub mod transcripts;

use crate::paths::AppPaths;
use serde_json::{json, Value};

pub const PARTITIONS_BINDING: &str = "agyPartitionsCall";
pub const INLINE_DIFF_BINDING: &str = "agyInlineDiffCall";
pub const MEDIA_BINDING: &str = "agyMediaCall";
pub const TRANSCRIPT_BINDING: &str = "agyTranscriptCall";
pub const CUSTOM_CSS_BINDING: &str = "agyCustomCssCall";
pub const PASTE_BINDING: &str = "agyPasteCall";
pub const TELEMETRY_BINDING: &str = "agyTelemetryCall";
pub const DRAFTS_BINDING: &str = "agyDraftsCall";

pub const ALL_RPC_BINDINGS: [&str; 8] = [
    PARTITIONS_BINDING,
    INLINE_DIFF_BINDING,
    MEDIA_BINDING,
    TRANSCRIPT_BINDING,
    CUSTOM_CSS_BINDING,
    PASTE_BINDING,
    TELEMETRY_BINDING,
    DRAFTS_BINDING,
];

/// Dispatches an RPC call received via `Runtime.bindingCalled` on a verified top-level frame.
/// Returns a `(request_id, response_json)` tuple when the payload carries a string `reqId`.
pub fn dispatch_rpc(
    binding_name: &str,
    raw_payload: &str,
    paths: &AppPaths,
    media_resolver: &mut dyn FnMut(&Value) -> Value,
) -> Option<(String, Value)> {
    let parsed: Value = serde_json::from_str(raw_payload).ok()?;
    let req_id = parsed.get("reqId")?.as_str()?.to_string();
    if req_id.is_empty() || req_id.len() > 64 {
        return None;
    }
    let response = match binding_name {
        PARTITIONS_BINDING => partitions::handle_request(&parsed, paths),
        INLINE_DIFF_BINDING => inline_diff::handle_request(&parsed),
        MEDIA_BINDING => media_resolver(&parsed),
        TRANSCRIPT_BINDING => transcripts::handle_request(&parsed),
        CUSTOM_CSS_BINDING => custom_css::handle_request(&parsed, paths),
        PASTE_BINDING => paste_store::handle_request(&parsed, paths),
        TELEMETRY_BINDING => telemetry::handle_request(&parsed).0,
        DRAFTS_BINDING => drafts::handle_request(&parsed, paths),
        _ => json!({ "ok": false, "error": "unknown_binding" }),
    };
    Some((req_id, response))
}
