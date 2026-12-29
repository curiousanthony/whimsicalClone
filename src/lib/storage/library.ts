import { newId } from "../canvas/ids";
import { emptyScene, type SceneData } from "../canvas/types";
import { FsError, basename, joinPath, type FileSystem, type PathStatus } from "./fs";
import {
  BOARD_EXT,
  contentHash,
  parseBoard,
  sceneFromFile,
  searchTextOf,
  serializeBoard,
  BoardFormatError,
  BoardNewerVersionError,
} from "./format";

export interface BoardEntry {
  id: string;
  name: string;
  folderId: string | null;
  /** Absolute path of the board file. Hidden in the UI except in Board info. */
  path: string;
  /** Path of the cached PNG thumbnail, if any. */
  thumbnail: string | null;
  /** Content hash the thumbnail was rendered from. */
  thumbHash: string | null;
  /** Content hash of the last successful save. */
  contentHash: string | null;
  createdAt: number;
  modifiedAt: number;
  lastOpenedAt: number;
  /** Set when moved to the Trash. */
  trashedAt: number | null;
  /** Lower-cased text inside the board, for global search. */
  searchText: string;
}

export interface Folder {
  id: string;
  name: string;
  parentId: string | null;
  order: number;
}

export interface IndexFile {
  version: 1;
  boards: BoardEntry[];
  folders: Folder[];
}

export type Location = "library" | "external";

export interface LoadedBoard {
  entry: BoardEntry;
  scene: SceneData;
  /** True when the board file could not be read and the local backup was used. */
  fromBackup: boolean;
  problem: PathStatus | "damaged" | null;
}

export class SaveError extends Error {
  override name = "SaveError";
  constructor(
    readonly reason: "unreachable" | "io",
    message: string,
  ) {
    super(message);
  }
}

type Listener = () => void;

/**
 * The app's board library: an index (index.json in Application Support) of every board the app knows,
 * wherever its file lives, plus in-app folders. New boards live in <appData>/library; "Save as…" can move
 * a board anywhere (e.g. a NAS) and the index keeps its id, folder, name and dates.
 * Every save writes a local backup copy first, so an unreachable location never loses work.
 */
export class Library {
  boards: BoardEntry[] = [];
  folders: Folder[] = [];
  /** Last known reachability per board id (filled by refreshStatus). */
  status = new Map<string, PathStatus>();
  private listeners = new Set<Listener>();
  private indexWrite: Promise<void> = Promise.resolve();
  /**
   * Boards made with "New board" that are still exactly as created: never edited, renamed, moved or
   * saved elsewhere. Leaving such a board deletes it for good, as if it had never been created.
   * Persisted in untouched.json so a crash or force-quit while one is open is cleaned up on next launch.
   */
  private untouched = new Set<string>();
  /** Untouched boards whose deletion has started: finished on the next launch even if their files are gone. */
  private discarding = new Set<string>();
  private untouchedWrite: Promise<void> = Promise.resolve();

  private constructor(
    readonly fs: FileSystem,
    readonly root: string,
  ) {}

  get libraryDir() {
    return joinPath(this.root, "library");
  }
  get backupDir() {
    return joinPath(this.root, "backups");
  }
  get thumbDir() {
    return joinPath(this.root, "thumbnails");
  }
  get indexPath() {
    return joinPath(this.root, "index.json");
  }
  get untouchedPath() {
    return joinPath(this.root, "untouched.json");
  }

  static async open(fs: FileSystem): Promise<Library> {
    const lib = new Library(fs, await fs.appDataDir());
    await lib.loadIndex();
    for (const d of [lib.libraryDir, lib.backupDir, lib.root]) await fs.cleanupTemp(d).catch(() => 0);
    // cleanup trouble must never keep the library (and the Home screen) from loading
    await lib.discardAbandonedNewBoards().catch(() => {});
    return lib;
  }

  private async loadIndex() {
    for (const p of [this.indexPath, this.indexPath + ".bak"]) {
      try {
        const idx = JSON.parse(await this.fs.readText(p)) as IndexFile;
        if (Array.isArray(idx.boards) && Array.isArray(idx.folders)) {
          this.boards = idx.boards;
          this.folders = idx.folders;
          return;
        }
      } catch {
        /* try the backup, else start empty */
      }
    }
  }

  /** Index writes are serialised; the previous index is kept as index.json.bak. */
  private saveIndex(): Promise<void> {
    const snapshot = JSON.stringify({
      version: 1,
      boards: this.boards,
      folders: this.folders,
    } satisfies IndexFile);
    // a failed write rejects for its own caller, but must not block later index writes
    this.indexWrite = this.indexWrite
      .catch(() => {})
      .then(async () => {
        await this.fs.writeTextAtomic(this.indexPath + ".bak", snapshot);
        await this.fs.writeTextAtomic(this.indexPath, snapshot);
      });
    this.notify();
    return this.indexWrite;
  }

  subscribe(fn: Listener) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private notify() {
    for (const l of this.listeners) l();
  }

  // ------------------------------------------------------------------ untouched new boards
  private async loadUntouched(): Promise<string[]> {
    try {
      const ids = JSON.parse(await this.fs.readText(this.untouchedPath)) as unknown;
      if (!Array.isArray(ids)) return [];
      const out: string[] = [];
      for (const x of ids as unknown[]) {
        if (typeof x === "string") out.push(x);
        else if (
          x !== null &&
          typeof x === "object" &&
          "deleting" in x &&
          typeof (x as { deleting: unknown }).deleting === "string"
        ) {
          const id = (x as { deleting: string }).deleting;
          this.discarding.add(id);
          out.push(id);
        }
      }
      return out;
    } catch {
      return [];
    }
  }
  private untouchedVersion = 0;
  private untouchedDirty = false;
  private untouchedRetry: ReturnType<typeof setTimeout> | null = null;
  /**
   * Writes untouched.json. A failed write stays pending and is retried, so a "kept" board is not
   * deleted on the next launch just because clearing its marker failed once.
   */
  private saveUntouched(): Promise<void> {
    this.untouchedVersion++;
    this.untouchedDirty = true;
    this.untouchedWrite = this.untouchedWrite.then(async () => {
      if (!this.untouchedDirty) return;
      const version = this.untouchedVersion;
      const snapshot = JSON.stringify(
        [...this.untouched].map((id) => (this.discarding.has(id) ? { deleting: id } : id)),
      );
      try {
        await this.fs.writeTextAtomic(this.untouchedPath, snapshot);
        // a change made while this write was in flight still needs its own write
        if (version === this.untouchedVersion) this.untouchedDirty = false;
      } catch {
        if (!this.untouchedRetry) {
          this.untouchedRetry = setTimeout(() => {
            this.untouchedRetry = null;
            if (this.untouchedDirty) void this.saveUntouched();
          }, 2000);
        }
      }
    });
    return this.untouchedWrite;
  }
  /** Remember a board just made with "New board" (call right after createBoard). */
  async markNewBoard(id: string) {
    this.untouched.add(id);
    await this.saveUntouched();
  }
  /** The board was edited, renamed, moved or saved elsewhere: it is no longer a throwaway new board. */
  keepBoard(id: string) {
    this.discarding.delete(id);
    if (this.untouched.delete(id)) void this.saveUntouched();
  }
  isUntouchedNewBoard(id: string) {
    return this.untouched.has(id);
  }
  /**
   * Leaving a board: if it is still exactly as "New board" made it and has no content, delete it
   * permanently (file, backup, thumbnail, index entry), not to the Trash. Returns true if deleted.
   * `scene` is the live content when the board is open.
   */
  async discardIfUntouched(id: string, scene?: SceneData): Promise<boolean> {
    if (!this.untouched.has(id)) return false;
    const e = this.get(id);
    let discard = false;
    if (e && !e.trashedAt && e.name === "Untitled board" && this.locationOf(e) === "library") {
      if (this.discarding.has(id)) {
        // deletion was already decided and may have removed the files: finish it
        discard = true;
      } else {
        let data = scene;
        if (!data) {
          try {
            data = (await this.loadBoard(id, { touch: false })).scene;
          } catch {
            data = undefined; // unreadable: never delete what we can't check
          }
        }
        discard = !!data && data.order.length === 0 && Object.keys(data.elements).length === 0;
      }
    }
    if (!discard || !e) {
      this.untouched.delete(id);
      this.discarding.delete(id);
      await this.saveUntouched();
      return false;
    }
    if (!this.untouched.has(id)) return false; // kept while the board was being read
    if (!this.discarding.has(id)) {
      this.discarding.add(id);
      await this.saveUntouched();
      if (!this.untouched.has(id)) return false;
    }
    // keep the marker on disk until deletion and both index writes are complete
    await this.deleteForever(id);
    // the previous index is kept as index.json.bak: rewrite it too, so no trace of the board is left
    await this.saveIndex();
    this.untouched.delete(id);
    this.discarding.delete(id);
    await this.saveUntouched();
    return true;
  }
  /** Startup: boards left open and never touched when the app quit unexpectedly are removed. */
  private async discardAbandonedNewBoards() {
    const ids = await this.loadUntouched();
    if (ids.length === 0) return;
    for (const id of ids) this.untouched.add(id);
    for (const id of ids) {
      try {
        if (!this.get(id)) {
          if (this.discarding.has(id)) {
            await this.saveIndex();
            await this.saveIndex();
          }
          this.untouched.delete(id);
          this.discarding.delete(id);
          continue;
        }
        await this.discardIfUntouched(id);
      } catch {
        // one board's failure must not stop the others; pending deletions are retried next launch
      }
    }
    for (const id of [...this.untouched]) {
      if (!this.discarding.has(id)) this.untouched.delete(id);
    }
    await this.saveUntouched();
  }

  // ------------------------------------------------------------------ queries
  get(id: string): BoardEntry | undefined {
    return this.boards.find((b) => b.id === id);
  }
  locationOf(e: BoardEntry): Location {
    return e.path.startsWith(this.libraryDir + "/") ? "library" : "external";
  }
  backupPath(id: string) {
    return joinPath(this.backupDir, `${id}.${BOARD_EXT}`);
  }
  /** Boards not in the Trash, most recently opened/edited first. */
  recent(): BoardEntry[] {
    return this.boards
      .filter((b) => !b.trashedAt)
      .sort((a, b) => Math.max(b.lastOpenedAt, b.modifiedAt) - Math.max(a.lastOpenedAt, a.modifiedAt));
  }
  inFolder(folderId: string | null): BoardEntry[] {
    return this.recent().filter((b) => b.folderId === folderId);
  }
  trashed(): BoardEntry[] {
    return this.boards.filter((b) => b.trashedAt).sort((a, b) => b.trashedAt! - a.trashedAt!);
  }
  /** Global search on names and board text. */
  search(query: string): BoardEntry[] {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (terms.length === 0) return this.recent();
    const scored: { b: BoardEntry; score: number }[] = [];
    for (const b of this.boards) {
      if (b.trashedAt) continue;
      const name = b.name.toLowerCase();
      let score = 0;
      let all = true;
      for (const t of terms) {
        if (name.includes(t)) score += name.startsWith(t) ? 3 : (" " + name).includes(" " + t) ? 2.5 : 2;
        else if (b.searchText.includes(t)) score += 1;
        else {
          all = false;
          break;
        }
      }
      if (all) {
        const q = terms.join(" ");
        if (name === q) score += 10;
        else if (name.includes(q)) score += 5;
        scored.push({ b, score });
      }
    }
    return scored.sort((x, y) => y.score - x.score || y.b.modifiedAt - x.b.modifiedAt).map((s) => s.b);
  }

  // ------------------------------------------------------------------ boards
  async createBoard(
    opts: { name?: string; folderId?: string | null; scene?: SceneData } = {},
  ): Promise<BoardEntry> {
    const id = newId("b");
    const now = Date.now();
    const scene = opts.scene ?? emptyScene();
    const entry: BoardEntry = {
      id,
      name: opts.name?.trim() || "Untitled board",
      folderId: opts.folderId ?? null,
      path: joinPath(this.libraryDir, `${id}.${BOARD_EXT}`),
      thumbnail: null,
      thumbHash: null,
      contentHash: null,
      createdAt: now,
      modifiedAt: now,
      lastOpenedAt: now,
      trashedAt: null,
      searchText: searchTextOf(scene),
    };
    this.boards.push(entry);
    await this.writeBoard(entry, scene);
    await this.saveIndex();
    return entry;
  }

  private async writeBoard(entry: BoardEntry, scene: SceneData) {
    const text = serializeBoard(entry, scene);
    // 1. local backup first: always on the Mac's own disk
    await this.fs.writeTextAtomic(this.backupPath(entry.id), text);
    // 2. the real file, wherever it lives
    try {
      await this.fs.writeTextAtomic(entry.path, text);
    } catch (e) {
      const fe = FsError.from(e);
      this.status.set(entry.id, fe.code === "Unreachable" ? "unreachable" : "missing");
      throw new SaveError(fe.code === "Unreachable" ? "unreachable" : "io", fe.message);
    }
    this.status.set(entry.id, "ok");
    entry.contentHash = contentHash(scene);
    entry.searchText = searchTextOf(scene);
  }

  /** Save the board's content (autosave). Throws SaveError if the location is unavailable (backup is still written). */
  async saveBoard(id: string, scene: SceneData): Promise<void> {
    const entry = this.require(id);
    const hash = contentHash(scene);
    if (hash === entry.contentHash && this.status.get(id) === "ok") return;
    entry.modifiedAt = Date.now();
    try {
      await this.writeBoard(entry, scene);
    } finally {
      await this.saveIndex();
    }
  }

  async loadBoard(id: string, opts: { touch?: boolean } = {}): Promise<LoadedBoard> {
    const touch = opts.touch !== false;
    const entry = this.require(id);
    let problem: LoadedBoard["problem"];
    try {
      const file = parseBoard(await this.fs.readText(entry.path));
      this.status.set(id, "ok");
      if (touch) {
        entry.lastOpenedAt = Date.now();
        await this.saveIndex();
      }
      return { entry, scene: sceneFromFile(file), fromBackup: false, problem: null };
    } catch (e) {
      if (e instanceof BoardNewerVersionError) throw new SaveError("io", e.message);
      if (e instanceof BoardFormatError) problem = "damaged";
      else {
        const fe = FsError.from(e);
        problem = fe.code === "Unreachable" ? "unreachable" : "missing";
        this.status.set(id, problem);
      }
    }
    // fall back to the local backup copy
    try {
      const file = parseBoard(await this.fs.readText(this.backupPath(id)));
      if (touch) {
        entry.lastOpenedAt = Date.now();
        await this.saveIndex();
      }
      return { entry, scene: sceneFromFile(file), fromBackup: true, problem };
    } catch {
      throw new SaveError(
        problem === "unreachable" ? "unreachable" : "io",
        `Board "${entry.name}" can't be opened: ${describeProblem(problem)}`,
      );
    }
  }

  async refreshStatus(ids = this.boards.filter((b) => !b.trashedAt).map((b) => b.id)): Promise<void> {
    await Promise.all(
      ids.map(async (id) => {
        const e = this.get(id);
        if (!e) return;
        this.status.set(id, await this.fs.status(e.path).catch(() => "unreachable" as const));
      }),
    );
    this.notify();
  }

  async rename(id: string, name: string) {
    const e = this.require(id);
    const n = name.trim();
    if (!n || n === e.name) return;
    this.keepBoard(id);
    e.name = n;
    // the name also lives in the file; refresh it from the backup (always readable) if possible
    try {
      const loaded = await this.loadBoard(id, { touch: false });
      await this.writeBoard(e, loaded.scene).catch(() => {});
    } catch {
      /* file unavailable: the index still has the new name */
    }
    await this.saveIndex();
  }

  async moveToFolder(id: string, folderId: string | null) {
    const e = this.require(id);
    if (e.folderId !== folderId) this.keepBoard(id);
    e.folderId = folderId;
    await this.saveIndex();
  }

  /**
   * Save as…: write the board to `newPath`, then point the index at it. Id, name, folder, thumbnail
   * and dates are kept. The old file is removed unless `keepCopy`.
   */
  async saveAs(id: string, newPath: string, scene: SceneData, opts: { keepCopy?: boolean } = {}) {
    const e = this.require(id);
    if (newPath === e.path) return this.saveBoard(id, scene);
    this.keepBoard(id);
    const oldPath = e.path;
    const text = serializeBoard(e, scene);
    await this.fs.writeTextAtomic(this.backupPath(id), text);
    await this.fs.writeTextAtomic(newPath, text); // throws if the destination is unavailable: index unchanged
    e.path = newPath;
    e.modifiedAt = Date.now();
    e.contentHash = contentHash(scene);
    this.status.set(id, "ok");
    await this.saveIndex();
    if (!opts.keepCopy) await this.fs.remove(oldPath).catch(() => {});
  }

  /** Relink…: point a missing/offline board at a file the user picked. */
  async relink(id: string, path: string): Promise<void> {
    const e = this.require(id);
    this.keepBoard(id);
    const file = parseBoard(await this.fs.readText(path));
    e.path = path;
    e.searchText = searchTextOf(sceneFromFile(file));
    e.contentHash = null;
    e.thumbHash = null; // regenerate the thumbnail from the relinked content
    this.status.set(id, "ok");
    await this.saveIndex();
  }

  async duplicate(id: string): Promise<BoardEntry> {
    const src = await this.loadBoard(id, { touch: false });
    return this.createBoard({
      name: `${src.entry.name} copy`,
      folderId: src.entry.folderId,
      scene: src.scene,
    });
  }

  async trash(id: string) {
    this.keepBoard(id);
    this.require(id).trashedAt = Date.now();
    await this.saveIndex();
  }
  async restore(id: string) {
    this.require(id).trashedAt = null;
    await this.saveIndex();
  }
  /** Removes the board from the app. Files inside the library are deleted; files elsewhere are left alone. */
  async deleteForever(id: string) {
    const e = this.require(id);
    if (this.locationOf(e) === "library") await this.fs.remove(e.path).catch(() => {});
    await this.fs.remove(this.backupPath(id)).catch(() => {});
    if (e.thumbnail) await this.fs.remove(e.thumbnail).catch(() => {});
    this.boards = this.boards.filter((b) => b.id !== id);
    this.status.delete(id);
    await this.saveIndex();
  }

  /** Export…: write a copy of the board file somewhere else (the board keeps its own path). */
  async exportBoard(id: string, destPath: string, scene?: SceneData) {
    const e = this.require(id);
    const s = scene ?? (await this.loadBoard(id, { touch: false })).scene;
    await this.fs.writeTextAtomic(destPath, serializeBoard(e, s));
  }

  /** Import a board file into the library (a copy; gets a new id if the app already has that id). */
  async importBoard(path: string, folderId: string | null = null): Promise<BoardEntry> {
    const file = parseBoard(await this.fs.readText(path));
    const name = file.name || basename(path).replace(/\.[^.]+$/, "");
    return this.createBoard({ name, folderId, scene: sceneFromFile(file) });
  }

  // ------------------------------------------------------------------ thumbnails
  needsThumbnail(id: string, hash: string): boolean {
    const e = this.get(id);
    return !!e && e.thumbHash !== hash;
  }
  async setThumbnail(id: string, pngBase64: string, hash: string) {
    const e = this.require(id);
    const path = joinPath(this.thumbDir, `${id}.png`);
    await this.fs.writeBase64Atomic(path, pngBase64);
    e.thumbnail = path;
    e.thumbHash = hash;
    await this.saveIndex();
  }
  private thumbCache = new Map<string, { hash: string | null; url: string }>();
  /** data: URL of the cached thumbnail (cached in memory per thumbHash). */
  async thumbnailUrl(e: BoardEntry): Promise<string | null> {
    if (!e.thumbnail) return null;
    const c = this.thumbCache.get(e.id);
    if (c && c.hash === e.thumbHash) return c.url;
    const hash = e.thumbHash;
    try {
      const url = `data:image/png;base64,${await this.fs.readBase64(e.thumbnail)}`;
      this.thumbCache.set(e.id, { hash, url });
      return url;
    } catch {
      return null;
    }
  }

  // ------------------------------------------------------------------ folders
  async createFolder(name: string): Promise<Folder> {
    const f: Folder = {
      id: newId("f"),
      name: name.trim() || "New folder",
      parentId: null,
      order: this.folders.length,
    };
    this.folders.push(f);
    await this.saveIndex();
    return f;
  }
  async renameFolder(id: string, name: string) {
    const f = this.folders.find((x) => x.id === id);
    if (!f || !name.trim()) return;
    f.name = name.trim();
    await this.saveIndex();
  }
  /** Deleting a folder never deletes boards: they move to "No folder". */
  async deleteFolder(id: string) {
    this.folders = this.folders.filter((f) => f.id !== id);
    for (const b of this.boards) if (b.folderId === id) b.folderId = null;
    await this.saveIndex();
  }

  private require(id: string): BoardEntry {
    const e = this.get(id);
    if (!e) throw new Error(`Unknown board ${id}`);
    return e;
  }
}

export function describeProblem(p: LoadedBoard["problem"] | PathStatus | undefined): string {
  switch (p) {
    case "unreachable":
      return "location unavailable (is the drive or NAS connected?)";
    case "missing":
      return "file not found (moved or deleted in Finder?)";
    case "damaged":
      return "the file is damaged";
    default:
      return "unknown problem";
  }
}
