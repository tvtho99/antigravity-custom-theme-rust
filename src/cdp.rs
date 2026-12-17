use crate::paths::{read_verified_session, AppPaths, VerifiedSession};
use crate::ws::{parse_ws_url, DeadlineIo, WsClient, WsEvent};
use crate::Result;
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::HashSet;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{SocketAddr, TcpStream};
use std::thread;
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Deserialize)]
pub struct CdpTarget {
    pub id: String,
    #[serde(rename = "type", default)]
    pub target_type: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub url: String,
    #[serde(rename = "webSocketDebuggerUrl", default)]
    pub web_socket_debugger_url: String,
}

#[derive(Debug, Clone)]
pub struct VerifyOutcome {
    pub port: u16,
    pub results: Vec<Value>,
    pub themed_count: usize,
    pub total_count: usize,
    pub has_live_blur: bool,
}

pub const INSPECT_EXPR: &str = r#"(() => {
    const styleEl = document.getElementById('antigravity-custom-theme-active');
    const shellEl = document.querySelector('.agy-shell');
    const mainGrid = document.querySelector('div.flex.h-full.flex-col.overflow-hidden.relative > div.flex.flex-1.flex-row.overflow-hidden.relative');
    const projPill = document.querySelector('[data-testid="project-selector-trigger"]');
    const envPill = document.querySelector('[aria-label="Select Environment"]');
    const scrollers = Array.from(document.querySelectorAll('.overflow-y-auto, [data-main-content-body], [data-side-panel-body]'));
    const liveBlurScrollers = scrollers.filter((el) => /blur\(/i.test(getComputedStyle(el).backdropFilter || ''));
    const shellBackdrop = shellEl ? (getComputedStyle(shellEl).backdropFilter || 'none') : 'none';
    const hasLiveBlurRule = /blur\(/i.test(shellBackdrop) || liveBlurScrollers.length > 0;
    return {
        url: window.location.origin,
        viewport: { width: window.innerWidth, height: window.innerHeight },
        themeActive: Boolean(styleEl),
        activeTheme: localStorage.getItem('agy_theme_v3')?.slice(0, 128) || null,
        shellFound: Boolean(shellEl),
        shellBgImagePresent: shellEl ? getComputedStyle(shellEl).backgroundImage !== 'none' : false,
        hasBrowserHole: document.body.dataset.hasBrowserHole || null,
        shellHoleActive: shellEl ? shellEl.getAttribute('data-agy-hole-active') : null,
        mainGridFound: Boolean(mainGrid),
        projectPillBg: projPill ? getComputedStyle(projPill).backgroundColor : null,
        envPillBg: envPill ? getComputedStyle(envPill).backgroundColor : null,
        scrollerCount: scrollers.length,
        liveBlurScrollerCount: liveBlurScrollers.length,
        hasLiveBlurRule,
        settingsTriggerPresent: Boolean(document.getElementById('agy-custom-theme-sidebar-btn')),
        composerPresent: Boolean(document.querySelector('div.relative.flex.flex-col.rounded-lg.border')),
        activeChannels: typeof window.__AGY_CHANNELS__?.list === 'function' ? window.__AGY_CHANNELS__.list() : [],
        mascotActive: Boolean(document.querySelector('[data-agy-mascot-stage="1"]')),
        mascotActors: document.querySelectorAll('[data-agy-mascot-actor]').length,
    };
})()"#;

pub const REMOVE_THEME_EXPR: &str =
    "(() => { if (typeof window.__ANTIGRAVITY_REMOVE_CUSTOM_THEME__ !== 'function') return false; window.__ANTIGRAVITY_REMOVE_CUSTOM_THEME__(); return true; })()";

const MAX_DISCOVERY_BYTES: usize = 1024 * 1024;
const MAX_HTTP_FRAMING: usize = 32 * 1024;
const MANAGED_ORIGIN_PROBE_TIMEOUT: Duration = Duration::from_millis(1000);

/// Fetches local CDP discovery with a size cap and an end-to-end deadline.
pub fn fetch_targets(port: u16, timeout: Duration) -> Result<Vec<CdpTarget>> {
    fetch_targets_checked(port, timeout, |_| Ok(()))
}

pub fn fetch_targets_checked(
    port: u16,
    timeout: Duration,
    verify_peer: impl FnOnce(&TcpStream) -> Result<()>,
) -> Result<Vec<CdpTarget>> {
    let bytes = fetch_http_reply(port, "/json", timeout, verify_peer)?;
    Ok(serde_json::from_slice(&bytes)?)
}

fn fetch_http_reply(
    port: u16,
    route: &str,
    timeout: Duration,
    verify_peer: impl FnOnce(&TcpStream) -> Result<()>,
) -> Result<Vec<u8>> {
    let deadline = Instant::now() + timeout;
    let addr: SocketAddr = ([127, 0, 0, 1], port).into();
    let mut socket = TcpStream::connect_timeout(&addr, timeout)?;
    verify_peer(&socket)?;
    let _ = socket.set_nodelay(true);
    let mut io = DeadlineIo::new(&mut socket, deadline);
    write!(io, "GET {route} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nAccept: application/json\r\nConnection: close\r\n\r\n")?;
    let mut reader = BufReader::new(io);
    let mut remaining = MAX_HTTP_FRAMING;
    let status = read_http_line(&mut reader, &mut remaining)?;
    let mut words = status.split_ascii_whitespace();
    if !matches!(words.next(), Some("HTTP/1.0" | "HTTP/1.1")) || words.next() != Some("200") {
        return Err("Unexpected CDP HTTP response status".into());
    }

    let mut length = None;
    let mut chunked = false;
    loop {
        let line = read_http_line(&mut reader, &mut remaining)?;
        if line.is_empty() {
            break;
        }
        let (name, value) = line.split_once(':').ok_or("Invalid CDP HTTP header")?;
        if name.eq_ignore_ascii_case("content-length") {
            let value = value.trim().parse::<usize>()?;
            if length.replace(value).is_some() || value > MAX_DISCOVERY_BYTES {
                return Err("Invalid CDP HTTP content length".into());
            }
        } else if name.eq_ignore_ascii_case("transfer-encoding") {
            if chunked || !value.trim().eq_ignore_ascii_case("chunked") {
                return Err("Unsupported CDP HTTP transfer encoding".into());
            }
            chunked = true;
        }
    }

    let body = match (length, chunked) {
        (Some(_), true) => return Err("Conflicting CDP HTTP framing".into()),
        (Some(length), false) => {
            let mut body = vec![0; length];
            reader.read_exact(&mut body)?;
            body
        }
        (None, true) => read_chunked(&mut reader)?,
        (None, false) => {
            let mut body = Vec::new();
            reader
                .take((MAX_DISCOVERY_BYTES + 1) as u64)
                .read_to_end(&mut body)?;
            if body.len() > MAX_DISCOVERY_BYTES {
                return Err("CDP HTTP response exceeds 1 MiB".into());
            }
            body
        }
    };
    Ok(body)
}

fn read_http_line(reader: &mut impl BufRead, remaining: &mut usize) -> Result<String> {
    let mut line = Vec::new();
    let read = reader
        .take(*remaining as u64)
        .read_until(b'\n', &mut line)?;
    *remaining -= read;
    if !line.ends_with(b"\r\n") {
        return Err("Incomplete or oversized CDP HTTP framing".into());
    }
    line.truncate(read - 2);
    Ok(String::from_utf8(line)?)
}

fn read_chunked(reader: &mut impl BufRead) -> Result<Vec<u8>> {
    let mut body = Vec::new();
    let mut remaining = MAX_HTTP_FRAMING;
    loop {
        let line = read_http_line(reader, &mut remaining)?;
        let size = line.split(';').next().unwrap_or("").trim();
        let length = usize::from_str_radix(size, 16)?;
        if length == 0 {
            while !read_http_line(reader, &mut remaining)?.is_empty() {}
            return Ok(body);
        }
        let start = body.len();
        let end = start
            .checked_add(length)
            .filter(|end| *end <= MAX_DISCOVERY_BYTES)
            .ok_or("CDP HTTP response exceeds 1 MiB")?;
        body.resize(end, 0);
        reader.read_exact(&mut body[start..])?;
        let mut end_of_chunk = [0; 2];
        reader.read_exact(&mut end_of_chunk)?;
        if end_of_chunk != *b"\r\n" {
            return Err("Invalid CDP HTTP chunk terminator".into());
        }
    }
}

pub fn filter_session_pages(
    targets: Vec<CdpTarget>,
    expected_port: u16,
    is_app_url: impl Fn(&str) -> bool,
) -> Vec<CdpTarget> {
    let mut ids = HashSet::new();
    targets
        .into_iter()
        .filter(|target| {
            if target.target_type != "page"
                || target.id.is_empty()
                || target.id.len() > 128
                || !target
                    .id
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_'))
                || !is_app_url(&target.url)
            {
                return false;
            }
            let Ok((address, path)) = parse_ws_url(&target.web_socket_debugger_url) else {
                return false;
            };
            address.port() == expected_port
                && path.strip_prefix("/devtools/page/") == Some(target.id.as_str())
                && ids.insert(target.id.clone())
        })
        .take(64)
        .collect()
}

pub fn connect_ws_checked(
    ws_url: &str,
    expected_port: u16,
    read_timeout: Duration,
    verify_peer: impl FnOnce(&TcpStream) -> Result<()>,
) -> Result<WsClient> {
    WsClient::connect_checked(ws_url, Some(expected_port), read_timeout, verify_peer)
}

pub fn connect_ws(ws_url: &str, read_timeout: Duration) -> Result<WsClient> {
    WsClient::connect(ws_url, read_timeout)
}

pub fn evaluate_once(
    ws_url: &str,
    expression: &str,
    return_by_value: bool,
    await_promise: bool,
    timeout: Duration,
) -> Result<Value> {
    let mut ws = connect_ws(ws_url, Duration::from_millis(250))?;
    evaluate_on(&mut ws, expression, return_by_value, await_promise, timeout)
}

fn evaluate_on(
    ws: &mut WsClient,
    expression: &str,
    return_by_value: bool,
    await_promise: bool,
    timeout: Duration,
) -> Result<Value> {
    let result = request_cdp(
        ws,
        1,
        "Runtime.evaluate",
        json!({
            "expression": expression,
            "returnByValue": return_by_value,
            "awaitPromise": await_promise,
        }),
        timeout,
    );
    ws.close();
    let result = result?;
    if result.get("exceptionDetails").is_some() {
        return Err("CDP runtime exception".into());
    }
    Ok(result
        .pointer("/result/value")
        .cloned()
        .unwrap_or(Value::Null))
}

fn request_cdp(
    ws: &mut WsClient,
    id: u64,
    method: &str,
    params: Value,
    timeout: Duration,
) -> Result<Value> {
    let payload = json!({ "id": id, "method": method, "params": params });
    let deadline = Instant::now() + timeout;
    ws.send_text_until(&payload.to_string(), deadline)?;
    while Instant::now() < deadline {
        match ws.read_event_until(deadline)? {
            WsEvent::Text(txt) => {
                let Ok(message) = serde_json::from_str::<Value>(&txt) else {
                    continue;
                };
                if message["id"].as_u64() == Some(id) {
                    if let Some(code) = message.pointer("/error/code").and_then(Value::as_i64) {
                        return Err(format!("{method} rejected (code {code})").into());
                    }
                    return Ok(message["result"].clone());
                }
            }
            WsEvent::Ping(data) => {
                ws.send_pong_until(&data, deadline)?;
            }
            WsEvent::Close => break,
            WsEvent::Timeout | WsEvent::Binary(_) | WsEvent::Pong(_) => continue,
        }
    }

    Err(format!("{method} timed out or disconnected").into())
}

pub(crate) const QUOTA_SYNC_HASH: &str = "#agy-quota-sync";
const MAX_JS_SAFE_INTEGER: u64 = 9_007_199_254_740_991;

const QUOTA_EXTRACT_STEP_EXPR: &str = r#"(() => {
    function parseDurationMs(str) {
        if (!str) return null;
        const s = String(str).toLowerCase();
        if (/less than\s+1\s+min|<\s*1\s*min/i.test(s)) return 30000;
        let totalMs = 0;
        let matched = false;
        const patterns = [
            [/(\d+)\s*d(?:ays?)?/g, 86400000],
            [/(\d+)\s*h(?:ours?|rs?)?/g, 3600000],
            [/(\d+)\s*m(?:in(?:ute)?s?)?/g, 60000],
            [/(\d+)\s*s(?:ec(?:ond)?s?)?/g, 1000],
        ];
        for (const [re, mult] of patterns) {
            let m;
            while ((m = re.exec(s)) !== null) {
                totalMs += parseInt(m[1], 10) * mult;
                matched = true;
            }
        }
        return matched && totalMs > 0 ? totalMs : null;
    }

    function shortGroupMeta(fullLabel) {
        const clean = String(fullLabel || '').trim();
        if (/gemini/i.test(clean)) return { label: 'Gemini', tag: 'G' };
        if (/claude|gpt/i.test(clean)) return { label: 'Claude/GPT', tag: 'C' };
        const stripped = clean.replace(/\s*models?\s*$/i, '').trim() || clean;
        return { label: stripped.slice(0, 14), tag: (stripped[0] || 'M').toUpperCase() };
    }

    function collectDomTextLines(root) {
        if (!root) return '';
        const out = [];
        const stack = [root];
        let visited = 0;
        while (stack.length > 0 && visited < 1500) {
            const node = stack.pop();
            visited += 1;
            if (!node) continue;
            const tag = String(node.tagName || '').toUpperCase();
            if (/^(?:SCRIPT|STYLE|SVG|NOSCRIPT|TEMPLATE)$/.test(tag) || node.hidden || (node.getAttribute && node.getAttribute('aria-hidden') === 'true')) {
                continue;
            }
            const children = node.children ? Array.from(node.children) : [];
            if (children.length === 0) {
                const leaf = (node.textContent || '').trim();
                if (leaf) out.push(leaf);
                continue;
            }
            const hasDirectText = node.childNodes
                && Array.from(node.childNodes).some((c) => c && c.nodeType === 3 && (c.nodeValue || '').trim());
            if (hasDirectText) {
                const merged = (node.textContent || '').trim();
                if (merged && merged.length <= 96) out.push(merged);
            }
            for (let i = children.length - 1; i >= 0; i--) {
                stack.push(children[i]);
            }
        }
        return out.join('\n');
    }

    function parseQuotaFromModalText(rawText) {
        if (!rawText || !/(Weekly|Five Hour)\s+Limit\s+Remaining/i.test(rawText) || rawText.length > 65536) {
            return null;
        }
        const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        let plan = '';
        for (const l of lines) {
            const pm = l.match(/^Your plan:\s*(.+)$/i);
            if (pm) {
                plan = pm[1].trim();
                break;
            }
        }
        const isLikelyHeading = (line) => {
            if (!line || line.length > 44) return false;
            if (/^(\d{1,3}|<\s*1)\s*%$/.test(line)) return false;
            if (/^(Weekly|Five Hour)\s+Limit/i.test(line)) return false;
            if (/^You have\b|^When toggled|^Manage your|^Your plan|^Enable AI|^Choose the|^Plans the|^Carries out/i.test(line)) return false;
            if (/^(High|Medium|Low|XHigh|Models|Settings|Plan|Model Credits|Orchestrator Settings)$/i.test(line)) return false;
            return /model/i.test(line);
        };
        const groups = [];
        let currentGroup = null;
        const now = Date.now();
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            if (isLikelyHeading(line)) {
                const meta = shortGroupMeta(line);
                currentGroup = { fullLabel: line, label: meta.label, tag: meta.tag, weekly: null, fiveHour: null };
                groups.push(currentGroup);
                continue;
            }
            const isWeekly = /^Weekly Limit Remaining$/i.test(line);
            const isFiveHour = /^Five Hour Limit Remaining$/i.test(line);
            if (!isWeekly && !isFiveHour) continue;
            if (!currentGroup) {
                const prev = i > 0 ? lines[i - 1] : 'Models';
                const meta = shortGroupMeta(prev);
                currentGroup = { fullLabel: prev, label: meta.label, tag: meta.tag, weekly: null, fiveHour: null };
                groups.push(currentGroup);
            }
            let pct = null;
            let refreshAt = null;
            let rawRefresh = '';
            for (let j = i + 1; j < Math.min(lines.length, i + 5); j++) {
                const next = lines[j];
                if (isLikelyHeading(next) || /^(Weekly|Five Hour)\s+Limit\s+Remaining$/i.test(next)) break;
                const pctMatch = next.match(/^(?:<\s*)?(\d{1,3})\s*%$/);
                if (pctMatch) {
                    pct = next.startsWith('<') ? 0 : Math.min(100, Math.max(0, parseInt(pctMatch[1], 10)));
                    continue;
                }
                const refMatch = next.match(/(?:refresh|resets?)\s+in\s+([^.\n]+)/i);
                if (refMatch) {
                    rawRefresh = refMatch[1].trim();
                    const durMs = parseDurationMs(rawRefresh);
                    if (durMs) refreshAt = now + durMs;
                }
            }
            if (pct !== null) {
                const entry = { pct, refreshAt, rawRefresh };
                if (isWeekly) currentGroup.weekly = entry;
                else currentGroup.fiveHour = entry;
            }
        }
        const validGroups = groups.filter((g) => g.weekly || g.fiveHour);
        return validGroups.length > 0 ? { syncedAt: now, plan, groups: validGroups } : null;
    }

    const now = Date.now();
    try {
        const rawCached = localStorage.getItem('agy_quota_cache_v1');
        if (rawCached && rawCached.length <= 65536) {
            const cached = JSON.parse(rawCached);
            if (cached && typeof cached.syncedAt === 'number'
                && now >= cached.syncedAt
                && now - cached.syncedAt < 8000
                && Array.isArray(cached.groups)
                && cached.groups.length > 0) {
                return { state: 'ok', quota: cached };
            }
        }
    } catch (e) {}

    if (document.head && !document.getElementById('agy-quota-sync-hide-style')) {
        const hideStyle = document.createElement('style');
        hideStyle.id = 'agy-quota-sync-hide-style';
        hideStyle.textContent = '.settings-modal-container { opacity: 0 !important; pointer-events: none !important; transition: none !important; }';
        document.head.appendChild(hideStyle);
    }

    const modal = document.querySelector('.settings-modal-container');
    if (!modal) {
        const sidebar = document.querySelector('[data-testid="sidebar-split"] > :first-child')
            || document.querySelector('aside, [data-sidebar="true"], .bg-sidebar');
        const settingsBtn = document.querySelector('[data-testid="settings-button"]')
            || (sidebar && (
                (sidebar.querySelector && sidebar.querySelector('[data-testid="settings-button"]'))
                || Array.from(sidebar.querySelectorAll ? sidebar.querySelectorAll('button, a') : []).find((el) => (el.textContent || '').trim() === 'Settings')
            ));
        if (!settingsBtn) return { state: 'loading_shell' };
        if (!window.__AGY_BG_SETTINGS_CLICK_AT__ || now - window.__AGY_BG_SETTINGS_CLICK_AT__ > 1500) {
            window.__AGY_BG_SETTINGS_CLICK_AT__ = now;
            settingsBtn.click();
        }
        return { state: 'opening_modal' };
    }

    const parsed = parseQuotaFromModalText(modal.innerText || '')
        || parseQuotaFromModalText(collectDomTextLines(modal));
    if (parsed) {
        try { localStorage.setItem('agy_quota_cache_v1', JSON.stringify(parsed)); } catch (e) {}
        return { state: 'ok', quota: parsed };
    }

    const onModelsPanel = /(?:^|[?&])settingsScreen=Models(?:&|$)/i.test(window.location?.search || '')
        || /Models\s*&\s*Usage|(?:Weekly|Five Hour)\s+Limit\s+Remaining/i.test(modal.innerText || '');
    if (!onModelsPanel) {
        const modelsTab = Array.from(modal.querySelectorAll('button, [role="tab"], a'))
            .find((b) => /^Models$/i.test((b.innerText || b.textContent || '').trim()));
        if (modelsTab && (!window.__AGY_BG_MODELS_CLICK_AT__ || now - window.__AGY_BG_MODELS_CLICK_AT__ > 1500)) {
            window.__AGY_BG_MODELS_CLICK_AT__ = now;
            modelsTab.click();
            return { state: 'clicked_models' };
        }
    }
    return { state: 'waiting_quota' };
})()"#;

pub(crate) fn is_quota_sync_target(page: &CdpTarget, active_id: Option<&str>) -> bool {
    active_id == Some(page.id.as_str()) || page.url.ends_with(QUOTA_SYNC_HASH)
}

fn valid_quota_entry(entry: Option<&Value>) -> bool {
    let Some(entry) = entry else {
        return true;
    };
    if entry.is_null() {
        return true;
    }
    entry["pct"].as_u64().is_some_and(|pct| pct <= 100)
        && entry
            .get("refreshAt")
            .is_none_or(|r| r.is_null() || r.as_u64().is_some_and(|t| t <= MAX_JS_SAFE_INTEGER))
}

pub(crate) fn valid_quota_payload(data: &Value) -> bool {
    let valid_label = |v: Option<&Value>| v.and_then(Value::as_str).is_some_and(|s| s.len() <= 512);
    let Some(synced_at) = data["syncedAt"].as_u64() else {
        return false;
    };
    if synced_at > MAX_JS_SAFE_INTEGER || !valid_label(data.get("plan")) {
        return false;
    }
    let Some(groups) = data["groups"].as_array() else {
        return false;
    };
    (1..=32).contains(&groups.len())
        && groups.iter().all(|g| {
            valid_label(g.get("fullLabel"))
                && g.get("label")
                    .is_none_or(|v| v.is_null() || valid_label(Some(v)))
                && valid_quota_entry(g.get("weekly"))
                && valid_quota_entry(g.get("fiveHour"))
                && (!g["weekly"].is_null() || !g["fiveHour"].is_null())
        })
}

fn quota_target_params(origin: &str) -> Value {
    json!({
        "url": format!("{origin}/?settingsOpen=true&settingsScreen=Models{QUOTA_SYNC_HASH}"),
        "hidden": true,
        "background": true,
    })
}

fn allows_origin_url(url: &str, origin: &str) -> bool {
    url.strip_prefix(origin)
        .is_some_and(|rest| rest.is_empty() || rest.starts_with('/'))
}

fn sleep_until_or_stop(duration: Duration, stop_requested: &impl Fn() -> bool) -> bool {
    let deadline = Instant::now() + duration;
    while Instant::now() < deadline {
        if stop_requested() {
            return false;
        }
        let step = deadline
            .saturating_duration_since(Instant::now())
            .min(Duration::from_millis(50));
        if !step.is_zero() {
            thread::sleep(step);
        }
    }
    !stop_requested()
}

fn evaluate_quota_step(
    ws: &mut WsClient,
    next_id: &mut u64,
    origin: &str,
    timeout: Duration,
) -> Result<Value> {
    let id = *next_id;
    *next_id += 1;
    let expected_origin = serde_json::to_string(origin)?;
    let expression = format!(
        "(() => {{ if (window !== window.top || window.location.origin !== {expected_origin}) return null; return ({QUOTA_EXTRACT_STEP_EXPR}); }})()"
    );
    let result = request_cdp(
        ws,
        id,
        "Runtime.evaluate",
        json!({
            "expression": expression,
            "returnByValue": true,
            "awaitPromise": false,
        }),
        timeout,
    )?;
    if result.get("exceptionDetails").is_some() {
        return Err("CDP runtime exception".into());
    }
    Ok(result
        .pointer("/result/value")
        .cloned()
        .unwrap_or(Value::Null))
}

fn refresh_quota_with_peer_check(
    port: u16,
    token: &str,
    origin: &str,
    active_target_slot: &std::sync::Mutex<Option<String>>,
    stop_requested: impl Fn() -> bool,
    verify_peer: impl Fn(&TcpStream) -> Result<()>,
) -> Result<Option<Value>> {
    let timeout = Duration::from_secs(2);
    let endpoint = format!("ws://127.0.0.1:{port}{token}");
    let mut browser = connect_ws_checked(&endpoint, port, timeout, &verify_peer)?;
    let target_id = {
        let mut slot = active_target_slot.lock().unwrap();
        let created = request_cdp(
            &mut browser,
            1,
            "Target.createTarget",
            quota_target_params(origin),
            timeout,
        )?;
        let id = created["targetId"]
            .as_str()
            .ok_or("Missing quota target ID")?
            .to_owned();
        *slot = Some(id.clone());
        id
    };

    let mut page_ws: Option<WsClient> = None;
    let mut eval_id = 1u64;
    let mut connected_once = false;

    let result = (|| {
        let deadline = Instant::now() + Duration::from_secs(12);
        while !stop_requested() {
            let Ok(remaining) = time_remaining(deadline) else {
                return if connected_once {
                    Ok(None)
                } else {
                    Err("Quota renderer did not become ready".into())
                };
            };
            if page_ws.is_none() {
                if let Ok(targets) =
                    fetch_targets_checked(port, remaining.min(timeout), &verify_peer)
                {
                    if let Some(page) =
                        filter_session_pages(targets, port, |url| allows_origin_url(url, origin))
                            .into_iter()
                            .find(|page| page.id == target_id)
                    {
                        if let Ok(ws) = connect_ws_checked(
                            &page.web_socket_debugger_url,
                            port,
                            Duration::from_millis(250),
                            &verify_peer,
                        ) {
                            connected_once = true;
                            page_ws = Some(ws);
                        }
                    }
                }
            }
            if let Some(ws) = page_ws.as_mut() {
                let step_timeout = remaining.min(Duration::from_millis(1500));
                match evaluate_quota_step(ws, &mut eval_id, origin, step_timeout) {
                    Ok(step) => {
                        if step["state"].as_str() == Some("ok") {
                            let quota = step["quota"].clone();
                            return Ok(valid_quota_payload(&quota).then_some(quota));
                        }
                    }
                    Err(err) => {
                        if !err.to_string().contains("rejected") {
                            if let Some(mut dead) = page_ws.take() {
                                dead.close();
                            }
                        }
                    }
                }
            }
            if !sleep_until_or_stop(Duration::from_millis(220), &stop_requested) {
                break;
            }
        }
        Ok(None)
    })();

    if let Some(mut ws) = page_ws {
        ws.close();
    }
    let closed = request_cdp(
        &mut browser,
        2,
        "Target.closeTarget",
        json!({ "targetId": target_id }),
        timeout,
    );
    browser.close();
    *active_target_slot.lock().unwrap() = None;
    closed?;
    result
}

pub(crate) fn refresh_quota_in_background(
    session: &VerifiedSession,
    active_target_slot: &std::sync::Mutex<Option<String>>,
    stop_requested: impl Fn() -> bool,
) -> Result<Option<Value>> {
    let origin = session
        .origin()
        .ok_or("Antigravity origin was not verified")?;
    refresh_quota_with_peer_check(
        session.port,
        &session.token,
        origin,
        active_target_slot,
        stop_requested,
        |stream| session.verify_peer(stream),
    )
}

pub(crate) fn discover_session_pages(
    session: &VerifiedSession,
    timeout: Duration,
) -> Result<Vec<CdpTarget>> {
    let deadline = Instant::now() + timeout;
    let mut browser_pid = None;
    let version = fetch_http_reply(session.port, "/json/version", timeout, |stream| {
        browser_pid = Some(session.peer_pid(stream)?);
        Ok(())
    })?;
    let details: Value = serde_json::from_slice(&version)?;
    let browser_endpoint = details
        .get("webSocketDebuggerUrl")
        .and_then(Value::as_str)
        .ok_or("CDP did not report a browser endpoint")?;
    check_browser_endpoint(browser_endpoint, session.port, &session.token)?;
    let browser_pid = browser_pid.ok_or("CDP browser process was not identified")?;
    session.pin_browser(browser_pid)?;

    let timeout = time_remaining(deadline)?;
    let targets =
        fetch_targets_checked(session.port, timeout, |stream| session.verify_peer(stream))?;
    if let Some(language_server) = session.language_server() {
        let candidates = filter_session_pages(targets, session.port, |url| {
            managed_origin_candidate(url).is_some()
        });
        let mut probed = HashSet::new();
        let mut admitted_origin = None;
        for (port, origin) in candidates
            .iter()
            .filter_map(|page| managed_origin_candidate(&page.url))
        {
            if !probed.insert(origin) {
                continue;
            }
            let timeout = time_remaining(deadline)?.min(MANAGED_ORIGIN_PROBE_TIMEOUT);
            let address: SocketAddr = ([127, 0, 0, 1], port).into();
            let Ok(stream) = TcpStream::connect_timeout(&address, timeout) else {
                continue;
            };
            let Ok(peer) = crate::cdp_peer::verify_peer(&stream, port, language_server) else {
                continue;
            };
            if crate::cdp_peer::is_descendant_process(peer, browser_pid)
                && admitted_origin.replace(origin).is_some()
            {
                return Err("More than one verified Antigravity UI origin was found".into());
            }
        }
        let Some(origin) = admitted_origin else {
            return Ok(Vec::new());
        };
        time_remaining(deadline)?;
        session.pin_managed_origin(origin.into())?;
        return Ok(candidates
            .into_iter()
            .filter(|page| session.allows_url(&page.url) && !is_quota_sync_target(page, None))
            .collect());
    }
    Ok(filter_session_pages(targets, session.port, |url| {
        session.allows_url(url) && !url.ends_with(QUOTA_SYNC_HASH)
    }))
}

fn time_remaining(deadline: Instant) -> Result<Duration> {
    deadline
        .checked_duration_since(Instant::now())
        .filter(|duration| !duration.is_zero())
        .ok_or_else(|| "CDP discovery deadline exceeded".into())
}

fn managed_origin_candidate(url: &str) -> Option<(u16, &str)> {
    const ORIGIN_PREFIXES: [&str; 2] = ["https://127.0.0.1:", "http://127.0.0.1:"];
    let (prefix, rest) = ORIGIN_PREFIXES
        .iter()
        .find_map(|prefix| url.strip_prefix(prefix).map(|rest| (*prefix, rest)))?;
    let address = rest.split('/').next()?;
    if address.starts_with('0') || !address.bytes().all(|byte| byte.is_ascii_digit()) {
        return None;
    }
    let port = address.parse::<u16>().ok()?;
    Some((port, &url[..prefix.len() + address.len()]))
}

fn check_browser_endpoint(endpoint: &str, port: u16, token: &str) -> Result<()> {
    let (address, path) = parse_ws_url(endpoint)?;
    if address.port() != port || path != token {
        return Err("CDP browser identifier does not match the isolated profile".into());
    }
    Ok(())
}

pub fn verify_live() -> Result<VerifyOutcome> {
    verify_live_at(&AppPaths::discover(None))
}

pub fn verify_live_at(paths: &AppPaths) -> Result<VerifyOutcome> {
    let session = read_verified_session(paths)?
        .ok_or("No configured isolated Antigravity session is ready")?;
    let pages = discover_session_pages(&session, Duration::from_millis(2500))?;
    if pages.is_empty() {
        return Err("No verified Antigravity CDP pages".into());
    }

    let mut results = Vec::with_capacity(pages.len());
    let mut themed_count = 0usize;
    let mut has_live_blur = false;
    for page in &pages {
        let report = evaluate_verified(&session, page, INSPECT_EXPR, Duration::from_secs(4))?;
        let active = report
            .get("themeActive")
            .and_then(Value::as_bool)
            .unwrap_or(false);
        let live_blur = report
            .get("hasLiveBlurRule")
            .and_then(Value::as_bool)
            .unwrap_or(false);
        if active {
            themed_count += 1;
            has_live_blur |= live_blur;
        }
        results.push(report);
    }
    Ok(VerifyOutcome {
        port: session.port,
        total_count: pages.len(),
        themed_count,
        has_live_blur,
        results,
    })
}

#[derive(Debug, Clone)]
pub struct ProbeOutcome {
    pub port: u16,
    pub total_count: usize,
    pub broken_critical: usize,
    pub results: Vec<Value>,
}

const PROBE_EXPR: &str = r#"(() => {
    const hs = window.__AGY_HOST_SELECTORS__;
    const evalRes = hs && typeof hs.evaluateAll === 'function'
        ? hs.evaluateAll(document)
        : { overallStatus: 'NO_REGISTRY', total: 0, counts: { primary: 0, fallback: 0, structural: 0, missing: 0, brokenCritical: 0 }, results: [] };
    const bus = window.__AGY_DOM_BUS__;
    const ch = window.__AGY_CHANNELS__;
    return {
        title: String(document.title || ''),
        url: String(location.href || ''),
        themeActive: Boolean(document.getElementById('antigravity-custom-theme-active')),
        domBus: bus && typeof bus.getStats === 'function' ? bus.getStats() : null,
        mountedChannels: ch && typeof ch.list === 'function' ? ch.list() : [],
        lsProxyInstalled: typeof window.__AGY_LS_PROXY__ === 'function',
        selectors: evalRes,
    };
})()"#;

pub fn probe_live_at(paths: &AppPaths) -> Result<ProbeOutcome> {
    let session = read_verified_session(paths)?
        .ok_or("No configured isolated Antigravity session is ready")?;
    let pages = discover_session_pages(&session, Duration::from_millis(2500))?;
    if pages.is_empty() {
        return Err("No verified Antigravity CDP pages".into());
    }
    let mut results = Vec::with_capacity(pages.len());
    let mut broken_critical = 0usize;
    for page in &pages {
        let report = evaluate_verified(&session, page, PROBE_EXPR, Duration::from_secs(4))?;
        broken_critical += report
            .pointer("/selectors/counts/brokenCritical")
            .and_then(Value::as_u64)
            .unwrap_or(0) as usize;
        results.push(report);
    }
    Ok(ProbeOutcome {
        port: session.port,
        total_count: pages.len(),
        broken_critical,
        results,
    })
}

pub fn cleanup_open_pages() -> Result<usize> {
    cleanup_open_pages_at(&AppPaths::discover(None))
}

pub(crate) fn cleanup_open_pages_at(paths: &AppPaths) -> Result<usize> {
    let Some(session) = read_verified_session(paths)? else {
        return Ok(0);
    };
    let pages = discover_session_pages(&session, Duration::from_millis(2000))?;
    let mut cleared = 0;
    let mut failed = 0;
    for page in pages {
        match evaluate_verified(
            &session,
            &page,
            REMOVE_THEME_EXPR,
            Duration::from_millis(2500),
        ) {
            Ok(Value::Bool(true)) => cleared += 1,
            Ok(Value::Bool(false)) => {}
            _ => failed += 1,
        }
    }
    if failed > 0 {
        return Err(
            format!("Theme cleared from {cleared} windows, cleanup failed in {failed}").into(),
        );
    }
    Ok(cleared)
}

fn evaluate_verified(
    session: &VerifiedSession,
    page: &CdpTarget,
    expression: &str,
    timeout: Duration,
) -> Result<Value> {
    let mut socket = connect_ws_checked(
        &page.web_socket_debugger_url,
        session.port,
        Duration::from_millis(250),
        |stream| session.verify_peer(stream),
    )?;
    let expected_url = serde_json::to_string(&page.url)?;
    let expression = format!(
        "(() => {{ if (window !== window.top || window.location.href !== {expected_url}) return null; return ({expression}); }})()"
    );
    let result = evaluate_on(&mut socket, &expression, true, true, timeout)?;
    if result.is_null() {
        return Err("Antigravity page navigated before the operation".into());
    }
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_only_exact_packaged_loopback_origin_candidates() {
        assert_eq!(
            managed_origin_candidate("https://127.0.0.1:4021/project"),
            Some((4021, "https://127.0.0.1:4021"))
        );
        assert_eq!(
            managed_origin_candidate("http://127.0.0.1:63730/c/abc"),
            Some((63730, "http://127.0.0.1:63730"))
        );
        assert_eq!(
            managed_origin_candidate("http://127.0.0.1:63730"),
            Some((63730, "http://127.0.0.1:63730"))
        );
        for wrong in [
            "ws://127.0.0.1:4021/",
            "http://localhost:4021/",
            "https://localhost:4021/",
            "http://127.0.0.1:04021/",
            "http://127.0.0.1:0/",
            "http://127.0.0.1:4021?view=1",
            "https://127.0.0.1:04021/",
            "https://127.0.0.1:0/",
            "https://127.0.0.1:4021?view=1",
        ] {
            assert!(managed_origin_candidate(wrong).is_none());
        }
    }

    #[test]
    fn quota_refresh_target_is_hidden_marked_and_opens_models_settings() {
        let params = quota_target_params("https://127.0.0.1:4021");
        assert_eq!(
            params["url"],
            "https://127.0.0.1:4021/?settingsOpen=true&settingsScreen=Models#agy-quota-sync"
        );
        assert_eq!(params["hidden"], true);
        assert_eq!(params["background"], true);
        assert!(params.get("browserContextId").is_none());
    }

    #[test]
    fn quota_sync_target_detector_matches_hash_or_active_id() {
        let hash_page = CdpTarget {
            id: "T1".into(),
            target_type: "page".into(),
            title: String::new(),
            url: "https://127.0.0.1:4021/#agy-quota-sync".into(),
            web_socket_debugger_url: String::new(),
        };
        let navigated_page = CdpTarget {
            id: "T1".into(),
            target_type: "page".into(),
            title: String::new(),
            url: "https://127.0.0.1:4021/workbench".into(),
            web_socket_debugger_url: String::new(),
        };
        let user_page = CdpTarget {
            id: "USER".into(),
            target_type: "page".into(),
            title: String::new(),
            url: "https://127.0.0.1:4021/workbench".into(),
            web_socket_debugger_url: String::new(),
        };
        assert!(is_quota_sync_target(&hash_page, None));
        assert!(is_quota_sync_target(&navigated_page, Some("T1")));
        assert!(!is_quota_sync_target(&user_page, Some("T1")));
    }

    #[test]
    fn validates_background_quota_payload_schema() {
        let valid = json!({
            "syncedAt": 1_764_500_000_000u64,
            "plan": "Google AI Pro",
            "groups": [{
                "fullLabel": "Gemini Models",
                "label": "Gemini",
                "fiveHour": { "pct": 85, "refreshAt": 1_764_503_600_000u64 },
                "weekly": { "pct": 91, "refreshAt": null }
            }]
        });
        assert!(valid_quota_payload(&valid));
        assert!(!valid_quota_payload(&json!({
            "syncedAt": 1_764_500_000_000u64,
            "plan": "Pro",
            "groups": []
        })));
        assert!(!valid_quota_payload(&json!({
            "syncedAt": 1_764_500_000_000u64,
            "plan": "Pro",
            "groups": [{ "fullLabel": "Gemini Models", "fiveHour": { "pct": 105 } }]
        })));
        assert!(!valid_quota_payload(&json!({
            "syncedAt": 1_764_500_000_000u64,
            "plan": "Pro",
            "groups": [{ "fullLabel": "Gemini Models", "fiveHour": null, "weekly": null }]
        })));
    }

    #[test]
    fn refresh_quota_forwards_context_recovers_from_boot_error_and_closes_target() {
        use crate::ws::compute_accept_key;
        use std::net::TcpListener;
        use std::sync::{Arc, Mutex};

        fn ws_handshake(stream: &mut TcpStream) {
            let mut buf = Vec::new();
            let mut tmp = [0u8; 512];
            loop {
                let n = stream.read(&mut tmp).unwrap();
                buf.extend_from_slice(&tmp[..n]);
                if buf.windows(4).any(|w| w == b"\r\n\r\n") {
                    break;
                }
            }
            let req = String::from_utf8_lossy(&buf);
            let key = req
                .lines()
                .find_map(|l| {
                    let (k, v) = l.split_once(':')?;
                    k.trim()
                        .eq_ignore_ascii_case("sec-websocket-key")
                        .then(|| v.trim().to_string())
                })
                .unwrap();
            let accept = compute_accept_key(&key);
            let resp = format!(
                "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: {accept}\r\n\r\n"
            );
            stream.write_all(resp.as_bytes()).unwrap();
        }

        fn ws_read_text(stream: &mut TcpStream) -> Option<String> {
            let mut hdr = [0u8; 2];
            if stream.read_exact(&mut hdr).is_err() {
                return None;
            }
            if hdr[0] & 0x0F == 0x08 {
                return None;
            }
            let len = match hdr[1] & 0x7F {
                n @ 0..=125 => n as usize,
                126 => {
                    let mut b = [0u8; 2];
                    stream.read_exact(&mut b).unwrap();
                    u16::from_be_bytes(b) as usize
                }
                _ => {
                    let mut b = [0u8; 8];
                    stream.read_exact(&mut b).unwrap();
                    u64::from_be_bytes(b) as usize
                }
            };
            let mut mask = [0u8; 4];
            stream.read_exact(&mut mask).unwrap();
            let mut payload = vec![0u8; len];
            stream.read_exact(&mut payload).unwrap();
            for (i, b) in payload.iter_mut().enumerate() {
                *b ^= mask[i & 3];
            }
            Some(String::from_utf8(payload).unwrap())
        }

        fn ws_write_text(stream: &mut TcpStream, text: &str) {
            let bytes = text.as_bytes();
            let mut hdr = vec![0x81];
            if bytes.len() <= 125 {
                hdr.push(bytes.len() as u8);
            } else {
                hdr.push(126);
                hdr.extend_from_slice(&(bytes.len() as u16).to_be_bytes());
            }
            stream.write_all(&hdr).unwrap();
            stream.write_all(bytes).unwrap();
        }

        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        let closed_target = Arc::new(Mutex::new(None::<String>));
        let closed_clone = Arc::clone(&closed_target);

        let server = thread::spawn(move || {
            let eval_calls = Arc::new(std::sync::atomic::AtomicUsize::new(0));
            let mut handlers = Vec::new();
            for _ in 0..3 {
                let Ok((mut stream, _)) = listener.accept() else {
                    break;
                };
                let closed_clone = Arc::clone(&closed_clone);
                let eval_calls = Arc::clone(&eval_calls);
                handlers.push(thread::spawn(move || {
                    let mut peek = [0u8; 256];
                    let n = stream.peek(&mut peek).unwrap();
                    let head = String::from_utf8_lossy(&peek[..n]);
                    if head.starts_with("GET /json ") {
                        let mut drain = [0u8; 1024];
                        let _ = stream.read(&mut drain);
                        let body = json!([{
                            "id": "QUOTA_TAB_1",
                            "type": "page",
                            "title": "Antigravity",
                            "url": "https://127.0.0.1:50733/?settingsOpen=true&settingsScreen=Models#agy-quota-sync",
                            "webSocketDebuggerUrl": format!("ws://127.0.0.1:{port}/devtools/page/QUOTA_TAB_1")
                        }])
                        .to_string();
                        let resp = format!(
                            "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                            body.len(),
                            body
                        );
                        stream.write_all(resp.as_bytes()).unwrap();
                    } else if head.starts_with("GET /devtools/browser/TOK ") {
                        ws_handshake(&mut stream);
                        while let Some(msg) = ws_read_text(&mut stream) {
                            let req: Value = serde_json::from_str(&msg).unwrap();
                            let id = req["id"].as_u64().unwrap();
                            match req["method"].as_str().unwrap() {
                                "Target.createTarget" => {
                                    assert_eq!(
                                        req["params"]["url"],
                                        "https://127.0.0.1:50733/?settingsOpen=true&settingsScreen=Models#agy-quota-sync"
                                    );
                                    ws_write_text(
                                        &mut stream,
                                        &json!({ "id": id, "result": { "targetId": "QUOTA_TAB_1" } })
                                            .to_string(),
                                    );
                                }
                                "Target.closeTarget" => {
                                    *closed_clone.lock().unwrap() =
                                        req["params"]["targetId"].as_str().map(str::to_owned);
                                    ws_write_text(
                                        &mut stream,
                                        &json!({ "id": id, "result": { "success": true } })
                                            .to_string(),
                                    );
                                    break;
                                }
                                other => panic!("unexpected browser method {other}"),
                            }
                        }
                    } else if head.starts_with("GET /devtools/page/QUOTA_TAB_1 ") {
                        ws_handshake(&mut stream);
                        while let Some(msg) = ws_read_text(&mut stream) {
                            let req: Value = serde_json::from_str(&msg).unwrap();
                            let id = req["id"].as_u64().unwrap();
                            let call_num =
                                eval_calls.fetch_add(1, std::sync::atomic::Ordering::SeqCst) + 1;
                            let reply = match call_num {
                                // 1st call: transient CDP -32000 context destroyed during SPA boot
                                1 => json!({ "id": id, "error": { "code": -32000, "message": "No context" } }),
                                // 2nd call: modal loading
                                2 => json!({ "id": id, "result": { "result": { "value": { "state": "waiting_quota" } } } }),
                                // 3rd call: quota parsed!
                                _ => json!({
                                    "id": id,
                                    "result": {
                                        "result": {
                                            "value": {
                                                "state": "ok",
                                                "quota": {
                                                    "syncedAt": 1_764_500_123_000u64,
                                                    "plan": "Google AI Pro",
                                                    "groups": [{
                                                        "fullLabel": "Gemini Models",
                                                        "label": "Gemini",
                                                        "fiveHour": { "pct": 79, "refreshAt": null },
                                                        "weekly": { "pct": 94, "refreshAt": null }
                                                    }]
                                                }
                                            }
                                        }
                                    }
                                }),
                            };
                            ws_write_text(&mut stream, &reply.to_string());
                            if call_num >= 3 {
                                break;
                            }
                        }
                    }
                }));
            }
            for h in handlers {
                let _ = h.join();
            }
        });

        let slot = Mutex::new(None);
        let outcome = refresh_quota_with_peer_check(
            port,
            "/devtools/browser/TOK",
            "https://127.0.0.1:50733",
            &slot,
            || false,
            |_| Ok(()),
        )
        .unwrap();

        assert!(
            slot.lock().unwrap().is_none(),
            "active target slot must be cleared on exit"
        );
        let quota = outcome.expect("expected synced quota JSON");
        assert_eq!(quota["groups"][0]["fiveHour"]["pct"], 79);
        assert_eq!(
            closed_target.lock().unwrap().as_deref(),
            Some("QUOTA_TAB_1")
        );
        drop(server);
    }

    #[test]
    fn browser_endpoint_must_identify_the_selected_profile() {
        let token = "/devtools/browser/X";
        for endpoint in [
            "ws://127.0.0.1:9223/devtools/browser/X",
            "ws://127.0.0.1:9222/devtools/browser/Y",
        ] {
            assert!(check_browser_endpoint(endpoint, 9222, token).is_err());
        }
        assert!(
            check_browser_endpoint("ws://127.0.0.1:9222/devtools/browser/X", 9222, token).is_ok()
        );
    }
}
