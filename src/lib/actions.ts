/** Board-level actions the home screen and the board title menu delegate to App (they need dialogs and the open session). */
export interface HomeActions {
  open: (id: string) => void;
  newBoard: (folderId: string | null) => void;
  saveAs: (id: string) => void;
  exportBoard: (id: string) => void;
  relink: (id: string) => void;
  /** Show in Finder (Mac app only; absent in the browser build, which hides the option). */
  showInFinder?: (id: string) => void;
  importBoard: (folderId: string | null) => void;
}
