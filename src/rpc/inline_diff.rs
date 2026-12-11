use serde_json::{json, Value};
use std::ffi::OsStr;
use std::fs;
use std::io::Read;
use std::path::{Component, Path, PathBuf};
use std::process::{Command, Stdio};
use std::thread;
use std::time::{Duration, Instant};

const MAX_DIFF_BYTES: usize = 196_608;
const MAX_PATH_LEN: usize = 1024;
const GIT_TIMEOUT: Duration = Duration::from_secs(4);

const SENSITIVE_DIR_SEGMENTS: &[&str] = &[
    ".ssh",
    ".aws",
    ".azure",
    ".kube",
    ".gnupg",
    ".gpg",
    ".docker",
    ".gemini",
    ".antigravity",
    ".claude",
    ".codex",
    ".cursor",
    "keychains",
    "1password",
];

const SENSITIVE_FILE_NAMES: &[&str] = &[
    ".env",
    ".npmrc",
    ".pypirc",
    ".netrc",
    "id_rsa",
    "id_ed25519",
    "id_ecdsa",
    "credentials",
    "credentials.json",
    "secrets.json",
];

pub fn is_sensitive_path(path: &Path) -> bool {
    let mut last_segment: Option<String> = None;
    for comp in path.components() {
        if let Component::Normal(os) = comp {
            let raw = os.to_string_lossy();
            for seg in raw.split(['/', '\\']).filter(|s| !s.is_empty()) {
                let lower = seg.to_ascii_lowercase();
                if SENSITIVE_DIR_SEGMENTS.contains(&lower.as_str()) {
                    return true;
                }
                last_segment = Some(lower);
            }
        }
    }
    if let Some(lower) = last_segment.or_else(|| {
        path.file_name()
            .and_then(|n| n.to_str())
            .map(|n| n.to_ascii_lowercase())
    }) {
        if SENSITIVE_FILE_NAMES.contains(&lower.as_str())
            || lower.starts_with(".env.")
            || lower.ends_with(".pem")
            || lower.ends_with(".key")
            || lower.ends_with(".p12")
            || lower.ends_with(".pfx")
            || lower.ends_with(".kdbx")
        {
            return true;
        }
    }
    false
}

fn normalize_input_path(raw: &str) -> Option<PathBuf> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.len() > MAX_PATH_LEN || trimmed.chars().any(char::is_control) {
        return None;
    }
    let stripped = if let Some(rest) = trimmed.strip_prefix("file:///") {
        let decoded = percent_decode(rest);
        #[cfg(windows)]
        {
            decoded
        }
        #[cfg(not(windows))]
        {
            format!("/{decoded}")
        }
    } else if trimmed.starts_with("file://") {
        return None;
    } else {
        trimmed.to_string()
    };

    if stripped.starts_with(r"\\") || stripped.starts_with("//") {
        return None;
    }
    let p = PathBuf::from(&stripped);
    if !p.is_absolute() {
        return None;
    }
    Some(p)
}

fn percent_decode(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let (Some(hi), Some(lo)) = (hex_val(bytes[i + 1]), hex_val(bytes[i + 2])) {
                out.push((hi << 4) | lo);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn hex_val(b: u8) -> Option<u8> {
    match b {
        b'0'..=b'9' => Some(b - b'0'),
        b'a'..=b'f' => Some(b - b'a' + 10),
        b'A'..=b'F' => Some(b - b'A' + 10),
        _ => None,
    }
}

fn find_git_root(file_path: &Path) -> Option<PathBuf> {
    let mut cur = file_path.parent()?;
    for _ in 0..32 {
        let dot_git = cur.join(".git");
        // Fail-closed: only accept a real `.git` directory (reject gitfile pointers to UNC/external paths).
        if let Ok(meta) = fs::symlink_metadata(&dot_git) {
            if meta.is_dir() && !meta.file_type().is_symlink() {
                return Some(cur.to_path_buf());
            }
            return None;
        }
        cur = cur.parent()?;
    }
    None
}

enum GitRunResult {
    Output { stdout: Vec<u8>, truncated: bool },
    Timeout,
    Unavailable,
}

fn run_git_diff_bounded(repo_root: &Path, rev_args: &[&str], rel: &OsStr) -> GitRunResult {
    let mut cmd = Command::new("git");
    cmd.arg("-C")
        .arg(repo_root)
        .arg("--no-optional-locks")
        .arg("--literal-pathspecs")
        .arg("-c")
        .arg("core.quotepath=false")
        .arg("-c")
        .arg("core.fsmonitor=false")
        .arg("diff")
        .arg("--no-color")
        .arg("--no-ext-diff")
        .arg("-U3");
    for arg in rev_args {
        cmd.arg(arg);
    }
    cmd.arg("--")
        .arg(rel)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let Ok(mut child) = cmd.spawn() else {
        return GitRunResult::Unavailable;
    };
    let Some(mut stdout_pipe) = child.stdout.take() else {
        let _ = child.kill();
        let _ = child.wait();
        return GitRunResult::Unavailable;
    };

    let reader = thread::Builder::new()
        .name("agy-git-diff-read".into())
        .stack_size(128 * 1024)
        .spawn(move || {
            let mut buf = Vec::new();
            let cap = (MAX_DIFF_BYTES as u64).saturating_add(1);
            let _ = (&mut stdout_pipe).take(cap).read_to_end(&mut buf);
            drop(stdout_pipe);
            buf
        });

    let deadline = Instant::now() + GIT_TIMEOUT;
    let mut timed_out = false;
    loop {
        match child.try_wait() {
            Ok(Some(_)) => break,
            Ok(None) => {
                if Instant::now() >= deadline {
                    timed_out = true;
                    let _ = child.kill();
                    let _ = child.wait();
                    break;
                }
                thread::sleep(Duration::from_millis(15));
            }
            Err(_) => {
                let _ = child.kill();
                let _ = child.wait();
                break;
            }
        }
    }

    if timed_out {
        if let Ok(handle) = reader {
            let _ = handle.join();
        }
        return GitRunResult::Timeout;
    }

    let mut stdout = reader.ok().and_then(|h| h.join().ok()).unwrap_or_default();
    let truncated = stdout.len() > MAX_DIFF_BYTES;
    if truncated {
        stdout.truncate(MAX_DIFF_BYTES);
    }
    GitRunResult::Output { stdout, truncated }
}

pub fn read_safe_inline_diff(raw_path: &str) -> Value {
    let Some(candidate) = normalize_input_path(raw_path) else {
        return json!({ "ok": false, "error": "invalid_uri" });
    };
    let Ok(canon) = fs::canonicalize(&candidate) else {
        return json!({ "ok": false, "error": "not_found" });
    };
    if is_sensitive_path(&canon) {
        return json!({ "ok": false, "error": "blocked" });
    }
    let Ok(meta) = fs::metadata(&canon) else {
        return json!({ "ok": false, "error": "not_found" });
    };
    if !meta.is_file() {
        return json!({ "ok": false, "error": "not_a_file" });
    }
    let Some(repo_root) = find_git_root(&canon) else {
        return json!({ "ok": false, "error": "outside_git_repo" });
    };
    let Ok(rel) = canon.strip_prefix(&repo_root) else {
        return json!({ "ok": false, "error": "outside_git_repo" });
    };

    let (mut stdout, mut truncated) =
        match run_git_diff_bounded(&repo_root, &["HEAD"], rel.as_os_str()) {
            GitRunResult::Output { stdout, truncated } => (stdout, truncated),
            GitRunResult::Timeout => return json!({ "ok": false, "error": "timeout" }),
            GitRunResult::Unavailable => return json!({ "ok": false, "error": "git_unavailable" }),
        };

    if stdout.is_empty() {
        // Fallback to working tree diff (unstaged) when HEAD is unborn
        if let GitRunResult::Output {
            stdout: s2,
            truncated: t2,
        } = run_git_diff_bounded(&repo_root, &[], rel.as_os_str())
        {
            stdout = s2;
            truncated = t2;
        }
    }

    if stdout.contains(&0u8) {
        return json!({ "ok": false, "error": "binary" });
    }
    let diff_text = String::from_utf8_lossy(&stdout).into_owned();
    json!({
        "ok": true,
        "path": rel.to_string_lossy().replace('\\', "/"),
        "diff": diff_text,
        "truncated": truncated
    })
}

pub fn handle_request(req: &Value) -> Value {
    match req.get("action").and_then(Value::as_str) {
        Some("diff") => {
            let Some(path) = req.get("path").and_then(Value::as_str) else {
                return json!({ "ok": false, "error": "invalid_uri" });
            };
            read_safe_inline_diff(path)
        }
        _ => json!({ "ok": false, "error": "unknown_action" }),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn blocks_sensitive_paths_and_unc() {
        assert!(is_sensitive_path(Path::new("/home/user/.ssh/id_rsa")));
        assert!(is_sensitive_path(Path::new("/home/user/repo/.env.local")));
        assert!(is_sensitive_path(Path::new("C:\\Users\\me\\.ssh\\config")));
        assert!(is_sensitive_path(Path::new("C:\\repo\\.env.local")));
        assert!(is_sensitive_path(Path::new("C:\\repo\\server.pem")));
        assert!(!is_sensitive_path(Path::new("C:\\repo\\src\\main.rs")));

        let unc = read_safe_inline_diff(r"\\server\share\file.txt");
        assert_eq!(unc["ok"], json!(false));
        assert_eq!(unc["error"], json!("invalid_uri"));
    }
}
