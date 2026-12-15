import { FsError, dirname, type FileSystem, type PathStatus } from "./fs";

const TEMP_PREFIX = ".wc-tmp-";

/**
 * In-memory file system with the same semantics as TauriFs, plus test hooks:
 * - `unmount(prefix)` makes every path under it unreachable (an unplugged NAS);
 * - `crashNextWrite()` stops the next atomic write after the temp file, like a killed process.
 * Folders are implicit, except "volumes" (mount points) which must exist for a path to be reachable.
 */
export class MemoryFs implements FileSystem {
  files = new Map<string, string>();
  private unmounted = new Set<string>();
  private crashNext = false;
  writes = 0;

  constructor(private readonly dataDir = "/AppData") {}

  async appDataDir() {
    return this.dataDir;
  }

  unmount(prefix: string) {
    this.unmounted.add(prefix);
  }
  mount(prefix: string) {
    this.unmounted.delete(prefix);
  }
  crashNextWrite() {
    this.crashNext = true;
  }

  protected reachable(path: string): boolean {
    for (const p of this.unmounted) if (path === p || path.startsWith(p + "/")) return false;
    return true;
  }

  protected check(path: string) {
    if (!this.reachable(path)) throw new FsError("Unreachable", `${dirname(path)} is not available`);
  }

  async readText(path: string) {
    this.check(path);
    const v = this.files.get(path);
    if (v === undefined) throw new FsError("NotFound", path);
    return v;
  }
  async readBase64(path: string) {
    return this.readText(path);
  }

  async writeTextAtomic(path: string, contents: string) {
    this.check(path);
    const tmp = dirname(path) + "/" + TEMP_PREFIX + path.slice(path.lastIndexOf("/") + 1);
    if (this.crashNext) {
      this.crashNext = false;
      this.files.set(tmp, contents.slice(0, Math.floor(contents.length / 3)));
      await this.persist(tmp);
      throw new FsError("Io", "simulated crash during save");
    }
    this.files.set(tmp, contents);
    this.files.set(path, contents);
    this.files.delete(tmp);
    this.writes++;
    await this.persist(path, tmp);
  }
  async writeBase64Atomic(path: string, base64: string) {
    return this.writeTextAtomic(path, base64);
  }

  async status(path: string): Promise<PathStatus> {
    if (!this.reachable(path)) return "unreachable";
    return this.files.has(path) ? "ok" : "missing";
  }

  async remove(path: string) {
    this.check(path);
    this.files.delete(path);
    await this.persist(path);
  }

  async move(from: string, to: string) {
    this.check(from);
    this.check(to);
    const v = this.files.get(from);
    if (v === undefined) throw new FsError("NotFound", from);
    this.files.set(to, v);
    this.files.delete(from);
    await this.persist(from, to);
  }

  async cleanupTemp(dir: string) {
    let n = 0;
    for (const k of [...this.files.keys()]) {
      if (dirname(k) === dir && k.slice(dir.length + 1).startsWith(TEMP_PREFIX)) {
        this.files.delete(k);
        await this.persist(k);
        n++;
      }
    }
    return n;
  }

  /** Overridden by WebFs to persist changed paths. */
  protected async persist(..._paths: string[]): Promise<void> {}
}

/** MemoryFs persisted in IndexedDB, so the browser build keeps boards across reloads ("quit and relaunch"). */
export class WebFs extends MemoryFs {
  private db: IDBDatabase | null = null;

  static async open(name = "whimsical-clone-fs"): Promise<WebFs> {
    const fs = new WebFs("/AppData");
    fs.db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(name, 1);
      req.onupgradeneeded = () => req.result.createObjectStore("files");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = fs.db!.transaction("files", "readonly");
      const store = tx.objectStore("files");
      const req = store.openCursor();
      req.onsuccess = () => {
        const c = req.result;
        if (!c) return resolve();
        fs.files.set(String(c.key), String(c.value));
        c.continue();
      };
      req.onerror = () => reject(req.error);
    });
    return fs;
  }

  protected override async persist(...paths: string[]) {
    if (!this.db) return;
    const tx = this.db.transaction("files", "readwrite");
    const store = tx.objectStore("files");
    for (const p of paths) {
      const v = this.files.get(p);
      if (v === undefined) store.delete(p);
      else store.put(v, p);
    }
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
}
