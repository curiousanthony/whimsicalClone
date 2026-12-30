import { isTauri } from "../platform";
import { Updater, type AvailableUpdate, type DownloadProgress, type UpdateBackend } from "./updater";

/** Tauri backend: the updater and process plugins, loaded only inside the Mac app. */
export function tauriBackend(beforeRestart?: () => Promise<void>): UpdateBackend {
  let found: { downloadAndInstall: (cb: (e: DownloadEvent) => void) => Promise<void> } | null = null;
  return {
    async currentVersion() {
      const { getVersion } = await import("@tauri-apps/api/app");
      return getVersion();
    },
    async check(): Promise<AvailableUpdate | null> {
      const { check } = await import("@tauri-apps/plugin-updater");
      const update = await check({ timeout: 15000 });
      found = update;
      return update ? { version: update.version, notes: update.body } : null;
    },
    async downloadAndInstall(onProgress) {
      if (!found) throw new Error("No update to install");
      let downloaded = 0;
      let total: number | null = null;
      await found.downloadAndInstall((e: DownloadEvent) => {
        if (e.event === "Started") {
          total = e.data.contentLength ?? null;
          onProgress({ downloaded: 0, total });
        } else if (e.event === "Progress") {
          downloaded += e.data.chunkLength;
          onProgress({ downloaded, total });
        } else if (e.event === "Finished") {
          onProgress({ downloaded: total ?? downloaded, total });
        }
      });
    },
    async relaunch() {
      await beforeRestart?.().catch(() => {});
      // Our own restart: on macOS the new instance is opened only after this one has exited, so it
      // reuses the pinned Dock icon. Tauri's relaunch() opens it while this instance is still alive,
      // and macOS then gives it a second, unpinned Dock tile (see src-tauri/src/relaunch.rs).
      const { invoke } = await import("@tauri-apps/api/core");
      try {
        await invoke("relaunch_after_update");
      } catch {
        const { relaunch } = await import("@tauri-apps/plugin-process");
        await relaunch();
      }
    },
  };
}

type DownloadEvent =
  | { event: "Started"; data: { contentLength?: number } }
  | { event: "Progress"; data: { chunkLength: number } }
  | { event: "Finished" };

export type MockScenario = "available" | "uptodate" | "offline" | "download-error";

/**
 * Scripted backend for Playwright and screenshots in the web build:
 * ?updaterMock=available | uptodate | offline | download-error, optionally &updaterVersion=0.1.7
 */
export function mockBackend(
  scenario: MockScenario,
  opts: { current?: string; next?: string; stepMs?: number } = {},
): UpdateBackend {
  const next = opts.next ?? "0.1.7";
  const step = opts.stepMs ?? 220;
  return {
    async currentVersion() {
      return opts.current ?? "0.1.3";
    },
    async check() {
      await wait(step * 3);
      if (scenario === "offline") throw new Error("network error: could not fetch latest.json");
      if (scenario === "uptodate") return null;
      return { version: next, notes: "Latest changes from main" };
    },
    async downloadAndInstall(onProgress: (p: DownloadProgress) => void) {
      const total = 24_000_000;
      for (let i = 0; i <= 20; i++) {
        await wait(step);
        if (scenario === "download-error" && i === 6) throw new Error("network error while downloading");
        onProgress({ downloaded: (total * i) / 20, total });
      }
    },
    async relaunch() {
      await wait(step);
    },
  };
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function mockScenarioFromUrl(search = typeof location !== "undefined" ? location.search : ""): {
  scenario: MockScenario;
  next?: string;
} | null {
  const q = new URLSearchParams(search);
  const s = q.get("updaterMock");
  if (s === "available" || s === "uptodate" || s === "offline" || s === "download-error")
    return { scenario: s, next: q.get("updaterVersion") ?? undefined };
  return null;
}

/** Creates the app-wide updater: Tauri plugin in the Mac app, mock when asked, otherwise unsupported. */
export function createUpdater(beforeRestart?: () => Promise<void>): Updater {
  const mock = mockScenarioFromUrl();
  if (mock) return new Updater(mockBackend(mock.scenario, { next: mock.next }));
  if (isTauri()) return new Updater(tauriBackend(beforeRestart));
  return new Updater(null);
}
