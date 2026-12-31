//! View menu preference: show a hand cursor over interactive elements. On by default.

use std::path::PathBuf;
use std::sync::Mutex;
use tauri::menu::CheckMenuItem;
use tauri::{AppHandle, Manager, Runtime};

pub const ID: &str = "pointer-cursor";

#[derive(Clone, Copy, serde::Serialize)]
pub struct Preference {
    enabled: bool,
    revision: u64,
}

pub struct PointerCursor<R: Runtime> {
    item: CheckMenuItem<R>,
    preference: Mutex<Preference>,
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
        preference: Mutex::new(Preference {
            enabled,
            revision: 0,
        }),
    });
    Ok(item)
}

fn set<R: Runtime>(app: &AppHandle<R>, requested: Option<bool>) -> Result<Preference, String> {
    let state = app.state::<PointerCursor<R>>();
    let snapshot = {
        let mut current = state.preference.lock().unwrap();
        let enabled = requested.unwrap_or(!current.enabled);
        let result = (|| {
            let p = store_path(app).ok_or_else(|| "App data folder unavailable".to_string())?;
            if let Some(d) = p.parent() {
                std::fs::create_dir_all(d).map_err(|e| e.to_string())?;
            }
            std::fs::write(p, if enabled { "on" } else { "off" }).map_err(|e| e.to_string())
        })();
        if result.is_ok() {
            current.enabled = enabled;
            current.revision += 1;
        }
        let _ = state.item.set_checked(current.enabled);
        result?;
        *current
    };
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.eval(format!(
            "window.dispatchEvent(new CustomEvent('whimsy-pointer-cursor', {{ detail: {{ enabled: {}, revision: {} }} }}))",
            snapshot.enabled, snapshot.revision
        ));
    }
    Ok(snapshot)
}

pub fn on_menu<R: Runtime>(app: &AppHandle<R>, id: &str) -> bool {
    if id != ID {
        return false;
    }
    if let Err(e) = set(app, None) {
        eprintln!("Could not save pointer cursor preference: {e}");
    }
    true
}

#[tauri::command]
pub fn pointer_cursor_get(app: AppHandle) -> Preference {
    *app.state::<PointerCursor<tauri::Wry>>()
        .preference
        .lock()
        .unwrap()
}

#[tauri::command]
pub fn pointer_cursor_set(app: AppHandle, enabled: bool) -> Result<Preference, String> {
    set(&app, Some(enabled))
}

#[tauri::command]
pub fn pointer_cursor_toggle(app: AppHandle) -> Result<Preference, String> {
    set(&app, None)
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
