mod fsops;
mod pointer_cursor;
mod relaunch;
mod ui_zoom;
mod window_state;

use base64::{engine::general_purpose::STANDARD as B64, Engine};
use std::path::{Path, PathBuf};
use std::time::Duration;
use tauri::Manager;

fn err(path: &Path, e: std::io::Error) -> String {
    fsops::classify(path, &e)
}

#[tauri::command]
fn app_data_dir(app: tauri::AppHandle) -> Result<String, String> {
    let dir = app.path().app_data_dir().map_err(|e| format!("Io: {e}"))?;
    std::fs::create_dir_all(&dir).map_err(|e| err(&dir, e))?;
    Ok(dir.to_string_lossy().into_owned())
}

#[tauri::command]
async fn fs_read_text(path: String) -> Result<String, String> {
    let p = PathBuf::from(&path);
    tauri::async_runtime::spawn_blocking(move || std::fs::read_to_string(&p).map_err(|e| err(&p, e)))
        .await
        .map_err(|e| format!("Io: {e}"))?
}

#[tauri::command]
async fn fs_read_base64(path: String) -> Result<String, String> {
    let p = PathBuf::from(&path);
    tauri::async_runtime::spawn_blocking(move || std::fs::read(&p).map(|b| B64.encode(b)).map_err(|e| err(&p, e)))
        .await
        .map_err(|e| format!("Io: {e}"))?
}

#[tauri::command]
async fn fs_write_text_atomic(path: String, contents: String) -> Result<(), String> {
    let p = PathBuf::from(&path);
    tauri::async_runtime::spawn_blocking(move || fsops::atomic_write(&p, contents.as_bytes()).map_err(|e| err(&p, e)))
        .await
        .map_err(|e| format!("Io: {e}"))?
}

#[tauri::command]
async fn fs_write_base64_atomic(path: String, data: String) -> Result<(), String> {
    let p = PathBuf::from(&path);
    let bytes = B64.decode(data).map_err(|e| format!("Io: {e}"))?;
    tauri::async_runtime::spawn_blocking(move || fsops::atomic_write(&p, &bytes).map_err(|e| err(&p, e)))
        .await
        .map_err(|e| format!("Io: {e}"))?
}

#[tauri::command]
async fn fs_status(path: String) -> Result<String, String> {
    let p = PathBuf::from(&path);
    tauri::async_runtime::spawn_blocking(move || fsops::path_status(&p, Duration::from_secs(3)).to_string())
        .await
        .map_err(|e| format!("Io: {e}"))
}

#[tauri::command]
async fn fs_remove(path: String) -> Result<(), String> {
    let p = PathBuf::from(&path);
    tauri::async_runtime::spawn_blocking(move || match std::fs::remove_file(&p) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(err(&p, e)),
    })
    .await
    .map_err(|e| format!("Io: {e}"))?
}

#[tauri::command]
async fn fs_move(from: String, to: String) -> Result<(), String> {
    let (a, b) = (PathBuf::from(&from), PathBuf::from(&to));
    tauri::async_runtime::spawn_blocking(move || fsops::move_file(&a, &b).map_err(|e| err(&b, e)))
        .await
        .map_err(|e| format!("Io: {e}"))?
}

#[tauri::command]
async fn fs_cleanup_temp(dir: String) -> Result<usize, String> {
    let d = PathBuf::from(&dir);
    tauri::async_runtime::spawn_blocking(move || fsops::cleanup_temp_files(&d).map_err(|e| err(&d, e)))
        .await
        .map_err(|e| format!("Io: {e}"))?
}

/// "Show in Finder": opens Finder with the board file selected. If the file is gone (moved or deleted),
/// opens the folder it was in instead.
///
/// Async, and the existence checks run on a helper thread with a timeout: a board saved on a NAS that
/// stopped responding must not freeze the window (same approach as `fs_status`).
#[tauri::command]
async fn reveal_in_finder(path: String) -> Result<(), String> {
    let p = PathBuf::from(&path);
    let probe = p.clone();
    let (tx, rx) = std::sync::mpsc::channel();
    std::thread::spawn(move || {
        let exists = probe.exists();
        let parent = probe.parent().map(|d| d.exists()).unwrap_or(false);
        let _ = tx.send((exists, parent));
    });
    // On timeout the volume is not answering: still ask Finder to reveal it rather than block here.
    let (exists, parent) = tauri::async_runtime::spawn_blocking(move || rx.recv_timeout(Duration::from_secs(3)))
        .await
        .map_err(|e| format!("Io: {e}"))?
        .unwrap_or((true, true));
    #[cfg(target_os = "macos")]
    {
        let mut cmd = std::process::Command::new("open");
        if exists {
            cmd.arg("-R").arg(&p);
        } else if parent {
            cmd.arg(p.parent().unwrap_or(&p));
        } else {
            return Err(format!("NotFound: {path}"));
        }
        cmd.spawn().map(|_| ()).map_err(|e| format!("Io: {e}"))
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = exists;
        let dir = p.parent().map(|d| d.to_path_buf());
        match dir {
            Some(d) if parent => std::process::Command::new("xdg-open")
                .arg(d)
                .spawn()
                .map(|_| ())
                .map_err(|e| format!("Io: {e}")),
            _ => Err(format!("NotFound: {path}")),
        }
    }
}

/// Opens an element's web link in the default browser or mail app. Only http(s) and mailto links.
#[tauri::command]
fn open_url(url: String) -> Result<(), String> {
    let lower = url.to_ascii_lowercase();
    if !(lower.starts_with("https://") || lower.starts_with("http://") || lower.starts_with("mailto:")) {
        return Err("Only web and mail links can be opened".into());
    }
    #[cfg(target_os = "macos")]
    let mut cmd = std::process::Command::new("open");
    #[cfg(target_os = "windows")]
    let mut cmd = {
        let mut c = std::process::Command::new("rundll32");
        c.arg("url.dll,FileProtocolHandler");
        c
    };
    #[cfg(all(unix, not(target_os = "macos")))]
    let mut cmd = std::process::Command::new("xdg-open");
    cmd.arg(&url).spawn().map(|_| ()).map_err(|e| format!("Io: {e}"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .plugin(window_state::plugin())
        .menu(ui_zoom::build_menu)
        .on_menu_event(|app, event| {
            if !ui_zoom::on_menu(app, event.id().as_ref()) {
                pointer_cursor::on_menu(app, event.id().as_ref());
            }
        })
        .setup(|app| {
            // In-app updates (GitHub Releases). Desktop only; verifies downloads with the updater public key.
            #[cfg(desktop)]
            app.handle().plugin(tauri_plugin_updater::Builder::new().build())?;
            ui_zoom::restore(app.handle());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            app_data_dir,
            fs_read_text,
            fs_read_base64,
            fs_write_text_atomic,
            fs_write_base64_atomic,
            fs_status,
            fs_remove,
            fs_move,
            fs_cleanup_temp,
            open_url,
            reveal_in_finder,
            ui_zoom::ui_zoom_step,
            ui_zoom::ui_zoom_get,
            pointer_cursor::pointer_cursor_get,
            pointer_cursor::pointer_cursor_set,
            pointer_cursor::pointer_cursor_toggle,
            relaunch::relaunch_after_update
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
