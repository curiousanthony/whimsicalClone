//! Restarting the Mac app after an update without a second Dock icon.
//!
//! Tauri's own restart (`relaunch()` from `@tauri-apps/plugin-process`, i.e. `AppHandle::request_restart`)
//! runs `/usr/bin/open -n <bundle>` from the exiting process and only waits for `open` to return
//! (since Tauri 2.12.2, tauri-apps/tauri#15783). The new instance therefore starts while the old one is
//! still alive, and when two instances of the same bundle run at once macOS gives the new one its own,
//! unpinned Dock tile at the end of the Dock: the pinned Whimsy icon looks closed and a second Whimsy
//! icon appears, as if they were two different apps (tauri-apps/tauri#16449). The upstream fix
//! (tauri-apps/tauri#16861) was still unmerged when this was written.
//!
//! So on macOS we do what that fix does: start a detached `/bin/sh` waiter that polls our PID until we
//! have exited, and only then asks LaunchServices (`open -n`) to start the bundle again. Launching
//! through LaunchServices keeps the new instance owned by launchd (own session, stdio on /dev/null).

#[cfg(any(target_os = "macos", test))]
use std::path::{Path, PathBuf};

/// The shell script run by the detached waiter. Arguments: $1 old PID, $2 bundle path (may be empty),
/// $3 executable path, $4… arguments to pass on to the new instance.
///
/// It waits until the old process has exited, then opens the bundle. If there is
/// no bundle (or `open` fails) it starts the executable directly, in its own session when `setsid`
/// exists (Linux; macOS has no `setsid` binary).
#[cfg(any(target_os = "macos", all(unix, test)))]
pub const WAITER_SCRIPT: &str = r#"pid="$1"; bundle="$2"; exe="$3"; shift 3
while kill -0 "$pid" 2>/dev/null; do
  sleep 0.05
done
if [ -n "$bundle" ] && /usr/bin/open -n "$bundle" --args "$@"; then
  exit 0
fi
if command -v setsid >/dev/null 2>&1; then
  exec setsid "$exe" "$@" </dev/null >/dev/null 2>&1
fi
exec "$exe" "$@" </dev/null >/dev/null 2>&1
"#;

/// The `.app` bundle that contains `exe`, if it is laid out as `Something.app/Contents/MacOS/<exe>`.
#[cfg(any(target_os = "macos", test))]
pub fn bundle_root(exe: &Path) -> Option<PathBuf> {
    let macos = exe.parent()?;
    if macos.file_name()? != "MacOS" {
        return None;
    }
    let contents = macos.parent()?;
    if contents.file_name()? != "Contents" {
        return None;
    }
    let root = contents.parent()?;
    if root.extension()? != "app" {
        return None;
    }
    Some(root.to_path_buf())
}

/// Starts the detached waiter for `pid`. It outlives this process (own process group, no stdio).
#[cfg(any(target_os = "macos", all(unix, test)))]
pub fn spawn_waiter(
    pid: u32,
    bundle: Option<&Path>,
    exe: &Path,
    args: &[std::ffi::OsString],
) -> std::io::Result<()> {
    use std::os::unix::process::CommandExt;
    use std::process::{Command, Stdio};
    Command::new("/bin/sh")
        .arg("-c")
        .arg(WAITER_SCRIPT)
        .arg("whimsy-relaunch")
        .arg(pid.to_string())
        .arg(
            bundle
                .map(|b| b.as_os_str().to_os_string())
                .unwrap_or_default(),
        )
        .arg(exe)
        .args(args)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .process_group(0)
        .spawn()
        .map(|_| ())
}

/// Restarts the app after an update. On macOS the new instance starts only after this one has
/// exited, so it reuses the pinned Dock icon. Elsewhere this is Tauri's normal restart.
#[tauri::command]
pub fn relaunch_after_update(app: tauri::AppHandle) {
    // Save synchronously: the new instance must find the current window when it starts.
    crate::window_state::save(&app);
    #[cfg(target_os = "macos")]
    {
        let scheduled = std::env::current_exe()
            .map_err(|e| e.to_string())
            .and_then(|exe| {
                let bundle = bundle_root(&exe);
                let args: Vec<std::ffi::OsString> = std::env::args_os().skip(1).collect();
                spawn_waiter(std::process::id(), bundle.as_deref(), &exe, &args)
                    .map_err(|e| e.to_string())
            });
        match scheduled {
            Ok(()) => {
                app.exit(0);
                return;
            }
            Err(e) => {
                eprintln!("could not schedule the relaunch after exit ({e}); using Tauri's restart")
            }
        }
    }
    app.request_restart();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_the_bundle_around_the_executable() {
        assert_eq!(
            bundle_root(Path::new(
                "/Applications/Whimsy.app/Contents/MacOS/whimsical-clone"
            )),
            Some(PathBuf::from("/Applications/Whimsy.app"))
        );
        assert_eq!(
            bundle_root(Path::new(
                "/private/var/folders/x/AppTranslocation/ABC/d/Whimsy.app/Contents/MacOS/whimsical-clone"
            )),
            Some(PathBuf::from(
                "/private/var/folders/x/AppTranslocation/ABC/d/Whimsy.app"
            ))
        );
        // `tauri dev` and plain binaries are not inside a bundle.
        assert_eq!(
            bundle_root(Path::new("/repo/src-tauri/target/debug/whimsical-clone")),
            None
        );
        assert_eq!(
            bundle_root(Path::new("/x/Whimsy.app/Contents/whimsical-clone")),
            None
        );
    }

    /// Runs the waiter against a fake "old instance" (a `sleep`) and a fake app that records when it
    /// was started and whether the old instance was still alive at that moment.
    #[cfg(unix)]
    #[test]
    fn waiter_starts_the_app_only_after_the_old_process_exits() {
        use std::os::unix::fs::PermissionsExt;
        use std::process::Command;
        use std::time::{Duration, Instant};

        let dir = std::env::temp_dir().join(format!("whimsy-relaunch-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let marker = dir.join("started.txt");
        let fake_app = dir.join("fake app");
        std::fs::write(
            &fake_app,
            format!(
                "#!/bin/sh\nif kill -0 \"$OLD_PID\" 2>/dev/null; then s=alive; else s=exited; fi\necho \"$s $*\" > \"{}\"\n",
                marker.display()
            ),
        )
        .unwrap();
        std::fs::set_permissions(&fake_app, std::fs::Permissions::from_mode(0o755)).unwrap();

        let mut old = Command::new("sleep").arg("1").spawn().unwrap();
        let old_pid = old.id();
        // SAFETY: the child is a fresh process that does not read this variable before exec of `sleep`.
        unsafe { std::env::set_var("OLD_PID", old_pid.to_string()) };

        // No bundle: the waiter falls back to running the executable, which is the fake app here.
        spawn_waiter(
            old_pid,
            None,
            &fake_app,
            &["--flag".into(), "two words".into()],
        )
        .unwrap();

        // While the old instance lives, nothing must be started.
        std::thread::sleep(Duration::from_millis(400));
        assert!(
            !marker.exists(),
            "the new instance started while the old one was still alive"
        );

        old.wait().unwrap();
        let start = Instant::now();
        while !marker.exists() && start.elapsed() < Duration::from_secs(8) {
            std::thread::sleep(Duration::from_millis(50));
        }
        let recorded = std::fs::read_to_string(&marker).expect("the waiter never started the app");
        assert_eq!(recorded.trim(), "exited --flag two words");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[cfg(unix)]
    #[test]
    fn waiter_keeps_waiting_when_the_old_process_lives_longer_than_ten_seconds() {
        use std::os::unix::fs::PermissionsExt;
        use std::process::Command;
        use std::time::{Duration, Instant};

        let dir =
            std::env::temp_dir().join(format!("whimsy-relaunch-slow-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let marker = dir.join("started.txt");
        let fake_app = dir.join("fake app");
        std::fs::write(
            &fake_app,
            "#!/bin/sh\nif kill -0 \"$1\" 2>/dev/null; then s=alive; else s=exited; fi\necho \"$s\" > \"$2\"\n",
        )
        .unwrap();
        std::fs::set_permissions(&fake_app, std::fs::Permissions::from_mode(0o755)).unwrap();

        let mut old = Command::new("sleep").arg("60").spawn().unwrap();
        let spawned = spawn_waiter(
            old.id(),
            None,
            &fake_app,
            &[old.id().to_string().into(), marker.clone().into_os_string()],
        );
        if let Err(err) = spawned {
            let _ = old.kill();
            let _ = old.wait();
            let _ = std::fs::remove_dir_all(&dir);
            panic!("could not start the waiter: {err}");
        }

        let start = Instant::now();
        let mut started_early = false;
        while start.elapsed() < Duration::from_secs(11) {
            if marker.exists() {
                started_early = true;
                break;
            }
            std::thread::sleep(Duration::from_millis(50));
        }

        let _ = old.kill();
        old.wait().unwrap();

        let start = Instant::now();
        while !marker.exists() && start.elapsed() < Duration::from_secs(8) {
            std::thread::sleep(Duration::from_millis(50));
        }
        std::thread::sleep(Duration::from_millis(100));
        let recorded = std::fs::read_to_string(&marker);
        let _ = std::fs::remove_dir_all(&dir);

        assert!(
            !started_early,
            "the new instance started while the old one was still alive after several seconds"
        );
        assert_eq!(
            recorded.expect("the waiter never started the app").trim(),
            "exited"
        );
    }
}
