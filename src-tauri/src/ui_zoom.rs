//! UI zoom (⌘+ / ⌘− / ⌘0): scales the whole app interface through the webview's page zoom,
//! like Safari and other macOS apps. The level is kept in `ui-zoom` in the app data folder so it
//! survives relaunches. Canvas zoom (plain = / −, pinch) is separate and lives in the frontend.

use std::path::PathBuf;
use std::sync::Mutex;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::{AppHandle, Manager, Runtime, WebviewWindow};

/// Zoom steps, like the ones browsers use.
pub const STEPS: [f64; 11] = [0.5, 0.67, 0.75, 0.8, 0.9, 1.0, 1.1, 1.25, 1.5, 1.75, 2.0];

pub const ZOOM_IN: &str = "ui-zoom-in";
pub const ZOOM_OUT: &str = "ui-zoom-out";
pub const ZOOM_RESET: &str = "ui-zoom-reset";

static LEVEL: Mutex<f64> = Mutex::new(1.0);

fn nearest_step(level: f64) -> usize {
    let mut best = 0;
    for (i, s) in STEPS.iter().enumerate() {
        if (s - level).abs() < (STEPS[best] - level).abs() {
            best = i;
        }
    }
    best
}

/// Next step up (dir > 0), down (dir < 0) or back to 100% (dir == 0), clamped to 50%–200%.
pub fn step(level: f64, dir: i32) -> f64 {
    if dir == 0 {
        return 1.0;
    }
    let i = nearest_step(level) as i32 + dir.signum();
    STEPS[i.clamp(0, STEPS.len() as i32 - 1) as usize]
}

fn store_path<R: Runtime>(app: &AppHandle<R>) -> Option<PathBuf> {
    app.path().app_data_dir().ok().map(|d| d.join("ui-zoom"))
}

fn apply<R: Runtime>(window: &WebviewWindow<R>, level: f64) {
    let _ = window.set_zoom(level);
}

fn main_window<R: Runtime>(app: &AppHandle<R>) -> Option<WebviewWindow<R>> {
    app.get_webview_window("main")
}

/// Restores the saved level (called once the window exists).
pub fn restore<R: Runtime>(app: &AppHandle<R>) {
    let saved = store_path(app)
        .and_then(|p| std::fs::read_to_string(p).ok())
        .and_then(|s| s.trim().parse::<f64>().ok())
        .filter(|v| v.is_finite() && *v >= 0.5 && *v <= 2.0)
        .map(|v| STEPS[nearest_step(v)])
        .unwrap_or(1.0);
    *LEVEL.lock().unwrap() = saved;
    if saved != 1.0 {
        if let Some(w) = main_window(app) {
            apply(&w, saved);
        }
    }
}

fn change<R: Runtime>(app: &AppHandle<R>, dir: i32) -> f64 {
    let next = {
        let mut l = LEVEL.lock().unwrap();
        *l = step(*l, dir);
        *l
    };
    if let Some(w) = main_window(app) {
        apply(&w, next);
    }
    if let Some(p) = store_path(app) {
        if let Some(d) = p.parent() {
            let _ = std::fs::create_dir_all(d);
        }
        let _ = std::fs::write(p, format!("{next}"));
    }
    next
}

/// Handles the View menu items. Returns true if the event was a zoom item.
pub fn on_menu<R: Runtime>(app: &AppHandle<R>, id: &str) -> bool {
    match id {
        ZOOM_IN => {
            change(app, 1);
        }
        ZOOM_OUT => {
            change(app, -1);
        }
        ZOOM_RESET => {
            change(app, 0);
        }
        _ => return false,
    }
    true
}

/// The default macOS menu (app, File, Edit with copy/paste, View, Window, Help) plus
/// Zoom In / Zoom Out / Actual Size in View.
pub fn build_menu<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<Menu<R>> {
    let menu = Menu::default(app)?;
    let zoom_in = MenuItem::with_id(app, ZOOM_IN, "Zoom In", true, Some("CmdOrCtrl+="))?;
    let zoom_out = MenuItem::with_id(app, ZOOM_OUT, "Zoom Out", true, Some("CmdOrCtrl+-"))?;
    let actual = MenuItem::with_id(app, ZOOM_RESET, "Actual Size", true, Some("CmdOrCtrl+0"))?;
    let sep = PredefinedMenuItem::separator(app)?;
    let pointer = crate::pointer_cursor::menu_item(app)?;
    let pointer_sep = PredefinedMenuItem::separator(app)?;
    let mut placed = false;
    for item in menu.items()? {
        if let Some(sub) = item.as_submenu() {
            if sub.text()? == "View" {
                sub.prepend(&sep)?;
                sub.prepend(&actual)?;
                sub.prepend(&zoom_out)?;
                sub.prepend(&zoom_in)?;
                sub.insert(&pointer_sep, 3)?;
                sub.insert(&pointer, 4)?;
                placed = true;
            }
        }
    }
    if !placed {
        // Non-macOS default menus have no View menu: add one.
        let view = tauri::menu::Submenu::with_items(app, "View", true, &[&zoom_in, &zoom_out, &actual, &pointer_sep, &pointer])?;
        menu.append(&view)?;
    }
    Ok(menu)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn steps_up_and_down_between_half_and_double() {
        assert_eq!(step(1.0, 1), 1.1);
        assert_eq!(step(1.1, 1), 1.25);
        assert_eq!(step(1.0, -1), 0.9);
        assert_eq!(step(2.0, 1), 2.0);
        assert_eq!(step(0.5, -1), 0.5);
        assert_eq!(step(1.75, 0), 1.0);
    }

    #[test]
    fn snaps_odd_saved_values_to_the_nearest_step() {
        assert_eq!(step(1.22, 1), 1.5);
        assert_eq!(step(0.66, -1), 0.5);
    }
}

/// Keyboard ⌘+ / ⌘− / ⌘0 from the frontend, for key combinations the menu accelerator doesn't catch
/// (e.g. ⌘⇧= for "+", or keyboard layouts where +/− sit on other keys).
#[tauri::command]
pub fn ui_zoom_step(app: AppHandle, dir: i32) -> f64 {
    change(&app, dir)
}

#[tauri::command]
pub fn ui_zoom_get() -> f64 {
    *LEVEL.lock().unwrap()
}
