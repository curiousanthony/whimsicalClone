import { get, writable } from "svelte/store";
import { isTauri } from "./platform";

/** UI zoom steps (50%–200%), the same as src-tauri/src/ui_zoom.rs. */
export const UI_ZOOM_STEPS = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2] as const;
const STORE_KEY = "whimsy.uiZoom";

export type ZoomDir = 1 | -1 | 0;

function nearest(level: number): number {
  let best = 0;
  UI_ZOOM_STEPS.forEach((s, i) => {
    if (Math.abs(s - level) < Math.abs(UI_ZOOM_STEPS[best]! - level)) best = i;
  });
  return best;
}

/** Next step up (1), down (-1) or back to 100% (0), clamped to 50%–200%. */
export function nextUiZoom(level: number, dir: ZoomDir): number {
  if (dir === 0) return 1;
  const i = nearest(level) + Math.sign(dir);
  return UI_ZOOM_STEPS[Math.max(0, Math.min(UI_ZOOM_STEPS.length - 1, i))]!;
}

/**
 * Which UI zoom action a key press means: ⌘+ (also ⌘= and ⌘⇧=), ⌘− (also ⌘⇧−) and ⌘0.
 * Plain =, + and − are canvas zoom and return null here.
 */
export function uiZoomKey(
  e: Pick<KeyboardEvent, "key" | "code" | "metaKey" | "ctrlKey" | "altKey">,
): ZoomDir | null {
  if (!(e.metaKey || e.ctrlKey) || e.altKey) return null;
  if (e.key === "+" || e.key === "=" || e.code === "NumpadAdd") return 1;
  if (e.key === "-" || e.key === "_" || e.code === "NumpadSubtract") return -1;
  if (e.key === "0" || e.code === "Numpad0") return 0;
  return null;
}

let level = 1;
/** Bumped whenever the UI zoom changes, so overlays recompute positions that depend on CSS zoom. */
export const uiZoomTick = writable(0);

function applyBrowserZoom(z: number) {
  // CSS zoom scales layout like browser zoom, so fixed/absolute UI and pointer coordinates stay consistent.
  (document.documentElement.style as CSSStyleDeclaration & { zoom: string }).zoom = z === 1 ? "" : String(z);
}

/** Current UI zoom level (1 = 100%). */
export function uiZoomLevel() {
  return level;
}

async function setLevel(z: number) {
  level = z;
  if (isTauri()) {
    const { getCurrentWebview } = await import("@tauri-apps/api/webview");
    await getCurrentWebview().setZoom(z);
  } else applyBrowserZoom(z);
  document.documentElement.dataset.uiZoom = String(z);
  uiZoomTick.update((n) => n + 1);
}

/** Steps the UI zoom. In the Mac app the native side owns the level (menu items and persistence). */
export async function stepUiZoom(dir: ZoomDir): Promise<number> {
  if (isTauri()) {
    const { invoke } = await import("@tauri-apps/api/core");
    level = await invoke<number>("ui_zoom_step", { dir });
    uiZoomTick.update((n) => n + 1);
  } else {
    await setLevel(nextUiZoom(level, dir));
    try {
      localStorage.setItem(STORE_KEY, String(level));
    } catch {
      /* storage unavailable */
    }
  }
  document.documentElement.dataset.uiZoom = String(level);
  return level;
}

/** Restores the saved UI zoom at startup and wires ⌘+ / ⌘− / ⌘0. Returns a cleanup function. */
export function installUiZoom(): () => void {
  void (async () => {
    if (isTauri()) {
      // the native side restored and applied the saved level; just mirror it for tests/debugging
      const { invoke } = await import("@tauri-apps/api/core");
      level = await invoke<number>("ui_zoom_get").catch(() => 1);
      document.documentElement.dataset.uiZoom = String(level);
    } else {
      let saved = 1;
      try {
        saved = Number(localStorage.getItem(STORE_KEY)) || 1;
      } catch {
        /* ignore */
      }
      if (saved !== 1 && saved >= 0.5 && saved <= 2) await setLevel(UI_ZOOM_STEPS[nearest(saved)]!);
      else document.documentElement.dataset.uiZoom = "1";
    }
  })();
  const onKey = (e: KeyboardEvent) => {
    const dir = uiZoomKey(e);
    if (dir === null) return;
    e.preventDefault();
    void stepUiZoom(dir);
  };
  window.addEventListener("keydown", onKey, { capture: true });
  return () => window.removeEventListener("keydown", onKey, { capture: true });
}

/**
 * Ratio between viewport pixels (clientX, getBoundingClientRect) and CSS layout pixels.
 * The Mac app's webview zoom (page zoom) keeps them equal (ratio 1). The browser build scales the UI
 * with CSS `zoom`, where getBoundingClientRect and clientX are in zoomed pixels but `left`/`top` are in
 * layout pixels, so positions computed from the canvas must be divided by this ratio.
 */
export function cssZoomRatio(): number {
  if (typeof document === "undefined") return 1;
  const d = document.documentElement;
  const ow = d.offsetWidth;
  if (!ow) return 1;
  const r = d.getBoundingClientRect().width / ow;
  return Number.isFinite(r) && r > 0 ? r : 1;
}

/** Converts a viewport-pixel length to the CSS pixels used by `left`, `top`, `width` and `height`. */
export function toCssPx(v: number, _tick?: number): number {
  void _tick;
  void get(uiZoomTick);
  const r = cssZoomRatio();
  return Math.abs(r - 1) < 0.001 ? v : v / r;
}
