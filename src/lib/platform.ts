import { invoke } from "@tauri-apps/api/core";

/** True when running inside the Tauri webview (as opposed to the plain Vite web build used for tests). */
export function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export const isMac =
  typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/** Opens an element's link: the default browser or mail app in the Mac app, a new tab on the web. */
export async function openLink(url: string): Promise<void> {
  if (isTauri()) {
    await invoke("open_url", { url });
  } else window.open(url, "_blank", "noopener");
}
