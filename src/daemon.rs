use crate::builder::{
    build_payload, read_bounded_file, BuildOptions, DEFAULT_MAX_DIM, MAX_PAYLOAD_BYTES,
};
use crate::cdp::{
    connect_ws_checked, discover_session_pages, refresh_quota_in_background, CdpTarget,
    REMOVE_THEME_EXPR,
};
use crate::config::{append_log, load_config, parse_config_patch, save_config_merge};
use crate::daemon_control::DaemonLease;
use crate::paths::{read_verified_session, AppPaths, VerifiedSession};
use crate::sys::{register_shutdown_flag, trim_working_set};
use crate::ws::{WsClient, WsEvent};
use crate::Result;
use serde_json::{json, Map, Value};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant, SystemTime};

static SHUTDOWN: AtomicBool = AtomicBool::new(false);
const MAX_SESSIONS: usize = 64;
const DEFAULT_QUOTA_SYNC_SECONDS: u64 = 60;
const INSTALL_ENGINE: &str = "agySaveThemeConfig";

#[derive(Debug, Clone)]
pub struct DaemonOptions {
    pub paths: AppPaths,
    pub echo_stdout: bool,
    pub watch_themes: bool,
}

#[derive(Default)]
struct Pending {
    reinject: bool,
    close: bool,
    patch: Map<String, Value>,
}

type SessionMap = Arc<Mutex<HashMap<String, Arc<Mutex<Pending>>>>>;

fn queue_config_patch(sessions: &SessionMap, patch: &Map<String, Value>) {
    for queue in sessions.lock().unwrap().values() {
        queue.lock().unwrap().patch.extend(patch.clone());
    }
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
    send(
        ws,
        next,
        "Runtime.evaluate",
        json!({
            "uniqueContextId": context.unique_id,
            "expression": body,
            "returnByValue": false,
            "allowUnsafeEvalBlockedByCSP": false
        }),
    )
}

fn spawn_session(
    page: CdpTarget,
    session: Arc<VerifiedSession>,
    paths: Arc<AppPaths>,
    sessions: SessionMap,
    commit_gate: Arc<Mutex<()>>,
    echo: bool,
) {
    let pending = Arc::new(Mutex::new(Pending::default()));
    let mut map = sessions.lock().unwrap();
    if map.len() >= MAX_SESSIONS || map.contains_key(&page.id) {
        return;
    }
    map.insert(page.id.clone(), Arc::clone(&pending));
    drop(map);
    let id = page.id.clone();
    let worker_pending = Arc::clone(&pending);
    let worker_map = Arc::clone(&sessions);
    let worker = thread::Builder::new()
        .name("agy-cdp".into())
        .stack_size(256 * 1024)
        .spawn(move || {
            if run_session_loop(
                &page,
                &session,
                &paths,
                &worker_map,
                &worker_pending,
                &commit_gate,
                echo,
            )
            .is_err()
            {
                append_log(
                    &paths.log_file,
                    "Verified CDP session closed or failed",
                    echo,
                );
            }
            let mut map = worker_map.lock().unwrap();
            if map
                .get(&page.id)
                .is_some_and(|current| Arc::ptr_eq(current, &worker_pending))
            {
                map.remove(&page.id);
            }
            trim_working_set();
        });
    if worker.is_err() {
        sessions.lock().unwrap().remove(&id);
    }
}

fn run_session_loop(
    page: &CdpTarget,
    session: &VerifiedSession,
    paths: &AppPaths,
    sessions: &SessionMap,
    pending: &Mutex<Pending>,
    commit_gate: &Mutex<()>,
    echo: bool,
) -> Result<()> {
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
    let mut config_patch = Map::new();

    loop {
        let changes = std::mem::take(&mut *pending.lock().unwrap());
        if changes.close || SHUTDOWN.load(Ordering::Relaxed) {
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
            ws.close();
            return Ok(());
        }
        reinject |= changes.reinject;
        config_patch.extend(changes.patch);
        if let Some(context) = context.as_ref() {
            if active != Some(context.id) {
                binding = Some(send(
                    &mut ws,
                    &mut next,
                    "Runtime.addBinding",
                    json!({"name": INSTALL_ENGINE, "executionContextId": context.id}),
                )?);
                active = Some(context.id);
                reinject = true;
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
                match compile_theme(&mut ws, &mut next, context, paths) {
                    Ok(id) => compilation = Some(id),
                    Err(_) => append_log(
                        &paths.log_file,
                        "Theme payload or configuration could not be applied",
                        echo,
                    ),
                }
                reinject = false;
            }
            if ready && !config_patch.is_empty() {
                call(
                    &mut ws,
                    &mut next,
                    context,
                    "return window.__ANTIGRAVITY_APPLY_CUSTOM_THEME__?.(value, {skipSave: true});",
                    Value::Object(std::mem::take(&mut config_patch)),
                )?;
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
                        if !ready {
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
                        let _commit = commit_gate.lock().unwrap();
                        if save_config_merge(&paths.config_json, &patch).is_ok() {
                            queue_config_patch(sessions, &patch);
                        } else {
                            append_log(&paths.log_file, "Could not save theme configuration", echo);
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

fn close_all_sessions(sessions: &SessionMap) -> Vec<Arc<Mutex<Pending>>> {
    let queues: Vec<_> = sessions
        .lock()
        .unwrap()
        .drain()
        .map(|(_, queue)| queue)
        .collect();
    for queue in &queues {
        queue.lock().unwrap().close = true;
    }
    queues
}

pub fn run(opts: DaemonOptions) -> Result<()> {
    SHUTDOWN.store(false, Ordering::SeqCst);
    register_shutdown_flag(&SHUTDOWN);

    let Some(daemon_lease) = DaemonLease::acquire(&opts.paths)? else {
        return Ok(());
    };

    let paths = Arc::new(opts.paths);
    let sessions: SessionMap = Arc::new(Mutex::new(HashMap::new()));
    let commit_gate = Arc::new(Mutex::new(()));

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

    let mut last_session = None;
    let mut last_payload_stamp = file_stamp(&paths.payload_js);
    let mut last_themes_stamp = file_stamp(&paths.themes_json);
    let mut last_engine_stamp = file_stamp(&paths.engine_js);
    let mut last_scan = Instant::now() - Duration::from_secs(10);
    let mut last_config_stamp = file_stamp(&paths.config_json);
    let mut quota_interval =
        quota_sync_interval(&load_config(&paths.config_json).unwrap_or_default());
    let mut last_quota_sync = None::<Instant>;
    let mut quota_sync: Option<thread::JoinHandle<()>> = None;

    // Trim initial startup pages immediately so idle RAM starts minimal.
    trim_working_set();

    while !SHUTDOWN.load(Ordering::Relaxed) && !daemon_lease.stop_requested() {
        // Optional live auto-rebuild when themes/themes.json or engine/core.js changes.
        if opts.watch_themes {
            let cur_themes = file_stamp(&paths.themes_json);
            let cur_engine = file_stamp(&paths.engine_js);
            if cur_themes != last_themes_stamp || cur_engine != last_engine_stamp {
                last_themes_stamp = cur_themes;
                last_engine_stamp = cur_engine;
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
                            "Auto-rebuilt payload ({:.1} KB in {} ms).",
                            rep.size_bytes as f64 / 1024.0,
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

        // Adaptive scan cadence: 3s once already attached to active pages, 1.5s while discovering, 2.5s when closed.
        let has_sessions = !sessions.lock().unwrap().is_empty();
        let scan_interval = if has_sessions {
            Duration::from_millis(3000)
        } else if last_session.is_some() {
            Duration::from_millis(1500)
        } else {
            Duration::from_millis(2500)
        };

        if last_scan.elapsed() >= scan_interval {
            last_scan = Instant::now();
            let config_stamp = file_stamp(&paths.config_json);
            if config_stamp != last_config_stamp {
                last_config_stamp = config_stamp;
                if let Ok(config) = load_config(&paths.config_json) {
                    quota_interval = quota_sync_interval(&config);
                }
            }
            match read_verified_session(&paths) {
                Ok(Some(info)) => {
                    match discover_session_pages(&info, Duration::from_millis(2500)) {
                        Ok(pages) => {
                            if last_session.as_deref() != Some(&info) {
                                drop(close_all_sessions(&sessions));
                            }
                            let info = Arc::new(info);
                            last_session = Some(Arc::clone(&info));
                            let ids: HashSet<&str> = pages.iter().map(|p| p.id.as_str()).collect();
                            sessions.lock().unwrap().retain(|id, queue| {
                                if ids.contains(id.as_str()) {
                                    return true;
                                }
                                queue.lock().unwrap().close = true;
                                false
                            });
                            if quota_sync
                                .as_ref()
                                .is_some_and(thread::JoinHandle::is_finished)
                            {
                                if let Some(worker) = quota_sync.take() {
                                    let _ = worker.join();
                                }
                            }
                            if quota_sync.is_none()
                                && !pages.is_empty()
                                && last_quota_sync
                                    .is_none_or(|last| last.elapsed() >= quota_interval)
                            {
                                last_quota_sync = Some(Instant::now());
                                let session = Arc::clone(&info);
                                let paths = Arc::clone(&paths);
                                let echo = opts.echo_stdout;
                                quota_sync = Some(thread::spawn(move || {
                                    let result = refresh_quota_in_background(&session, || {
                                        SHUTDOWN.load(Ordering::Relaxed)
                                    });
                                    if !SHUTDOWN.load(Ordering::Relaxed) {
                                        let message = match result {
                                            Ok(true) => {
                                                "Gemini quota synced in the background.".into()
                                            }
                                            Ok(false) => {
                                                "Background Gemini quota sync found no quota."
                                                    .into()
                                            }
                                            Err(error) => format!(
                                                "Background Gemini quota sync failed: {error}"
                                            ),
                                        };
                                        append_log(&paths.log_file, &message, echo);
                                    }
                                }));
                            }
                            for page in pages {
                                spawn_session(
                                    page,
                                    Arc::clone(&info),
                                    Arc::clone(&paths),
                                    Arc::clone(&sessions),
                                    Arc::clone(&commit_gate),
                                    opts.echo_stdout,
                                );
                            }
                        }
                        Err(_) => {
                            last_session = None;
                            drop(close_all_sessions(&sessions));
                        }
                    }
                }
                Ok(None) | Err(_) => {
                    if last_session.take().is_some() {
                        drop(close_all_sessions(&sessions));
                        trim_working_set();
                    }
                }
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
    let closing = close_all_sessions(&sessions);
    if let Some(worker) = quota_sync {
        let _ = worker.join();
    }
    let deadline = Instant::now() + Duration::from_secs(3);
    while closing.iter().any(|queue| Arc::strong_count(queue) > 1) {
        if Instant::now() >= deadline {
            append_log(
                &paths.log_file,
                "Timed out waiting for CDP sessions to close",
                opts.echo_stdout,
            );
            break;
        }
        thread::sleep(Duration::from_millis(40));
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
}
