//! View menu preference: show a hand cursor over interactive elements. On by default.

use std::path::PathBuf;
use std::sync::Mutex;
use tauri::menu::CheckMenuItem;
use tauri::{AppHandle, Manager, Runtime};

pub const ID: &str = "pointer-cursor";

pub struct PointerCursor<R: Runtime> {
    item: CheckMenuItem<R>,
    enabled: Mutex<bool>,
}

fn store_path<R: Runtime>(app: &AppHandle<R>) -> Option<PathBuf> {
    app.path()
        .app_data_dir()
        .ok()
        .map(|d| d.join("pointer-cursor"))
}

fn parse(saved: Option<&str>) -> bool {
    saved.map(str::trim) != Some("off")
}

pub fn menu_item<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<CheckMenuItem<R>> {
    let saved = store_path(app).and_then(|p| std::fs::read_to_string(p).ok());
    let enabled = parse(saved.as_deref());
    let item = CheckMenuItem::with_id(
        app,
        ID,
        "Pointer cursor on interactive elements",
        true,
        enabled,
        None::<&str>,
    )?;
    app.manage(PointerCursor {
        item: item.clone(),
        enabled: Mutex::new(enabled),
    });
    Ok(item)
}

fn set<R: Runtime>(app: &AppHandle<R>, enabled: bool) -> Result<bool, String> {
    let state = app.state::<PointerCursor<R>>();
    {
        let mut current = state.enabled.lock().unwrap();
        let result = (|| {
            let p = store_path(app).ok_or_else(|| "App data folder unavailable".to_string())?;
            if let Some(d) = p.parent() {
                std::fs::create_dir_all(d).map_err(|e| e.to_string())?;
            }
            std::fs::write(p, if enabled { "on" } else { "off" }).map_err(|e| e.to_string())
        })();
        if result.is_ok() {
            *current = enabled;
        }
        let _ = state.item.set_checked(*current);
        result?;
    }
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.eval(format!(
            "window.dispatchEvent(new CustomEvent('whimsy-pointer-cursor', {{ detail: {enabled} }}))"
        ));
    }
    Ok(enabled)
}

pub fn on_menu<R: Runtime>(app: &AppHandle<R>, id: &str) -> bool {
    if id != ID {
        return false;
    }
    let next = !*app.state::<PointerCursor<R>>().enabled.lock().unwrap();
    if let Err(e) = set(app, next) {
        eprintln!("Could not save pointer cursor preference: {e}");
    }
    true
}

#[tauri::command]
pub fn pointer_cursor_get(app: AppHandle) -> bool {
    *app.state::<PointerCursor<tauri::Wry>>()
        .enabled
        .lock()
        .unwrap()
}

#[tauri::command]
pub fn pointer_cursor_set(app: AppHandle, enabled: bool) -> Result<bool, String> {
    set(&app, enabled)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn enabled_unless_saved_as_off() {
        assert!(parse(None));
        assert!(parse(Some("on")));
        assert!(parse(Some("unknown")));
        assert!(!parse(Some("off\n")));
    }
}
