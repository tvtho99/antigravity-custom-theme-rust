use crate::config::atomic_write;
#[cfg(windows)]
use crate::config::is_reparse_point;
use crate::paths::AppPaths;
use crate::sys::try_exclusive_lock;
use crate::Result;
use serde::{Deserialize, Serialize};
use std::fs::{self, File, OpenOptions};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::thread;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

#[derive(Debug, PartialEq, Eq, Serialize, Deserialize)]
struct DaemonRecord {
    pid: u32,
    started_ns: u64,
    executable: PathBuf,
    root: PathBuf,
}

fn lock_file(path: &Path) -> Result<Option<File>> {
    let file = OpenOptions::new()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .open(path)?;
    if try_exclusive_lock(&file)? {
        Ok(Some(file))
    } else {
        Ok(None)
    }
}

pub(crate) fn lock_command(paths: &AppPaths) -> Result<File> {
    let path = paths.root.join("daemon.control.lock");
    let deadline = Instant::now() + Duration::from_secs(10);
    loop {
        if let Some(file) = lock_file(&path)? {
            return Ok(file);
        }
        if Instant::now() >= deadline {
            return Err("Another daemon operation is still in progress".into());
        }
        thread::sleep(Duration::from_millis(50));
    }
}

fn read_pid_file(paths: &AppPaths) -> Result<Option<Vec<u8>>> {
    let metadata = match fs::symlink_metadata(&paths.pid_file) {
        Ok(metadata) => metadata,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(error.into()),
    };
    const LIMIT: usize = 16 * 1024;
    let invalid = !metadata.is_file() || metadata.len() > LIMIT as u64;
    #[cfg(windows)]
    let invalid = invalid || is_reparse_point(&metadata);
    if invalid {
        return Err("Invalid daemon.pid file".into());
    }
    let mut data = Vec::new();
    File::open(&paths.pid_file)?
        .take(LIMIT as u64 + 1)
        .read_to_end(&mut data)?;
    if data.len() > LIMIT {
        return Err("Invalid daemon.pid file".into());
    }
    Ok(Some(data))
}

fn read_record(paths: &AppPaths) -> Option<DaemonRecord> {
    let data = read_pid_file(paths).ok().flatten()?;
    let record: DaemonRecord = serde_json::from_slice(&data).ok()?;
    (record.pid > 0 && record.root == paths.root).then_some(record)
}

#[cfg(windows)]
fn legacy_pid_may_be_live(pid: u32) -> bool {
    use windows_sys::Win32::Foundation::{CloseHandle, ERROR_INVALID_PARAMETER};
    use windows_sys::Win32::System::Threading::{OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION};

    let process = unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid) };
    if process.is_null() {
        return std::io::Error::last_os_error().raw_os_error()
            != Some(ERROR_INVALID_PARAMETER as i32);
    }
    unsafe { CloseHandle(process) };
    true
}

#[cfg(unix)]
fn legacy_pid_may_be_live(pid: u32) -> bool {
    extern "C" {
        fn kill(pid: i32, signal: i32) -> i32;
    }
    let Ok(pid) = i32::try_from(pid) else {
        return false;
    };
    const ESRCH: i32 = 3;
    // Signal zero probes existence without signaling the process.
    let result = unsafe { kill(pid, 0) };
    result == 0 || std::io::Error::last_os_error().raw_os_error() != Some(ESRCH)
}

pub(crate) fn check_legacy_pid(paths: &AppPaths) -> Result<()> {
    let pid = read_pid_file(paths)?
        .as_deref()
        .and_then(|data| std::str::from_utf8(data).ok())
        .and_then(|text| text.trim().parse::<u32>().ok());
    if let Some(pid) = pid.filter(|&pid| pid > 0 && legacy_pid_may_be_live(pid)) {
        return Err(format!(
            "Legacy daemon PID {pid} may still be running. Verify the process, stop the old daemon, \
             and remove a stale daemon.pid only after confirming the old daemon is stopped."
        )
        .into());
    }
    Ok(())
}

fn running_record(paths: &AppPaths) -> Result<Option<DaemonRecord>> {
    let path = paths.root.join("daemon.lock");
    if !path.exists() || lock_file(&path)?.is_some() {
        check_legacy_pid(paths)?;
        return Ok(None);
    }
    read_record(paths)
        .map(Some)
        .ok_or_else(|| "Daemon is starting or its identity record is unavailable".into())
}

pub(crate) fn running_pid(paths: &AppPaths) -> Result<Option<u32>> {
    Ok(running_record(paths)?.map(|record| record.pid))
}

fn stop_request_path(root: &Path, record: &DaemonRecord) -> PathBuf {
    root.join(format!("daemon.stop.{}.{}", record.pid, record.started_ns))
}

pub(crate) fn request_stop(paths: &AppPaths) -> Result<Option<u32>> {
    let Some(record) = running_record(paths)? else {
        return Ok(None);
    };
    let request = stop_request_path(&paths.root, &record);
    match OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&request)
    {
        Ok(_) => {}
        Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {}
        Err(e) => return Err(e.into()),
    }

    let deadline = Instant::now() + Duration::from_secs(8);
    loop {
        let replacement = read_record(paths).is_some_and(|current| current != record);
        if replacement || lock_file(&paths.root.join("daemon.lock"))?.is_some() {
            let _ = fs::remove_file(request);
            return Ok(Some(record.pid));
        }
        if Instant::now() >= deadline {
            return Err(format!("Daemon {} did not acknowledge shutdown", record.pid).into());
        }
        thread::sleep(Duration::from_millis(50));
    }
}

pub(crate) struct DaemonLease {
    _lock: File,
    record: DaemonRecord,
    paths: AppPaths,
}

impl DaemonLease {
    pub(crate) fn acquire(paths: &AppPaths) -> Result<Option<Self>> {
        let Some(lock) = lock_file(&paths.root.join("daemon.lock"))? else {
            return Ok(None);
        };
        check_legacy_pid(paths)?;
        let record = DaemonRecord {
            pid: std::process::id(),
            started_ns: SystemTime::now()
                .duration_since(UNIX_EPOCH)?
                .as_nanos()
                .try_into()?,
            executable: std::env::current_exe()?,
            root: paths.root.clone(),
        };
        atomic_write(&paths.pid_file, &serde_json::to_vec(&record)?)?;
        Ok(Some(Self {
            _lock: lock,
            record,
            paths: paths.clone(),
        }))
    }

    pub(crate) fn stop_requested(&self) -> bool {
        stop_request_path(&self.paths.root, &self.record).is_file()
    }
}

impl Drop for DaemonLease {
    fn drop(&mut self) {
        if read_record(&self.paths).as_ref() == Some(&self.record) {
            let _ = fs::remove_file(&self.paths.pid_file);
        }
        let _ = fs::remove_file(stop_request_path(&self.paths.root, &self.record));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn live_legacy_pid_blocks_shutdown_and_daemon_lease() {
        let root = std::env::temp_dir().join(format!("agy-legacy-live-{}", std::process::id()));
        fs::create_dir(&root).unwrap();
        let paths = AppPaths::discover(Some(&root));
        let pid = std::process::id().to_string();
        fs::write(&paths.pid_file, &pid).unwrap();

        let stop = request_stop(&paths);
        let lease = DaemonLease::acquire(&paths);
        let retained = fs::read_to_string(&paths.pid_file).ok();
        let lease_was_blocked = lease.is_err();
        drop(lease);
        if paths.pid_file.exists() {
            fs::remove_file(&paths.pid_file).unwrap();
        }
        fs::remove_file(root.join("daemon.lock")).unwrap();
        fs::remove_dir(&root).unwrap();

        assert!(stop.is_err(), "unexpected stop result: {stop:?}");
        assert!(lease_was_blocked);
        assert_eq!(retained.as_deref(), Some(pid.as_str()));
    }

    #[test]
    fn stale_legacy_pid_allows_daemon_lease() {
        let root = std::env::temp_dir().join(format!("agy-legacy-stale-{}", std::process::id()));
        fs::create_dir(&root).unwrap();
        let paths = AppPaths::discover(Some(&root));
        fs::write(&paths.pid_file, u32::MAX.to_string()).unwrap();

        assert_eq!(request_stop(&paths).unwrap(), None);
        let lease = DaemonLease::acquire(&paths).unwrap().unwrap();
        assert_eq!(running_pid(&paths).unwrap(), Some(std::process::id()));
        drop(lease);
        fs::remove_file(root.join("daemon.lock")).unwrap();
        fs::remove_dir(&root).unwrap();
    }

    #[test]
    fn only_one_lease_can_run_and_stop_is_cooperative() {
        let root = std::env::temp_dir().join(format!("agy-daemon-lease-{}", std::process::id()));
        fs::create_dir(&root).unwrap();
        let paths = AppPaths::discover(Some(&root));
        let lease = DaemonLease::acquire(&paths).unwrap().unwrap();
        assert!(DaemonLease::acquire(&paths).unwrap().is_none());
        let stop_paths = paths.clone();
        let stop = thread::spawn(move || request_stop(&stop_paths).unwrap());
        let deadline = Instant::now() + Duration::from_secs(3);
        while !lease.stop_requested() && Instant::now() < deadline {
            thread::sleep(Duration::from_millis(10));
        }
        assert!(lease.stop_requested());
        drop(lease);
        assert_eq!(stop.join().unwrap(), Some(std::process::id()));
        assert_eq!(request_stop(&paths).unwrap(), None);
        fs::remove_file(root.join("daemon.lock")).unwrap();
        fs::remove_dir(&root).unwrap();
    }
}
