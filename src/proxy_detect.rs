use serde::Serialize;
use std::collections::HashSet;
use std::env;
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr, TcpStream};
use std::thread;
use std::time::{Duration, Instant};

const PROBE_TIMEOUT: Duration = Duration::from_millis(120);

const WELL_KNOWN_PROXIES: &[(u16, &str, &str)] = &[
    (7890, "http", "Clash / Mihomo (mixed)"),
    (7897, "http", "Clash Verge Rev (mixed)"),
    (10808, "socks5", "v2rayN (SOCKS5)"),
    (10809, "http", "v2rayN (HTTP)"),
    (2080, "socks5", "Sing-box / NekoRay"),
    (1080, "socks5", "Local SOCKS5"),
    (6152, "http", "Surge (HTTP)"),
    (6153, "socks5", "Surge (SOCKS5)"),
    (8118, "http", "Privoxy (HTTP)"),
    (9050, "socks5", "Tor (SOCKS5)"),
];

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ProxyCandidate {
    pub url: String,
    pub scheme: String,
    pub host: String,
    pub port: u16,
    pub source: String,
    pub label: String,
    pub reachable: bool,
    pub latency_ms: Option<u64>,
}

/// Strips embedded `user:pass@` credentials from a proxy URL for safe display/export.
pub fn redact_proxy_url(raw: &str) -> Option<(String, String, u16, String)> {
    let trimmed = raw.trim().trim_end_matches('/');
    if trimmed.is_empty() || trimmed.len() > 256 || trimmed.chars().any(char::is_control) {
        return None;
    }
    let (scheme, rest) = if let Some((s, r)) = trimmed.split_once("://") {
        (s.to_ascii_lowercase(), r)
    } else {
        ("http".to_string(), trimmed)
    };
    if !matches!(
        scheme.as_str(),
        "http" | "https" | "socks5" | "socks5h" | "socks4"
    ) {
        return None;
    }
    let authority = rest.split('/').next().unwrap_or("");
    let host_port = match authority.rsplit_once('@') {
        Some((_, hp)) => hp,
        None => authority,
    };
    let (host, port_str) = if let Some(stripped) = host_port.strip_prefix('[') {
        let (h, tail) = stripped.split_once(']')?;
        let p = tail.strip_prefix(':')?;
        (format!("[{h}]"), p)
    } else {
        let (h, p) = host_port.rsplit_once(':')?;
        (h.to_string(), p)
    };
    if host.is_empty() || host.chars().any(|c| c.is_whitespace()) {
        return None;
    }
    let port: u16 = port_str.parse().ok()?;
    if port == 0 {
        return None;
    }
    let clean_url = format!("{scheme}://{host}:{port}");
    Some((scheme, host, port, clean_url))
}

fn read_env_proxies() -> Vec<(String, String, u16, String, String)> {
    let mut out = Vec::new();
    for key in [
        "HTTPS_PROXY",
        "https_proxy",
        "HTTP_PROXY",
        "http_proxy",
        "ALL_PROXY",
        "all_proxy",
    ] {
        let Ok(val) = env::var(key) else {
            continue;
        };
        if let Some((scheme, host, port, clean_url)) = redact_proxy_url(&val) {
            out.push((scheme, host, port, clean_url, format!("env:{key}")));
        }
    }
    out
}

fn probe_tcp(host: &str, port: u16) -> Option<u64> {
    if host.eq_ignore_ascii_case("localhost") {
        let v4 = SocketAddr::new(IpAddr::V4(Ipv4Addr::LOCALHOST), port);
        let start = Instant::now();
        if TcpStream::connect_timeout(&v4, PROBE_TIMEOUT).is_ok() {
            return Some(start.elapsed().as_millis() as u64);
        }
        let v6 = SocketAddr::new(IpAddr::V6(Ipv6Addr::LOCALHOST), port);
        let start6 = Instant::now();
        return TcpStream::connect_timeout(&v6, PROBE_TIMEOUT)
            .ok()
            .map(|_| start6.elapsed().as_millis() as u64);
    }
    let addr = if host == "127.0.0.1" {
        SocketAddr::new(IpAddr::V4(Ipv4Addr::LOCALHOST), port)
    } else if let Ok(ip) = host.trim_matches(&['[', ']'][..]).parse::<IpAddr>() {
        SocketAddr::new(ip, port)
    } else {
        return None;
    };
    let start = Instant::now();
    TcpStream::connect_timeout(&addr, PROBE_TIMEOUT)
        .ok()
        .map(|_| start.elapsed().as_millis() as u64)
}

fn canonical_dedup_key(scheme: &str, host: &str, port: u16) -> String {
    let norm_host = if host.eq_ignore_ascii_case("localhost") {
        "127.0.0.1"
    } else {
        host
    };
    format!("{scheme}://{norm_host}:{port}")
}

/// Pure-Rust parallel local proxy auto-detector (zero external crates, ~120ms worst-case).
pub fn detect_local_proxies() -> Vec<ProxyCandidate> {
    let mut seen = HashSet::new();
    let mut jobs: Vec<(String, String, u16, String, String, String)> = Vec::new();

    for (scheme, host, port, url, src) in read_env_proxies() {
        let key = canonical_dedup_key(&scheme, &host, port);
        if seen.insert(key) {
            jobs.push((
                scheme,
                host,
                port,
                url,
                src,
                "Environment Proxy".to_string(),
            ));
        }
    }

    for &(port, scheme, label) in WELL_KNOWN_PROXIES {
        let host = "127.0.0.1".to_string();
        let url = format!("{scheme}://127.0.0.1:{port}");
        let key = canonical_dedup_key(scheme, &host, port);
        if seen.insert(key) {
            jobs.push((
                scheme.to_string(),
                host,
                port,
                url,
                "local-scan".to_string(),
                label.to_string(),
            ));
        }
    }

    let handles: Vec<_> = jobs
        .into_iter()
        .map(|(scheme, host, port, url, source, label)| {
            thread::Builder::new()
                .name("agy-proxy-probe".into())
                .stack_size(256 * 1024)
                .spawn(move || {
                    let latency_ms = probe_tcp(&host, port);
                    ProxyCandidate {
                        url,
                        scheme,
                        host,
                        port,
                        source,
                        label,
                        reachable: latency_ms.is_some(),
                        latency_ms,
                    }
                })
                .ok()
        })
        .collect();

    let mut found: Vec<ProxyCandidate> = handles
        .into_iter()
        .flatten()
        .filter_map(|h| h.join().ok())
        .filter(|c| c.reachable || c.source.starts_with("env:"))
        .collect();

    found.sort_by(|a, b| {
        b.reachable
            .cmp(&a.reachable)
            .then_with(|| {
                b.source
                    .starts_with("env:")
                    .cmp(&a.source.starts_with("env:"))
            })
            .then_with(|| {
                a.latency_ms
                    .unwrap_or(u64::MAX)
                    .cmp(&b.latency_ms.unwrap_or(u64::MAX))
            })
            .then_with(|| a.port.cmp(&b.port))
    });
    found
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::TcpListener;

    #[test]
    fn redacts_credentials_and_validates_schemes() {
        let (scheme, host, port, url) =
            redact_proxy_url("http://user:secret@127.0.0.1:7890/").unwrap();
        assert_eq!(scheme, "http");
        assert_eq!(host, "127.0.0.1");
        assert_eq!(port, 7890);
        assert_eq!(url, "http://127.0.0.1:7890");

        assert!(redact_proxy_url("ftp://127.0.0.1:21").is_none());
        assert!(redact_proxy_url("http://127.0.0.1:0").is_none());
    }

    #[test]
    fn probes_live_loopback_listener() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        assert!(probe_tcp("127.0.0.1", port).is_some());
    }

    #[test]
    fn deduplicates_localhost_and_ipv4_loopback() {
        assert_eq!(
            canonical_dedup_key("http", "localhost", 7890),
            canonical_dedup_key("http", "127.0.0.1", 7890)
        );
    }
}
