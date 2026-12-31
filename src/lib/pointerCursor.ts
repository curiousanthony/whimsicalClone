import { get, writable } from "svelte/store";
import { isTauri } from "./platform";

const STORE_KEY = "whimsy.pointerCursor";
const EVENT = "whimsy-pointer-cursor";

export const pointerCursor = writable(true);

interface NativeState {
  enabled: boolean;
  revision: number;
}

let nativeRevision = -1;
let queue: Promise<void> = Promise.resolve();

function apply(enabled: boolean) {
  pointerCursor.set(enabled);
  if (typeof document !== "undefined")
    document.documentElement.dataset.pointerCursor = enabled ? "on" : "off";
}

// Native events and command responses travel separately and may arrive out of order.
function applyNative(state: NativeState) {
  if (state.revision < nativeRevision) return;
  nativeRevision = state.revision;
  apply(state.enabled);
}

async function change(enabled: boolean | null): Promise<void> {
  if (isTauri()) {
    const { invoke } = await import("@tauri-apps/api/core");
    const state =
      enabled === null
        ? await invoke<NativeState>("pointer_cursor_toggle")
        : await invoke<NativeState>("pointer_cursor_set", { enabled });
    applyNative(state);
    return;
  }
  const next = enabled ?? !get(pointerCursor);
  apply(next);
  try {
    localStorage.setItem(STORE_KEY, next ? "on" : "off");
  } catch {
    /* storage unavailable: keep the choice for this session */
  }
}

export function setPointerCursor(enabled: boolean): Promise<void> {
  if (!isTauri()) return change(enabled);
  const next = queue.then(() => change(enabled));
  queue = next.catch(() => {});
  return next;
}

export function togglePointerCursor(): Promise<void> {
  if (!isTauri()) return change(null);
  const next = queue.then(() => change(null));
  queue = next.catch(() => {});
  return next;
}

export function installPointerCursor(): () => void {
  let disposed = false;
  if (isTauri()) {
    const onChange = (e: Event) => {
      const detail = (e as CustomEvent<unknown>).detail;
      if (
        detail &&
        typeof detail === "object" &&
        "enabled" in detail &&
        "revision" in detail &&
        typeof detail.enabled === "boolean" &&
        typeof detail.revision === "number"
      ) {
        applyNative({ enabled: detail.enabled, revision: detail.revision });
      }
    };
    window.addEventListener(EVENT, onChange);
    apply(nativeRevision < 0 ? true : get(pointerCursor));
    void (async () => {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        const saved = await invoke<NativeState>("pointer_cursor_get");
        if (!disposed) applyNative(saved);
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
