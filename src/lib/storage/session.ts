import type { Scene } from "../canvas/scene";
import { thumbnailHash } from "./format";
import { SaveError, type Library } from "./library";

export type SaveState = "saved" | "saving" | "pending" | "offline" | "error";

/** Renders a thumbnail PNG (base64, no data: prefix) of a scene. Injected so tests need no DOM canvas. */
export type ThumbnailRenderer = (scene: Scene) => Promise<string>;

export interface SessionOptions {
  autosaveMs?: number;
  thumbnailMs?: number;
  retryMs?: number;
  render?: ThumbnailRenderer;
}

/**
 * An open board: debounced autosave of every change, retries while the location is unavailable
 * (edits stay in memory and in the local backup), and background thumbnails, regenerated
 * only when the content hash changed.
 */
export class BoardSession {
  state: SaveState = "saved";
  lastError: string | null = null;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private thumbTimer: ReturnType<typeof setTimeout> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private chain: Promise<void> = Promise.resolve();
  private savedRevision: number;
  private unsub: () => void;
  private listeners = new Set<() => void>();
  private closed = false;
  thumbnailsRendered = 0;
  readonly autosaveMs: number;
  readonly thumbnailMs: number;
  readonly retryMs: number;

  constructor(
    readonly library: Library,
    readonly boardId: string,
    readonly scene: Scene,
    private readonly opts: SessionOptions = {},
  ) {
    this.autosaveMs = opts.autosaveMs ?? 500;
    this.thumbnailMs = opts.thumbnailMs ?? 2500;
    this.retryMs = opts.retryMs ?? 5000;
    this.savedRevision = scene.revision;
    this.unsub = scene.subscribe(() => {
      if (this.scene.revision !== this.savedRevision && !this.closed) this.schedule();
    });
  }

  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private setState(s: SaveState, err: string | null = null) {
    this.state = s;
    this.lastError = err;
    for (const l of this.listeners) l();
  }

  get statusText(): string {
    switch (this.state) {
      case "saved":
        return "Saved";
      case "saving":
      case "pending":
        return "Saving…";
      case "offline":
        return "Not saved: location unavailable";
      case "error":
        return "Not saved";
    }
  }

  private schedule() {
    if (this.state !== "offline" && this.state !== "error") this.setState("pending");
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => void this.save(), this.autosaveMs);
  }

  /** Save now (serialised with any save in flight). */
  save(): Promise<void> {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    this.chain = this.chain.then(() => this.doSave());
    return this.chain;
  }

  private async doSave() {
    const rev = this.scene.revision;
    const data = this.scene.toJSON();
    this.setState("saving");
    try {
      await this.library.saveBoard(this.boardId, data);
      this.savedRevision = rev;
      if (this.retryTimer) clearTimeout(this.retryTimer);
      this.retryTimer = null;
      this.setState(this.scene.revision === rev ? "saved" : "pending");
      if (this.scene.revision !== rev) this.schedule();
      this.scheduleThumbnail();
    } catch (e) {
      const offline = e instanceof SaveError && e.reason === "unreachable";
      this.setState(offline ? "offline" : "error", e instanceof Error ? e.message : String(e));
      if (!this.closed) {
        if (this.retryTimer) clearTimeout(this.retryTimer);
        this.retryTimer = setTimeout(() => void this.save(), this.retryMs);
      }
    }
  }

  private scheduleThumbnail() {
    if (!this.opts.render || this.closed) return;
    if (this.thumbTimer) clearTimeout(this.thumbTimer);
    this.thumbTimer = setTimeout(() => void this.updateThumbnail(), this.thumbnailMs);
  }

  /** Renders a new thumbnail if (and only if) the content changed since the last one. */
  async updateThumbnail(): Promise<boolean> {
    if (this.thumbTimer) clearTimeout(this.thumbTimer);
    this.thumbTimer = null;
    if (!this.opts.render) return false;
    const hash = thumbnailHash(this.scene.data);
    if (!this.library.needsThumbnail(this.boardId, hash)) return false;
    const png = await this.opts.render(this.scene);
    await this.library.setThumbnail(this.boardId, png, hash);
    this.thumbnailsRendered++;
    return true;
  }

  /** Leaving the board: flush the save and the thumbnail, stop timers. */
  async close(): Promise<void> {
    if (this.scene.revision !== this.savedRevision || this.state === "pending") await this.save();
    else await this.chain;
    this.closed = true;
    this.unsub();
    if (this.retryTimer) clearTimeout(this.retryTimer);
    await this.updateThumbnail().catch(() => false);
  }
}
