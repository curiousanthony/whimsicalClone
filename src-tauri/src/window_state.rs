//! Opens every window zoomed to fill the visible area of the last used screen, or in native full
//! screen if that is how the user left it. The normal size is kept for when the user leaves zoom.
//!
//! Stored in `window-state.json` in the app data folder. macOS values are in logical points,
//! because that is the one coordinate space shared by Mac displays with different scale factors.
//! The window starts hidden (tauri.conf.json) and is shown only once its geometry is restored.

use std::collections::{BTreeMap, HashMap};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, LogicalPosition, LogicalSize, Manager, Monitor, PhysicalPosition, PhysicalSize, RunEvent, Runtime, Window, WindowEvent};

const MIN_WIDTH: f64 = 900.0;
const MIN_HEIGHT: f64 = 600.0;
const FIRST_LAUNCH_FRACTION: f64 = 0.92;
const RESTORE_TIMEOUT: Duration = Duration::from_secs(6);

#[derive(Clone, Copy, Debug, Default, Serialize, Deserialize, PartialEq)]
struct Frame {
    x: f64,
    y: f64,
    width: f64,
    height: f64,
}

impl Frame {
    fn new(x: f64, y: f64, width: f64, height: f64) -> Self {
        Self { x, y, width, height }
    }
    fn right(self) -> f64 {
        self.x + self.width
    }
    fn bottom(self) -> f64 {
        self.y + self.height
    }
    fn valid(self) -> bool {
        [self.x, self.y, self.width, self.height].iter().all(|v| v.is_finite())
            && self.width > 0.0
            && self.height > 0.0
            && self.width < 100_000.0
            && self.height < 100_000.0
            && self.x.abs() < 1_000_000.0
            && self.y.abs() < 1_000_000.0
    }
    fn overlap(self, other: Frame) -> (f64, f64) {
        (
            (self.right().min(other.right()) - self.x.max(other.x)).max(0.0),
            (self.bottom().min(other.bottom()) - self.y.max(other.y)).max(0.0),
        )
    }
    fn intersection(self, other: Frame) -> f64 {
        let (w, h) = self.overlap(other);
        w * h
    }
    fn outer(self, d: Decoration) -> Frame {
        Frame::new(self.x, self.y, self.width + d.width, self.height + d.height)
    }
}

/// Difference between the outer window and the content size that `set_size` takes.
#[derive(Clone, Copy, Debug, Default, Serialize, Deserialize, PartialEq)]
struct Decoration {
    width: f64,
    height: f64,
}

#[derive(Clone, Copy, Debug, Default, Serialize, Deserialize, PartialEq)]
struct Screen {
    full: Frame,
    work: Frame,
    /// Coordinate units per logical point: 1 on macOS, the scale factor elsewhere.
    unit: f64,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
struct Saved {
    /// Position and content size of the normal window, which it returns to after zoom or full screen.
    normal: Frame,
    #[serde(default)]
    decoration: Decoration,
    #[serde(default)]
    maximized: bool,
    #[serde(default)]
    fullscreen: bool,
    /// Last visible geometry while zoomed.
    #[serde(default)]
    zoomed: Option<Frame>,
}

struct Snapshot {
    frame: Frame,
    decoration: Decoration,
    maximized: bool,
    fullscreen: bool,
    minimized: bool,
}

fn best_screen(frame: Frame, screens: &[Screen]) -> Option<usize> {
    let mut best = None;
    let mut area = 0.0;
    for (i, s) in screens.iter().enumerate() {
        let a = frame.intersection(s.full);
        if a > area {
            area = a;
            best = Some(i);
        }
    }
    best
}

fn fitted_size(width: f64, height: f64, d: Decoration, s: Screen) -> (f64, f64) {
    let max_w = (s.work.width - d.width).max(1.0);
    let max_h = (s.work.height - d.height).max(1.0);
    let min_w = (MIN_WIDTH * s.unit).min(max_w);
    let min_h = (MIN_HEIGHT * s.unit).min(max_h);
    (width.clamp(min_w, max_w), height.clamp(min_h, max_h))
}

fn centered(width: f64, height: f64, d: Decoration, s: Screen) -> Frame {
    let (width, height) = fitted_size(width, height, d, s);
    Frame::new(
        (s.work.x + (s.work.width - width - d.width).max(0.0) / 2.0).round(),
        (s.work.y + (s.work.height - height - d.height).max(0.0) / 2.0).round(),
        width,
        height,
    )
}

/// First launch: a large window filling most of the usable screen, below the menu bar and clear of the Dock.
fn first_launch(s: Screen, d: Decoration) -> Frame {
    centered(
        (s.work.width * FIRST_LAUNCH_FRACTION).round() - d.width,
        (s.work.height * FIRST_LAUNCH_FRACTION).round() - d.height,
        d,
        s,
    )
}

/// Keeps a saved window where the user left it when it is still reachable; otherwise makes it fully visible.
fn visible_frame(frame: Frame, d: Decoration, screens: &[Screen], primary: usize) -> Frame {
    if screens.is_empty() {
        return frame;
    }
    let outer = frame.outer(d);
    let tolerance = 2.0;

    for s in screens {
        let w = s.work;
        let contained = outer.x >= w.x - tolerance
            && outer.y >= w.y - tolerance
            && outer.right() <= w.right() + tolerance
            && outer.bottom() <= w.bottom() + tolerance;
        if contained {
            let (width, height) = fitted_size(frame.width, frame.height, d, *s);
            if (width - frame.width).abs() <= tolerance && (height - frame.height).abs() <= tolerance {
                return frame;
            }
            break;
        }
    }

    // A window deliberately placed across two displays stays there if all of it, and its title bar, is visible.
    let spanning = screens.iter().filter(|s| outer.intersection(s.work) > 0.0).count() > 1;
    if spanning {
        let visible: f64 = screens.iter().map(|s| outer.intersection(s.work)).sum();
        let reachable = screens.iter().any(|s| {
            let title = Frame::new(frame.x, frame.y, outer.width, 28.0 * s.unit);
            let (w, h) = title.overlap(s.work);
            w >= (120.0 * s.unit).min(outer.width) && h >= title.height - tolerance
        });
        let best = best_screen(outer, screens).unwrap_or(primary);
        let s = screens[best];
        if reachable
            && visible >= outer.width * outer.height * 0.98
            && frame.width >= MIN_WIDTH * s.unit - tolerance
            && frame.height >= MIN_HEIGHT * s.unit - tolerance
        {
            return frame;
        }
    }

    match best_screen(outer, screens) {
        Some(i) => {
            let s = screens[i];
            let (width, height) = fitted_size(frame.width, frame.height, d, s);
            let max_x = (s.work.right() - width - d.width).max(s.work.x);
            let max_y = (s.work.bottom() - height - d.height).max(s.work.y);
            Frame::new(frame.x.clamp(s.work.x, max_x), frame.y.clamp(s.work.y, max_y), width, height)
        }
        None => {
            let s = screens[primary.min(screens.len() - 1)];
            centered(frame.width, frame.height, d, s)
        }
    }
}

/// Moves a frame to another display, keeping its relative position.
fn transfer(frame: Frame, d: Decoration, from: Screen, to: Screen) -> Frame {
    let (width, height) = fitted_size(frame.width / from.unit * to.unit, frame.height / from.unit * to.unit, d, to);
    let free_x = (from.work.width - frame.width - d.width).max(0.0);
    let free_y = (from.work.height - frame.height - d.height).max(0.0);
    let rx = if free_x > 0.0 { ((frame.x - from.work.x) / free_x).clamp(0.0, 1.0) } else { 0.5 };
    let ry = if free_y > 0.0 { ((frame.y - from.work.y) / free_y).clamp(0.0, 1.0) } else { 0.5 };
    Frame::new(
        (to.work.x + rx * (to.work.width - width - d.width).max(0.0)).round(),
        (to.work.y + ry * (to.work.height - height - d.height).max(0.0)).round(),
        width,
        height,
    )
}

fn update(saved: &mut Saved, now: &Snapshot, screens: &[Screen]) {
    if now.minimized {
        // Ignore minimized geometry, but keep the actual full-screen mode.
        saved.fullscreen = now.fullscreen;
        return;
    }
    if !now.frame.valid() {
        return;
    }
    saved.fullscreen = now.fullscreen;
    if now.fullscreen || now.maximized {
        // Keep the normal geometry so leaving zoom or full screen returns to it.
        if !now.fullscreen {
            saved.maximized = true;
            saved.zoomed = Some(now.frame);
        }
        // A zoomed or full-screen window can be moved to another display.
        let current = best_screen(now.frame, screens);
        let previous = best_screen(saved.normal.outer(saved.decoration), screens);
        if let Some(c) = current {
            if let Some(p) = previous {
                if c != p {
                    saved.normal = transfer(saved.normal, saved.decoration, screens[p], screens[c]);
                }
            } else {
                saved.normal = centered(saved.normal.width, saved.normal.height, saved.decoration, screens[c]);
            }
        }
        return;
    }
    saved.maximized = false;
    saved.zoomed = None;
    saved.normal = now.frame;
    saved.decoration = now.decoration;
}

fn load(path: &Path) -> BTreeMap<String, Saved> {
    let Some(entries) = std::fs::read(path)
        .ok()
        .and_then(|bytes| serde_json::from_slice::<BTreeMap<String, serde_json::Value>>(&bytes).ok())
    else {
        return BTreeMap::new();
    };
    entries
        .into_iter()
        .filter_map(|(label, value)| {
            let saved: Saved = serde_json::from_value(value).ok()?;
            let d = saved.decoration;
            let decoration_ok = d.width.is_finite() && d.height.is_finite() && (0.0..300.0).contains(&d.width) && (0.0..300.0).contains(&d.height);
            (saved.normal.valid() && decoration_ok).then_some((label, saved))
        })
        .collect()
}


fn factor(scale: f64) -> f64 {
    if cfg!(target_os = "macos") && scale > 0.0 {
        scale
    } else {
        1.0
    }
}

fn screen(m: &Monitor) -> Screen {
    let scale = if m.scale_factor() > 0.0 { m.scale_factor() } else { 1.0 };
    let f = factor(scale);
    let p = m.position();
    let size = m.size();
    let w = m.work_area();
    let full = Frame::new(p.x as f64 / f, p.y as f64 / f, size.width as f64 / f, size.height as f64 / f);
    let work = Frame::new(w.position.x as f64 / f, w.position.y as f64 / f, w.size.width as f64 / f, w.size.height as f64 / f);
    Screen {
        full,
        work: if work.valid() { work } else { full },
        unit: if cfg!(target_os = "macos") { 1.0 } else { scale },
    }
}

fn screens<R: Runtime>(window: &Window<R>) -> (Vec<Screen>, usize) {
    let list: Vec<Screen> = window
        .available_monitors()
        .unwrap_or_default()
        .iter()
        .map(screen)
        .filter(|s| s.full.valid())
        .collect();
    let primary = window
        .primary_monitor()
        .ok()
        .flatten()
        .map(|m| screen(&m))
        .and_then(|p| list.iter().position(|s| s.full == p.full))
        .unwrap_or(0);
    (list, primary)
}

fn snapshot<R: Runtime>(window: &Window<R>) -> tauri::Result<Snapshot> {
    let f = factor(window.scale_factor()?);
    let pos = window.outer_position()?;
    let outer = window.outer_size()?;
    let minimized = window.is_minimized()?;
    let fullscreen = window.is_fullscreen()?;
    let maximized = if fullscreen { false } else { window.is_maximized()? };

    // With an overlay title bar, macOS reports the webview size including the title bar, but
    // set_size takes the content size below it. Use the content size so the window doesn't grow.
    #[cfg(target_os = "macos")]
    let (width, height) = {
        let title = (window.inner_position()?.y - pos.y).max(0) as f64;
        (outer.width as f64, (outer.height as f64 - title).max(0.0))
    };
    #[cfg(not(target_os = "macos"))]
    let (width, height) = {
        let inner = window.inner_size()?;
        (inner.width as f64, inner.height as f64)
    };

    Ok(Snapshot {
        frame: Frame::new(pos.x as f64 / f, pos.y as f64 / f, width / f, height / f),
        decoration: Decoration {
            width: ((outer.width as f64 - width) / f).max(0.0),
            height: ((outer.height as f64 - height) / f).max(0.0),
        },
        maximized,
        fullscreen,
        minimized,
    })
}

fn apply<R: Runtime>(window: &Window<R>, frame: Frame) -> tauri::Result<()> {
    if cfg!(target_os = "macos") {
        window.set_position(LogicalPosition::new(frame.x, frame.y))?;
        window.set_size(LogicalSize::new(frame.width, frame.height))?;
        window.set_position(LogicalPosition::new(frame.x, frame.y))?;
    } else {
        let position = PhysicalPosition::new(frame.x.round() as i32, frame.y.round() as i32);
        window.set_position(position)?;
        window.set_size(PhysicalSize::new(frame.width.round() as u32, frame.height.round() as u32))?;
        window.set_position(position)?;
    }
    Ok(())
}

#[derive(Clone, Copy)]
struct Pending {
    since: Instant,
    maximized: bool,
    fullscreen: bool,
}

#[derive(Default)]
struct Data {
    path: Option<PathBuf>,
    windows: BTreeMap<String, Saved>,
    active: HashMap<String, Option<Pending>>,
    /// Windows that moved or resized and haven't been read since they settled.
    queued: HashMap<String, Instant>,
    /// Native minimum size currently applied to each window, in logical points.
    min_sizes: HashMap<String, (f64, f64)>,
    dirty: bool,
    changed: Option<Instant>,
    first_dirty: Option<Instant>,
    written: Option<Vec<u8>>,
}

#[derive(Default)]
struct Store {
    data: Mutex<Data>,
    write: Mutex<()>,
}

fn lock<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

fn mark(data: &mut Data) {
    let now = Instant::now();
    data.dirty = true;
    data.changed = Some(now);
    if data.first_dirty.is_none() {
        data.first_dirty = Some(now);
    }
}

fn flush<R: Runtime>(app: &AppHandle<R>) {
    let Some(store) = app.try_state::<Store>() else { return };
    // Serialize writes so an older snapshot can never replace a newer one.
    let _writing = lock(&store.write);
    let (path, bytes, unchanged) = {
        let mut data = lock(&store.data);
        if !data.dirty {
            return;
        }
        let Some(path) = data.path.clone() else { return };
        let Ok(bytes) = serde_json::to_vec_pretty(&data.windows) else { return };
        data.dirty = false;
        data.first_dirty = None;
        let unchanged = data.written.as_ref() == Some(&bytes);
        (path, bytes, unchanged)
    };
    if unchanged {
        return;
    }
    match crate::fsops::atomic_write(&path, &bytes) {
        Ok(()) => lock(&store.data).written = Some(bytes),
        Err(e) => {
            eprintln!("could not save the window position and size: {e}");
            mark(&mut lock(&store.data));
        }
    }
}

/// Zoom and full-screen transitions can deliver geometry events before the window reports its
/// new mode. Read the window only after it settles so those intermediate events don't replace
/// the normal size and position.
fn defer<R: Runtime>(app: &AppHandle<R>, label: &str) {
    if let Some(store) = app.try_state::<Store>() {
        let mut data = lock(&store.data);
        if data.active.contains_key(label) {
            data.queued.insert(label.to_string(), Instant::now());
        }
    }
}

fn native_window<R: Runtime>(app: &AppHandle<R>, label: &str) -> Option<Window<R>> {
    app.get_webview_window(label)
        .map(|w| AsRef::<tauri::Webview<R>>::as_ref(&w).window())
}

fn capture<R: Runtime>(window: &Window<R>, closing: bool) {
    let app = window.app_handle();
    let Some(store) = app.try_state::<Store>() else { return };
    let label = window.label().to_string();
    let pending = {
        let mut data = lock(&store.data);
        data.queued.remove(&label);
        match data.active.get(&label) {
            Some(p) => *p,
            None => return,
        }
    };
    let Ok(now) = snapshot(window) else { return };

    let mut done = false;
    if let Some(p) = pending {
        let reached = if p.fullscreen {
            now.fullscreen
        } else if p.maximized {
            now.maximized
        } else {
            true
        };
        if reached {
            done = true;
        } else if closing || p.since.elapsed() < RESTORE_TIMEOUT {
            // macOS enters zoom and full screen asynchronously. Keep what the user had saved.
            if !closing {
                defer(app, &label);
            }
            return;
        } else {
            done = true;
        }
    }

    if !closing && !now.minimized && now.frame.valid() {
        let d = if now.fullscreen { Decoration::default() } else { now.decoration };
        if let Err(e) = sync_minimum(window, now.frame.outer(d), d) {
            eprintln!("could not update the minimum window size: {e}");
        }
    }

    let (list, _) = if now.fullscreen || now.maximized { screens(window) } else { (Vec::new(), 0) };
    let mut data = lock(&store.data);
    if !data.active.contains_key(&label) {
        return;
    }
    if done {
        data.active.insert(label.clone(), None);
    }
    let Some(previous) = data.windows.get(&label) else { return };
    let mut next = previous.clone();
    update(&mut next, &now, &list);
    if &next != previous {
        data.windows.insert(label, next);
        mark(&mut data);
    }
}

/// Saves every open window now. Called before quitting and before restarting after an update.
pub fn save<R: Runtime>(app: &AppHandle<R>) {
    if app.try_state::<Store>().is_none() {
        return;
    }
    for label in app.webview_windows().keys() {
        if let Some(window) = native_window(app, label) {
            capture(&window, true);
        }
    }
    flush(app);
}

/// Every launch starts zoomed on the last used screen. Only native full screen is restored as such.
/// The normal frame remains the size the window returns to when the user leaves zoom.
fn startup_state(
    saved: Option<Saved>,
    initial_decoration: Decoration,
    list: &[Screen],
    current_screen: usize,
    fallback_screen: usize,
) -> Saved {
    let d_initial = initial_decoration;
    let mut state = saved.unwrap_or_else(|| Saved {
        normal: if list.is_empty() {
            Frame::new(0.0, 0.0, 1280.0, 820.0)
        } else {
            first_launch(list[current_screen], d_initial)
        },
        decoration: d_initial,
        maximized: true,
        fullscreen: false,
        zoomed: None,
    });
    state.maximized = true;
    state.zoomed = None;
    if !list.is_empty() {
        let d = if initial_decoration.width + initial_decoration.height > 0.0 {
            initial_decoration
        } else {
            state.decoration
        };
        state.normal = visible_frame(state.normal, d, list, fallback_screen);
        state.decoration = d;
    }
    state
}

fn minimum_size(s: Screen, d: Decoration) -> (f64, f64) {
    (
        MIN_WIDTH.min(((s.work.width - d.width) / s.unit).max(1.0)),
        MIN_HEIGHT.min(((s.work.height - d.height) / s.unit).max(1.0)),
    )
}

/// Allows a window to fit a very small display, and restores the normal minimum on a larger one.
fn sync_minimum<R: Runtime>(window: &Window<R>, frame: Frame, d: Decoration) -> tauri::Result<()> {
    let (list, primary) = screens(window);
    if list.is_empty() {
        return Ok(());
    }
    let target = list[best_screen(frame, &list).unwrap_or(primary)];
    let min = minimum_size(target, d);
    let app = window.app_handle();
    let Some(store) = app.try_state::<Store>() else { return Ok(()) };
    let previous = lock(&store.data)
        .min_sizes
        .get(window.label())
        .copied()
        .unwrap_or((MIN_WIDTH, MIN_HEIGHT));
    if min != previous {
        window.set_min_size(Some(LogicalSize::new(min.0, min.1)))?;
        lock(&store.data).min_sizes.insert(window.label().to_string(), min);
    }
    Ok(())
}

fn restore<R: Runtime>(window: &Window<R>) -> tauri::Result<()> {
    let app = window.app_handle();
    let Some(store) = app.try_state::<Store>() else { return Ok(()) };
    let label = window.label().to_string();
    // Whimsy has one window. Other windows, should any be added, remember their own geometry by label.
    let saved = lock(&store.data).windows.get(&label).cloned();
    let (list, primary) = screens(window);
    let initial = snapshot(window)?;

    let current_screen = window
        .current_monitor()
        .ok()
        .flatten()
        .map(|m| screen(&m))
        .and_then(|m| list.iter().position(|s| s.full == m.full))
        .unwrap_or(primary);

    let state = startup_state(saved, initial.decoration, &list, current_screen, current_screen);
    if !list.is_empty() {
        let d = state.decoration;
        // Keep the normal minimum size, except on a display that is itself smaller than that minimum.
        sync_minimum(window, state.normal.outer(d), d)?;
    }

    // Place the normal window first on the target screen, so leaving zoom returns to this geometry.
    apply(window, state.normal)?;

    let pending = Some(Pending {
        since: Instant::now(),
        maximized: true,
        fullscreen: state.fullscreen,
    });
    {
        let mut data = lock(&store.data);
        data.windows.insert(label.clone(), state);
        data.active.insert(label, pending);
        mark(&mut data);
    }
    Ok(())
}

fn reveal<R: Runtime>(window: &Window<R>, fullscreen: bool) {
    // Only the main window is configured hidden; don't reveal other windows that were created hidden on purpose.
    if window.label() == "main" {
        if let Err(e) = window.show() {
            eprintln!("could not show the window: {e}");
        }
        let _ = window.set_focus();
    }
    if !fullscreen && window.is_maximized().unwrap_or(false) {
        capture(window, false);
    }
    if fullscreen {
        if let Err(e) = window.set_fullscreen(true) {
            eprintln!("could not restore full screen: {e}");
        }
    }
}

fn show_restored<R: Runtime>(window: &Window<R>) {
    let app = window.app_handle();
    let fullscreen = app
        .try_state::<Store>()
        .and_then(|store| lock(&store.data).windows.get(window.label()).map(|s| s.fullscreen))
        .unwrap_or(false);

    if let Err(e) = window.maximize() {
        eprintln!("could not zoom the window: {e}");
    }

    // macOS zooms asynchronously. Keep the window hidden until it has zoomed, and enter full
    // screen only afterwards so leaving full screen returns to the zoomed window.
    #[cfg(target_os = "macos")]
    {
        let handle = app.clone();
        let label = window.label().to_string();
        std::thread::spawn(move || {
            let start = Instant::now();
            loop {
                std::thread::sleep(Duration::from_millis(30));
                let (tx, rx) = std::sync::mpsc::channel();
                let h = handle.clone();
                let l = label.clone();
                let expired = start.elapsed() >= Duration::from_millis(1000);
                let sent = handle.run_on_main_thread(move || {
                    let Some(w) = native_window(&h, &l) else {
                        let _ = tx.send(true);
                        return;
                    };
                    if expired || w.is_maximized().unwrap_or(false) {
                        reveal(&w, fullscreen);
                        let _ = tx.send(true);
                    } else {
                        let _ = tx.send(false);
                    }
                });
                if sent.is_err() {
                    break;
                }
                match rx.recv_timeout(Duration::from_secs(2)) {
                    Ok(false) => continue,
                    Ok(true) => break,
                    Err(_) => {
                        // Never leave the main window hidden if the main loop was slow.
                        let h = handle.clone();
                        let l = label.clone();
                        let _ = handle.run_on_main_thread(move || {
                            if let Some(w) = native_window(&h, &l) {
                                if !w.is_visible().unwrap_or(false) {
                                    reveal(&w, fullscreen);
                                }
                            }
                        });
                        break;
                    }
                }
            }
        });
        return;
    }

    #[cfg(not(target_os = "macos"))]
    reveal(window, fullscreen);
}

pub fn plugin<R: Runtime>() -> tauri::plugin::TauriPlugin<R> {
    tauri::plugin::Builder::new("whimsy-window-state")
        .setup(|app, _| {
            let path = app.path().app_data_dir().ok().map(|d| d.join("window-state.json"));
            let windows = path.as_deref().map(load).unwrap_or_default();
            app.manage(Store {
                data: Mutex::new(Data {
                    path,
                    windows,
                    ..Data::default()
                }),
                write: Mutex::new(()),
            });

            // Also write shortly after moving or resizing, so a crash or a sudden shutdown loses nothing.
            let handle = app.clone();
            std::thread::spawn(move || loop {
                std::thread::sleep(Duration::from_millis(250));
                let Some(store) = handle.try_state::<Store>() else { break };
                let settled: Vec<String> = {
                    let data = lock(&store.data);
                    data.queued.iter()
                        .filter(|(_, t)| t.elapsed() >= Duration::from_millis(400))
                        .map(|(label, _)| label.clone())
                        .collect()
                };
                if !settled.is_empty() {
                    let h = handle.clone();
                    let _ = handle.run_on_main_thread(move || {
                        for label in settled {
                            let Some(store) = h.try_state::<Store>() else { return };
                            let ready = lock(&store.data).queued.get(&label)
                                .is_some_and(|t| t.elapsed() >= Duration::from_millis(400));
                            if ready {
                                if let Some(window) = native_window(&h, &label) {
                                    capture(&window, false);
                                }
                            }
                        }
                    });
                }
                let due = {
                    let data = lock(&store.data);
                    data.dirty
                        && (data.changed.is_some_and(|t| t.elapsed() >= Duration::from_millis(500))
                            || data.first_dirty.is_some_and(|t| t.elapsed() >= Duration::from_secs(2)))
                };
                if due {
                    flush(&handle);
                }
            });
            Ok(())
        })
        .on_window_ready(|window| {
            let app = window.app_handle().clone();
            let known = app
                .config()
                .app
                .windows
                .iter()
                .any(|w| w.label == window.label());
            if !known {
                return;
            }
            if let Err(e) = restore(&window) {
                eprintln!("could not restore the window position and size: {e}");
            }
            show_restored(&window);
        })
        .on_event(|app, event| match event {
            RunEvent::WindowEvent { label, event, .. } => match event {
                WindowEvent::Resized(_) | WindowEvent::Moved(_) | WindowEvent::ScaleFactorChanged { .. } | WindowEvent::Focused(_) => {
                    defer(app, label);
                }
                WindowEvent::CloseRequested { .. } => {
                    if let Some(window) = native_window(app, label) {
                        capture(&window, true);
                    }
                    flush(app);
                }
                WindowEvent::Destroyed => {
                    if let Some(store) = app.try_state::<Store>() {
                        let mut data = lock(&store.data);
                        data.active.remove(label);
                        data.queued.remove(label);
                    }
                    flush(app);
                }
                _ => {}
            },
            RunEvent::ExitRequested { .. } | RunEvent::Exit => save(app),
            _ => {}
        })
        .build()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mac(x: f64, y: f64, width: f64, height: f64) -> Screen {
        Screen {
            full: Frame::new(x, y, width, height),
            work: Frame::new(x, y + 25.0, width, height - 85.0),
            unit: 1.0,
        }
    }

    fn title() -> Decoration {
        Decoration { width: 0.0, height: 28.0 }
    }

    fn assert_inside(f: Frame, d: Decoration, s: Screen) {
        let o = f.outer(d);
        assert!(
            o.x >= s.work.x && o.y >= s.work.y && o.right() <= s.work.right() && o.bottom() <= s.work.bottom(),
            "{:?} is outside {:?}", o, s.work
        );
    }

    fn normal(frame: Frame) -> Snapshot {
        Snapshot { frame, decoration: title(), maximized: false, fullscreen: false, minimized: false }
    }

    fn saved(frame: Frame) -> Saved {
        Saved { normal: frame, decoration: title(), maximized: false, fullscreen: false, zoomed: None }
    }

    #[test]
    fn first_launch_fills_most_of_the_usable_screen() {
        let s = mac(0.0, 0.0, 1512.0, 982.0);
        let d = title();
        let f = first_launch(s, d);
        assert_inside(f, d, s);
        let o = f.outer(d);
        assert!(o.width >= s.work.width * 0.9);
        assert!(o.height >= s.work.height * 0.9);
        assert!(((o.x - s.work.x) - (s.work.right() - o.right())).abs() <= 1.0);
        assert!(((o.y - s.work.y) - (s.work.bottom() - o.bottom())).abs() <= 1.0);
    }

    #[test]
    fn first_launch_respects_minimum_size_and_very_small_screens() {
        let d = Decoration::default();
        let small = mac(0.0, 0.0, 920.0, 720.0);
        let f = first_launch(small, d);
        assert_eq!(f.width, MIN_WIDTH);
        assert!(f.height >= MIN_HEIGHT);
        assert_inside(f, d, small);

        let tiny = mac(0.0, 0.0, 800.0, 600.0);
        let f = first_launch(tiny, d);
        assert_inside(f, d, tiny);
    }

    #[test]
    fn restores_exact_geometry_on_primary_and_secondary_displays() {
        let screens = [mac(0.0, 0.0, 1512.0, 982.0), mac(-1920.0, -100.0, 1920.0, 1080.0)];
        for f in [
            Frame::new(100.0, 80.0, 1100.0, 700.0),
            Frame::new(-1800.0, 0.0, 1400.0, 800.0),
        ] {
            assert_eq!(visible_frame(f, title(), &screens, 0), f);
        }
    }

    #[test]
    fn unplugged_display_moves_window_to_primary_screen() {
        let primary = mac(0.0, 0.0, 1512.0, 982.0);
        let secondary = mac(1512.0, 0.0, 2560.0, 1440.0);
        let f = Frame::new(1600.0, 100.0, 2300.0, 1200.0);
        assert_eq!(visible_frame(f, title(), &[primary, secondary], 0), f);

        let restored = visible_frame(f, title(), &[primary], 0);
        assert_inside(restored, title(), primary);
        assert_eq!(restored.width, primary.work.width);
        assert_eq!(restored.height, primary.work.height - title().height);

        let left = visible_frame(Frame::new(-1800.0, 0.0, 1200.0, 700.0), title(), &[primary], 0);
        assert_inside(left, title(), primary);
        assert_eq!((left.width, left.height), (1200.0, 700.0));
    }

    #[test]
    fn smaller_resolution_shrinks_and_moves_window_into_view() {
        let s = mac(0.0, 0.0, 1280.0, 800.0);
        let f = visible_frame(Frame::new(200.0, 100.0, 2400.0, 1400.0), title(), &[s], 0);
        assert_inside(f, title(), s);
    }

    #[test]
    fn partially_visible_window_and_hidden_title_bar_are_brought_back() {
        let s = mac(0.0, 0.0, 1512.0, 982.0);
        for f in [
            Frame::new(1400.0, 800.0, 1000.0, 650.0),
            Frame::new(100.0, -20.0, 1000.0, 650.0),
            Frame::new(-500.0, 100.0, 1000.0, 650.0),
        ] {
            assert_inside(visible_frame(f, title(), &[s], 0), title(), s);
        }
    }

    #[test]
    fn window_spanning_two_displays_stays_until_one_is_removed() {
        let a = mac(0.0, 0.0, 1512.0, 982.0);
        let b = mac(1512.0, 0.0, 1920.0, 1080.0);
        let f = Frame::new(1000.0, 100.0, 1100.0, 700.0);
        assert_eq!(visible_frame(f, title(), &[a, b], 0), f);
        assert_inside(visible_frame(f, title(), &[a], 0), title(), a);
    }

    #[test]
    fn saved_window_below_minimum_is_enlarged() {
        let s = mac(0.0, 0.0, 1512.0, 982.0);
        let f = visible_frame(Frame::new(100.0, 100.0, 400.0, 300.0), title(), &[s], 0);
        assert_eq!((f.width, f.height), (MIN_WIDTH, MIN_HEIGHT));
        assert_inside(f, title(), s);
    }

    #[test]
    fn no_detected_displays_keeps_saved_geometry() {
        let f = Frame::new(100.0, 100.0, 1000.0, 700.0);
        assert_eq!(visible_frame(f, title(), &[], 0), f);
    }

    #[test]
    fn zoom_fullscreen_and_minimized_keep_normal_geometry() {
        let screens = [mac(0.0, 0.0, 1512.0, 982.0)];
        let f = Frame::new(100.0, 80.0, 1100.0, 700.0);
        let mut s = saved(f);

        let zoom = Frame::new(0.0, 25.0, 1512.0, 869.0);
        update(&mut s, &Snapshot { maximized: true, ..normal(zoom) }, &screens);
        assert!(s.maximized && !s.fullscreen);
        assert_eq!(s.normal, f);

        update(&mut s, &Snapshot { fullscreen: true, ..normal(screens[0].full) }, &screens);
        assert!(s.fullscreen && s.maximized);
        assert_eq!(s.normal, f);

        let before = s.clone();
        update(&mut s, &Snapshot { minimized: true, fullscreen: true, ..normal(Frame::new(-32000.0, -32000.0, 10.0, 10.0)) }, &screens);
        assert_eq!(s, before);

        let mut minimized = before.clone();
        update(&mut minimized, &Snapshot { minimized: true, ..normal(Frame::new(-32000.0, -32000.0, 10.0, 10.0)) }, &screens);
        assert!(!minimized.fullscreen);
        assert_eq!(minimized.normal, before.normal);

        let moved = Frame::new(200.0, 120.0, 1000.0, 650.0);
        update(&mut s, &normal(moved), &screens);
        assert!(!s.fullscreen && !s.maximized);
        assert_eq!(s.normal, moved);
    }

    #[test]
    fn moving_a_zoomed_window_to_another_display_moves_its_normal_geometry() {
        let screens = [mac(0.0, 0.0, 1512.0, 982.0), mac(1512.0, 0.0, 1920.0, 1080.0)];
        let mut s = saved(Frame::new(100.0, 80.0, 1100.0, 700.0));
        update(&mut s, &Snapshot { maximized: true, ..normal(Frame::new(1512.0, 25.0, 1920.0, 967.0)) }, &screens);
        assert_inside(s.normal, title(), screens[1]);
    }

    #[test]
    fn loads_each_valid_window_and_ignores_corrupt_data() {
        let dir = std::env::temp_dir().join(format!("whimsy-window-state-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("window-state.json");
        assert!(load(&path).is_empty());

        let main = Saved { maximized: true, ..saved(Frame::new(100.0, 80.0, 1100.0, 700.0)) };
        let json = serde_json::json!({
            "main": main,
            "secondary": saved(Frame::new(300.0, 200.0, 1000.0, 650.0)),
            "invalid": { "normal": { "x": 0, "y": 0, "width": 0, "height": 600 } },
            "broken": "not a window"
        });
        crate::fsops::atomic_write(&path, &serde_json::to_vec(&json).unwrap()).unwrap();
        let loaded = load(&path);
        assert_eq!(loaded.len(), 2);
        assert_eq!(loaded["main"], main);
        assert_eq!(loaded["secondary"].normal.x, 300.0);

        std::fs::write(&path, b"{broken").unwrap();
        assert!(load(&path).is_empty());
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn first_launch_starts_zoomed_with_a_large_unzoomed_default() {
        let screens = [mac(0.0, 0.0, 1512.0, 982.0), mac(1512.0, 0.0, 1920.0, 1080.0)];
        let state = startup_state(None, title(), &screens, 1, 0);
        assert!(state.maximized);
        assert!(!state.fullscreen);
        assert_eq!(state.normal, first_launch(screens[1], title()));
        assert_inside(state.normal, title(), screens[1]);
    }

    #[test]
    fn every_launch_starts_zoomed_on_the_last_screen_and_keeps_unzoomed_size() {
        let screens = [mac(0.0, 0.0, 1512.0, 982.0), mac(-1920.0, 0.0, 1920.0, 1080.0)];
        let previous = Frame::new(-1700.0, 100.0, 1100.0, 720.0);
        for maximized in [false, true] {
            let state = startup_state(
                Some(Saved { maximized, ..saved(previous) }),
                title(), &screens, 0, 0,
            );
            assert!(state.maximized);
            assert!(!state.fullscreen);
            assert_eq!(state.normal, previous);
        }
    }

    #[test]
    fn fullscreen_launch_restores_fullscreen_and_returns_to_zoom() {
        let screens = [mac(0.0, 0.0, 1512.0, 982.0)];
        let previous = Frame::new(100.0, 80.0, 1100.0, 700.0);
        let mut state = startup_state(
            Some(Saved { fullscreen: true, ..saved(previous) }),
            title(), &screens, 0, 0,
        );
        assert!(state.fullscreen && state.maximized);
        update(&mut state, &Snapshot { fullscreen: true, ..normal(screens[0].full) }, &screens);
        assert!(state.fullscreen && state.maximized);
        update(&mut state, &Snapshot { maximized: true, ..normal(Frame::new(0.0, 25.0, 1512.0, 869.0)) }, &screens);
        assert!(!state.fullscreen && state.maximized);
        assert_eq!(state.normal, previous);
    }

    #[test]
    fn startup_after_disconnecting_last_screen_zooms_on_primary_screen() {
        let primary = mac(0.0, 0.0, 1512.0, 982.0);
        let state = startup_state(
            Some(saved(Frame::new(3000.0, 100.0, 1200.0, 800.0))),
            title(), &[primary], 0, 0,
        );
        assert!(state.maximized);
        assert_inside(state.normal, title(), primary);
        assert_eq!((state.normal.width, state.normal.height), (1200.0, 800.0));
    }

    #[test]
    fn startup_without_detected_screens_still_zooms() {
        assert!(startup_state(None, title(), &[], 0, 0).maximized);
        let f = Frame::new(100.0, 80.0, 1100.0, 700.0);
        let state = startup_state(Some(saved(f)), title(), &[], 0, 0);
        assert!(state.maximized);
        assert_eq!(state.normal, f);
    }

    #[test]
    fn unplugging_display_while_zoomed_keeps_the_chosen_normal_size() {
        let primary = mac(0.0, 0.0, 1512.0, 982.0);
        let mut s = saved(Frame::new(3000.0, 100.0, 1000.0, 650.0));
        update(&mut s, &Snapshot { maximized: true, ..normal(Frame::new(0.0, 25.0, 1512.0, 869.0)) }, &[primary]);
        assert_eq!((s.normal.width, s.normal.height), (1000.0, 650.0));
        assert_inside(s.normal, title(), primary);
    }

    #[test]
    fn startup_offscreen_fallback_uses_the_current_display() {
        let screens = [mac(0.0, 0.0, 1512.0, 982.0), mac(1512.0, 0.0, 1920.0, 1080.0)];
        let off = saved(Frame::new(8000.0, 100.0, 1000.0, 650.0));
        let state = startup_state(Some(off), title(), &screens, 1, 1);
        assert!(state.maximized);
        assert_inside(state.normal, title(), screens[1]);

        let visible = Frame::new(100.0, 100.0, 1000.0, 650.0);
        let state = startup_state(Some(saved(visible)), title(), &screens, 1, 1);
        assert_eq!(state.normal, visible);
    }

    #[test]
    fn minimum_size_adapts_to_small_displays_and_returns_to_normal() {
        assert_eq!(minimum_size(mac(0.0, 0.0, 800.0, 600.0), title()), (800.0, 487.0));
        assert_eq!(minimum_size(mac(0.0, 0.0, 1512.0, 982.0), title()), (MIN_WIDTH, MIN_HEIGHT));
    }
}
