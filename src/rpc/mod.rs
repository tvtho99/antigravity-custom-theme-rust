pub mod inline_diff;
pub mod partitions;

use crate::paths::AppPaths;
use serde_json::{json, Value};

pub const PARTITIONS_BINDING: &str = "agyPartitionsCall";
pub const INLINE_DIFF_BINDING: &str = "agyInlineDiffCall";
pub const MEDIA_BINDING: &str = "agyMediaCall";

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
        _ => json!({ "ok": false, "error": "unknown_binding" }),
    };
    Some((req_id, response))
}
