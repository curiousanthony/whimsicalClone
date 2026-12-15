import type { Editor } from "./lib/canvas/editor";

declare global {
  interface Window {
    /** Test/debug handle on the open board's editor. */
    __wc?: Editor;
  }
}

export {};
