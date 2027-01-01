use crate::builder::{
    build_payload, payload_needs_rebuild, read_bounded_file, BuildOptions, DEFAULT_MAX_DIM,
    MAX_PAYLOAD_BYTES,
};
use crate::cdp::{
    connect_ws_checked, discover_session_pages, is_quota_sync_target, refresh_quota_in_background,
    CdpTarget, REMOVE_THEME_EXPR,
};
use crate::channels::{dir_stamp, read_compiled_channel, ChannelId};
use crate::config::{append_log, load_config, parse_config_patch, save_config_merge};
use crate::daemon_control::DaemonLease;
use crate::file_picker::pick_video_response;
use crate::media_server::MediaServer;
use crate::paths::{read_verified_session, AppPaths, VerifiedSession};
use crate::rpc::custom_css::{custom_css_path, load_custom_css};
use crate::rpc::telemetry::{
    handle_request as handle_telemetry_rpc, has_fresh_ls_quota, maybe_reclaim_idle_cache,
};
use crate::rpc::{
    dispatch_rpc, ALL_RPC_BINDINGS, CUSTOM_CSS_BINDING, MEDIA_BINDING, PASTE_BINDING,
    TELEMETRY_BINDING, TRANSCRIPT_BINDING,
};
use crate::sys::{ensure_normal_priority, register_shutdown_flag, trim_working_set};
use crate::ws::{WsClient, WsEvent};
use crate::Result;
use serde_json::{json, Map, Value};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::Path;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant, SystemTime};

static SHUTDOWN: AtomicBool = AtomicBool::new(false);
const MAX_SESSIONS: usize = 64;
const MAX_INFLIGHT_RPC: usize = 4;
const MAX_RPC_RESPONSE_BYTES: usize = 16 * 1024 * 1024;
const DEFAULT_QUOTA_SYNC_SECONDS: u64 = 60;
const RETRY_QUOTA_SYNC_SECONDS: u64 = 10;
const DISCOVERY_TIMEOUT: Duration = Duration::from_millis(4000);
const DISCOVERY_MISS_THRESHOLD: u8 = 3;
const PAYLOAD_SEND_TIMEOUT: Duration = Duration::from_secs(15);
const INSTALL_ENGINE: &str = "agySaveThemeConfig";
const EXTRA_BINDINGS: [&str; 8] = ALL_RPC_BINDINGS;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum CloseMode {
    /// Drop the CDP session without stripping injected styles (transient discovery loss).
    Detach,
    /// Run `REMOVE_THEME_EXPR` before closing (explicit shutdown or verified session switch).
    RemoveTheme,
}

#[derive(Debug, Clone)]
pub struct DaemonOptions {
    pub paths: AppPaths,
    pub echo_stdout: bool,
    pub watch_themes: bool,
}

#[derive(Default)]
struct Pending {
    reinject: bool,
    sync_channels: bool,
    sync_custom_css: bool,
    close: Option<CloseMode>,
    patch: Map<String, Value>,
    quota: Option<Value>,
    rpc_responses: Vec<(String, Value)>,
}

fn request_close(pending: &mut Pending, mode: CloseMode) {
    if pending.close != Some(CloseMode::RemoveTheme) {
        pending.close = Some(mode);
    }
}

type SessionMap = Arc<Mutex<HashMap<String, Arc<Mutex<Pending>>>>>;

struct SessionShared {
    paths: Arc<AppPaths>,
    sessions: SessionMap,
    commit_gate: Mutex<()>,
    config_dirty: AtomicBool,
    latest_quota: Mutex<Option<Value>>,
    media_server: Mutex<Option<MediaServer>>,
    video_picker_open: Arc<AtomicBool>,
    echo: bool,
}

fn queue_config_patch(sessions: &SessionMap, patch: &Map<String, Value>) {
    let touched_css = patch.contains_key("customCssEnabled");
    for queue in sessions.lock().unwrap().values() {
        let mut locked = queue.lock().unwrap();
        locked.patch.extend(patch.clone());
        locked.sync_channels = true;
        if touched_css {
            locked.sync_custom_css = true;
        }
    }
}

fn queue_channel_sync(sessions: &SessionMap) {
    for queue in sessions.lock().unwrap().values() {
        queue.lock().unwrap().sync_channels = true;
    }
}

fn queue_custom_css_sync(sessions: &SessionMap) {
    for queue in sessions.lock().unwrap().values() {
        queue.lock().unwrap().sync_custom_css = true;
    }
}

fn handle_media_rpc(shared: &SessionShared, req: &Value) -> Value {
    match req.get("action").and_then(Value::as_str) {
        Some("set") => {
            let path = req.get("path").and_then(Value::as_str).unwrap_or("");
            let mut guard = shared.media_server.lock().unwrap();
            if path.trim().is_empty() {
                if let Some(srv) = guard.as_ref() {
                    let _ = srv.set_media_file("");
                }
                return json!({ "ok": true, "url": "" });
            }
            if guard.is_none() {
                match MediaServer::start() {
                    Ok(srv) => *guard = Some(srv),
                    Err(e) => return json!({ "ok": false, "error": e.to_string() }),
                }
            }
            match guard.as_ref().unwrap().set_media_file(path) {
                Ok(url) => json!({ "ok": true, "url": url }),
                Err(e) => json!({ "ok": false, "error": e.to_string() }),
            }
        }
        Some("clear") => {
            if let Some(srv) = shared.media_server.lock().unwrap().as_ref() {
                let _ = srv.set_media_file("");
            }
            json!({ "ok": true, "url": "" })
        }
        _ => json!({ "ok": false, "error": "unknown_action" }),
    }
}

fn queue_quota_update(sessions: &SessionMap, quota: &Value) {
    for queue in sessions.lock().unwrap().values() {
        queue.lock().unwrap().quota = Some(quota.clone());
    }
}

fn quota_hud_enabled(config: &Map<String, Value>) -> bool {
    let sb = config
        .get("showQuotaSidebar")
        .and_then(Value::as_bool)
        .unwrap_or(true);
    let tb = config
        .get("showQuotaTitlebar")
        .and_then(Value::as_bool)
        .unwrap_or(true);
    let halo = config
        .get("composerQuotaHalo")
        .and_then(Value::as_bool)
        .unwrap_or(false);
    let quota_beam = config
        .get("composerWorkingBeam")
        .and_then(Value::as_bool)
        .unwrap_or(false)
        && config
            .get("composerWorkingBeamPalette")
            .and_then(Value::as_str)
            == Some("quota");
    sb || tb || halo || quota_beam
}

fn next_quota_due_after_run(
    started_at: Instant,
    finished_at: Instant,
    interval: Duration,
    succeeded: bool,
) -> Instant {
    if succeeded {
        (started_at + interval).max(finished_at)
    } else {
        finished_at + Duration::from_secs(RETRY_QUOTA_SYNC_SECONDS).min(interval)
    }
}

fn reschedule_quota_due(
    current_due: Option<Instant>,
    now: Instant,
    old_enabled: bool,
    new_enabled: bool,
    old_interval: Duration,
    new_interval: Duration,
    last_success_start: Option<Instant>,
) -> Option<Instant> {
    if !new_enabled {
        return None;
    }
    if !old_enabled {
        return Some(now);
    }
    if new_interval < old_interval {
        return Some(
            last_success_start
                .map(|t| (t + new_interval).max(now))
                .unwrap_or(now),
        );
    }
    if new_interval > old_interval {
        return Some(
            last_success_start
                .map(|t| t + new_interval)
                .or(current_due)
                .unwrap_or(now),
        );
    }
    Some(current_due.unwrap_or(now))
}

fn reschedule_quota_on_session_attach(
    current_due: Option<Instant>,
    now: Instant,
    enabled: bool,
    session_changed: bool,
    first_window_attached: bool,
) -> Option<Instant> {
    if !enabled {
        return None;
    }
    if session_changed || first_window_attached {
        return Some(now);
    }
    Some(current_due.unwrap_or(now))
}

struct ExecutionContext {
    id: u64,
    unique_id: String,
    origin: String,
}

fn matching_top_context(
    context: &Value,
    top_frame: Option<&str>,
    allowed_origin: impl FnOnce(&str) -> bool,
) -> Option<ExecutionContext> {
    let aux = &context["auxData"];
    if aux["isDefault"].as_bool() != Some(true) || aux["frameId"].as_str()? != top_frame? {
        return None;
    }
    let origin = context["origin"].as_str()?;
    allowed_origin(origin).then_some(ExecutionContext {
        id: context["id"].as_u64()?,
        unique_id: context["uniqueId"].as_str()?.into(),
        origin: origin.into(),
    })
}

fn file_stamp(path: &Path) -> Option<(SystemTime, u64)> {
    let meta = fs::metadata(path).ok()?;
    Some((meta.modified().ok()?, meta.len()))
}

fn quota_sync_interval(config: &Map<String, Value>) -> Duration {
    Duration::from_secs(
        config
            .get("quotaSyncSeconds")
            .and_then(Value::as_u64)
            .unwrap_or(DEFAULT_QUOTA_SYNC_SECONDS),
    )
}

fn send(ws: &mut WsClient, next: &mut u64, method: &str, params: Value) -> Result<u64> {
    let id = *next;
    *next += 1;
    ws.send_text(&json!({ "id": id, "method": method, "params": params }).to_string())?;
    Ok(id)
}

fn call(
    ws: &mut WsClient,
    next: &mut u64,
    context: &ExecutionContext,
    body: &str,
    argument: Value,
) -> Result<u64> {
    let function = format!(
        "async function(origin, value) {{ if (window !== window.top || location.origin !== origin) return false; {body} }}"
    );
    send(
        ws,
        next,
        "Runtime.callFunctionOn",
        json!({
            "uniqueContextId": context.unique_id,
            "functionDeclaration": function,
            "arguments": [{"value": context.origin}, {"value": argument}],
            "returnByValue": true,
            "awaitPromise": true
        }),
    )
}

fn send_with_timeout(
    ws: &mut WsClient,
    next: &mut u64,
    method: &str,
    params: Value,
    timeout: Duration,
) -> Result<u64> {
    let id = *next;
    *next += 1;
    ws.send_text_until(
        &json!({ "id": id, "method": method, "params": params }).to_string(),
        Instant::now() + timeout,
    )?;
    Ok(id)
}

fn compile_theme(
    ws: &mut WsClient,
    next: &mut u64,
    context: &ExecutionContext,
    paths: &AppPaths,
) -> Result<u64> {
    let payload = String::from_utf8(read_bounded_file(&paths.payload_js, MAX_PAYLOAD_BYTES)?)?;
    let body = format!(
        "(async function(origin, value) {{ if(window !== window.top || location.origin !== origin) return false; if (document.readyState === 'loading') await new Promise(resolve => window.addEventListener('DOMContentLoaded', resolve, {{once: true}})); if (location.origin !== origin) return false; const agyInitialConfig = value; {payload}\n return Boolean(document.getElementById('antigravity-custom-theme-active')); }})"
    );
    send_with_timeout(
        ws,
        next,
        "Runtime.evaluate",
        json!({
            "uniqueContextId": context.unique_id,
            "expression": body,
            "returnByValue": false,
            "allowUnsafeEvalBlockedByCSP": false
        }),
        PAYLOAD_SEND_TIMEOUT,
    )
}

fn sync_session_channels(
    ws: &mut WsClient,
    next: &mut u64,
    context: &ExecutionContext,
    paths: &AppPaths,
    mounted: &mut HashMap<ChannelId, String>,
) -> Result<()> {
    let config = load_config(&paths.config_json).unwrap_or_default();
    let mut changed = false;
    for id in ChannelId::ALL {
        let enabled = id.should_enable(&config);
        if !enabled {
            if mounted.remove(&id).is_some() {
                let teardown = format!(
                    "return window.__AGY_CHANNELS__?.teardown?.('{}') ?? false;",
                    id.as_str()
                );
                let _ = call(ws, next, context, &teardown, Value::Null);
                changed = true;
            }
            continue;
        }
        let Ok(Some((hash, source))) = read_compiled_channel(&paths.dist_channels_dir, id) else {
            continue;
        };
        if mounted.get(&id).is_some_and(|cur| cur == &hash) {
            continue;
        }
        let body = format!(
            "(function(origin, agyChannelConfig, agyChannelHash) {{ if (window !== window.top || location.origin !== origin) return false; try {{ {source}\n return true; }} catch (e) {{ return false; }} }})({origin_json}, {cfg_json}, {hash_json})",
            origin_json = serde_json::to_string(&context.origin).unwrap_or_else(|_| "\"\"".into()),
            cfg_json = serde_json::to_string(&Value::Object(config.clone())).unwrap_or_else(|_| "{}".into()),
            hash_json = serde_json::to_string(&hash).unwrap_or_else(|_| "\"\"".into()),
        );
        send(
            ws,
            next,
            "Runtime.evaluate",
            json!({
                "uniqueContextId": context.unique_id,
                "expression": body,
                "returnByValue": true,
                "allowUnsafeEvalBlockedByCSP": false
            }),
        )?;
        mounted.insert(id, hash);
        changed = true;
    }
    if changed {
        trim_working_set();
    }
    Ok(())
}

fn sync_session_custom_css(
    ws: &mut WsClient,
    next: &mut u64,
    context: &ExecutionContext,
    paths: &AppPaths,
) -> Result<()> {
    let config = load_config(&paths.config_json).unwrap_or_default();
    let enabled = config
        .get("customCssEnabled")
        .and_then(Value::as_bool)
        .unwrap_or(false);
    let css = if enabled {
        load_custom_css(paths).unwrap_or_default()
    } else {
        String::new()
    };
    let _ = call(
        ws,
        next,
        context,
        "return window.__AGY_APPLY_CUSTOM_CSS__?.(value) ?? false;",
        Value::String(css),
    );
    Ok(())
}

fn spawn_session(page: CdpTarget, session: Arc<VerifiedSession>, shared: Arc<SessionShared>) {
    let pending = Arc::new(Mutex::new(Pending::default()));
    let mut map = shared.sessions.lock().unwrap();
    if map.len() >= MAX_SESSIONS || map.contains_key(&page.id) {
        return;
    }
    map.insert(page.id.clone(), Arc::clone(&pending));
    drop(map);
    let id = page.id.clone();
    let worker_pending = Arc::clone(&pending);
    let worker_shared = Arc::clone(&shared);
    let worker = thread::Builder::new()
        .name("agy-cdp".into())
        .stack_size(256 * 1024)
        .spawn(move || {
            if run_session_loop(&page, &session, &worker_pending, &worker_shared).is_err() {
                append_log(
                    &worker_shared.paths.log_file,
                    "Verified CDP session closed or failed",
                    worker_shared.echo,
                );
            }
            let mut map = worker_shared.sessions.lock().unwrap();
            if map
                .get(&page.id)
                .is_some_and(|current| Arc::ptr_eq(current, &worker_pending))
            {
                map.remove(&page.id);
            }
            trim_working_set();
        });
    if worker.is_err() {
        shared.sessions.lock().unwrap().remove(&id);
    }
}

fn run_session_loop(
    page: &CdpTarget,
    session: &VerifiedSession,
    pending: &Arc<Mutex<Pending>>,
    shared: &SessionShared,
) -> Result<()> {
    let paths = &shared.paths;
    let echo = shared.echo;
    let rpc_in_flight = Arc::new(AtomicUsize::new(0));
    let mut ws = connect_ws_checked(
        &page.web_socket_debugger_url,
        session.port,
        Duration::from_millis(200),
        |stream| session.verify_peer(stream),
    )?;
    let mut next = 1;
    send(&mut ws, &mut next, "Page.enable", json!({}))?;
    let frame_tree = send(&mut ws, &mut next, "Page.getFrameTree", json!({}))?;
    let mut top_frame = None::<String>;
    let mut context = None::<ExecutionContext>;
    let mut binding = None::<u64>;
    let mut active = None::<u64>;
    let mut compilation = None::<u64>;
    let mut injection = None::<u64>;
    let mut ready = false;
    let mut reinject = true;
    let mut sync_channels = false;
    let mut sync_custom_css = false;
    let mut mounted_channels: HashMap<ChannelId, String> = HashMap::new();
    let mut config_patch = Map::new();
    let mut quota_patch = shared.latest_quota.lock().unwrap().clone();
    let mut rpc_responses: Vec<(String, Value)> = Vec::new();

    loop {
        let changes = std::mem::take(&mut *pending.lock().unwrap());
        let close_mode = if SHUTDOWN.load(Ordering::Relaxed) {
            Some(CloseMode::RemoveTheme)
        } else {
            changes.close
        };
        if let Some(mode) = close_mode {
            if mode == CloseMode::RemoveTheme {
                if let Some(ctx) = context.as_ref() {
                    let cleanup = format!("return ({REMOVE_THEME_EXPR});");
                    let id = call(&mut ws, &mut next, ctx, &cleanup, Value::Null)?;
                    let deadline = Instant::now() + Duration::from_secs(1);
                    while Instant::now() < deadline {
                        match ws.read_event_until(deadline)? {
                            WsEvent::Text(text)
                                if serde_json::from_str::<Value>(&text)
                                    .ok()
                                    .and_then(|message| message["id"].as_u64())
                                    == Some(id) =>
                            {
                                break
                            }
                            WsEvent::Ping(data) => ws.send_pong_until(&data, deadline)?,
                            WsEvent::Close => return Ok(()),
                            _ => {}
                        }
                    }
                }
            }
            ws.close();
            return Ok(());
        }
        reinject |= changes.reinject;
        sync_channels |= changes.sync_channels;
        sync_custom_css |= changes.sync_custom_css;
        config_patch.extend(changes.patch);
        rpc_responses.extend(changes.rpc_responses);
        if let Some(quota) = changes.quota {
            quota_patch = Some(quota);
        }
        if let Some(context) = context.as_ref() {
            if active != Some(context.id) {
                binding = Some(send(
                    &mut ws,
                    &mut next,
                    "Runtime.addBinding",
                    json!({"name": INSTALL_ENGINE, "executionContextId": context.id}),
                )?);
                for extra in EXTRA_BINDINGS {
                    let _ = send(
                        &mut ws,
                        &mut next,
                        "Runtime.addBinding",
                        json!({"name": extra, "executionContextId": context.id}),
                    );
                }
                active = Some(context.id);
                reinject = true;
                sync_channels = false;
                mounted_channels.clear();
                ready = false;
                compilation = None;
                injection = None;
            }
            if reinject
                && binding.is_none()
                && compilation.is_none()
                && injection.is_none()
                && paths.payload_js.is_file()
            {
                mounted_channels.clear();
                ready = false;
                sync_channels = false;
                sync_custom_css = false;
                reinject = false;
                match compile_theme(&mut ws, &mut next, context, paths) {
                    Ok(id) => compilation = Some(id),
                    Err(err) => {
                        append_log(
                            &paths.log_file,
                            &format!("Theme payload or configuration could not be applied ({err})"),
                            echo,
                        );
                        ws.close();
                        return Err(err);
                    }
                }
            }
            if ready && !config_patch.is_empty() {
                call(
                    &mut ws,
                    &mut next,
                    context,
                    "return window.__ANTIGRAVITY_APPLY_CUSTOM_THEME__?.(value, {skipSave: true});",
                    Value::Object(std::mem::take(&mut config_patch)),
                )?;
                sync_channels = true;
            }
            if ready && sync_channels {
                sync_channels = false;
                let _ = sync_session_channels(
                    &mut ws,
                    &mut next,
                    context,
                    paths,
                    &mut mounted_channels,
                );
            }
            if ready && sync_custom_css {
                sync_custom_css = false;
                let _ = sync_session_custom_css(&mut ws, &mut next, context, paths);
            }
            if ready {
                for (req_id, resp) in rpc_responses.drain(..) {
                    let safe_resp = if serde_json::to_string(&resp).map_or(usize::MAX, |s| s.len())
                        > MAX_RPC_RESPONSE_BYTES
                    {
                        json!({ "ok": false, "error": "response_too_large" })
                    } else {
                        resp
                    };
                    let _ = call(
                        &mut ws,
                        &mut next,
                        context,
                        "return window.__AGY_RPC_RESOLVE__?.(value.reqId, value.response) ?? false;",
                        json!({ "reqId": req_id, "response": safe_resp }),
                    );
                }
                if let Some(quota) = quota_patch.take() {
                    call(
                        &mut ws,
                        &mut next,
                        context,
                        "return window.__ANTIGRAVITY_RECEIVE_QUOTA__?.(value) ?? false;",
                        quota,
                    )?;
                }
            }
        }

        match ws.read_event()? {
            WsEvent::Text(text) => {
                let Ok(message) = serde_json::from_str::<Value>(&text) else {
                    continue;
                };
                if let Some(id) = message.get("id").and_then(Value::as_u64) {
                    if id == frame_tree {
                        let frame = &message["result"]["frameTree"]["frame"];
                        if !frame["url"]
                            .as_str()
                            .is_some_and(|url| session.allows_url(url))
                        {
                            return Ok(());
                        }
                        top_frame = frame["id"].as_str().map(str::to_owned);
                        if top_frame.is_none() {
                            return Err("Antigravity did not return a top frame".into());
                        }
                        send(&mut ws, &mut next, "Runtime.enable", json!({}))?;
                    }
                    if binding == Some(id) {
                        if !message["error"].is_null() || !message["result"].is_object() {
                            return Err(
                                "Antigravity did not register the theme configuration binding"
                                    .into(),
                            );
                        }
                        binding = None;
                    }
                    let object = message
                        .pointer("/result/result/objectId")
                        .and_then(Value::as_str);
                    if compilation == Some(id) {
                        compilation = None;
                        if let (Some(function), Some(context)) = (object, context.as_ref()) {
                            if let Ok(config) = load_config(&paths.config_json) {
                                let call_id = send(
                                    &mut ws,
                                    &mut next,
                                    "Runtime.callFunctionOn",
                                    json!({
                                        "objectId": function,
                                        "functionDeclaration": "function(origin, config) { return this(origin, config); }",
                                        "arguments": [{"value": context.origin}, {"value": config}],
                                        "returnByValue": true,
                                        "awaitPromise": true
                                    }),
                                )?;
                                injection = Some(call_id);
                            } else {
                                append_log(&paths.log_file, "Invalid or unreadable theme configuration; settings were retained on disk", echo);
                            }
                        } else {
                            append_log(
                                &paths.log_file,
                                "Antigravity did not compile the theme payload",
                                echo,
                            );
                        }
                    }
                    if let Some(function) = object {
                        send(
                            &mut ws,
                            &mut next,
                            "Runtime.releaseObject",
                            json!({"objectId": function}),
                        )?;
                    }
                    if injection == Some(id) {
                        ready = message
                            .pointer("/result/result/value")
                            .and_then(Value::as_bool)
                            == Some(true);
                        injection = None;
                        if ready {
                            sync_channels = true;
                            sync_custom_css = true;
                            if quota_patch.is_none() {
                                quota_patch = shared.latest_quota.lock().unwrap().clone();
                            }
                        } else {
                            append_log(
                                &paths.log_file,
                                "Antigravity did not acknowledge theme injection",
                                echo,
                            );
                        }
                        trim_working_set();
                    }
                    continue;
                }
                let params = &message["params"];
                match message["method"].as_str() {
                    Some("Page.frameNavigated") if params["frame"]["parentId"].is_null() => {
                        return Ok(());
                    }
                    Some("Runtime.executionContextsCleared") => {
                        context = None;
                        active = None;
                        binding = None;
                        compilation = None;
                        injection = None;
                        ready = false;
                        sync_channels = false;
                        sync_custom_css = false;
                        mounted_channels.clear();
                        rpc_responses.clear();
                        quota_patch = shared.latest_quota.lock().unwrap().clone();
                    }
                    Some("Runtime.executionContextDestroyed") => {
                        let old = params["executionContextId"].as_u64();
                        if context.as_ref().is_some_and(|ctx| Some(ctx.id) == old) {
                            context = None;
                            active = None;
                            binding = None;
                            compilation = None;
                            injection = None;
                            ready = false;
                            sync_channels = false;
                            sync_custom_css = false;
                            mounted_channels.clear();
                            rpc_responses.clear();
                            quota_patch = shared.latest_quota.lock().unwrap().clone();
                        }
                    }
                    Some("Runtime.executionContextCreated") => {
                        context = matching_top_context(
                            &params["context"],
                            top_frame.as_deref(),
                            |origin| session.allows_origin(origin),
                        )
                        .or(context);
                    }
                    Some("Runtime.bindingCalled")
                        if ready
                            && active.is_some()
                            && params["name"].as_str() == Some(INSTALL_ENGINE)
                            && params["executionContextId"].as_u64() == active =>
                    {
                        let Some(raw) = params["payload"].as_str() else {
                            continue;
                        };
                        let Ok(patch) = parse_config_patch(raw) else {
                            continue;
                        };
                        let _commit = shared.commit_gate.lock().unwrap();
                        if save_config_merge(&paths.config_json, &patch).is_ok() {
                            queue_config_patch(&shared.sessions, &patch);
                            shared.config_dirty.store(true, Ordering::Release);
                        } else {
                            append_log(&paths.log_file, "Could not save theme configuration", echo);
                        }
                    }
                    Some("Runtime.bindingCalled")
                        if ready
                            && active.is_some()
                            && params["executionContextId"].as_u64() == active
                            && params["name"]
                                .as_str()
                                .is_some_and(|n| EXTRA_BINDINGS.contains(&n)) =>
                    {
                        let Some(bname) = params["name"].as_str() else {
                            continue;
                        };
                        let Some(raw) = params["payload"].as_str() else {
                            continue;
                        };
                        let Some(ctx) = context.as_ref() else {
                            continue;
                        };
                        if bname == TRANSCRIPT_BINDING || bname == PASTE_BINDING {
                            let req_id_opt = serde_json::from_str::<Value>(raw)
                                .ok()
                                .and_then(|v| {
                                    v.get("reqId").and_then(Value::as_str).map(str::to_owned)
                                })
                                .filter(|id| !id.is_empty() && id.len() <= 64);
                            let Some(req_id) = req_id_opt else {
                                continue;
                            };
                            let prev = rpc_in_flight.fetch_add(1, Ordering::AcqRel);
                            if prev >= MAX_INFLIGHT_RPC {
                                rpc_in_flight.fetch_sub(1, Ordering::AcqRel);
                                let _ = call(
                                    &mut ws,
                                    &mut next,
                                    ctx,
                                    "return window.__AGY_RPC_RESOLVE__?.(value.reqId, value.response) ?? false;",
                                    json!({ "reqId": req_id, "response": { "ok": false, "error": "rpc_busy" } }),
                                );
                                continue;
                            }
                            let bname_owned = bname.to_string();
                            let raw_owned = raw.to_string();
                            let paths_owned = Arc::clone(paths);
                            let pending_owned = Arc::clone(pending);
                            let inflight_owned = Arc::clone(&rpc_in_flight);
                            let spawned =
                                thread::Builder::new()
                                    .name("agy-rpc".into())
                                    .spawn(move || {
                                        if let Some(pair) = dispatch_rpc(
                                            &bname_owned,
                                            &raw_owned,
                                            &paths_owned,
                                            &mut |_| json!({ "ok": false, "error": "unsupported" }),
                                        ) {
                                            pending_owned.lock().unwrap().rpc_responses.push(pair);
                                        }
                                        inflight_owned.fetch_sub(1, Ordering::AcqRel);
                                    });
                            if spawned.is_err() {
                                rpc_in_flight.fetch_sub(1, Ordering::AcqRel);
                                let _ = call(
                                    &mut ws,
                                    &mut next,
                                    ctx,
                                    "return window.__AGY_RPC_RESOLVE__?.(value.reqId, value.response) ?? false;",
                                    json!({ "reqId": req_id, "response": { "ok": false, "error": "rpc_spawn_failed" } }),
                                );
                            }
                            continue;
                        }
                        if bname == MEDIA_BINDING {
                            if let Ok(parsed) = serde_json::from_str::<Value>(raw) {
                                if parsed.get("action").and_then(Value::as_str) == Some("pick") {
                                    let Some(req_id) = parsed
                                        .get("reqId")
                                        .and_then(Value::as_str)
                                        .filter(|id| !id.is_empty() && id.len() <= 64)
                                        .map(str::to_owned)
                                    else {
                                        continue;
                                    };
                                    if shared
                                        .video_picker_open
                                        .compare_exchange(
                                            false,
                                            true,
                                            Ordering::AcqRel,
                                            Ordering::Acquire,
                                        )
                                        .is_err()
                                    {
                                        let _ = call(
                                            &mut ws,
                                            &mut next,
                                            ctx,
                                            "return window.__AGY_RPC_RESOLVE__?.(value.reqId, value.response) ?? false;",
                                            json!({ "reqId": req_id, "response": { "ok": false, "error": "dialog_already_open" } }),
                                        );
                                        continue;
                                    }
                                    let prev = rpc_in_flight.fetch_add(1, Ordering::AcqRel);
                                    if prev >= MAX_INFLIGHT_RPC {
                                        rpc_in_flight.fetch_sub(1, Ordering::AcqRel);
                                        shared.video_picker_open.store(false, Ordering::Release);
                                        let _ = call(
                                            &mut ws,
                                            &mut next,
                                            ctx,
                                            "return window.__AGY_RPC_RESOLVE__?.(value.reqId, value.response) ?? false;",
                                            json!({ "reqId": req_id, "response": { "ok": false, "error": "rpc_busy" } }),
                                        );
                                        continue;
                                    }
                                    let current_path = parsed
                                        .get("currentPath")
                                        .and_then(Value::as_str)
                                        .map(str::to_owned);
                                    let req_id_thread = req_id.clone();
                                    let pending_owned = Arc::clone(pending);
                                    let inflight_owned = Arc::clone(&rpc_in_flight);
                                    let picker_flag = Arc::clone(&shared.video_picker_open);
                                    let spawned = thread::Builder::new()
                                        .name("agy-file-picker".into())
                                        .spawn(move || {
                                            struct PickerGuard {
                                                flag: Arc<AtomicBool>,
                                                inflight: Arc<AtomicUsize>,
                                            }
                                            impl Drop for PickerGuard {
                                                fn drop(&mut self) {
                                                    self.flag.store(false, Ordering::Release);
                                                    self.inflight.fetch_sub(1, Ordering::AcqRel);
                                                }
                                            }
                                            let _guard = PickerGuard {
                                                flag: picker_flag,
                                                inflight: inflight_owned,
                                            };
                                            let resp = pick_video_response(current_path.as_deref());
                                            pending_owned
                                                .lock()
                                                .unwrap()
                                                .rpc_responses
                                                .push((req_id_thread, resp));
                                        });
                                    if spawned.is_err() {
                                        shared.video_picker_open.store(false, Ordering::Release);
                                        rpc_in_flight.fetch_sub(1, Ordering::AcqRel);
                                        let _ = call(
                                            &mut ws,
                                            &mut next,
                                            ctx,
                                            "return window.__AGY_RPC_RESOLVE__?.(value.reqId, value.response) ?? false;",
                                            json!({ "reqId": req_id, "response": { "ok": false, "error": "rpc_spawn_failed" } }),
                                        );
                                    }
                                    continue;
                                }
                            }
                        }
                        if bname == TELEMETRY_BINDING {
                            if let Ok(parsed) = serde_json::from_str::<Value>(raw) {
                                if let Some(req_id) = parsed
                                    .get("reqId")
                                    .and_then(Value::as_str)
                                    .filter(|id| !id.is_empty() && id.len() <= 64)
                                {
                                    let (resp, maybe_quota) = handle_telemetry_rpc(&parsed);
                                    if let Some(quota) = maybe_quota {
                                        *shared.latest_quota.lock().unwrap() = Some(quota.clone());
                                        queue_quota_update(&shared.sessions, &quota);
                                    }
                                    let safe_resp = if serde_json::to_string(&resp)
                                        .map_or(usize::MAX, |s| s.len())
                                        > MAX_RPC_RESPONSE_BYTES
                                    {
                                        json!({ "ok": false, "error": "response_too_large" })
                                    } else {
                                        resp
                                    };
                                    let _ = call(
                                        &mut ws,
                                        &mut next,
                                        ctx,
                                        "return window.__AGY_RPC_RESOLVE__?.(value.reqId, value.response) ?? false;",
                                        json!({ "reqId": req_id, "response": safe_resp }),
                                    );
                                }
                            }
                            continue;
                        }
                        if let Some((req_id, resp)) = dispatch_rpc(bname, raw, paths, &mut |req| {
                            handle_media_rpc(shared, req)
                        }) {
                            if bname == CUSTOM_CSS_BINDING
                                && resp.get("ok").and_then(Value::as_bool) == Some(true)
                                && resp.get("bytes").is_some()
                            {
                                queue_custom_css_sync(&shared.sessions);
                            }
                            let safe_resp = if serde_json::to_string(&resp)
                                .map_or(usize::MAX, |s| s.len())
                                > MAX_RPC_RESPONSE_BYTES
                            {
                                json!({ "ok": false, "error": "response_too_large" })
                            } else {
                                resp
                            };
                            let _ = call(
                                &mut ws,
                                &mut next,
                                ctx,
                                "return window.__AGY_RPC_RESOLVE__?.(value.reqId, value.response) ?? false;",
                                json!({ "reqId": req_id, "response": safe_resp }),
                            );
                        }
                    }
                    _ => {}
                }
            }
            WsEvent::Ping(data) => ws.send_pong(&data)?,
            WsEvent::Close => return Ok(()),
            _ => {}
        }
    }
}

fn close_all_sessions(sessions: &SessionMap, mode: CloseMode) -> Vec<Arc<Mutex<Pending>>> {
    let queues: Vec<_> = sessions
        .lock()
        .unwrap()
        .drain()
        .map(|(_, queue)| queue)
        .collect();
    for queue in &queues {
        request_close(&mut queue.lock().unwrap(), mode);
    }
    queues
}

fn wait_for_sessions_closed(closing: &[Arc<Mutex<Pending>>], timeout: Duration) -> bool {
    let deadline = Instant::now() + timeout;
    while closing.iter().any(|queue| Arc::strong_count(queue) > 1) {
        if Instant::now() >= deadline {
            return false;
        }
        thread::sleep(Duration::from_millis(25));
    }
    true
}

fn retain_discovered_sessions(
    sessions: &SessionMap,
    missing_scans: &mut HashMap<String, u8>,
    discovered_ids: &HashSet<&str>,
) {
    let mut map = sessions.lock().unwrap();
    map.retain(|id, queue| {
        if discovered_ids.contains(id.as_str()) {
            missing_scans.remove(id);
            return true;
        }
        let count = missing_scans.entry(id.clone()).or_insert(0);
        *count = count.saturating_add(1);
        if *count < DISCOVERY_MISS_THRESHOLD {
            return true;
        }
        missing_scans.remove(id);
        request_close(&mut queue.lock().unwrap(), CloseMode::Detach);
        false
    });
    missing_scans.retain(|id, _| map.contains_key(id));
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum MissOutcome {
    Idle,
    ClearedIdleSession,
    Retained,
    Detached,
}

fn record_discovery_miss(
    misses: &mut u8,
    sessions: &SessionMap,
    has_last_session: bool,
    missing_scans: &mut HashMap<String, u8>,
) -> MissOutcome {
    let has_sessions = !sessions.lock().unwrap().is_empty();
    if !has_sessions {
        *misses = 0;
        missing_scans.clear();
        return if has_last_session {
            MissOutcome::ClearedIdleSession
        } else {
            MissOutcome::Idle
        };
    }
    *misses = misses.saturating_add(1);
    if *misses < DISCOVERY_MISS_THRESHOLD {
        return MissOutcome::Retained;
    }
    *misses = 0;
    missing_scans.clear();
    let _ = close_all_sessions(sessions, CloseMode::Detach);
    MissOutcome::Detached
}

fn handle_discovery_miss(
    misses: &mut u8,
    sessions: &SessionMap,
    last_session: &mut Option<Arc<VerifiedSession>>,
    missing_scans: &mut HashMap<String, u8>,
    last_quota_success_start: &mut Option<Instant>,
    shared: &SessionShared,
    reason: &str,
) {
    match record_discovery_miss(misses, sessions, last_session.is_some(), missing_scans) {
        MissOutcome::Idle => {}
        MissOutcome::ClearedIdleSession => {
            *last_session = None;
            *shared.latest_quota.lock().unwrap() = None;
            *last_quota_success_start = None;
            trim_working_set();
        }
        MissOutcome::Retained if *misses == 1 => {
            append_log(
                &shared.paths.log_file,
                &format!(
                    "CDP discovery missed ({reason}); keeping active session(s) pending retry."
                ),
                shared.echo,
            );
        }
        MissOutcome::Retained => {}
        MissOutcome::Detached => {
            append_log(
                &shared.paths.log_file,
                &format!(
                    "CDP discovery failed {DISCOVERY_MISS_THRESHOLD} consecutive times ({reason}); detaching active session(s)."
                ),
                shared.echo,
            );
            *last_session = None;
            *shared.latest_quota.lock().unwrap() = None;
            *last_quota_success_start = None;
            trim_working_set();
        }
    }
}

pub fn run(opts: DaemonOptions) -> Result<()> {
    SHUTDOWN.store(false, Ordering::SeqCst);
    register_shutdown_flag(&SHUTDOWN);
    ensure_normal_priority();

    let Some(daemon_lease) = DaemonLease::acquire(&opts.paths)? else {
        return Ok(());
    };

    let paths = Arc::new(opts.paths);
    let sessions: SessionMap = Arc::new(Mutex::new(HashMap::new()));
    let shared = Arc::new(SessionShared {
        paths: Arc::clone(&paths),
        sessions: Arc::clone(&sessions),
        commit_gate: Mutex::new(()),
        config_dirty: AtomicBool::new(false),
        latest_quota: Mutex::new(None),
        media_server: Mutex::new(None),
        video_picker_open: Arc::new(AtomicBool::new(false)),
        echo: opts.echo_stdout,
    });

    append_log(
        &paths.log_file,
        &format!(
            "Rust theme daemon started (PID {}, os={}, watchThemes={}).",
            std::process::id(),
            std::env::consts::OS,
            opts.watch_themes
        ),
        opts.echo_stdout,
    );

    if paths.themes_json.is_file() && paths.engine_js.is_file() && payload_needs_rebuild(&paths) {
        let build_opts = BuildOptions {
            themes_path: paths.themes_json.clone(),
            engine_path: paths.engine_js.clone(),
            out_path: paths.payload_js.clone(),
            max_dim: DEFAULT_MAX_DIM,
        };
        match build_payload(&build_opts) {
            Ok(rep) => append_log(
                &paths.log_file,
                &format!(
                    "Rebuilt stale payload on startup ({:.1} KB + {} channels in {} ms).",
                    rep.size_bytes as f64 / 1024.0,
                    rep.channels.len(),
                    rep.elapsed_ms
                ),
                opts.echo_stdout,
            ),
            Err(e) => append_log(
                &paths.log_file,
                &format!("Startup payload rebuild failed: {e}"),
                opts.echo_stdout,
            ),
        }
    }

    let engine_dir = paths
        .engine_js
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .unwrap_or_else(|| Path::new("."))
        .to_path_buf();
    let themes_assets_dir = paths
        .themes_json
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .unwrap_or_else(|| Path::new("."))
        .join("assets");

    let mut last_session = None;
    let mut discovery_misses: u8 = 0;
    let mut missing_scans: HashMap<String, u8> = HashMap::new();
    let mut last_payload_stamp = file_stamp(&paths.payload_js);
    let mut last_themes_stamp = file_stamp(&paths.themes_json);
    let mut last_engine_dir_stamp = dir_stamp(&engine_dir);
    let mut last_themes_assets_stamp = dir_stamp(&themes_assets_dir);
    let mut last_src_channels_stamp = dir_stamp(&paths.engine_channels_dir);
    let mut last_dist_channels_stamp = dir_stamp(&paths.dist_channels_dir);
    let custom_css_file = custom_css_path(&paths);
    let mut last_custom_css_stamp = file_stamp(&custom_css_file);
    let mut last_scan = Instant::now() - Duration::from_secs(10);
    let mut last_config_stamp = file_stamp(&paths.config_json);
    let initial_config = load_config(&paths.config_json).unwrap_or_default();
    let mut quota_interval = quota_sync_interval(&initial_config);
    let mut quota_enabled = quota_hud_enabled(&initial_config);
    let mut next_quota_due = quota_enabled.then(Instant::now);
    let mut last_quota_success_start = None::<Instant>;
    let active_quota_target: Arc<Mutex<Option<String>>> = Arc::new(Mutex::new(None));
    let mut quota_sync: Option<(Instant, thread::JoinHandle<Result<Option<Value>>>)> = None;

    // Trim initial startup pages immediately so idle RAM starts minimal.
    trim_working_set();

    while !SHUTDOWN.load(Ordering::Relaxed) && !daemon_lease.stop_requested() {
        // Optional live auto-rebuild when themes/themes.json, themes/assets/*, or engine/* changes.
        if opts.watch_themes {
            let cur_themes = file_stamp(&paths.themes_json);
            let cur_engine_dir = dir_stamp(&engine_dir);
            let cur_themes_assets = dir_stamp(&themes_assets_dir);
            let cur_src_channels = dir_stamp(&paths.engine_channels_dir);
            if cur_themes != last_themes_stamp
                || cur_engine_dir != last_engine_dir_stamp
                || cur_themes_assets != last_themes_assets_stamp
                || cur_src_channels != last_src_channels_stamp
            {
                last_themes_stamp = cur_themes;
                last_engine_dir_stamp = cur_engine_dir;
                last_themes_assets_stamp = cur_themes_assets;
                last_src_channels_stamp = cur_src_channels;
                thread::sleep(Duration::from_millis(120));
                let build_opts = BuildOptions {
                    themes_path: paths.themes_json.clone(),
                    engine_path: paths.engine_js.clone(),
                    out_path: paths.payload_js.clone(),
                    max_dim: DEFAULT_MAX_DIM,
                };
                match build_payload(&build_opts) {
                    Ok(rep) => append_log(
                        &paths.log_file,
                        &format!(
                            "Auto-rebuilt payload ({:.1} KB + {} channels in {} ms).",
                            rep.size_bytes as f64 / 1024.0,
                            rep.channels.len(),
                            rep.elapsed_ms
                        ),
                        opts.echo_stdout,
                    ),
                    Err(e) => append_log(
                        &paths.log_file,
                        &format!("Auto-rebuild failed: {e}"),
                        opts.echo_stdout,
                    ),
                }
            }
        }

        // Zero-overhead mtime/size check for dist/theme_payload.js hot-reload.
        let cur_payload = file_stamp(&paths.payload_js);
        if cur_payload.is_some() && cur_payload != last_payload_stamp {
            // Brief settle wait so external writers finish flushing.
            thread::sleep(Duration::from_millis(150));
            last_payload_stamp = file_stamp(&paths.payload_js);
            append_log(
                &paths.log_file,
                "Detected dist/theme_payload.js update; hot-reloading attached pages.",
                opts.echo_stdout,
            );
            let map = sessions.lock().unwrap();
            for tx in map.values() {
                tx.lock().unwrap().reinject = true;
            }
        }

        // Hot-reload on-demand channel bundles when dist/channels/* changes.
        let cur_dist_channels = dir_stamp(&paths.dist_channels_dir);
        if !cur_dist_channels.is_empty() && cur_dist_channels != last_dist_channels_stamp {
            thread::sleep(Duration::from_millis(100));
            last_dist_channels_stamp = dir_stamp(&paths.dist_channels_dir);
            queue_channel_sync(&sessions);
        }

        // Zero-overhead hot-reload for user custom.css when edited externally.
        let cur_custom_css = file_stamp(&custom_css_file);
        if cur_custom_css != last_custom_css_stamp {
            last_custom_css_stamp = cur_custom_css;
            queue_custom_css_sync(&sessions);
        }

        // Reap finished background quota worker immediately so live windows update within <=150ms.
        if quota_sync
            .as_ref()
            .is_some_and(|(_, worker)| worker.is_finished())
        {
            if let Some((started_at, worker)) = quota_sync.take() {
                let finished_at = Instant::now();
                let mut succeeded = false;
                match worker.join() {
                    Ok(Ok(Some(quota))) => {
                        succeeded = true;
                        last_quota_success_start = Some(started_at);
                        *shared.latest_quota.lock().unwrap() = Some(quota.clone());
                        queue_quota_update(&sessions, &quota);
                        if !SHUTDOWN.load(Ordering::Relaxed) {
                            append_log(
                                &paths.log_file,
                                "Gemini quota synced in the background.",
                                opts.echo_stdout,
                            );
                        }
                    }
                    Ok(Ok(None)) => {
                        if !SHUTDOWN.load(Ordering::Relaxed) {
                            append_log(
                                &paths.log_file,
                                "Background Gemini quota sync found no quota.",
                                opts.echo_stdout,
                            );
                        }
                    }
                    Ok(Err(error)) => {
                        if !SHUTDOWN.load(Ordering::Relaxed) {
                            append_log(
                                &paths.log_file,
                                &format!("Background Gemini quota sync failed: {error}"),
                                opts.echo_stdout,
                            );
                        }
                    }
                    Err(_) => {
                        if !SHUTDOWN.load(Ordering::Relaxed) {
                            append_log(
                                &paths.log_file,
                                "Background Gemini quota sync worker panicked.",
                                opts.echo_stdout,
                            );
                        }
                    }
                }
                next_quota_due = quota_enabled.then(|| {
                    next_quota_due_after_run(started_at, finished_at, quota_interval, succeeded)
                });
            }
        }

        // Adaptive scan cadence: 3s once already attached to active pages, 1.5s while discovering, 2.5s when closed.
        let has_sessions = !sessions.lock().unwrap().is_empty();
        let scan_interval = if has_sessions {
            Duration::from_millis(3000)
        } else if last_session.is_some() {
            Duration::from_millis(1500)
        } else {
            Duration::from_millis(2500)
        };

        let scan_due = last_scan.elapsed() >= scan_interval;
        let dirty = shared.config_dirty.swap(false, Ordering::AcqRel);
        let reload_cfg = if dirty {
            last_config_stamp = file_stamp(&paths.config_json);
            true
        } else if scan_due {
            let config_stamp = file_stamp(&paths.config_json);
            let changed = config_stamp != last_config_stamp;
            if changed {
                last_config_stamp = config_stamp;
            }
            changed
        } else {
            false
        };
        if reload_cfg {
            if let Ok(config) = load_config(&paths.config_json) {
                let new_enabled = quota_hud_enabled(&config);
                let new_interval = quota_sync_interval(&config);
                next_quota_due = reschedule_quota_due(
                    next_quota_due,
                    Instant::now(),
                    quota_enabled,
                    new_enabled,
                    quota_interval,
                    new_interval,
                    last_quota_success_start,
                );
                quota_enabled = new_enabled;
                quota_interval = new_interval;
                queue_channel_sync(&sessions);
                queue_custom_css_sync(&sessions);
            }
        }

        if scan_due {
            last_scan = Instant::now();
            if maybe_reclaim_idle_cache() {
                trim_working_set();
            }
            match read_verified_session(&paths) {
                Ok(Some(info)) => match discover_session_pages(&info, DISCOVERY_TIMEOUT) {
                    Ok(mut pages) => {
                        {
                            let active_id = active_quota_target.lock().unwrap().clone();
                            pages.retain(|page| !is_quota_sync_target(page, active_id.as_deref()));
                        }
                        if info.language_server().is_some() && info.origin().is_none() {
                            handle_discovery_miss(
                                &mut discovery_misses,
                                &sessions,
                                &mut last_session,
                                &mut missing_scans,
                                &mut last_quota_success_start,
                                &shared,
                                "managed UI origin probe returned no verified origin",
                            );
                        } else {
                            discovery_misses = 0;
                            let session_changed = last_session.as_deref() != Some(&info);
                            if session_changed {
                                missing_scans.clear();
                                let closing = close_all_sessions(&sessions, CloseMode::RemoveTheme);
                                let _ =
                                    wait_for_sessions_closed(&closing, Duration::from_millis(500));
                                *shared.latest_quota.lock().unwrap() = None;
                                last_quota_success_start = None;
                            }
                            let had_sessions = !sessions.lock().unwrap().is_empty();
                            let info = Arc::new(info);
                            last_session = Some(Arc::clone(&info));
                            let ids: HashSet<&str> = pages.iter().map(|p| p.id.as_str()).collect();
                            retain_discovered_sessions(&sessions, &mut missing_scans, &ids);
                            for page in pages {
                                spawn_session(page, Arc::clone(&info), Arc::clone(&shared));
                            }
                            let has_attached = !sessions.lock().unwrap().is_empty();
                            if has_attached {
                                next_quota_due = reschedule_quota_on_session_attach(
                                    next_quota_due,
                                    Instant::now(),
                                    quota_enabled,
                                    session_changed,
                                    !had_sessions,
                                );
                            }
                        }
                    }
                    Err(err) => {
                        handle_discovery_miss(
                            &mut discovery_misses,
                            &sessions,
                            &mut last_session,
                            &mut missing_scans,
                            &mut last_quota_success_start,
                            &shared,
                            &err.to_string(),
                        );
                    }
                },
                Ok(None) => {
                    handle_discovery_miss(
                        &mut discovery_misses,
                        &sessions,
                        &mut last_session,
                        &mut missing_scans,
                        &mut last_quota_success_start,
                        &shared,
                        "session or DevToolsActivePort unavailable",
                    );
                }
                Err(err) => {
                    handle_discovery_miss(
                        &mut discovery_misses,
                        &sessions,
                        &mut last_session,
                        &mut missing_scans,
                        &mut last_quota_success_start,
                        &shared,
                        &format!("session verification failed: {err}"),
                    );
                }
            }
        }

        if quota_enabled
            && quota_sync.is_none()
            && !sessions.lock().unwrap().is_empty()
            && next_quota_due.is_some_and(|due| Instant::now() >= due)
        {
            // Skip spawning the heavy hidden Electron Settings target whenever fresh
            // Language Server / Renderer Proxy quota arrived within the active interval.
            if has_fresh_ls_quota(quota_interval) {
                let now_inst = Instant::now();
                last_quota_success_start = Some(now_inst);
                next_quota_due = Some(now_inst + quota_interval);
            } else if let Some(session) = last_session.as_ref().cloned() {
                let started_at = Instant::now();
                let target_slot = Arc::clone(&active_quota_target);
                let worker = thread::spawn(move || {
                    refresh_quota_in_background(&session, &target_slot, || {
                        SHUTDOWN.load(Ordering::Relaxed)
                    })
                });
                quota_sync = Some((started_at, worker));
            }
        }

        thread::sleep(Duration::from_millis(150));
    }

    SHUTDOWN.store(true, Ordering::SeqCst);
    append_log(
        &paths.log_file,
        "Shutting down daemon cleanly.",
        opts.echo_stdout,
    );
    let closing = close_all_sessions(&sessions, CloseMode::RemoveTheme);
    if let Some(srv) = shared.media_server.lock().unwrap().take() {
        srv.stop();
    }
    if let Some((_, worker)) = quota_sync {
        let _ = worker.join();
    }
    if !wait_for_sessions_closed(&closing, Duration::from_secs(3)) {
        append_log(
            &paths.log_file,
            "Timed out waiting for CDP sessions to close",
            opts.echo_stdout,
        );
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn commits_same_field_to_both_windows_in_order() {
        let first = Arc::new(Mutex::new(Pending::default()));
        let second = Arc::new(Mutex::new(Pending::default()));
        let sessions = Arc::new(Mutex::new(HashMap::from([
            ("first".into(), Arc::clone(&first)),
            ("second".into(), Arc::clone(&second)),
        ])));

        queue_config_patch(&sessions, json!({"dimming": 48}).as_object().unwrap());
        queue_config_patch(&sessions, json!({"dimming": 60}).as_object().unwrap());

        for pending in [first, second] {
            assert_eq!(
                pending.lock().unwrap().patch.get("dimming"),
                Some(&json!(60))
            );
        }
    }

    #[test]
    fn only_verified_top_frame_gets_a_runtime_context() {
        let allowed = |origin: &str| origin == "https://127.0.0.1:4000";
        let mut event = json!({
            "id": 9, "uniqueId": "doc-9", "origin": "https://127.0.0.1:4000",
            "auxData": {"frameId": "top", "isDefault": true}
        });
        assert_eq!(
            matching_top_context(&event, Some("top"), allowed)
                .unwrap()
                .id,
            9
        );
        assert!(matching_top_context(&event, None, allowed).is_none());
        event["auxData"]["frameId"] = json!("child");
        assert!(matching_top_context(&event, Some("top"), allowed).is_none());
        event["auxData"]["frameId"] = json!("top");
        event["origin"] = json!("https://127.0.0.1:4001");
        assert!(matching_top_context(&event, Some("top"), allowed).is_none());
    }

    #[test]
    fn broadcasts_quota_updates_to_all_attached_windows() {
        let first = Arc::new(Mutex::new(Pending::default()));
        let second = Arc::new(Mutex::new(Pending::default()));
        let sessions = Arc::new(Mutex::new(HashMap::from([
            ("first".into(), Arc::clone(&first)),
            ("second".into(), Arc::clone(&second)),
        ])));
        let sample = json!({"syncedAt": 123, "plan": "Pro", "groups": []});

        queue_quota_update(&sessions, &sample);

        for pending in [first, second] {
            assert_eq!(pending.lock().unwrap().quota, Some(sample.clone()));
        }
    }

    #[test]
    fn quota_hud_enabled_respects_sidebar_and_titlebar_toggles() {
        assert!(quota_hud_enabled(&Map::new()));
        assert!(quota_hud_enabled(
            json!({"showQuotaSidebar": true, "showQuotaTitlebar": false})
                .as_object()
                .unwrap()
        ));
        assert!(quota_hud_enabled(
            json!({"showQuotaSidebar": false, "showQuotaTitlebar": true})
                .as_object()
                .unwrap()
        ));
        assert!(!quota_hud_enabled(
            json!({"showQuotaSidebar": false, "showQuotaTitlebar": false})
                .as_object()
                .unwrap()
        ));
        assert!(quota_hud_enabled(
            json!({"showQuotaSidebar": false, "showQuotaTitlebar": false, "composerQuotaHalo": true})
                .as_object()
                .unwrap()
        ));
        assert!(quota_hud_enabled(
            json!({"showQuotaSidebar": false, "showQuotaTitlebar": false, "composerWorkingBeam": true, "composerWorkingBeamPalette": "quota"})
                .as_object()
                .unwrap()
        ));
    }

    #[test]
    fn scheduler_retries_sooner_on_failure_and_advances_without_drift_on_success() {
        let t0 = Instant::now();
        let finished = t0 + Duration::from_secs(2);
        let interval = Duration::from_secs(30);

        // Success anchors to started_at + 30s (not finished + 30s = 32s)
        assert_eq!(
            next_quota_due_after_run(t0, finished, interval, true),
            t0 + Duration::from_secs(30)
        );
        // Failure retries after 10s instead of full 30m interval
        assert_eq!(
            next_quota_due_after_run(t0, finished, Duration::from_secs(1800), false),
            finished + Duration::from_secs(10)
        );
    }

    #[test]
    fn reschedule_quota_due_wakes_immediately_when_interval_shortened_or_hud_reenabled() {
        let base = Instant::now();
        let last_ok = base;
        let now = base + Duration::from_secs(45);

        // Turning off both HUD toggles disables timer
        assert_eq!(
            reschedule_quota_due(
                Some(base + Duration::from_secs(60)),
                now,
                true,
                false,
                Duration::from_secs(60),
                Duration::from_secs(60),
                Some(last_ok),
            ),
            None
        );

        // Re-enabling HUD triggers immediate sync
        assert_eq!(
            reschedule_quota_due(
                None,
                now,
                false,
                true,
                Duration::from_secs(60),
                Duration::from_secs(60),
                Some(last_ok),
            ),
            Some(now)
        );

        // Shortening 300s -> 30s after 45s elapsed triggers immediate sync
        assert_eq!(
            reschedule_quota_due(
                Some(base + Duration::from_secs(300)),
                now,
                true,
                true,
                Duration::from_secs(300),
                Duration::from_secs(30),
                Some(last_ok),
            ),
            Some(now)
        );

        // Shortening 60s -> 30s after 10s elapsed schedules at last_ok + 30s
        let early_now = base + Duration::from_secs(10);
        assert_eq!(
            reschedule_quota_due(
                Some(base + Duration::from_secs(60)),
                early_now,
                true,
                true,
                Duration::from_secs(60),
                Duration::from_secs(30),
                Some(last_ok),
            ),
            Some(last_ok + Duration::from_secs(30))
        );
    }

    #[test]
    fn session_attach_wakes_quota_sync_immediately_on_startup_or_reopen() {
        let base = Instant::now();
        let now = base + Duration::from_secs(120);
        let far_future = Some(base + Duration::from_secs(1800));

        // Brand-new Antigravity session (port/PID changed or None -> Some) syncs immediately
        assert_eq!(
            reschedule_quota_on_session_attach(far_future, now, true, true, false),
            Some(now)
        );
        // Reopening first window after all windows were closed syncs immediately
        assert_eq!(
            reschedule_quota_on_session_attach(far_future, now, true, false, true),
            Some(now)
        );
        // Steady-state 3s scan with already-attached window preserves scheduled due time
        assert_eq!(
            reschedule_quota_on_session_attach(far_future, now, true, false, false),
            far_future
        );
        // Disabled HUD stays disabled even on startup
        assert_eq!(
            reschedule_quota_on_session_attach(far_future, now, false, true, true),
            None
        );
    }

    #[test]
    fn request_close_upgrades_detach_to_remove_theme_never_downgrades() {
        let mut pending = Pending::default();
        request_close(&mut pending, CloseMode::Detach);
        assert_eq!(pending.close, Some(CloseMode::Detach));
        request_close(&mut pending, CloseMode::RemoveTheme);
        assert_eq!(pending.close, Some(CloseMode::RemoveTheme));
        request_close(&mut pending, CloseMode::Detach);
        assert_eq!(pending.close, Some(CloseMode::RemoveTheme));
    }

    #[test]
    fn discovery_miss_hysteresis_retains_active_session_then_detaches_without_removing_theme() {
        let queue = Arc::new(Mutex::new(Pending::default()));
        let sessions: SessionMap = Arc::new(Mutex::new(HashMap::from([(
            "page-1".into(),
            Arc::clone(&queue),
        )])));
        let mut misses = 0;
        let mut missing_scans = HashMap::from([("page-1".to_string(), 1u8)]);

        for expected_miss in 1..DISCOVERY_MISS_THRESHOLD {
            assert_eq!(
                record_discovery_miss(&mut misses, &sessions, true, &mut missing_scans),
                MissOutcome::Retained
            );
            assert_eq!(misses, expected_miss);
            assert!(sessions.lock().unwrap().contains_key("page-1"));
            assert_eq!(queue.lock().unwrap().close, None);
        }

        assert_eq!(
            record_discovery_miss(&mut misses, &sessions, true, &mut missing_scans),
            MissOutcome::Detached
        );
        assert_eq!(misses, 0);
        assert!(sessions.lock().unwrap().is_empty());
        assert!(missing_scans.is_empty());
        assert_eq!(queue.lock().unwrap().close, Some(CloseMode::Detach));

        // Idle miss clears stale last_session metadata immediately without erroring
        assert_eq!(
            record_discovery_miss(&mut misses, &sessions, true, &mut missing_scans),
            MissOutcome::ClearedIdleSession
        );
        assert_eq!(
            record_discovery_miss(&mut misses, &sessions, false, &mut missing_scans),
            MissOutcome::Idle
        );
    }

    #[test]
    fn retain_discovered_sessions_tolerates_transient_omissions_and_resets_on_reappear() {
        let queue = Arc::new(Mutex::new(Pending::default()));
        let sessions: SessionMap = Arc::new(Mutex::new(HashMap::from([(
            "page-1".into(),
            Arc::clone(&queue),
        )])));
        let mut missing_scans = HashMap::new();
        let empty: HashSet<&str> = HashSet::new();
        let present: HashSet<&str> = HashSet::from(["page-1"]);

        for _ in 0..(DISCOVERY_MISS_THRESHOLD - 1) {
            retain_discovered_sessions(&sessions, &mut missing_scans, &empty);
            assert!(sessions.lock().unwrap().contains_key("page-1"));
            assert_eq!(queue.lock().unwrap().close, None);
        }

        // Reappearing resets the consecutive miss counter
        retain_discovered_sessions(&sessions, &mut missing_scans, &present);
        assert!(!missing_scans.contains_key("page-1"));

        // Must miss DISCOVERY_MISS_THRESHOLD consecutive scans before detaching
        for _ in 0..DISCOVERY_MISS_THRESHOLD {
            retain_discovered_sessions(&sessions, &mut missing_scans, &empty);
        }
        assert!(sessions.lock().unwrap().is_empty());
        assert!(missing_scans.is_empty());
        assert_eq!(queue.lock().unwrap().close, Some(CloseMode::Detach));
    }

    #[test]
    fn close_all_sessions_sets_requested_mode() {
        let queue = Arc::new(Mutex::new(Pending::default()));
        let sessions: SessionMap = Arc::new(Mutex::new(HashMap::from([(
            "page-1".into(),
            Arc::clone(&queue),
        )])));
        let closing = close_all_sessions(&sessions, CloseMode::RemoveTheme);
        assert_eq!(closing.len(), 1);
        assert!(sessions.lock().unwrap().is_empty());
        assert_eq!(queue.lock().unwrap().close, Some(CloseMode::RemoveTheme));
    }
}
