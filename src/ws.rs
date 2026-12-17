//! Minimal, zero-dependency RFC 6455 WebSocket client over local `TcpStream`.
//!
//! Designed specifically for ultra-low RAM CDP connections (`ws://127.0.0.1:<port>/...`):
//! - System-supplied randomness for handshake keys and frame masks.
//! - Streaming masked chunked writes (only 32 KiB stack scratch buffer even for multi-MB payloads).
//! - Timeout-safe framing: `read_event()` only times out cleanly between frames; once a frame
//!   starts, it reads to completion with a generous I/O timeout so the stream never desynchronizes.

use crate::Result;
use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use std::io::{self, Read, Write};
use std::net::{SocketAddr, TcpStream};
use std::time::{Duration, Instant};

const WS_GUID: &str = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const MAX_MESSAGE_BYTES: usize = 32 * 1024 * 1024;
const FRAME_IO_TIMEOUT: Duration = Duration::from_secs(5);

#[derive(Debug)]
pub enum WsEvent {
    Text(String),
    Binary(Vec<u8>),
    Ping(Vec<u8>),
    Pong(Vec<u8>),
    Close,
    Timeout,
}

pub struct WsClient {
    stream: TcpStream,
    /// Leftover bytes read beyond the HTTP 101 handshake header boundary.
    leftover: Vec<u8>,
    leftover_pos: usize,
    idle_read_timeout: Duration,
}

pub(crate) struct DeadlineIo<'a> {
    stream: &'a mut TcpStream,
    deadline: Instant,
}

impl<'a> DeadlineIo<'a> {
    pub(crate) fn new(stream: &'a mut TcpStream, deadline: Instant) -> Self {
        Self { stream, deadline }
    }

    fn remaining(&self) -> io::Result<Duration> {
        self.deadline
            .checked_duration_since(Instant::now())
            .filter(|remaining| !remaining.is_zero())
            .ok_or_else(|| io::Error::new(io::ErrorKind::TimedOut, "socket deadline exceeded"))
    }
}

impl Read for DeadlineIo<'_> {
    fn read(&mut self, buffer: &mut [u8]) -> io::Result<usize> {
        self.stream.set_read_timeout(Some(self.remaining()?))?;
        self.stream.read(buffer)
    }
}

impl Write for DeadlineIo<'_> {
    fn write(&mut self, buffer: &[u8]) -> io::Result<usize> {
        self.stream.set_write_timeout(Some(self.remaining()?))?;
        self.stream.write(buffer)
    }

    fn flush(&mut self) -> io::Result<()> {
        self.stream.flush()
    }
}

#[cfg(windows)]
pub(crate) fn fill_random(bytes: &mut [u8]) -> io::Result<()> {
    #[link(name = "bcrypt")]
    extern "system" {
        fn BCryptGenRandom(
            handle: *mut std::ffi::c_void,
            buf: *mut u8,
            len: u32,
            flags: u32,
        ) -> i32;
    }
    let length = u32::try_from(bytes.len()).map_err(io::Error::other)?;
    const BCRYPT_USE_SYSTEM_PREFERRED_RNG: u32 = 2;
    let status = unsafe {
        BCryptGenRandom(
            std::ptr::null_mut(),
            bytes.as_mut_ptr(),
            length,
            BCRYPT_USE_SYSTEM_PREFERRED_RNG,
        )
    };
    if status == 0 {
        Ok(())
    } else {
        Err(io::Error::other(format!(
            "System random source failed ({status:#x})"
        )))
    }
}

#[cfg(unix)]
pub(crate) fn fill_random(bytes: &mut [u8]) -> io::Result<()> {
    std::fs::File::open("/dev/urandom")?.read_exact(bytes)
}

/// Pure-Rust SHA-1 (RFC 3174) for RFC 6455 `Sec-WebSocket-Accept` verification.
pub fn sha1(input: &[u8]) -> [u8; 20] {
    let mut h0: u32 = 0x6745_2301;
    let mut h1: u32 = 0xEFCD_AB89;
    let mut h2: u32 = 0x98BA_DCFE;
    let mut h3: u32 = 0x1032_5476;
    let mut h4: u32 = 0xC3D2_E1F0;

    let bit_len = (input.len() as u64) * 8;
    let mut msg = Vec::with_capacity((input.len() + 9).div_ceil(64) * 64);
    msg.extend_from_slice(input);
    msg.push(0x80);
    while (msg.len() % 64) != 56 {
        msg.push(0);
    }
    msg.extend_from_slice(&bit_len.to_be_bytes());

    for chunk in msg.as_chunks::<64>().0 {
        let mut w = [0u32; 80];
        for i in 0..16 {
            w[i] = u32::from_be_bytes([
                chunk[i * 4],
                chunk[i * 4 + 1],
                chunk[i * 4 + 2],
                chunk[i * 4 + 3],
            ]);
        }
        for i in 16..80 {
            w[i] = (w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16]).rotate_left(1);
        }

        let (mut a, mut b, mut c, mut d, mut e) = (h0, h1, h2, h3, h4);
        for (i, &wi) in w.iter().enumerate() {
            let (f, k) = match i {
                0..=19 => ((b & c) | ((!b) & d), 0x5A82_7999u32),
                20..=39 => (b ^ c ^ d, 0x6ED9_EBA1u32),
                40..=59 => ((b & c) | (b & d) | (c & d), 0x8F1B_BCDC),
                _ => (b ^ c ^ d, 0xCA62_C1D6),
            };
            let temp = a
                .rotate_left(5)
                .wrapping_add(f)
                .wrapping_add(e)
                .wrapping_add(k)
                .wrapping_add(wi);
            e = d;
            d = c;
            c = b.rotate_left(30);
            b = a;
            a = temp;
        }

        h0 = h0.wrapping_add(a);
        h1 = h1.wrapping_add(b);
        h2 = h2.wrapping_add(c);
        h3 = h3.wrapping_add(d);
        h4 = h4.wrapping_add(e);
    }

    let mut out = [0u8; 20];
    out[0..4].copy_from_slice(&h0.to_be_bytes());
    out[4..8].copy_from_slice(&h1.to_be_bytes());
    out[8..12].copy_from_slice(&h2.to_be_bytes());
    out[12..16].copy_from_slice(&h3.to_be_bytes());
    out[16..20].copy_from_slice(&h4.to_be_bytes());
    out
}

pub fn compute_accept_key(sec_ws_key: &str) -> String {
    let mut buf = String::with_capacity(sec_ws_key.len() + WS_GUID.len());
    buf.push_str(sec_ws_key.trim());
    buf.push_str(WS_GUID);
    BASE64.encode(sha1(buf.as_bytes()))
}

pub(crate) fn parse_ws_url(ws_url: &str) -> Result<(SocketAddr, &str)> {
    let rest = ws_url
        .strip_prefix("ws://")
        .ok_or("Expected a local ws:// URL")?;
    let slash = rest.find('/').ok_or("Missing WebSocket path")?;
    let (authority, path) = rest.split_at(slash);
    let address: SocketAddr = authority.parse()?;
    if !address.ip().is_loopback() || address.port() == 0 {
        return Err("Expected a numeric loopback WebSocket endpoint".into());
    }
    if path.len() > 1024 || !path.bytes().all(|b| b.is_ascii_graphic() && b != b'#') {
        return Err("Invalid WebSocket path".into());
    }
    Ok((address, path))
}

impl WsClient {
    pub fn connect(ws_url: &str, idle_read_timeout: Duration) -> Result<Self> {
        Self::connect_checked(ws_url, None, idle_read_timeout, |_| Ok(()))
    }

    pub(crate) fn connect_checked(
        ws_url: &str,
        expected_port: Option<u16>,
        idle_read_timeout: Duration,
        verify_peer: impl FnOnce(&TcpStream) -> Result<()>,
    ) -> Result<Self> {
        let (host_port, path) = parse_ws_url(ws_url)?;
        if expected_port.is_some_and(|port| host_port.port() != port) {
            return Err("WebSocket port differs from the verified CDP port".into());
        }
        let deadline = Instant::now() + FRAME_IO_TIMEOUT;
        let mut stream = TcpStream::connect_timeout(&host_port, Duration::from_secs(3))?;
        verify_peer(&stream)?;
        let _ = stream.set_nodelay(true);
        let mut io = DeadlineIo::new(&mut stream, deadline);
        let mut key_bytes = [0u8; 16];
        fill_random(&mut key_bytes)?;
        let ws_key = BASE64.encode(key_bytes);
        let expected_accept = compute_accept_key(&ws_key);

        let handshake = format!(
            "GET {path} HTTP/1.1\r\nHost: {host_port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: {ws_key}\r\nSec-WebSocket-Version: 13\r\n\r\n"
        );
        io.write_all(handshake.as_bytes())?;

        // Read HTTP 101 response header up to \r\n\r\n.
        let mut resp_buf = Vec::with_capacity(512);
        let mut tmp = [0u8; 512];
        let header_end = loop {
            let n = io.read(&mut tmp)?;
            if n == 0 {
                return Err("WebSocket handshake closed before response headers".into());
            }
            let search_start = resp_buf.len().saturating_sub(3);
            resp_buf.extend_from_slice(&tmp[..n]);
            let header_end = resp_buf[search_start..]
                .windows(4)
                .position(|w| w == b"\r\n\r\n")
                .map(|pos| search_start + pos);
            if header_end.unwrap_or(resp_buf.len()) > 16 * 1024 {
                return Err("WebSocket handshake response header too large".into());
            }
            if let Some(end) = header_end {
                break end;
            }
        };

        let mut lines = std::str::from_utf8(&resp_buf[..header_end])?.split("\r\n");
        let status = lines.next().unwrap_or("");
        if status
            .split_ascii_whitespace()
            .take(2)
            .ne(["HTTP/1.1", "101"])
        {
            return Err("WebSocket handshake rejected".into());
        }

        let mut accept = None;
        let mut upgrade = false;
        let mut connection = false;
        for line in lines {
            let (name, value) = line.split_once(':').ok_or("Invalid WebSocket header")?;
            let value = value.trim();
            if name.eq_ignore_ascii_case("sec-websocket-accept") && accept.replace(value).is_some()
            {
                return Err("Duplicate WebSocket accept header".into());
            }
            if name.eq_ignore_ascii_case("upgrade") {
                upgrade |= value.eq_ignore_ascii_case("websocket");
            }
            if name.eq_ignore_ascii_case("connection") {
                connection |= value
                    .split(',')
                    .any(|token| token.trim().eq_ignore_ascii_case("upgrade"));
            }
            if name.eq_ignore_ascii_case("sec-websocket-extensions")
                || name.eq_ignore_ascii_case("sec-websocket-protocol")
            {
                return Err("Unexpected WebSocket extension or subprotocol".into());
            }
        }
        if accept != Some(expected_accept.as_str()) || !upgrade || !connection {
            return Err("WebSocket upgrade response did not match the request".into());
        }

        let leftover = resp_buf[header_end + 4..].to_vec();
        Ok(Self {
            stream,
            leftover,
            leftover_pos: 0,
            idle_read_timeout,
        })
    }

    pub fn send_text(&mut self, text: &str) -> Result<()> {
        self.send_text_until(text, Instant::now() + FRAME_IO_TIMEOUT)
    }

    pub(crate) fn send_text_until(&mut self, text: &str, deadline: Instant) -> Result<()> {
        self.write_frame(0x01, text.as_bytes(), deadline)
    }

    pub fn send_pong(&mut self, payload: &[u8]) -> Result<()> {
        self.send_pong_until(payload, Instant::now() + FRAME_IO_TIMEOUT)
    }

    pub(crate) fn send_pong_until(&mut self, payload: &[u8], deadline: Instant) -> Result<()> {
        self.write_frame(0x0A, payload, deadline)
    }

    pub fn close(&mut self) {
        let _ = self.write_frame(0x08, &[], Instant::now() + Duration::from_millis(250));
        let _ = self.stream.shutdown(std::net::Shutdown::Both);
    }

    fn write_frame(&mut self, opcode: u8, payload: &[u8], deadline: Instant) -> Result<()> {
        if payload.len() > MAX_MESSAGE_BYTES || (opcode >= 8 && payload.len() > 125) {
            return Err("Outgoing WebSocket frame exceeds its limit".into());
        }
        let mut mask = [0u8; 4];
        fill_random(&mut mask)?;
        let mut io = DeadlineIo::new(&mut self.stream, deadline);
        let mut header = [0u8; 14];
        header[0] = 0x80 | (opcode & 0x0F);
        let len = payload.len();
        let hdr_len = if len <= 125 {
            header[1] = 0x80 | (len as u8);
            header[2..6].copy_from_slice(&mask);
            6
        } else if len <= 65_535 {
            header[1] = 0x80 | 126;
            header[2..4].copy_from_slice(&(len as u16).to_be_bytes());
            header[4..8].copy_from_slice(&mask);
            8
        } else {
            header[1] = 0x80 | 127;
            header[2..10].copy_from_slice(&(len as u64).to_be_bytes());
            header[10..14].copy_from_slice(&mask);
            14
        };

        io.write_all(&header[..hdr_len])?;

        let mut scratch = [0u8; 32 * 1024];
        let mut offset = 0usize;
        while offset < len {
            let chunk_len = (len - offset).min(scratch.len());
            for i in 0..chunk_len {
                scratch[i] = payload[offset + i] ^ mask[(offset + i) & 3];
            }
            io.write_all(&scratch[..chunk_len])?;
            offset += chunk_len;
        }
        Ok(())
    }

    fn read_first_byte_with_idle_timeout(&mut self, deadline: Instant) -> io::Result<Option<u8>> {
        if self.leftover_pos < self.leftover.len() {
            let b = self.leftover[self.leftover_pos];
            self.leftover_pos += 1;
            if self.leftover_pos == self.leftover.len() {
                self.leftover.clear();
                self.leftover_pos = 0;
            }
            return Ok(Some(b));
        }

        let deadline = deadline.min(Instant::now() + self.idle_read_timeout);
        let mut io = DeadlineIo::new(&mut self.stream, deadline);
        let mut b = [0u8; 1];
        match io.read(&mut b) {
            Ok(0) => Err(io::Error::new(io::ErrorKind::UnexpectedEof, "WS EOF")),
            Ok(_) => Ok(Some(b[0])),
            Err(ref e)
                if e.kind() == io::ErrorKind::WouldBlock || e.kind() == io::ErrorKind::TimedOut =>
            {
                Ok(None)
            }
            Err(e) => Err(e),
        }
    }

    fn read_exact_frame(&mut self, buf: &mut [u8], deadline: Instant) -> io::Result<()> {
        let mut filled = 0;
        if self.leftover_pos < self.leftover.len() {
            let avail = self.leftover.len() - self.leftover_pos;
            let take = avail.min(buf.len());
            buf[..take]
                .copy_from_slice(&self.leftover[self.leftover_pos..self.leftover_pos + take]);
            self.leftover_pos += take;
            if self.leftover_pos == self.leftover.len() {
                self.leftover.clear();
                self.leftover_pos = 0;
            }
            filled = take;
        }
        if filled < buf.len() {
            DeadlineIo::new(&mut self.stream, deadline).read_exact(&mut buf[filled..])?;
        }
        Ok(())
    }

    /// Reads the next complete WebSocket message (handling fragmentation & control frames).
    pub fn read_event(&mut self) -> Result<WsEvent> {
        self.read_event_until(Instant::now() + self.idle_read_timeout + FRAME_IO_TIMEOUT)
    }

    pub(crate) fn read_event_until(&mut self, deadline: Instant) -> Result<WsEvent> {
        let Some(mut first_byte) = self.read_first_byte_with_idle_timeout(deadline)? else {
            return Ok(WsEvent::Timeout);
        };
        let deadline = deadline.min(Instant::now() + FRAME_IO_TIMEOUT);
        let mut message = None;
        let mut assembled = Vec::new();

        for frame_index in 0..4096 {
            if frame_index > 0 {
                let mut byte = [0];
                self.read_exact_frame(&mut byte, deadline)?;
                first_byte = byte[0];
            }

            let fin = first_byte & 0x80 != 0;
            let opcode = first_byte & 0x0F;
            let mut second_byte = [0];
            self.read_exact_frame(&mut second_byte, deadline)?;
            if first_byte & 0x70 != 0 || second_byte[0] & 0x80 != 0 {
                return Err("Unexpected WebSocket flags".into());
            }

            let len = match second_byte[0] & 0x7F {
                length @ 0..=125 => length as u64,
                126 => {
                    let mut ext = [0; 2];
                    self.read_exact_frame(&mut ext, deadline)?;
                    let length = u16::from_be_bytes(ext);
                    if length < 126 {
                        return Err("Noncanonical WebSocket length".into());
                    }
                    length as u64
                }
                _ => {
                    let mut ext = [0; 8];
                    self.read_exact_frame(&mut ext, deadline)?;
                    let length = u64::from_be_bytes(ext);
                    if length < 65536 {
                        return Err("Noncanonical WebSocket length".into());
                    }
                    length
                }
            };

            if opcode >= 8 {
                if !fin || len > 125 {
                    return Err("Invalid WebSocket control frame".into());
                }
                let mut payload = vec![0; len as usize];
                self.read_exact_frame(&mut payload, deadline)?;
                match opcode {
                    0x08 if len != 1 => return Ok(WsEvent::Close),
                    0x09 if message.is_some() => self.send_pong_until(&payload, deadline)?,
                    0x09 => return Ok(WsEvent::Ping(payload)),
                    0x0A if message.is_some() => {}
                    0x0A => return Ok(WsEvent::Pong(payload)),
                    _ => return Err("Invalid WebSocket control opcode or payload".into()),
                }
                continue;
            }

            match opcode {
                0 if message.is_some() => {}
                1 | 2 if message.is_none() => message = Some(opcode),
                _ => return Err("Invalid WebSocket data-frame sequence".into()),
            }
            let start = assembled.len();
            if len > (MAX_MESSAGE_BYTES - start) as u64 {
                return Err("WebSocket message exceeds 32 MiB".into());
            }
            assembled.resize(start + len as usize, 0);
            self.read_exact_frame(&mut assembled[start..], deadline)?;
            if fin {
                return if message == Some(1) {
                    Ok(WsEvent::Text(String::from_utf8(assembled)?))
                } else {
                    Ok(WsEvent::Binary(assembled))
                };
            }
        }

        Err("WebSocket message has too many fragments".into())
    }
}
