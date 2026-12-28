mod fsops;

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
        .setup(|app| {
            // In-app updates (GitHub Releases). Desktop only; verifies downloads with the updater public key.
            #[cfg(desktop)]
            app.handle().plugin(tauri_plugin_updater::Builder::new().build())?;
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
            open_url
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
