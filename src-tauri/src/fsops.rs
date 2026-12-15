//! File operations for boards. Every write is atomic: the bytes go to a temporary file in the
//! same folder, are flushed to disk (fsync), and only then renamed over the target. A crash or a
//! NAS disconnect mid-save therefore leaves either the old file or the new one, never half of one.

use std::fs::{self, File};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::sync::mpsc;
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

pub const TEMP_PREFIX: &str = ".wc-tmp-";

/// Error string sent to the frontend: "<Code>: <message>", Code is NotFound, Unreachable or Io.
pub fn classify(path: &Path, e: &io::Error) -> String {
    let code = match e.kind() {
        io::ErrorKind::NotFound => {
            if path.parent().map(|p| p.exists()).unwrap_or(false) {
                "NotFound"
            } else {
                "Unreachable"
            }
        }
        io::ErrorKind::TimedOut | io::ErrorKind::NotConnected | io::ErrorKind::ConnectionAborted => "Unreachable",
        _ => match e.raw_os_error() {
            // EIO, ENXIO, ENOTCONN, ETIMEDOUT, EHOSTDOWN, EHOSTUNREACH, ESTALE (macOS/Linux values)
            Some(5) | Some(6) | Some(57) | Some(60) | Some(64) | Some(65) | Some(70) | Some(107) | Some(110) | Some(112)
            | Some(113) | Some(116) => "Unreachable",
            _ => "Io",
        },
    };
    format!("{code}: {e}")
}

fn temp_path_for(target: &Path) -> io::Result<PathBuf> {
    let dir = target.parent().ok_or_else(|| io::Error::new(io::ErrorKind::InvalidInput, "path has no parent"))?;
    let name = target.file_name().and_then(|n| n.to_str()).unwrap_or("file");
    let nanos = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0);
    Ok(dir.join(format!("{TEMP_PREFIX}{name}-{}-{nanos}", std::process::id())))
}

/// Atomic write. `crash_after` is a test hook: stop after writing that many bytes, as if the
/// process died or the volume vanished, leaving the target untouched.
pub fn atomic_write_with(target: &Path, bytes: &[u8], crash_after: Option<usize>) -> io::Result<()> {
    let dir = target.parent().ok_or_else(|| io::Error::new(io::ErrorKind::InvalidInput, "path has no parent"))?;
    fs::create_dir_all(dir)?;
    let tmp = temp_path_for(target)?;
    let result = (|| {
        let mut f = File::create(&tmp)?;
        if let Some(n) = crash_after {
            f.write_all(&bytes[..n.min(bytes.len())])?;
            return Err(io::Error::new(io::ErrorKind::Interrupted, "simulated crash"));
        }
        f.write_all(bytes)?;
        f.sync_all()?;
        drop(f);
        fs::rename(&tmp, target)?;
        // persist the rename itself
        if let Ok(d) = File::open(dir) {
            let _ = d.sync_all();
        }
        Ok(())
    })();
    if result.is_err() && crash_after.is_none() {
        let _ = fs::remove_file(&tmp);
    }
    result
}

pub fn atomic_write(target: &Path, bytes: &[u8]) -> io::Result<()> {
    atomic_write_with(target, bytes, None)
}

/// Removes temp files left behind by an interrupted save.
pub fn cleanup_temp_files(dir: &Path) -> io::Result<usize> {
    let mut n = 0;
    for entry in fs::read_dir(dir)? {
        let entry = entry?;
        if entry.file_name().to_string_lossy().starts_with(TEMP_PREFIX) {
            fs::remove_file(entry.path())?;
            n += 1;
        }
    }
    Ok(n)
}

/// Move a file, falling back to copy + delete across volumes (e.g. Mac disk → NAS).
pub fn move_file(from: &Path, to: &Path) -> io::Result<()> {
    if let Some(d) = to.parent() {
        fs::create_dir_all(d)?;
    }
    match fs::rename(from, to) {
        Ok(()) => Ok(()),
        Err(_) => {
            let bytes = fs::read(from)?;
            atomic_write(to, &bytes)?;
            fs::remove_file(from)
        }
    }
}

/// "ok", "missing" or "unreachable". Runs on a helper thread with a timeout so a hung network
/// volume can never block the caller for long.
pub fn path_status(path: &Path, timeout: Duration) -> &'static str {
    let p = path.to_path_buf();
    let (tx, rx) = mpsc::channel();
    thread::spawn(move || {
        let status = match fs::metadata(&p) {
            Ok(m) if m.is_file() => "ok",
            Ok(_) => "missing",
            Err(e) => {
                if e.kind() == io::ErrorKind::NotFound && p.parent().map(|d| d.is_dir()).unwrap_or(false) {
                    "missing"
                } else {
                    "unreachable"
                }
            }
        };
        let _ = tx.send(status);
    });
    rx.recv_timeout(timeout).unwrap_or("unreachable")
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmpdir(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("wc-test-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn writes_and_replaces_atomically() {
        let d = tmpdir("replace");
        let f = d.join("board.wcboard");
        atomic_write(&f, b"v1").unwrap();
        atomic_write(&f, b"v2").unwrap();
        assert_eq!(fs::read(&f).unwrap(), b"v2");
        assert_eq!(cleanup_temp_files(&d).unwrap(), 0);
    }

    #[test]
    fn interrupted_write_keeps_previous_valid_file() {
        let d = tmpdir("crash");
        let f = d.join("board.wcboard");
        let v1 = br#"{"format":"whimsical-clone/board","version":1}"#;
        atomic_write(&f, v1).unwrap();
        let v2 = vec![b'x'; 100_000];
        assert!(atomic_write_with(&f, &v2, Some(4096)).is_err());
        assert_eq!(fs::read(&f).unwrap(), v1, "target must still hold the previous version");
        assert_eq!(cleanup_temp_files(&d).unwrap(), 1, "the partial temp file is left aside and cleaned up");
    }

    #[test]
    fn creates_missing_parent_folders() {
        let d = tmpdir("parents");
        let f = d.join("a/b/c.wcboard");
        atomic_write(&f, b"x").unwrap();
        assert_eq!(fs::read(&f).unwrap(), b"x");
    }

    #[test]
    fn status_distinguishes_missing_and_unreachable() {
        let d = tmpdir("status");
        let f = d.join("x.wcboard");
        assert_eq!(path_status(&f, Duration::from_secs(2)), "missing");
        atomic_write(&f, b"x").unwrap();
        assert_eq!(path_status(&f, Duration::from_secs(2)), "ok");
        let gone = d.join("unmounted-volume/x.wcboard");
        assert_eq!(path_status(&gone, Duration::from_secs(2)), "unreachable");
    }

    #[test]
    fn classify_reports_unreachable_when_folder_is_gone() {
        let p = Path::new("/definitely/not/mounted/x.wcboard");
        let e = fs::read(p).unwrap_err();
        assert!(classify(p, &e).starts_with("Unreachable"));
    }

    #[test]
    fn move_file_works() {
        let d = tmpdir("move");
        let a = d.join("a.wcboard");
        let b = d.join("sub/b.wcboard");
        atomic_write(&a, b"hello").unwrap();
        move_file(&a, &b).unwrap();
        assert!(!a.exists());
        assert_eq!(fs::read(&b).unwrap(), b"hello");
    }
}
