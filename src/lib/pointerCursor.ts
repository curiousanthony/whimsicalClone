import { get, writable } from "svelte/store";
import { isTauri } from "./platform";

const STORE_KEY = "whimsy.pointerCursor";
const EVENT = "whimsy-pointer-cursor";

export const pointerCursor = writable(true);

function apply(enabled: boolean) {
  pointerCursor.set(enabled);
  if (typeof document !== "undefined")
    document.documentElement.dataset.pointerCursor = enabled ? "on" : "off";
}

export async function setPointerCursor(enabled: boolean): Promise<void> {
  if (isTauri()) {
    const { invoke } = await import("@tauri-apps/api/core");
    apply(await invoke<boolean>("pointer_cursor_set", { enabled }));
    return;
  }
  apply(enabled);
  try {
    localStorage.setItem(STORE_KEY, enabled ? "on" : "off");
  } catch {
    /* storage unavailable: keep the choice for this session */
  }
}

export function togglePointerCursor(): Promise<void> {
  return setPointerCursor(!get(pointerCursor));
}

export function installPointerCursor(): () => void {
  let disposed = false;
  if (isTauri()) {
    let revision = 0;
    const onChange = (e: Event) => {
      const detail = (e as CustomEvent<unknown>).detail;
      if (typeof detail === "boolean") {
        revision++;
        apply(detail);
      }
    };
    window.addEventListener(EVENT, onChange);
    apply(true);
    void (async () => {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        const saved = await invoke<boolean>("pointer_cursor_get");
        if (!disposed && revision === 0) apply(saved);
      } catch {
        /* keep the default */
      }
    })();
    return () => {
      disposed = true;
      window.removeEventListener(EVENT, onChange);
    };
  }
  let saved = true;
  try {
    saved = localStorage.getItem(STORE_KEY) !== "off";
  } catch {
    /* ignore */
  }
  apply(saved);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORE_KEY || e.key === null) apply(e.newValue !== "off");
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}
