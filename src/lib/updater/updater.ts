/**
 * In-app updates. The Mac app checks GitHub Releases (latest.json) through Tauri's updater plugin,
 * which verifies every download against the public key in tauri.conf.json. The web build used by
 * tests has no updater unless a test installs a mock with ?updaterMock=<scenario>.
 *
 * The app stays offline-first: a background check that fails (offline, GitHub unreachable) is silent.
 */

export type UpdatePhase =
  "idle" | "checking" | "upToDate" | "available" | "downloading" | "installing" | "restarting" | "error";

export interface UpdateState {
  phase: UpdatePhase;
  /** Version of this build, e.g. "0.1.3". */
  currentVersion: string;
  /** Version offered by the latest release, when there is one. */
  version: string | null;
  notes: string;
  /** 0..1 while downloading; null when the size is unknown. */
  progress: number | null;
  downloaded: number;
  total: number | null;
  error: string | null;
  /** The banner was closed by the user; it comes back on the next manual check. */
  dismissed: boolean;
  /** Whether the last check was started by the user (manual checks report "up to date" and errors). */
  manual: boolean;
  /** False in the plain web build: the version pill is hidden and checks do nothing. */
  supported: boolean;
}

export interface AvailableUpdate {
  version: string;
  notes?: string;
}

export interface DownloadProgress {
  downloaded: number;
  total: number | null;
}

/** What the state machine needs from the platform. */
export interface UpdateBackend {
  currentVersion(): Promise<string>;
  /** Resolves to the newer release, or null when this build is current. Rejects when offline. */
  check(): Promise<AvailableUpdate | null>;
  /** Downloads and installs the update found by the last check(). */
  downloadAndInstall(onProgress: (p: DownloadProgress) => void): Promise<void>;
  relaunch(): Promise<void>;
}

/** Delay before the silent startup check, so it never competes with opening the library. */
export const STARTUP_CHECK_DELAY_MS = 4000;

/** Parses "v1.2.3" / "1.2.3-beta.1" into comparable parts; null when it isn't semver. */
export function parseVersion(v: string): { nums: [number, number, number]; pre: string[] } | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(v.trim());
  if (!m) return null;
  return { nums: [Number(m[1]), Number(m[2]), Number(m[3])], pre: m[4] ? m[4].split(".") : [] };
}

/**
 * Semver comparison, the same rule Tauri's updater uses: returns > 0 when a is newer than b.
 * A pre-release is older than its release (1.0.0-beta < 1.0.0). Unparsable versions compare equal.
 */
export function compareVersions(a: string, b: string): number {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  if (!pa || !pb) return 0;
  for (let i = 0; i < 3; i++) if (pa.nums[i] !== pb.nums[i]) return pa.nums[i]! - pb.nums[i]!;
  if (!pa.pre.length && !pb.pre.length) return 0;
  if (!pa.pre.length) return 1;
  if (!pb.pre.length) return -1;
  const n = Math.max(pa.pre.length, pb.pre.length);
  for (let i = 0; i < n; i++) {
    const x = pa.pre[i];
    const y = pb.pre[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    const nx = /^\d+$/.test(x);
    const ny = /^\d+$/.test(y);
    if (nx && ny) {
      if (Number(x) !== Number(y)) return Number(x) - Number(y);
    } else if (nx !== ny) return nx ? -1 : 1;
    else if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

export function isNewer(candidate: string, current: string): boolean {
  return compareVersions(candidate, current) > 0;
}

/** Whole-percent label for the progress bar, e.g. "42%". */
export function progressLabel(s: Pick<UpdateState, "progress">): string {
  return s.progress === null ? "" : `${Math.floor(s.progress * 100)}%`;
}

function friendlyError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (/network|fetch|connect|dns|offline|timed? ?out|resolve/i.test(msg))
    return "Couldn't reach the update server. Check your internet connection.";
  if (/signature|verify/i.test(msg)) return "The update couldn't be verified, so it wasn't installed.";
  return "Couldn't check for updates right now.";
}

export class Updater {
  state: UpdateState;
  private listeners = new Set<() => void>();
  private pending: AvailableUpdate | null = null;
  private busy = false;

  constructor(
    private backend: UpdateBackend | null,
    currentVersion = "",
  ) {
    this.state = {
      phase: "idle",
      currentVersion,
      version: null,
      notes: "",
      progress: null,
      downloaded: 0,
      total: null,
      error: null,
      dismissed: false,
      manual: false,
      supported: backend !== null,
    };
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private set(patch: Partial<UpdateState>) {
    this.state = { ...this.state, ...patch };
    for (const fn of this.listeners) fn();
  }

  async loadVersion(): Promise<void> {
    if (!this.backend) return;
    try {
      this.set({ currentVersion: await this.backend.currentVersion() });
    } catch {
      /* keep the bundled version */
    }
  }

  /** Checks for a newer release. Background checks (manual = false) fail silently. */
  async check(manual = false): Promise<void> {
    if (!this.backend || this.busy) return;
    if (this.state.phase === "downloading" || this.state.phase === "installing") return;
    this.busy = true;
    this.set({ phase: "checking", manual, error: null, ...(manual ? { dismissed: false } : {}) });
    try {
      const found = await this.backend.check();
      if (found && isNewer(found.version, this.state.currentVersion || "0.0.0")) {
        this.pending = found;
        // a background re-check keeps a dismissal; a manual check shows the banner again
        const dismissed = manual ? false : this.state.dismissed && this.state.version === found.version;
        this.set({ phase: "available", version: found.version, notes: found.notes ?? "", dismissed });
      } else {
        this.pending = null;
        this.set({ phase: "upToDate", version: null });
      }
    } catch (e) {
      this.set(manual ? { phase: "error", error: friendlyError(e) } : { phase: "idle", error: null });
    } finally {
      this.busy = false;
    }
  }

  /** Downloads, installs and relaunches into the new version. */
  async installAndRestart(): Promise<void> {
    if (!this.backend || !this.pending || this.busy) return;
    this.busy = true;
    this.set({
      phase: "downloading",
      progress: 0,
      downloaded: 0,
      total: null,
      error: null,
      dismissed: false,
    });
    try {
      await this.backend.downloadAndInstall(({ downloaded, total }) => {
        this.set({
          downloaded,
          total,
          progress: total ? Math.min(1, downloaded / total) : null,
        });
      });
      this.set({ phase: "installing", progress: 1 });
      this.set({ phase: "restarting" });
      this.busy = false;
      await this.backend.relaunch();
    } catch (e) {
      this.busy = false;
      const msg = friendlyError(e);
      this.set({
        phase: "available",
        progress: null,
        error: msg.startsWith("Couldn't check") ? "The update couldn't be downloaded. Try again." : msg,
      });
    }
  }

  dismiss() {
    this.set({ dismissed: true });
  }

  /** Whether the update banner should be on screen. */
  get bannerVisible(): boolean {
    const s = this.state;
    if (!s.supported || s.dismissed) return false;
    return (
      s.phase === "available" ||
      s.phase === "downloading" ||
      s.phase === "installing" ||
      s.phase === "restarting"
    );
  }
}
