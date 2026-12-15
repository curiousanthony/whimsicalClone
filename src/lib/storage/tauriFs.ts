import { invoke } from "@tauri-apps/api/core";
import { FsError, type FileSystem, type PathStatus } from "./fs";

async function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  try {
    return await invoke<T>(cmd, args);
  } catch (e) {
    throw FsError.from(e);
  }
}

/** Real disk access through the Rust commands in src-tauri/src/lib.rs (atomic writes live in fsops.rs). */
export class TauriFs implements FileSystem {
  private dir: string | null = null;
  async appDataDir() {
    return (this.dir ??= await call<string>("app_data_dir"));
  }
  readText(path: string) {
    return call<string>("fs_read_text", { path });
  }
  readBase64(path: string) {
    return call<string>("fs_read_base64", { path });
  }
  writeTextAtomic(path: string, contents: string) {
    return call<void>("fs_write_text_atomic", { path, contents });
  }
  writeBase64Atomic(path: string, data: string) {
    return call<void>("fs_write_base64_atomic", { path, data });
  }
  status(path: string) {
    return call<PathStatus>("fs_status", { path });
  }
  remove(path: string) {
    return call<void>("fs_remove", { path });
  }
  move(from: string, to: string) {
    return call<void>("fs_move", { from, to });
  }
  cleanupTemp(dir: string) {
    return call<number>("fs_cleanup_temp", { dir });
  }
}
