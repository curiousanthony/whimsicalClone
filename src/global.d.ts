import type { Editor } from "./lib/canvas/editor";
import type { Library } from "./lib/storage/library";
import type { WebFs } from "./lib/storage/memoryFs";

declare global {
  interface Window {
    /** Test/debug handles (the open board's editor, the library, the browser file store). */
    __wc?: Editor;
    __wclib?: Library;
    __wcfs?: WebFs;
  }
}

export {};
