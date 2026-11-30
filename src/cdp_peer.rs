use crate::Result;
use std::net::{SocketAddr, SocketAddrV4, TcpStream};
use std::path::Path;

pub(crate) fn verify_peer(stream: &TcpStream, port: u16, executable: &Path) -> Result<u32> {
    let (SocketAddr::V4(local), SocketAddr::V4(peer)) = (stream.local_addr()?, stream.peer_addr()?)
    else {
        return Err("Expected an IPv4 loopback CDP connection".into());
    };
    if !local.ip().is_loopback() || !peer.ip().is_loopback() || peer.port() != port {
        return Err("CDP connection is outside the expected loopback endpoint".into());
    }
    verify_owner(peer, local, executable)?
        .ok_or_else(|| "The socket is not owned by the configured executable".into())
}

#[cfg(windows)]
fn verify_owner(
    server: SocketAddrV4,
    client: SocketAddrV4,
    executable: &Path,
) -> Result<Option<u32>> {
    use std::mem::size_of;
    use windows_sys::Win32::Foundation::ERROR_INSUFFICIENT_BUFFER;
    use windows_sys::Win32::NetworkManagement::IpHelper::{
        GetExtendedTcpTable, MIB_TCPROW_OWNER_PID, MIB_TCP_STATE_ESTAB, TCP_TABLE_OWNER_PID_ALL,
    };
    const AF_INET: u32 = 2;
    let mut bytes = 0u32;
    unsafe {
        GetExtendedTcpTable(
            std::ptr::null_mut(),
            &mut bytes,
            0,
            AF_INET,
            TCP_TABLE_OWNER_PID_ALL,
            0,
        );
    }
    for _ in 0..3 {
        if !(4..=16 * 1024 * 1024).contains(&bytes) {
            return Err("Unexpected Windows TCP table size".into());
        }
        let mut table = vec![0u32; (bytes as usize).div_ceil(4)];
        let code = unsafe {
            GetExtendedTcpTable(
                table.as_mut_ptr().cast(),
                &mut bytes,
                0,
                AF_INET,
                TCP_TABLE_OWNER_PID_ALL,
                0,
            )
        };
        if code == ERROR_INSUFFICIENT_BUFFER {
            continue;
        }
        if code != 0 {
            return Err(std::io::Error::from_raw_os_error(code as i32).into());
        }
        let count = table[0] as usize;
        if count > (table.len() - 1) * 4 / size_of::<MIB_TCPROW_OWNER_PID>() {
            return Err("Invalid Windows TCP table".into());
        }
        let rows = unsafe {
            std::slice::from_raw_parts(table.as_ptr().add(1).cast::<MIB_TCPROW_OWNER_PID>(), count)
        };
        if let Some(row) = rows.iter().find(|row| {
            row.dwState == MIB_TCP_STATE_ESTAB as u32
                && row.dwLocalAddr == u32::from_ne_bytes(server.ip().octets())
                && row.dwRemoteAddr == u32::from_ne_bytes(client.ip().octets())
                && u16::from_be(row.dwLocalPort as u16) == server.port()
                && u16::from_be(row.dwRemotePort as u16) == client.port()
        }) {
            return Ok(
                (process_path(row.dwOwningPid).as_deref() == Some(executable))
                    .then_some(row.dwOwningPid),
            );
        }
        return Ok(None);
    }
    Err("Windows TCP endpoint table changed repeatedly".into())
}

#[cfg(windows)]
fn process_path(pid: u32) -> Option<std::path::PathBuf> {
    use std::os::windows::ffi::OsStringExt;
    use windows_sys::Win32::Foundation::CloseHandle;
    use windows_sys::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION,
    };
    let mut name = vec![0u16; 32768];
    let mut len = name.len() as u32;
    unsafe {
        let process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if process.is_null() {
            return None;
        }
        let ok = QueryFullProcessImageNameW(process, 0, name.as_mut_ptr(), &mut len);
        CloseHandle(process);
        if ok == 0 {
            return None;
        }
    }
    std::fs::canonicalize(std::ffi::OsString::from_wide(&name[..len as usize])).ok()
}

#[cfg(target_os = "linux")]
fn verify_owner(
    server: SocketAddrV4,
    client: SocketAddrV4,
    executable: &Path,
) -> Result<Option<u32>> {
    use std::fs;
    let endpoint = |address: SocketAddrV4| {
        format!(
            "{:08X}:{:04X}",
            u32::from_ne_bytes(address.ip().octets()),
            address.port()
        )
    };
    let (server, client) = (endpoint(server), endpoint(client));
    let table = fs::read_to_string("/proc/net/tcp")?;
    let inode = table.lines().skip(1).find_map(|line| {
        let mut cols = line.split_whitespace();
        cols.next()?;
        if cols.next()? != server || cols.next()? != client || cols.next()? != "01" {
            return None;
        }
        cols.nth(5).filter(|inode| *inode != "0")
    });
    let Some(inode) = inode else { return Ok(None) };
    let socket = format!("socket:[{inode}]");
    for entry in fs::read_dir("/proc")?.flatten() {
        let Ok(pid) = entry.file_name().to_string_lossy().parse::<u32>() else {
            continue;
        };
        let process = entry.path();
        if fs::read_link(process.join("exe")).ok().as_deref() != Some(executable) {
            continue;
        }
        if let Ok(descriptors) = fs::read_dir(process.join("fd")) {
            if descriptors
                .flatten()
                .any(|fd| fs::read_link(fd.path()).ok().as_deref() == Some(Path::new(&socket)))
                && fs::read_link(process.join("exe")).ok().as_deref() == Some(executable)
            {
                return Ok(Some(pid));
            }
        }
    }
    Ok(None)
}

#[cfg(target_os = "macos")]
fn verify_owner(
    server: SocketAddrV4,
    client: SocketAddrV4,
    executable: &Path,
) -> Result<Option<u32>> {
    use std::os::unix::ffi::OsStrExt;
    use std::process::{Command, Stdio};
    use std::time::{Duration, Instant};
    extern "C" {
        fn proc_pidpath(pid: i32, buffer: *mut std::ffi::c_void, size: u32) -> i32;
    }
    let mut child = Command::new("/usr/sbin/lsof")
        .args([
            "-nP",
            "-a",
            "-i",
            &format!("TCP@{server}"),
            "-sTCP:ESTABLISHED",
            "-Fpn",
        ])
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()?;
    let deadline = Instant::now() + Duration::from_millis(750);
    while child.try_wait()?.is_none() {
        if Instant::now() >= deadline {
            let _ = child.kill();
            let _ = child.wait();
            return Err("Timed out checking the owner of the CDP connection".into());
        }
        std::thread::sleep(Duration::from_millis(15));
    }
    let output = child.wait_with_output()?;
    if !output.status.success() {
        return Ok(None);
    }
    let pair = format!("n{server}->{client}");
    let mut pid = None;
    for line in std::str::from_utf8(&output.stdout)?.lines() {
        if let Some(raw) = line.strip_prefix('p') {
            pid = raw.parse::<i32>().ok().filter(|pid| *pid > 0);
        } else if line == pair {
            if let Some(pid) = pid {
                let mut path = [0u8; 4096];
                let len = unsafe { proc_pidpath(pid, path.as_mut_ptr().cast(), path.len() as u32) };
                if len > 0 {
                    let bytes = &path[..len as usize];
                    let actual =
                        std::ffi::OsStr::from_bytes(bytes.strip_suffix(&[0]).unwrap_or(bytes));
                    if std::fs::canonicalize(actual).ok().as_deref() == Some(executable) {
                        return Ok(Some(pid as u32));
                    }
                }
            }
        }
    }
    Ok(None)
}

#[cfg(windows)]
pub(crate) fn is_descendant_process(pid: u32, ancestor: u32) -> bool {
    use std::mem::{size_of, zeroed};
    use windows_sys::Win32::Foundation::{CloseHandle, INVALID_HANDLE_VALUE};
    use windows_sys::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
        TH32CS_SNAPPROCESS,
    };

    let mut parents = std::collections::HashMap::new();
    unsafe {
        let snapshot = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
        if snapshot == INVALID_HANDLE_VALUE {
            return false;
        }
        let mut entry: PROCESSENTRY32W = zeroed();
        entry.dwSize = size_of::<PROCESSENTRY32W>() as u32;
        let mut ok = Process32FirstW(snapshot, &mut entry);
        while ok != 0 {
            parents.insert(entry.th32ProcessID, entry.th32ParentProcessID);
            ok = Process32NextW(snapshot, &mut entry);
        }
        CloseHandle(snapshot);
    }

    let mut child = pid;
    for _ in 0..16 {
        let Some(parent) = parents.get(&child).copied() else {
            return false;
        };
        if parent == 0 || parent == child {
            return false;
        }
        // A recycled parent PID may be newer than the child that originally named it.
        match (process_birth(parent), process_birth(child)) {
            (Some(parent_birth), Some(child_birth)) if parent_birth <= child_birth => {}
            _ => return false,
        }
        if parent == ancestor {
            return true;
        }
        child = parent;
    }
    false
}

#[cfg(windows)]
fn process_birth(pid: u32) -> Option<u64> {
    use std::mem::zeroed;
    use windows_sys::Win32::Foundation::{CloseHandle, FILETIME, WAIT_TIMEOUT};
    use windows_sys::Win32::System::Threading::{
        GetProcessTimes, OpenProcess, WaitForSingleObject, PROCESS_QUERY_LIMITED_INFORMATION,
        PROCESS_SYNCHRONIZE,
    };
    unsafe {
        let process = OpenProcess(
            PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_SYNCHRONIZE,
            0,
            pid,
        );
        if process.is_null() {
            return None;
        }
        let mut creation: FILETIME = zeroed();
        let mut exit: FILETIME = zeroed();
        let mut kernel: FILETIME = zeroed();
        let mut user: FILETIME = zeroed();
        let ok = GetProcessTimes(process, &mut creation, &mut exit, &mut kernel, &mut user);
        let running = WaitForSingleObject(process, 0) == WAIT_TIMEOUT;
        CloseHandle(process);
        (ok != 0 && running).then_some(
            (u64::from(creation.dwHighDateTime) << 32) | u64::from(creation.dwLowDateTime),
        )
    }
}

#[cfg(not(windows))]
pub(crate) fn is_descendant_process(_pid: u32, _ancestor: u32) -> bool {
    false
}

#[cfg(all(test, any(windows, target_os = "linux", target_os = "macos")))]
mod tests {
    use super::*;
    use std::net::{Ipv4Addr, TcpListener};

    #[test]
    fn verifies_owner_of_connected_loopback_peer() {
        let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).unwrap();
        let endpoint = listener.local_addr().unwrap();
        let client = TcpStream::connect(endpoint).unwrap();
        let _server = listener.accept().unwrap();
        let running = std::fs::canonicalize(std::env::current_exe().unwrap()).unwrap();

        assert_eq!(
            verify_peer(&client, endpoint.port(), &running).unwrap(),
            std::process::id()
        );
        assert!(verify_peer(&client, endpoint.port(), Path::new("other.exe")).is_err());
    }
}
