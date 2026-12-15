/** File-system abstraction: TauriFs (real disk, atomic writes in Rust) and MemoryFs/WebFs (tests, browser dev). */
export type PathStatus = "ok" | "missing" | "unreachable";
export type FsErrorCode = "NotFound" | "Unreachable" | "Io";

export class FsError extends Error {
  constructor(
    readonly code: FsErrorCode,
    message: string,
  ) {
    super(`${code}: ${message}`);
    this.name = "FsError";
  }
  static from(e: unknown): FsError {
    if (e instanceof FsError) return e;
    const s = typeof e === "string" ? e : e instanceof Error ? e.message : String(e);
    const m = /^(NotFound|Unreachable|Io): ?(.*)$/s.exec(s);
    return m ? new FsError(m[1] as FsErrorCode, m[2]!) : new FsError("Io", s);
  }
}

export interface FileSystem {
  /** App's private folder (Application Support/<bundle id> on macOS). */
  appDataDir(): Promise<string>;
  readText(path: string): Promise<string>;
  readBase64(path: string): Promise<string>;
  /** Temp file + fsync + rename; creates missing parent folders. */
  writeTextAtomic(path: string, contents: string): Promise<void>;
  writeBase64Atomic(path: string, base64: string): Promise<void>;
  status(path: string): Promise<PathStatus>;
  /** No error if the file does not exist. */
  remove(path: string): Promise<void>;
  /** Move/rename, across volumes too. */
  move(from: string, to: string): Promise<void>;
  /** Delete leftovers of interrupted saves in a folder. */
  cleanupTemp(dir: string): Promise<number>;
}

export function joinPath(...parts: string[]): string {
  return parts
    .filter(Boolean)
    .map((p, i) => (i === 0 ? p.replace(/\/+$/, "") : p.replace(/^\/+|\/+$/g, "")))
    .join("/");
}

export function dirname(path: string): string {
  const i = path.lastIndexOf("/");
  return i <= 0 ? "/" : path.slice(0, i);
}

export function basename(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

/** Folder-safe file name for a board name. */
export function safeFileName(name: string): string {
  const s = name
    // eslint-disable-next-line no-control-regex
    .replace(/[/\\:*?"<>|\u0000-\u001f]/g, "-")
    .trim()
    .slice(0, 80);
  return s || "Untitled board";
}
