use agy_theme::builder::{
    build_payload, list_themes, percent_encode_svg, BuildOptions, DEFAULT_MAX_DIM,
};
use agy_theme::cdp::{evaluate_once, fetch_targets, filter_session_pages, CdpTarget};
use agy_theme::config::{read_config, save_config_merge};
use agy_theme::ws::compute_accept_key;
use serde_json::{json, Map, Value};
use std::fs;
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::PathBuf;
use std::thread;
use std::time::Duration;

fn repo_root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
}

#[cfg(windows)]
#[test]
fn test_launcher_configures_current_account_without_test_user() {
    let root = std::env::temp_dir().join(format!("agy-launcher-current-{}", std::process::id()));
    fs::create_dir_all(root.join("resources/bin")).unwrap();
    let executable = root.join("Antigravity.exe");
    for path in [
        executable.clone(),
        root.join("resources/app.asar"),
        root.join("resources/bin/language_server.exe"),
    ] {
        fs::write(path, b"metadata fixture").unwrap();
    }
    let result = std::process::Command::new(env!("CARGO_BIN_EXE_agy-theme"))
        .arg("--root")
        .arg(&root)
        .args(["configure-launcher", "--app"])
        .arg(&executable)
        .output()
        .unwrap();
    let manifest = fs::read(root.join("agy-launcher.json"));
    fs::remove_dir_all(&root).unwrap();
    assert!(
        result.status.success(),
        "{}",
        String::from_utf8_lossy(&result.stderr)
    );
    let manifest: Value = serde_json::from_slice(&manifest.unwrap()).unwrap();
    assert!(manifest["owner_sid"].as_str().unwrap().starts_with("S-1-"));
    assert!(manifest["test_sid"].is_null());
    assert!(manifest["user"].is_null());
}

#[cfg(windows)]
#[test]
fn test_session_uninstall_preserves_startup_manifest() {
    let root = std::env::temp_dir().join(format!("agy-session-uninstall-{}", std::process::id()));
    fs::create_dir(&root).unwrap();
    let manifest = root.join("agy-installation.json");
    fs::write(&manifest, b"unreadable startup manifest").unwrap();
    let result = std::process::Command::new(env!("CARGO_BIN_EXE_agy-theme"))
        .arg("--root")
        .arg(&root)
        .args(["uninstall", "--no-startup"])
        .env_remove("AGY_PORT_FILE")
        .env_remove("AGY_CDP_EXECUTABLE")
        .env_remove("AGY_CDP_APP_ORIGIN")
        .output()
        .unwrap();
    let persisted = fs::read(&manifest);
    fs::remove_dir_all(&root).unwrap();

    assert!(
        result.status.success(),
        "{}",
        String::from_utf8_lossy(&result.stderr)
    );
    assert_eq!(persisted.unwrap(), b"unreadable startup manifest");
}

fn mock_ws_accept(stream: &mut TcpStream) {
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
            if k.trim().eq_ignore_ascii_case("sec-websocket-key") {
                Some(v.trim().to_string())
            } else {
                None
            }
        })
        .expect("Sec-WebSocket-Key header");
    let accept = compute_accept_key(&key);
    let resp = format!(
        "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: {accept}\r\n\r\n"
    );
    stream.write_all(resp.as_bytes()).unwrap();
}

fn mock_ws_read_client_text(stream: &mut TcpStream) -> String {
    let mut hdr = [0u8; 2];
    stream.read_exact(&mut hdr).unwrap();
    let masked = (hdr[1] & 0x80) != 0;
    assert!(masked, "client frames must be masked per RFC 6455");
    let len7 = (hdr[1] & 0x7F) as usize;
    let len = match len7 {
        0..=125 => len7,
        126 => {
            let mut b = [0u8; 2];
            stream.read_exact(&mut b).unwrap();
            u16::from_be_bytes(b) as usize
        }
        127 => {
            let mut b = [0u8; 8];
            stream.read_exact(&mut b).unwrap();
            u64::from_be_bytes(b) as usize
        }
        _ => unreachable!(),
    };
    let mut mask = [0u8; 4];
    stream.read_exact(&mut mask).unwrap();
    let mut payload = vec![0u8; len];
    stream.read_exact(&mut payload).unwrap();
    for (i, b) in payload.iter_mut().enumerate() {
        *b ^= mask[i & 3];
    }
    String::from_utf8(payload).unwrap()
}

fn mock_ws_send_server_text(stream: &mut TcpStream, text: &str) {
    let bytes = text.as_bytes();
    let mut hdr = Vec::with_capacity(10);
    hdr.push(0x81);
    if bytes.len() <= 125 {
        hdr.push(bytes.len() as u8);
    } else if bytes.len() <= 65_535 {
        hdr.push(126);
        hdr.extend_from_slice(&(bytes.len() as u16).to_be_bytes());
    } else {
        hdr.push(127);
        hdr.extend_from_slice(&(bytes.len() as u64).to_be_bytes());
    }
    stream.write_all(&hdr).unwrap();
    stream.write_all(bytes).unwrap();
}

#[test]
fn test_rfc6455_accept_key_vector() {
    // Official RFC 6455 Section 1.3 test vector
    assert_eq!(
        compute_accept_key("dGhlIHNhbXBsZSBub25jZQ=="),
        "s3pPLMBiTxaQ9kYGzzhZRbK+xOo="
    );
}

#[test]
fn test_svg_percent_encoding_matches_browser_data_uri() {
    let encoded = percent_encode_svg("<svg viewBox=\"0 0 10 10\"></svg>");
    assert!(encoded
        .starts_with("data:image/svg+xml,%3Csvg%20viewBox%3D%220%200%2010%2010%22%3E%3C/svg%3E"));
}

#[test]
fn test_build_payload_preserves_order_and_inlines_assets() {
    let root = repo_root();
    let out_path =
        std::env::temp_dir().join(format!("agy_theme_test_payload_{}.js", std::process::id()));
    let _ = fs::remove_file(&out_path);

    let report = build_payload(&BuildOptions {
        themes_path: root.join("themes").join("themes.json"),
        engine_path: root.join("engine").join("core.js"),
        out_path: out_path.clone(),
        max_dim: DEFAULT_MAX_DIM,
    })
    .expect("build_payload should succeed");

    assert_eq!(
        report.theme_names.first().map(String::as_str),
        Some("Itachi Blood Moon")
    );
    assert!(report.theme_names.len() >= 18);

    for preset in [
        "Your Name Kataware Twilight",
        "Your Name Comet Tiamat",
        "Your Name Starfall Musubi",
        "Your Name Split Horizon",
        "Your Name Suga Shrine",
        "Your Name Itomori Night",
    ] {
        assert!(
            report.theme_names.iter().any(|n| n == preset),
            "missing Your Name preset: {preset}"
        );
    }

    let compiled = fs::read_to_string(&out_path).expect("compiled payload readable");
    assert!(!compiled.contains("/*__THEMES_PLACEHOLDER__*/{}"));
    assert!(compiled.contains("data:image/webp;base64,"));
    assert!(compiled.contains("data:image/svg+xml,"));
    assert!(compiled.contains("Kyoto Matcha Light"));
    for style_key in [
        "yn_kataware",
        "yn_tiamat",
        "yn_musubi",
        "yn_horizon",
        "yn_shrine",
        "yn_itomori",
    ] {
        assert!(
            compiled.contains(style_key),
            "missing Your Name composer style: {style_key}"
        );
    }

    let _ = fs::remove_file(&out_path);
}

#[test]
fn test_list_themes_reports_all_presets() {
    let themes = list_themes(&repo_root().join("themes").join("themes.json"))
        .expect("list_themes should succeed");
    assert_eq!(themes[0].name, "Itachi Blood Moon");
    assert!(themes[0].has_wallpaper);
    assert!(themes
        .iter()
        .any(|t| t.name == "Kyoto Matcha Light" && t.is_light));
    assert!(themes.iter().any(|t| {
        t.name == "Your Name Suga Shrine" && t.is_light && t.has_wallpaper && t.has_sticker
    }));
    assert_eq!(
        themes
            .iter()
            .filter(|t| t.name.starts_with("Your Name ") && t.has_wallpaper && t.has_sticker)
            .count(),
        6
    );
}

#[test]
fn test_config_atomic_merge_roundtrip() {
    let cfg_path =
        std::env::temp_dir().join(format!("agy_theme_test_cfg_{}.json", std::process::id()));
    let _ = fs::remove_file(&cfg_path);

    let mut first = Map::new();
    first.insert("themeName".into(), json!("Itachi Blood Moon"));
    first.insert("dimming".into(), json!(55));
    save_config_merge(&cfg_path, &first).expect("save first");

    let mut second = Map::new();
    second.insert("glassBlur".into(), json!(6));
    let merged = save_config_merge(&cfg_path, &second).expect("save merge");
    assert_eq!(merged.get("themeName"), Some(&json!("Itachi Blood Moon")));
    assert_eq!(merged.get("dimming"), Some(&json!(55)));
    assert_eq!(merged.get("glassBlur"), Some(&json!(6)));

    let loaded = read_config(&cfg_path);
    assert_eq!(loaded, merged);
    let _ = fs::remove_file(&cfg_path);
}

#[test]
fn test_filter_antigravity_pages() {
    let targets = vec![
        CdpTarget {
            id: "1".into(),
            target_type: "page".into(),
            title: "Antigravity".into(),
            url: "http://127.0.0.1:12345/workbench".into(),
            web_socket_debugger_url: "ws://127.0.0.1:9222/devtools/page/1".into(),
        },
        CdpTarget {
            id: "2".into(),
            target_type: "page".into(),
            title: "DevTools".into(),
            url: "devtools://devtools/bundled/inspector.html".into(),
            web_socket_debugger_url: "ws://127.0.0.1:9222/devtools/page/2".into(),
        },
        CdpTarget {
            id: "3".into(),
            target_type: "service_worker".into(),
            title: "SW".into(),
            url: "http://127.0.0.1:12345/sw.js".into(),
            web_socket_debugger_url: "ws://127.0.0.1:9222/devtools/sw/3".into(),
        },
        CdpTarget {
            id: "4".into(),
            target_type: "page".into(),
            title: "User Local Dev Server".into(),
            url: "http://127.0.0.1:3000/".into(),
            web_socket_debugger_url: "ws://127.0.0.1:9222/devtools/page/4".into(),
        },
        CdpTarget {
            id: "5".into(),
            target_type: "page".into(),
            title: "Antigravity Manager".into(),
            url: "https://127.0.0.1:61534/c/abc".into(),
            web_socket_debugger_url: "ws://127.0.0.1:9222/devtools/page/5".into(),
        },
    ];
    let filtered = filter_session_pages(targets, 9222, |url| {
        matches!(
            url,
            "http://127.0.0.1:12345/workbench" | "https://127.0.0.1:61534/c/abc"
        )
    });
    assert_eq!(filtered.len(), 2);
    assert_eq!(filtered[0].id, "1");
    assert_eq!(filtered[1].id, "5");
}

#[test]
fn test_mock_cdp_http_and_websocket_evaluate() {
    let http_listener = TcpListener::bind("127.0.0.1:0").expect("bind mock http");
    let http_port = http_listener.local_addr().unwrap().port();

    let ws_listener = TcpListener::bind("127.0.0.1:0").expect("bind mock ws");
    let ws_port = ws_listener.local_addr().unwrap().port();
    let ws_url = format!("ws://127.0.0.1:{ws_port}/devtools/page/MOCK1");
    let ws_url_for_http = ws_url.clone();

    let http_handle = thread::spawn(move || {
        if let Ok((mut stream, _)) = http_listener.accept() {
            let mut buf = [0u8; 1024];
            let _ = stream.read(&mut buf);
            let body = json!([{
                "id": "MOCK1",
                "type": "page",
                "title": "Antigravity Mock",
                "url": "http://127.0.0.1:9999/launchpad",
                "webSocketDebuggerUrl": ws_url_for_http
            }])
            .to_string();
            let resp = format!(
                "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: keep-alive\r\n\r\n{}",
                body.len(),
                body
            );
            let _ = stream.write_all(resp.as_bytes());
            // Keep socket open (simulates Chromium DevTools HTTP keep-alive behavior!)
            thread::sleep(Duration::from_millis(500));
        }
    });

    let ws_handle = thread::spawn(move || {
        if let Ok((mut stream, _)) = ws_listener.accept() {
            mock_ws_accept(&mut stream);
            let txt = mock_ws_read_client_text(&mut stream);
            let req: Value = serde_json::from_str(&txt).unwrap();
            let id = req["id"].as_u64().unwrap();
            let reply = json!({
                "id": id,
                "result": {
                    "result": {
                        "type": "object",
                        "value": { "themeActive": true, "hasLiveBlurRule": false }
                    }
                }
            });
            mock_ws_send_server_text(&mut stream, &reply.to_string());
        }
    });

    let targets = fetch_targets(http_port, Duration::from_secs(2)).expect("fetch_targets");
    let pages = filter_session_pages(targets, ws_port, |url| {
        url == "http://127.0.0.1:9999/launchpad"
    });
    assert_eq!(pages.len(), 1);
    assert_eq!(pages[0].web_socket_debugger_url, ws_url);

    let val =
        evaluate_once(&ws_url, "1+1", true, true, Duration::from_secs(2)).expect("evaluate_once");
    assert_eq!(val["themeActive"], json!(true));
    assert_eq!(val["hasLiveBlurRule"], json!(false));

    let _ = http_handle.join();
    let _ = ws_handle.join();
}

#[test]
fn test_raster_downscale_and_alpha_avatar_encoding() {
    use base64::engine::general_purpose::STANDARD as BASE64;
    use base64::Engine;
    use image::{ImageBuffer, ImageFormat, Rgb, Rgba};

    let tmp = std::env::temp_dir().join(format!("agy_img_test_{}", std::process::id()));
    let assets_dir = tmp.join("themes").join("assets");
    let _ = fs::remove_dir_all(&tmp);
    fs::create_dir_all(&assets_dir).unwrap();

    // 1. Oversized opaque wallpaper (1200x800, built with max_dim = 600 -> resized to 600x400 JPEG)
    let wp_img = ImageBuffer::from_fn(1200, 800, |x, y| {
        Rgb([(x % 255) as u8, (y % 255) as u8, ((x + y) % 255) as u8])
    });
    wp_img
        .save_with_format(assets_dir.join("big_wp.png"), ImageFormat::Png)
        .unwrap();

    // 2. Oversized transparent avatar (400x400 RGBA -> resized to 256x256 lossless WebP/PNG)
    let av_img = ImageBuffer::from_fn(400, 400, |x, y| {
        Rgba([
            (x % 255) as u8,
            (y % 255) as u8,
            180,
            if x < 200 { 255 } else { 128 },
        ])
    });
    av_img
        .save_with_format(assets_dir.join("avatar.png"), ImageFormat::Png)
        .unwrap();

    let themes_json = tmp.join("themes").join("themes.json");
    fs::write(
        &themes_json,
        json!({
            "Test Theme": {
                "concept": "Synthetic",
                "wallpaper": "assets/big_wp.png",
                "userAvatar": "assets/avatar.png"
            }
        })
        .to_string(),
    )
    .unwrap();

    let engine_js = tmp.join("core.js");
    fs::write(&engine_js, "const THEMES = /*__THEMES_PLACEHOLDER__*/{};").unwrap();
    let out_js = tmp.join("dist").join("theme_payload.js");

    build_payload(&BuildOptions {
        themes_path: themes_json,
        engine_path: engine_js,
        out_path: out_js.clone(),
        max_dim: 600,
    })
    .expect("build with synthetic rasters");

    let compiled = fs::read_to_string(&out_js).unwrap();
    let json_part = compiled
        .strip_prefix("const THEMES = ")
        .unwrap()
        .strip_suffix(';')
        .unwrap();
    let v: Value = serde_json::from_str(json_part).unwrap();

    // Verify resized wallpaper dimensions == 600x400
    let wp_uri = v["Test Theme"]["wallpaper"].as_str().unwrap();
    assert!(wp_uri.starts_with("data:image/jpeg;base64,"));
    let wp_bytes = BASE64.decode(wp_uri.split_once(',').unwrap().1).unwrap();
    let wp_dec = image::load_from_memory(&wp_bytes).unwrap();
    assert_eq!((wp_dec.width(), wp_dec.height()), (600, 400));

    // Verify resized avatar dimensions == 256x256 and retains alpha
    let av_uri = v["Test Theme"]["userAvatar"].as_str().unwrap();
    assert!(
        av_uri.starts_with("data:image/webp;base64,")
            || av_uri.starts_with("data:image/png;base64,")
    );
    let av_bytes = BASE64.decode(av_uri.split_once(',').unwrap().1).unwrap();
    let av_dec = image::load_from_memory(&av_bytes).unwrap();
    assert_eq!((av_dec.width(), av_dec.height()), (256, 256));
    assert!(av_dec.color().has_alpha());

    let _ = fs::remove_dir_all(&tmp);
}

#[test]
fn test_cdp_discovery_accepts_chunk_extensions_and_trailers() {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let port = listener.local_addr().unwrap().port();
    let worker = thread::spawn(move || {
        let (mut stream, _) = listener.accept().unwrap();
        let _ = stream.read(&mut [0; 1024]).unwrap();
        stream.write_all(
            b"HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n2;sample=on\r\n[]\r\n0\r\nX-Example: yes\r\n\r\n"
        ).unwrap();
        thread::sleep(Duration::from_millis(800));
    });
    assert!(fetch_targets(port, Duration::from_millis(500))
        .unwrap()
        .is_empty());
    worker.join().unwrap();
}

#[test]
fn test_cdp_discovery_enforces_response_size() {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let port = listener.local_addr().unwrap().port();
    let worker = thread::spawn(move || {
        let (mut stream, _) = listener.accept().unwrap();
        let _ = stream.read(&mut [0; 1024]).unwrap();
        let body = format!("[{}]", " ".repeat(1024 * 1024));
        let header = format!("HTTP/1.1 200 OK\r\nContent-Length: {}\r\n\r\n", body.len());
        stream.write_all(header.as_bytes()).unwrap();
        let _ = stream.write_all(body.as_bytes());
    });
    assert!(fetch_targets(port, Duration::from_secs(2)).is_err());
    worker.join().unwrap();
}

#[test]
fn test_cdp_checked_discovery_checks_peer_before_request() {
    use agy_theme::cdp::fetch_targets_checked;

    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let port = listener.local_addr().unwrap().port();
    let worker = thread::spawn(move || {
        let (mut stream, _) = listener.accept().unwrap();
        stream
            .set_read_timeout(Some(Duration::from_secs(2)))
            .unwrap();
        assert_eq!(stream.read(&mut [0; 1]).unwrap(), 0);
    });
    let rejection = fetch_targets_checked(port, Duration::from_secs(1), |_| {
        Err("fixture peer is unauthorized".into())
    })
    .unwrap_err();
    assert_eq!(rejection.to_string(), "fixture peer is unauthorized");
    worker.join().unwrap();
}

#[test]
fn test_websocket_reassembles_fragmented_message() {
    use agy_theme::ws::{WsClient, WsEvent};

    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let port = listener.local_addr().unwrap().port();
    let worker = thread::spawn(move || {
        let (mut stream, _) = listener.accept().unwrap();
        mock_ws_accept(&mut stream);
        stream
            .write_all(&[0x01, 0x02, b'o', b'k', 0x80, 0x01, b'!'])
            .unwrap();
    });
    let mut client = WsClient::connect(
        &format!("ws://127.0.0.1:{port}/devtools/page/MOCK"),
        Duration::from_secs(1),
    )
    .unwrap();
    match client.read_event().unwrap() {
        WsEvent::Text(message) => assert_eq!(message, "ok!"),
        other => panic!("expected text, got {other:?}"),
    }
    worker.join().unwrap();
}

#[test]
fn test_all_on_demand_channels_compile_within_budget_and_have_no_has_selectors() {
    use agy_theme::channels::{build_channels, read_compiled_channel, ChannelId};
    use std::path::Path;

    let repo_root = Path::new(env!("CARGO_MANIFEST_DIR"));
    let src_channels = repo_root.join("engine").join("channels");
    let out_channels = std::env::temp_dir().join(format!("agy_all_ch_{}", std::process::id()));
    let _ = fs::remove_dir_all(&out_channels);

    let built = build_channels(&src_channels, &out_channels).expect("build_channels");
    assert_eq!(
        built.len(),
        ChannelId::ALL.len(),
        "expected every declared channel to have source files and build cleanly"
    );

    for entry in &built {
        assert!(
            entry.bytes <= entry.budget_bytes,
            "channel {} exceeded budget: {} > {}",
            entry.id.as_str(),
            entry.bytes,
            entry.budget_bytes
        );
        let (_hash, code) = read_compiled_channel(&out_channels, entry.id)
            .unwrap()
            .expect("compiled channel file");
        assert!(
            !code.contains(":has("),
            "channel {} must not contain :has() selectors",
            entry.id.as_str()
        );
        assert!(
            !code.contains("backdrop-filter"),
            "channel {} must preserve Zero Live Blur discipline",
            entry.id.as_str()
        );
    }

    // Specifically assert Pixel Companions channel contains core features
    let (_h, mascot_code) = read_compiled_channel(&out_channels, ChannelId::Mascot)
        .unwrap()
        .unwrap();
    for needle in [
        "__AGY_MASCOT_HOP__",
        "__AGY_MASCOT__",
        "clawd",
        "dragon",
        "whale",
        "cowboy",
        "shades",
        "wizard",
        "evalChromaRgb",
        "HABITAT_SPRITES",
    ] {
        assert!(
            mascot_code.contains(needle),
            "mascot channel missing expected feature token: {needle}"
        );
    }

    let _ = fs::remove_dir_all(&out_channels);
}

#[test]
fn test_powertools_rpc_dispatch_and_config_validation() {
    use agy_theme::config::parse_config_patch;
    use agy_theme::paths::AppPaths;
    use agy_theme::rpc::{dispatch_rpc, CUSTOM_CSS_BINDING, PASTE_BINDING};

    // Valid Powertools config patch succeeds
    let valid_patch = parse_config_patch(
        &json!({
            "customCssEnabled": true,
            "fontWeight": 500,
            "compactChat": true,
            "userBubbleTint": true,
            "userBubblePreset": "ocean",
            "userBubbleColor": "#2F75C3",
            "userBubbleStrength": 35,
            "composerWorkingBeam": true,
            "composerWorkingBeamPalette": "aurora",
            "composerWorkingBeamSpeed": 125,
            "composerQuotaHalo": true,
            "composerQuotaHaloWindow": "5h",
            "composerQuotaHaloTone": "semantic",
            "sidebarRunningBeam": true,
            "sidebarRunningBeamStyle": "pulse-inner",
            "taskbarBadge": true,
            "keepTurnOutline": true,
            "pinOverview": true,
            "sidebarProjectLimit": -1,
            "sshCommandPaste": true,
            "pasteCollapse": true,
            "pasteCollapseThreshold": 4000,
            "largeFileDrop": true,
            "transcriptSearch": true,
            "markdownExport": true
        })
        .to_string(),
    )
    .expect("valid powertools patch should pass");
    assert_eq!(valid_patch["fontWeight"], json!(500));
    assert_eq!(valid_patch["sidebarProjectLimit"], json!(-1));

    // Invalid hex color / out-of-range speed / invalid weight are rejected
    assert!(parse_config_patch(r#"{"userBubbleColor":"red"}"#).is_err());
    assert!(parse_config_patch(r#"{"composerWorkingBeamSpeed":999}"#).is_err());
    assert!(parse_config_patch(r#"{"fontWeight":450}"#).is_err());
    assert!(parse_config_patch(r#"{"sidebarProjectLimit":99}"#).is_err());

    // RPC dispatch round-trips custom CSS and paste store
    let dir = std::env::temp_dir().join(format!("agy-pt-rpc-{}", std::process::id()));
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();
    let paths = AppPaths::discover(Some(&dir));

    let (rid1, res1) = dispatch_rpc(
        CUSTOM_CSS_BINDING,
        r#"{"reqId":"c1","action":"save","css":".x{color:red}"}"#,
        &paths,
        &mut |_| json!({"ok":false}),
    )
    .unwrap();
    assert_eq!(rid1, "c1");
    assert_eq!(res1["ok"], json!(true));

    let (rid2, res2) = dispatch_rpc(
        PASTE_BINDING,
        r#"{"reqId":"p1","action":"save","text":"large pure rust paste"}"#,
        &paths,
        &mut |_| json!({"ok":false}),
    )
    .unwrap();
    assert_eq!(rid2, "p1");
    assert_eq!(res2["ok"], json!(true));
    assert!(PathBuf::from(res2["path"].as_str().unwrap()).is_file());

    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn test_cli_proxy_detect_and_channels_commands() {
    let out = std::process::Command::new(env!("CARGO_BIN_EXE_agy-theme"))
        .args(["proxy-detect", "--json"])
        .output()
        .expect("run proxy-detect");
    assert!(out.status.success());
    let parsed: Value = serde_json::from_slice(&out.stdout).expect("valid JSON array");
    assert!(parsed.is_array());

    let ch = std::process::Command::new(env!("CARGO_BIN_EXE_agy-theme"))
        .arg("channels")
        .output()
        .expect("run channels");
    assert!(ch.status.success());
    let text = String::from_utf8_lossy(&ch.stdout);
    assert!(text.contains("borderBeam"));
    assert!(text.contains("workspaceErgo"));
    assert!(text.contains("inputHelpers"));
    assert!(text.contains("transcriptTools"));
}
