use agy_theme::builder::{build_payload, list_themes, BuildOptions, DEFAULT_MAX_DIM};
use agy_theme::cdp::{probe_live_at, verify_live_at};
use agy_theme::channels::{read_compiled_channel, ChannelId};
use agy_theme::config::read_config;
use agy_theme::daemon::{run as run_daemon, DaemonOptions};
use agy_theme::installer::{
    install, print_status, start_daemon, stop_daemon, uninstall_with_options,
};
use agy_theme::paths::{configure_session, AppPaths};
use agy_theme::proxy_detect::detect_local_proxies;
use agy_theme::rpc::transcripts::{
    default_app_data_dir, export_conversation_markdown, search_transcripts, session_stats,
};
use agy_theme::sys::process_memory_stats;
use std::env;
use std::path::PathBuf;
use std::process::ExitCode;

fn print_help() {
    println!(
        r#"agy-theme v{} — Ultra-Fast, Low-RAM Rust Custom Theme Engine for Antigravity

USAGE:
  agy-theme <COMMAND> [OPTIONS]

COMMANDS:
  build       Compile themes/themes.json + engine/core.js -> dist/theme_payload.js
                [--themes <path>] [--engine <path>] [--out <path>] [--max-dim <px>]
  daemon      Run CDP theme daemon in foreground (Ctrl+C to stop)
                [--watch-themes]
  start       Launch silent background Rust daemon (zero console window)
                [--watch-themes]
  stop        Stop running background daemon
  status      Show daemon PID, live RAM usage, payload status, and CDP port
  install     Build payload, register daemon auto-start, and start daemon
                [--no-startup] [--watch-themes]
  uninstall   Remove auto-start, stop daemon, and restore Antigravity default UI
                [--no-startup] Keep existing auto-start registrations
  configure-session  Save the selected isolated CDP profile for future daemon starts
  configure-launcher --app <Antigravity.exe> [--test-user <local-user>] (Windows)
  launch      Open Antigravity and apply themes in a dedicated profile (Windows)
  verify      Live CDP inspection (themeActive, zero live blur, pills, browser hole)
  probe       Live read-only DOM selector contract & runtime health probe [--json]
  themes      List all configured presets in themes/themes.json
  channels    List all on-demand feature channels, status, and byte budgets
  search      Pure-Rust full-text search across Antigravity transcripts
                <query> [--scope all|text|code] [--max <n>] [--json]
  export      Pure-Rust export of a conversation transcript to Markdown
                <conversation-id|latest> [--tools] [--thinking] [--out <file>]
  stats       Pure-Rust telemetry & checklist summary for a conversation
                [conversation-id|latest] [--json]
  proxy-detect  Auto-detect running local HTTP/SOCKS5 proxies (Pure Rust)
                [--json]

GLOBAL OPTIONS:
  --root <dir>    Override repository root directory (default: auto-detected)
  -h, --help      Show this help message
  -V, --version   Show version"#,
        env!("CARGO_PKG_VERSION")
    );
}

fn take_value(args: &[String], idx: &mut usize, flag: &str) -> Result<String, String> {
    *idx += 1;
    args.get(*idx)
        .cloned()
        .ok_or_else(|| format!("Missing value for {flag}"))
}

fn run_cli() -> Result<ExitCode, String> {
    let raw_args: Vec<String> = env::args().skip(1).collect();
    if raw_args.is_empty() {
        print_help();
        return Ok(ExitCode::SUCCESS);
    }

    let mut explicit_root: Option<PathBuf> = None;
    let mut filtered: Vec<String> = Vec::with_capacity(raw_args.len());
    let mut i = 0;
    while i < raw_args.len() {
        match raw_args[i].as_str() {
            "--root" => {
                let val = take_value(&raw_args, &mut i, "--root")?;
                explicit_root = Some(PathBuf::from(val));
            }
            "-h" | "--help" => {
                print_help();
                return Ok(ExitCode::SUCCESS);
            }
            "-V" | "--version" => {
                println!("agy-theme {}", env!("CARGO_PKG_VERSION"));
                return Ok(ExitCode::SUCCESS);
            }
            other => filtered.push(other.to_string()),
        }
        i += 1;
    }

    let Some(cmd) = filtered.first().map(String::as_str) else {
        print_help();
        return Ok(ExitCode::SUCCESS);
    };
    let rest = &filtered[1..];
    let paths = AppPaths::discover(explicit_root.as_deref());

    match cmd {
        "build" => {
            let mut opts = BuildOptions {
                themes_path: paths.themes_json.clone(),
                engine_path: paths.engine_js.clone(),
                out_path: paths.payload_js.clone(),
                max_dim: DEFAULT_MAX_DIM,
            };
            let mut idx = 0;
            while idx < rest.len() {
                match rest[idx].as_str() {
                    "--themes" => {
                        opts.themes_path = PathBuf::from(take_value(rest, &mut idx, "--themes")?)
                    }
                    "--engine" => {
                        opts.engine_path = PathBuf::from(take_value(rest, &mut idx, "--engine")?)
                    }
                    "--out" => opts.out_path = PathBuf::from(take_value(rest, &mut idx, "--out")?),
                    "--max-dim" => {
                        let v = take_value(rest, &mut idx, "--max-dim")?;
                        opts.max_dim = v
                            .parse()
                            .map_err(|_| format!("Invalid --max-dim value: {v}"))?;
                    }
                    other => return Err(format!("Unknown build option: {other}")),
                }
                idx += 1;
            }
            let report = build_payload(&opts).map_err(|e| e.to_string())?;
            println!(
                "[build] Built {} ({:.1} KB in {} ms) with {} theme(s) + {} channel(s): {}",
                report.out_path.display(),
                report.size_bytes as f64 / 1024.0,
                report.elapsed_ms,
                report.theme_names.len(),
                report.channels.len(),
                report.theme_names.join(", ")
            );
            Ok(ExitCode::SUCCESS)
        }
        "daemon" => {
            let watch_themes = rest.iter().any(|a| a == "--watch-themes");
            run_daemon(DaemonOptions {
                paths,
                echo_stdout: true,
                watch_themes,
            })
            .map_err(|e| e.to_string())?;
            Ok(ExitCode::SUCCESS)
        }
        "start" => {
            let watch_themes = rest.iter().any(|a| a == "--watch-themes");
            let pid = start_daemon(&paths, watch_themes).map_err(|e| e.to_string())?;
            let mem = process_memory_stats(pid)
                .map(|m| format!(" (~{:.2} MB RAM)", m.working_set_kb as f64 / 1024.0))
                .unwrap_or_default();
            println!("[start] Rust daemon running silently (PID {pid}){mem}.");
            Ok(ExitCode::SUCCESS)
        }
        "stop" => {
            match stop_daemon(&paths).map_err(|e| e.to_string())? {
                Some(pid) => println!("[stop] Stopped daemon (PID {pid})."),
                None => println!("[stop] Daemon is not running."),
            }
            Ok(ExitCode::SUCCESS)
        }
        "status" => {
            print_status(&paths);
            Ok(ExitCode::SUCCESS)
        }
        "install" => {
            let no_startup = rest
                .iter()
                .any(|a| a == "--no-startup" || a == "-NoStartup");
            let watch_themes = rest.iter().any(|a| a == "--watch-themes");
            install(&paths, no_startup, watch_themes).map_err(|e| e.to_string())?;
            Ok(ExitCode::SUCCESS)
        }
        "uninstall" => {
            let no_startup = rest
                .iter()
                .any(|a| a == "--no-startup" || a == "-NoStartup");
            uninstall_with_options(&paths, no_startup).map_err(|e| e.to_string())?;
            Ok(ExitCode::SUCCESS)
        }
        #[cfg(windows)]
        "configure-launcher" => {
            let mut username = None;
            let mut executable = None;
            let mut idx = 0;
            while idx < rest.len() {
                match rest[idx].as_str() {
                    "--test-user" if username.is_none() => {
                        username = Some(take_value(rest, &mut idx, "--test-user")?)
                    }
                    "--app" if executable.is_none() => {
                        executable = Some(PathBuf::from(take_value(rest, &mut idx, "--app")?))
                    }
                    option => {
                        return Err(format!("Unexpected configure-launcher option: {option}"))
                    }
                }
                idx += 1;
            }
            let executable =
                executable.ok_or("Specify --app with an absolute path to Antigravity.exe")?;
            match username {
                Some(username) => {
                    agy_theme::launcher::configure_launcher(&paths, &username, &executable)
                }
                None => {
                    agy_theme::launcher::configure_current_account_launcher(&paths, &executable)
                }
            }
            .map_err(|error| error.to_string())?;
            println!("[configure-launcher] Saved the Antigravity executable and launch account.");
            Ok(ExitCode::SUCCESS)
        }
        #[cfg(windows)]
        "launch" => {
            if !rest.is_empty() {
                return Err("launch takes no options other than --root".into());
            }
            agy_theme::launcher::launch(&paths).map_err(|error| error.to_string())?;
            Ok(ExitCode::SUCCESS)
        }
        "configure-session" => {
            if !rest.is_empty() {
                return Err("configure-session takes no arguments other than --root".into());
            }
            configure_session(&paths).map_err(|e| e.to_string())?;
            println!("[configure-session] Saved the isolated CDP profile.");
            Ok(ExitCode::SUCCESS)
        }
        "verify" => {
            let outcome = verify_live_at(&paths).map_err(|e| e.to_string())?;
            println!(
                "{}",
                serde_json::to_string_pretty(&outcome.results).unwrap_or_default()
            );
            if outcome.themed_count == 0 {
                eprintln!(
                    "[verify] FAIL: #antigravity-custom-theme-active not active on any page."
                );
                return Ok(ExitCode::FAILURE);
            }
            if outcome.has_live_blur {
                eprintln!("[verify] FAIL: Detected backdrop-filter blur rule in injected style.");
                return Ok(ExitCode::FAILURE);
            }
            println!(
                "[verify] PASS: {}/{} page(s) themed on port {} with zero live blur.",
                outcome.themed_count, outcome.total_count, outcome.port
            );
            Ok(ExitCode::SUCCESS)
        }
        "probe" => {
            let as_json = rest.iter().any(|a| a == "--json");
            let outcome = probe_live_at(&paths).map_err(|e| e.to_string())?;
            if as_json {
                println!(
                    "{}",
                    serde_json::to_string_pretty(&outcome.results).unwrap_or_default()
                );
            } else {
                println!(
                    "[probe] Probed {} page(s) on port {} (brokenCritical={}):",
                    outcome.total_count, outcome.port, outcome.broken_critical
                );
                for (i, rep) in outcome.results.iter().enumerate() {
                    let overall = rep
                        .pointer("/selectors/overallStatus")
                        .and_then(|v| v.as_str())
                        .unwrap_or("UNKNOWN");
                    let primary = rep
                        .pointer("/selectors/counts/primary")
                        .and_then(|v| v.as_u64())
                        .unwrap_or(0);
                    let fallback = rep
                        .pointer("/selectors/counts/fallback")
                        .and_then(|v| v.as_u64())
                        .unwrap_or(0);
                    let missing = rep
                        .pointer("/selectors/counts/missing")
                        .and_then(|v| v.as_u64())
                        .unwrap_or(0);
                    let mos = rep
                        .pointer("/domBus/activeMutationObservers")
                        .and_then(|v| v.as_u64())
                        .unwrap_or(0);
                    let subs = rep
                        .pointer("/domBus/subscribers")
                        .and_then(|v| v.as_u64())
                        .unwrap_or(0);
                    println!(
                        "  Page {}: {} | status={} (primary={}, fallback={}, missing={}) | domBus(MOs={}, subs={})",
                        i + 1,
                        rep["title"].as_str().unwrap_or(""),
                        overall,
                        primary,
                        fallback,
                        missing,
                        mos,
                        subs
                    );
                }
            }
            Ok(if outcome.broken_critical == 0 {
                ExitCode::SUCCESS
            } else {
                ExitCode::FAILURE
            })
        }
        "themes" => {
            let list = list_themes(&paths.themes_json).map_err(|e| e.to_string())?;
            println!("Configured themes ({}):", list.len());
            for (idx, t) in list.iter().enumerate() {
                let mode = if t.is_light { "Light" } else { "Dark " };
                let kind = if t.has_wallpaper {
                    "Wallpaper"
                } else {
                    "Pure-CSS "
                };
                let def = if idx == 0 { " [default]" } else { "" };
                println!(
                    "  {}. {:<22} [{} | {}]{} — {}",
                    idx + 1,
                    t.name,
                    mode,
                    kind,
                    def,
                    t.concept
                );
            }
            Ok(ExitCode::SUCCESS)
        }
        "channels" => {
            let cfg = read_config(&paths.config_json);
            println!("On-Demand Channels ({}):", ChannelId::ALL.len());
            for (idx, id) in ChannelId::ALL.iter().enumerate() {
                let enabled = id.should_enable(&cfg);
                let state = if enabled { "ON " } else { "OFF" };
                let compiled = read_compiled_channel(&paths.dist_channels_dir, *id)
                    .ok()
                    .flatten()
                    .map(|(_, src)| format!("{:.1} KB", src.len() as f64 / 1024.0))
                    .unwrap_or_else(|| "unbuilt".to_string());
                println!(
                    "  {:>2}. {:<18} [{}] {:>9} / {:>5.0} KB — {}",
                    idx + 1,
                    id.as_str(),
                    state,
                    compiled,
                    id.budget_bytes() as f64 / 1024.0,
                    id.label()
                );
            }
            Ok(ExitCode::SUCCESS)
        }
        "search" => {
            let mut query_parts = Vec::new();
            let mut scope = "all".to_string();
            let mut max_results = 20usize;
            let mut as_json = false;
            let mut literal_rest = false;
            let mut idx = 0;
            while idx < rest.len() {
                if literal_rest {
                    query_parts.push(rest[idx].clone());
                    idx += 1;
                    continue;
                }
                match rest[idx].as_str() {
                    "--" => literal_rest = true,
                    "--scope" => {
                        let s = take_value(rest, &mut idx, "--scope")?;
                        if !matches!(s.as_str(), "all" | "text" | "code") {
                            return Err(format!(
                                "Invalid --scope value '{s}'. Expected: all, text, or code."
                            ));
                        }
                        scope = s;
                    }
                    "--max" => {
                        let v = take_value(rest, &mut idx, "--max")?;
                        max_results = v
                            .parse()
                            .map_err(|_| format!("Invalid --max value: {v}"))?;
                    }
                    "--json" => as_json = true,
                    other if other.starts_with('-') => {
                        return Err(format!("Unknown search option: {other}"));
                    }
                    other => query_parts.push(other.to_string()),
                }
                idx += 1;
            }
            let query = query_parts.join(" ");
            if query.trim().is_empty() {
                return Err(
                    "Usage: agy-theme search <query> [--scope all|text|code] [--max <n>] [--json]"
                        .into(),
                );
            }
            let app_dir = default_app_data_dir();
            let res = search_transcripts(&query, &scope, max_results, &app_dir);
            if as_json {
                println!("{}", serde_json::to_string_pretty(&res).unwrap_or_default());
            } else {
                let hits = res["results"].as_array().cloned().unwrap_or_default();
                let scanned = res["scannedConversations"].as_u64().unwrap_or(0);
                println!(
                    "[search] {} match(es) across {} conversation(s) for \"{}\" (scope={}):",
                    hits.len(),
                    scanned,
                    query,
                    scope
                );
                for (i, hit) in hits.iter().enumerate() {
                    println!(
                        "  {:>2}. [{}] {} (turn #{}) — {}",
                        i + 1,
                        hit["kind"].as_str().unwrap_or("text"),
                        hit["title"].as_str().unwrap_or(""),
                        hit["turnNumber"].as_u64().unwrap_or(1),
                        hit["conversationId"].as_str().unwrap_or("")
                    );
                    println!("      {}", hit["snippet"].as_str().unwrap_or(""));
                }
            }
            Ok(ExitCode::SUCCESS)
        }
        "export" => {
            let mut cid = "latest".to_string();
            let mut include_tools = false;
            let mut include_thinking = false;
            let mut out_path: Option<PathBuf> = None;
            let mut idx = 0;
            while idx < rest.len() {
                match rest[idx].as_str() {
                    "--tools" => include_tools = true,
                    "--thinking" => include_thinking = true,
                    "--out" => out_path = Some(PathBuf::from(take_value(rest, &mut idx, "--out")?)),
                    other if !other.starts_with('-') => cid = other.to_string(),
                    other => return Err(format!("Unknown export option: {other}")),
                }
                idx += 1;
            }
            let app_dir = default_app_data_dir();
            let res = export_conversation_markdown(
                &cid,
                include_tools,
                include_thinking,
                None,
                &app_dir,
            );
            if res["ok"].as_bool() != Some(true) {
                return Err(format!(
                    "Export failed: {}",
                    res["error"].as_str().unwrap_or("unknown")
                ));
            }
            let md = res["markdown"].as_str().unwrap_or("");
            if let Some(target) = out_path {
                agy_theme::config::atomic_write(&target, md.as_bytes())
                    .map_err(|e| e.to_string())?;
                println!(
                    "[export] Wrote {} ({} turns, ~{} tokens) to {}",
                    res["filename"].as_str().unwrap_or("conversation.md"),
                    res["turnCount"].as_u64().unwrap_or(0),
                    res["estTokens"].as_u64().unwrap_or(0),
                    target.display()
                );
            } else {
                print!("{md}");
            }
            Ok(ExitCode::SUCCESS)
        }
        "stats" => {
            let mut cid = "latest".to_string();
            let mut as_json = false;
            for arg in rest {
                if arg == "--json" {
                    as_json = true;
                } else if !arg.starts_with('-') {
                    cid = arg.clone();
                } else {
                    return Err(format!("Unknown stats option: {arg}"));
                }
            }
            let app_dir = default_app_data_dir();
            let res = session_stats(&cid, &app_dir);
            if res["ok"].as_bool() != Some(true) {
                return Err(format!(
                    "Stats failed: {}",
                    res["error"].as_str().unwrap_or("unknown")
                ));
            }
            if as_json {
                println!("{}", serde_json::to_string_pretty(&res).unwrap_or_default());
            } else {
                println!(
                    "[stats] {} ({})",
                    res["title"].as_str().unwrap_or(""),
                    res["conversationId"].as_str().unwrap_or("")
                );
                println!(
                    "  Turns: {} | Steps: {} | Thinking: {} | Errors: {} | Est. Tokens: ~{}",
                    res["turnCount"].as_u64().unwrap_or(0),
                    res["stepCount"].as_u64().unwrap_or(0),
                    res["thinkingCount"].as_u64().unwrap_or(0),
                    res["errorCount"].as_u64().unwrap_or(0),
                    res["estTotalTokens"].as_u64().unwrap_or(0)
                );
                let tools = &res["tools"];
                println!(
                    "  Tools: {} total (reads={}, writes={}, cmds={}, search={}, other={})",
                    tools["total"].as_u64().unwrap_or(0),
                    tools["reads"].as_u64().unwrap_or(0),
                    tools["writes"].as_u64().unwrap_or(0),
                    tools["commands"].as_u64().unwrap_or(0),
                    tools["search"].as_u64().unwrap_or(0),
                    tools["other"].as_u64().unwrap_or(0)
                );
                if let Some(tasks) = res["tasks"].as_array() {
                    if !tasks.is_empty() {
                        let done = tasks
                            .iter()
                            .filter(|t| t["status"].as_str() == Some("done"))
                            .count();
                        println!("  Checklist: {done}/{} done", tasks.len());
                    }
                }
            }
            Ok(ExitCode::SUCCESS)
        }
        "proxy-detect" => {
            let mut as_json = false;
            for arg in rest {
                if arg == "--json" {
                    as_json = true;
                } else {
                    return Err(format!("Unknown proxy-detect option: {arg}"));
                }
            }
            let found = detect_local_proxies();
            if as_json {
                println!(
                    "{}",
                    serde_json::to_string_pretty(&found).unwrap_or_default()
                );
            } else if found.is_empty() {
                println!("[proxy-detect] No running local proxies detected.");
            } else {
                println!("[proxy-detect] Detected {} local proxy candidate(s):", found.len());
                for c in found {
                    let state = if c.reachable {
                        format!("OPEN ({}ms)", c.latency_ms.unwrap_or(0))
                    } else {
                        "ENV (unreachable)".to_string()
                    };
                    println!("  - {:<28} [{:<17}] {} ({})", c.url, state, c.label, c.source);
                }
            }
            Ok(ExitCode::SUCCESS)
        }
        other => Err(format!(
            "Unknown command '{other}'. Run `agy-theme --help` for usage."
        )),
    }
}

fn main() -> ExitCode {
    match run_cli() {
        Ok(code) => code,
        Err(msg) => {
            eprintln!("[agy-theme] Error: {msg}");
            ExitCode::FAILURE
        }
    }
}
