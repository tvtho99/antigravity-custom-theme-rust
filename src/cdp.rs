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
    };
})()"#;

pub const REMOVE_THEME_EXPR: &str =
    "(() => { if (typeof window.__ANTIGRAVITY_REMOVE_CUSTOM_THEME__ !== 'function') return false; window.__ANTIGRAVITY_REMOVE_CUSTOM_THEME__(); return true; })()";

const MAX_DISCOVERY_BYTES: usize = 1024 * 1024;
const MAX_HTTP_FRAMING: usize = 32 * 1024;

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

fn quota_target_params(origin: &str) -> Value {
    json!({ "url": format!("{origin}/"), "hidden": true, "background": true })
}

pub(crate) fn refresh_quota_in_background(
    session: &VerifiedSession,
    stop_requested: impl Fn() -> bool,
) -> Result<bool> {
    let origin = session
        .origin()
        .ok_or("Antigravity origin was not verified")?;
    let timeout = Duration::from_secs(2);
    let endpoint = format!("ws://127.0.0.1:{}{}", session.port, session.token);
    let mut browser = connect_ws_checked(&endpoint, session.port, timeout, |stream| {
        session.verify_peer(stream)
    })?;
    let created = request_cdp(
        &mut browser,
        1,
        "Target.createTarget",
        quota_target_params(origin),
        timeout,
    )?;
    let target_id = created["targetId"]
        .as_str()
        .ok_or("Missing quota target ID")?;

    let result = (|| {
        let deadline = Instant::now() + Duration::from_secs(15);
        while !stop_requested() {
            let Ok(remaining) = time_remaining(deadline) else {
                return Err("Quota renderer did not become ready".into());
            };
            let targets = fetch_targets_checked(session.port, remaining.min(timeout), |stream| {
                session.verify_peer(stream)
            })?;
            if let Some(page) =
                filter_session_pages(targets, session.port, |url| session.allows_url(url))
                    .into_iter()
                    .find(|page| page.id == target_id)
            {
                let result = evaluate_verified(
                    session,
                    &page,
                    r#"(async () => {
                        const sync = window.__ANTIGRAVITY_SYNC_QUOTA__;
                        if (typeof sync !== 'function') return 'loading';
                        return await sync(false, {background: true}) ?? false;
                    })()"#,
                    remaining.min(Duration::from_secs(6)),
                )?;
                if result != "loading" {
                    return Ok(result == true);
                }
            }
            thread::sleep(Duration::from_millis(300));
        }
        Ok(false)
    })();

    // CDP also closes a hidden target when its creating connection disconnects.
    let closed = request_cdp(
        &mut browser,
        2,
        "Target.closeTarget",
        json!({ "targetId": target_id }),
        timeout,
    );
    browser.close();
    closed?;
    result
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
            if !probed.insert(port) {
                continue;
            }
            let timeout = time_remaining(deadline)?.min(Duration::from_millis(200));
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
            .filter(|page| session.allows_url(&page.url))
            .collect());
    }
    Ok(filter_session_pages(targets, session.port, |url| {
        session.allows_url(url)
    }))
}

fn time_remaining(deadline: Instant) -> Result<Duration> {
    deadline
        .checked_duration_since(Instant::now())
        .filter(|duration| !duration.is_zero())
        .ok_or_else(|| "CDP discovery deadline exceeded".into())
}

fn managed_origin_candidate(url: &str) -> Option<(u16, &str)> {
    const ORIGIN_PREFIX: &str = "https://127.0.0.1:";
    let address = url.strip_prefix(ORIGIN_PREFIX)?.split('/').next()?;
    if address.starts_with('0') || !address.bytes().all(|byte| byte.is_ascii_digit()) {
        return None;
    }
    let port = address.parse::<u16>().ok()?;
    Some((port, &url[..ORIGIN_PREFIX.len() + address.len()]))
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
        for wrong in [
            "http://127.0.0.1:4021/",
            "https://localhost:4021/",
            "https://127.0.0.1:04021/",
            "https://127.0.0.1:0/",
            "https://127.0.0.1:4021?view=1",
        ] {
            assert!(managed_origin_candidate(wrong).is_none());
        }
    }

    #[test]
    fn quota_refresh_target_is_hidden_and_loads_the_app_root() {
        let params = quota_target_params("https://127.0.0.1:4021");
        assert_eq!(params["url"], "https://127.0.0.1:4021/");
        assert_eq!(params["hidden"], true);
        assert_eq!(params["background"], true);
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
