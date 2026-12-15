import { BOARD_EXT } from "./format";

/** Native file pickers (Tauri) or prompt() fallbacks (browser build and UI tests). */
export interface Dialogs {
  /** Where to save a board (Save as… / Export…). */
  saveBoardPath(defaultName: string, title: string): Promise<string | null>;
  /** Pick an existing board file (Import… / Relink…). */
  openBoardPath(title: string): Promise<string | null>;
}

const filters = [{ name: "Whimsical Clone board", extensions: [BOARD_EXT] }];

export class TauriDialogs implements Dialogs {
  async saveBoardPath(defaultName: string, title: string) {
    const { save } = await import("@tauri-apps/plugin-dialog");
    const p = await save({ title, defaultPath: `${defaultName}.${BOARD_EXT}`, filters });
    if (!p) return null;
    return p.endsWith(`.${BOARD_EXT}`) ? p : `${p}.${BOARD_EXT}`;
  }
  async openBoardPath(title: string) {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const p = await open({ title, multiple: false, directory: false, filters });
    return typeof p === "string" ? p : null;
  }
}

export class PromptDialogs implements Dialogs {
  async saveBoardPath(defaultName: string, title: string) {
    const p = window.prompt(
      `${title}: full path of the new file`,
      `/Volumes/NAS/Boards/${defaultName}.${BOARD_EXT}`,
    );
    return p?.trim() || null;
  }
  async openBoardPath(title: string) {
    const p = window.prompt(`${title}: full path of the board file`);
    return p?.trim() || null;
  }
}
