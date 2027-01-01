use crate::rpc::inline_diff::is_sensitive_path;
use crate::ws::fill_random;
use crate::Result;
use std::fs::{self, File};
use std::io::{BufRead, BufReader, Read, Seek, SeekFrom, Write};
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

pub(crate) const MAX_VIDEO_BYTES: u64 = 512 * 1024 * 1024;
const MAX_IMAGE_BYTES: u64 = 64 * 1024 * 1024;
const MAX_REQ_HEADER_BYTES: usize = 8192;
const MAX_REQ_LINE_BYTES: usize = 2048;
const MAX_CONCURRENT_CONNS: usize = 16;
const STREAM_CHUNK: usize = 64 * 1024;

#[derive(Clone)]
struct RegisteredMedia {
    path: PathBuf,
    mime: &'static str,
    max_bytes: u64,
}

struct ConnGuard {
    counter: Arc<AtomicUsize>,
}

impl Drop for ConnGuard {
    fn drop(&mut self) {
        self.counter.fetch_sub(1, Ordering::AcqRel);
    }
}

pub struct MediaServer {
    addr: SocketAddr,
    token: String,
    active_media: Arc<Mutex<Option<RegisteredMedia>>>,
    stop: Arc<AtomicBool>,
}

impl MediaServer {
    pub fn start() -> Result<Self> {
        let listener = TcpListener::bind(("127.0.0.1", 0))?;
        let addr = listener.local_addr()?;
        listener.set_nonblocking(true)?;
        let token = generate_session_token()?;
        let active_media: Arc<Mutex<Option<RegisteredMedia>>> = Arc::new(Mutex::new(None));
        let stop = Arc::new(AtomicBool::new(false));
        let active_conns = Arc::new(AtomicUsize::new(0));

        let t_token = token.clone();
        let t_media = Arc::clone(&active_media);
        let t_stop = Arc::clone(&stop);
        let t_conns = Arc::clone(&active_conns);
        let t_port = addr.port();

        thread::Builder::new()
            .name("agy-media-http".into())
            .stack_size(256 * 1024)
            .spawn(move || {
                while !t_stop.load(Ordering::Relaxed) {
                    match listener.accept() {
                        Ok((mut stream, _peer)) => {
                            let prev = t_conns.fetch_add(1, Ordering::AcqRel);
                            if prev >= MAX_CONCURRENT_CONNS {
                                t_conns.fetch_sub(1, Ordering::AcqRel);
                                let _ = write_error(&mut stream, 503, "Service Unavailable");
                                continue;
                            }
                            let guard = ConnGuard {
                                counter: Arc::clone(&t_conns),
                            };
                            let tok = t_token.clone();
                            let media = Arc::clone(&t_media);
                            if thread::Builder::new()
                                .name("agy-media-conn".into())
                                .stack_size(128 * 1024)
                                .spawn(move || {
                                    let _guard = guard;
                                    let _ = handle_connection(stream, t_port, &tok, &media);
                                })
                                .is_err()
                            {
                                // `guard` dropped here on spawn error, decrementing counter.
                            }
                        }
                        Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                            thread::sleep(Duration::from_millis(40));
                        }
                        Err(_) => {
                            thread::sleep(Duration::from_millis(100));
                        }
                    }
                }
            })?;

        Ok(Self {
            addr,
            token,
            active_media,
            stop,
        })
    }

    pub fn set_media_file(&self, raw_path: &str) -> Result<String> {
        let trimmed = raw_path.trim();
        if trimmed.is_empty() {
            *self.active_media.lock().unwrap() = None;
            return Ok(String::new());
        }
        if trimmed.starts_with(r"\\") || trimmed.starts_with("//") {
            return Err("UNC paths are not permitted".into());
        }
        let canon = fs::canonicalize(Path::new(trimmed))?;
        if is_sensitive_path(&canon) {
            return Err("Blocked sensitive path".into());
        }
        let meta = fs::metadata(&canon)?;
        if !meta.is_file() {
            return Err("Path is not a regular file".into());
        }
        let (mime, max_bytes) = classify_media_file(&canon)?;
        if meta.len() == 0 || meta.len() > max_bytes {
            return Err("Media file exceeds size limit".into());
        }
        verify_magic_bytes(&canon, mime)?;
        *self.active_media.lock().unwrap() = Some(RegisteredMedia {
            path: canon,
            mime,
            max_bytes,
        });
        let stamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis();
        Ok(format!(
            "http://127.0.0.1:{}/media/{}?v={stamp}",
            self.addr.port(),
            self.token
        ))
    }

    pub fn stop(&self) {
        self.stop.store(true, Ordering::SeqCst);
    }
}

impl Drop for MediaServer {
    fn drop(&mut self) {
        self.stop();
    }
}

fn generate_session_token() -> Result<String> {
    let mut raw = [0u8; 32];
    fill_random(&mut raw)?;
    let mut out = String::with_capacity(64);
    for b in raw {
        use std::fmt::Write as _;
        let _ = write!(out, "{b:02x}");
    }
    Ok(out)
}

fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let mut diff = 0u8;
    for (&x, &y) in a.iter().zip(b.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

fn read_bounded_line<R: BufRead>(
    reader: &mut R,
    max_bytes: usize,
) -> std::io::Result<Option<String>> {
    let mut buf = Vec::new();
    let n = reader
        .take((max_bytes as u64).saturating_add(1))
        .read_until(b'\n', &mut buf)?;
    if n == 0 {
        return Ok(None);
    }
    if buf.len() > max_bytes {
        return Err(std::io::Error::new(
            std::io::ErrorKind::InvalidData,
            "header line exceeded limit",
        ));
    }
    Ok(Some(String::from_utf8_lossy(&buf).into_owned()))
}

fn classify_media_file(path: &Path) -> Result<(&'static str, u64)> {
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase())
        .ok_or("Unsupported media extension")?;
    match ext.as_str() {
        "mp4" => Ok(("video/mp4", MAX_VIDEO_BYTES)),
        "webm" => Ok(("video/webm", MAX_VIDEO_BYTES)),
        "webp" => Ok(("image/webp", MAX_IMAGE_BYTES)),
        "png" => Ok(("image/png", MAX_IMAGE_BYTES)),
        "jpg" | "jpeg" => Ok(("image/jpeg", MAX_IMAGE_BYTES)),
        "gif" => Ok(("image/gif", MAX_IMAGE_BYTES)),
        _ => Err("Unsupported media extension".into()),
    }
}

pub(crate) fn verify_magic_bytes(path: &Path, mime: &str) -> Result<()> {
    let mut buf = [0u8; 16];
    let mut f = File::open(path)?;
    let n = f.read(&mut buf)?;
    if n < 8 {
        return Err("Media header too short".into());
    }
    let ok = match mime {
        "video/mp4" => n >= 8 && &buf[4..8] == b"ftyp",
        "video/webm" => buf.starts_with(&[0x1A, 0x45, 0xDF, 0xA3]),
        "image/png" => buf.starts_with(&[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A]),
        "image/jpeg" => buf.starts_with(&[0xFF, 0xD8, 0xFF]),
        "image/gif" => buf.starts_with(b"GIF87a") || buf.starts_with(b"GIF89a"),
        "image/webp" => n >= 12 && &buf[0..4] == b"RIFF" && &buf[8..12] == b"WEBP",
        _ => false,
    };
    if !ok {
        return Err("Media magic bytes do not match extension".into());
    }
    Ok(())
}

fn parse_range(header: &str, total: u64) -> Option<(u64, u64)> {
    let spec = header.trim().strip_prefix("bytes=")?;
    let first = spec.split(',').next()?.trim();
    let (start_s, end_s) = first.split_once('-')?;
    if start_s.is_empty() {
        let suffix: u64 = end_s.parse().ok()?;
        if suffix == 0 || total == 0 {
            return None;
        }
        let start = total.saturating_sub(suffix);
        return Some((start, total - 1));
    }
    let start: u64 = start_s.parse().ok()?;
    if start >= total {
        return None;
    }
    let end = if end_s.is_empty() {
        total - 1
    } else {
        end_s.parse::<u64>().ok()?.min(total - 1)
    };
    if end < start {
        return None;
    }
    Some((start, end))
}

fn handle_connection(
    mut stream: TcpStream,
    expected_port: u16,
    expected_token: &str,
    active_media: &Arc<Mutex<Option<RegisteredMedia>>>,
) -> Result<()> {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
    let _ = stream.set_write_timeout(Some(Duration::from_secs(15)));

    let mut reader = BufReader::new(stream.try_clone()?);
    let req_line = match read_bounded_line(&mut reader, MAX_REQ_LINE_BYTES) {
        Ok(Some(line)) => line,
        Ok(None) => return Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::InvalidData => {
            write_error(&mut stream, 414, "URI Too Long")?;
            return Ok(());
        }
        Err(e) => return Err(e.into()),
    };
    let mut parts = req_line.split_ascii_whitespace();
    let method = parts.next().unwrap_or("");
    let raw_target = parts.next().unwrap_or("");
    let path_only = raw_target.split('?').next().unwrap_or("");

    let mut remaining_hdr = MAX_REQ_HEADER_BYTES.saturating_sub(req_line.len());
    let mut host_ok = false;
    let mut range_hdr: Option<String> = None;
    let mut forbidden_fetch = false;
    loop {
        let line = match read_bounded_line(&mut reader, remaining_hdr) {
            Ok(Some(l)) => l,
            Ok(None) => break,
            Err(e) if e.kind() == std::io::ErrorKind::InvalidData => {
                write_error(&mut stream, 431, "Headers Too Large")?;
                return Ok(());
            }
            Err(e) => return Err(e.into()),
        };
        if line == "\r\n" || line == "\n" {
            break;
        }
        remaining_hdr = remaining_hdr.saturating_sub(line.len());
        if let Some((name, val)) = line.split_once(':') {
            let val = val.trim();
            if name.eq_ignore_ascii_case("host") {
                host_ok = val == format!("127.0.0.1:{expected_port}")
                    || val == format!("localhost:{expected_port}");
            } else if name.eq_ignore_ascii_case("range") {
                range_hdr = Some(val.to_string());
            } else if name.eq_ignore_ascii_case("sec-fetch-mode")
                && val.eq_ignore_ascii_case("navigate")
            {
                forbidden_fetch = true;
            }
        }
    }

    if !host_ok || forbidden_fetch {
        write_error(&mut stream, 403, "Forbidden")?;
        return Ok(());
    }
    if method != "GET" && method != "HEAD" {
        write_error(&mut stream, 405, "Method Not Allowed")?;
        return Ok(());
    }
    let expected_path = format!("/media/{expected_token}");
    if !constant_time_eq(path_only.as_bytes(), expected_path.as_bytes()) {
        write_error(&mut stream, 404, "Not Found")?;
        return Ok(());
    }

    let Some(media) = active_media.lock().unwrap().clone() else {
        write_error(&mut stream, 404, "No Media")?;
        return Ok(());
    };
    let mut file = match File::open(&media.path) {
        Ok(f) => f,
        Err(_) => {
            write_error(&mut stream, 404, "Not Found")?;
            return Ok(());
        }
    };
    let total = file.metadata()?.len();
    if total == 0 || total > media.max_bytes {
        write_error(&mut stream, 404, "No Media")?;
        return Ok(());
    }

    let (status_line, start, end) = if let Some(rh) = range_hdr.as_deref() {
        match parse_range(rh, total) {
            Some((s, e)) => ("HTTP/1.1 206 Partial Content", s, e),
            None => {
                write!(
                    stream,
                    "HTTP/1.1 416 Range Not Satisfiable\r\nContent-Range: bytes */{total}\r\nConnection: close\r\n\r\n"
                )?;
                return Ok(());
            }
        }
    } else {
        ("HTTP/1.1 200 OK", 0, total.saturating_sub(1))
    };

    let content_len = end - start + 1;
    write!(
        stream,
        "{status_line}\r\nContent-Type: {}\r\nAccept-Ranges: bytes\r\nContent-Length: {content_len}\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\n",
        media.mime
    )?;
    if range_hdr.is_some() {
        write!(stream, "Content-Range: bytes {start}-{end}/{total}\r\n")?;
    }
    write!(stream, "Connection: close\r\n\r\n")?;

    if method == "HEAD" || content_len == 0 {
        return Ok(());
    }

    file.seek(SeekFrom::Start(start))?;
    let mut remaining = content_len;
    let mut buf = [0u8; STREAM_CHUNK];
    while remaining > 0 {
        let to_read = (remaining as usize).min(buf.len());
        let n = file.read(&mut buf[..to_read])?;
        if n == 0 {
            break;
        }
        stream.write_all(&buf[..n])?;
        remaining -= n as u64;
    }
    Ok(())
}

fn write_error(stream: &mut TcpStream, code: u16, msg: &str) -> Result<()> {
    write!(
        stream,
        "HTTP/1.1 {code} {msg}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
    )?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn streams_mp4_with_206_range_and_rejects_bad_token() {
        let dir = std::env::temp_dir().join(format!("agy-media-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let mp4 = dir.join("sample.mp4");
        let mut content = vec![0x00, 0x00, 0x00, 0x18, b'f', b't', b'y', b'p'];
        content.extend_from_slice(b"isom0123456789abcdef");
        fs::write(&mp4, &content).unwrap();

        let server = MediaServer::start().unwrap();
        assert_eq!(server.token.len(), 64);
        let url = server.set_media_file(mp4.to_str().unwrap()).unwrap();
        let port = server.addr.port();
        let path = url
            .strip_prefix(&format!("http://127.0.0.1:{port}"))
            .unwrap();

        // Valid Range request
        let mut s = TcpStream::connect(("127.0.0.1", port)).unwrap();
        write!(
            s,
            "GET {path} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nRange: bytes=4-7\r\nConnection: close\r\n\r\n"
        )
        .unwrap();
        let mut resp = Vec::new();
        s.read_to_end(&mut resp).unwrap();
        let resp_str = String::from_utf8_lossy(&resp);
        assert!(resp_str.starts_with("HTTP/1.1 206 Partial Content"));
        assert!(resp_str.ends_with("ftyp"));

        // Invalid token rejected with 404
        let mut s2 = TcpStream::connect(("127.0.0.1", port)).unwrap();
        write!(
            s2,
            "GET /media/wrongtoken HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nConnection: close\r\n\r\n"
        )
        .unwrap();
        let mut resp2 = String::new();
        s2.read_to_string(&mut resp2).unwrap();
        assert!(resp2.starts_with("HTTP/1.1 404"));

        // Top-level browser navigation rejected with 403
        let mut s3 = TcpStream::connect(("127.0.0.1", port)).unwrap();
        write!(
            s3,
            "GET {path} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nSec-Fetch-Mode: navigate\r\nConnection: close\r\n\r\n"
        )
        .unwrap();
        let mut resp3 = String::new();
        s3.read_to_string(&mut resp3).unwrap();
        assert!(resp3.starts_with("HTTP/1.1 403"));

        // Oversized header line rejected with 431 without OOM
        let mut s4 = TcpStream::connect(("127.0.0.1", port)).unwrap();
        let giant = "A".repeat(MAX_REQ_HEADER_BYTES + 256);
        let _ = write!(
            s4,
            "GET {path} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nX-Pad: {giant}\r\n\r\n"
        );
        let mut resp4 = String::new();
        let _ = s4.read_to_string(&mut resp4);
        assert!(resp4.starts_with("HTTP/1.1 431"));

        server.stop();
        let _ = fs::remove_dir_all(&dir);
    }
}
