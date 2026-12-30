<script lang="ts">
  import { onMount } from "svelte";
  import HomeScreen from "./components/HomeScreen.svelte";
  import BoardView from "./components/BoardView.svelte";
  import BoardInfo from "./components/BoardInfo.svelte";
  import { isTauri } from "./lib/platform";
  import { Editor } from "./lib/canvas/editor";
  import { Scene } from "./lib/canvas/scene";
  import { Library, describeProblem, type BoardEntry } from "./lib/storage/library";
  import { BoardSession } from "./lib/storage/session";
  import { TauriFs } from "./lib/storage/tauriFs";
  import { WebFs } from "./lib/storage/memoryFs";
  import { PromptDialogs, TauriDialogs, type Dialogs } from "./lib/storage/dialogs";
  import { renderThumbnail } from "./lib/storage/thumbnail";
  import { safeFileName } from "./lib/storage/fs";
  import type { HomeActions } from "./lib/actions";
  import UpdateBanner from "./components/UpdateBanner.svelte";
  import { createUpdater } from "./lib/updater/backend";
  import { STARTUP_CHECK_DELAY_MS } from "./lib/updater/updater";
  import { installUiZoom } from "./lib/uiZoom";

  interface OpenBoard {
    entry: BoardEntry;
    editor: Editor;
    session: BoardSession;
    notice: string;
  }

  let lib = $state<Library | null>(null);
  let libVersion = $state(0);
  let sessionVersion = $state(0);
  let open = $state<OpenBoard | null>(null);
  let infoOpen = $state(false);
  let toast = $state("");
  /** Set by ⌘J on a board: Home opens with its search field focused. */
  let focusSearch = $state(false);
  let dialogs: Dialogs = new PromptDialogs();
  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  let updaterVersion = $state(0);
  // The backend is chosen from the runtime: Tauri plugins in the Mac app, a mock in tests, none on the web.
  const updater = createUpdater(async () => {
    if (open) {
      // commit a note draft still inside its 500 ms debounce before the restart closes the session
      open.editor.flushNote?.();
      await open.session.close();
    }
  });
  updater.subscribe(() => updaterVersion++);

  function say(msg: string) {
    toast = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toast = ""), 4000);
  }

  onMount(() => {
    const unzoom = installUiZoom();
    let unsubLib = () => {};
    let unlisten: (() => void) | undefined;
    void (async () => {
      const tauri = isTauri();
      const fs = tauri ? new TauriFs() : await WebFs.open();
      if (tauri) dialogs = new TauriDialogs();
      else window.__wcfs = fs as WebFs;
      const l = await Library.open(fs);
      unsubLib = l.subscribe(() => libVersion++);
      lib = l;
      window.__wclib = l;
      void l.refreshStatus();
      if (tauri) {
        const { getCurrentWindow } = await import("@tauri-apps/api/window");
        // flush the open board before the window closes (⌘Q / red button)
        unlisten = await getCurrentWindow().onCloseRequested(async () => {
          await serialize(async () => {
            if (open) await leaveBoard(open);
          });
        });
      }
    })();
    // silent background update check, after the library is on screen; failures (offline) stay silent
    void updater.loadVersion();
    const updateTimer = updater.state.supported
      ? setTimeout(() => void updater.check(false), STARTUP_CHECK_DELAY_MS)
      : undefined;
    const onFocus = () => lib && !open && void lib.refreshStatus();
    window.addEventListener("focus", onFocus);
    return () => {
      unzoom();
      unsubLib();
      unlisten?.();
      window.removeEventListener("focus", onFocus);
      clearTimeout(updateTimer);
    };
  });

  /**
   * Boards opened in this session that were made with "New board": their first content change
   * (even if later undone or deleted) makes them a real board that is kept.
   */
  const freshBoards = new Map<string, { scene: Scene; revision: number; unsub: () => void }>(); // eslint-disable-line svelte/prefer-svelte-reactivity -- not reactive state
  function watchFreshBoard(id: string, scene: Scene) {
    const f = { scene, revision: scene.revision, unsub: () => {} };
    f.unsub = scene.subscribe(() => {
      if (scene.revision !== f.revision) {
        lib?.keepBoard(id);
        f.unsub();
        freshBoards.delete(id);
      }
    });
    freshBoards.set(id, f);
  }
  /** Leaving a board: close its session, then drop it if it is a new board nobody touched. */
  async function leaveBoard(o: OpenBoard) {
    o.editor.flushNote?.();
    await o.session.close();
    const f = freshBoards.get(o.entry.id);
    if (f) {
      f.unsub();
      freshBoards.delete(o.entry.id);
    }
    if (lib?.isUntouchedNewBoard(o.entry.id)) {
      if (f && f.scene.revision !== f.revision) lib.keepBoard(o.entry.id);
      else await lib.discardIfUntouched(o.entry.id, o.editor.scene.toJSON());
    }
  }

  function openBoard(id: string, opts: { fresh?: boolean } = {}) {
    return serialize(() => openBoardNow(id, opts));
  }

  async function openBoardNow(id: string, opts: { fresh?: boolean } = {}) {
    if (!lib) return;
    // opening another board leaves the current one (normally boards are opened from Home)
    if (open && open.entry.id !== id) {
      const prev = open;
      open = null;
      infoOpen = false;
      await leaveBoard(prev);
    }
    try {
      const loaded = await lib.loadBoard(id);
      const scene = new Scene(loaded.scene);
      const editor = new Editor(scene);
      const session = new BoardSession(lib, id, scene, { render: renderThumbnail });
      session.subscribe(() => sessionVersion++);
      let notice = "";
      if (loaded.fromBackup) {
        notice =
          loaded.problem === "damaged"
            ? "The board file was damaged; opened the last good local copy. It will be saved back."
            : `Opened the local copy: ${describeProblem(loaded.problem)}. Your edits are kept and saved when it's back.`;
        if (loaded.problem === "damaged") void session.save();
      }
      if (opts.fresh) watchFreshBoard(id, scene);
      open = { entry: loaded.entry, editor, session, notice };
    } catch (e) {
      say(e instanceof Error ? e.message : String(e));
    }
  }

  /**
   * Board transitions (open, new, back to Home) run one after another, so a board can't be reopened
   * while the previous visit is still being closed and possibly discarded.
   */
  let transition: Promise<unknown> = Promise.resolve();
  function serialize<T>(fn: () => Promise<T>): Promise<T> {
    const next = transition.then(fn, fn);
    transition = next.catch(() => {});
    return next;
  }

  async function goHome() {
    await serialize(leaveToHome);
  }

  async function leaveToHome() {
    if (!open) return;
    const o = open;
    open = null;
    infoOpen = false;
    await leaveBoard(o);
    void lib?.refreshStatus();
  }

  async function sceneFor(id: string) {
    if (open && open.entry.id === id) return open.editor.scene.toJSON();
    return (await lib!.loadBoard(id, { touch: false })).scene;
  }

  const actions: HomeActions = {
    open: (id) => void openBoard(id),
    newBoard: (folderId) =>
      void serialize(async () => {
        if (!lib) return;
        const e = await lib.createBoard({ folderId });
        await lib.markNewBoard(e.id);
        await openBoardNow(e.id, { fresh: true });
      }),
    saveAs: async (id) => {
      const e = lib?.get(id);
      if (!lib || !e) return;
      const path = await dialogs.saveBoardPath(safeFileName(e.name), "Save board as");
      if (!path) return;
      try {
        if (open?.entry.id === id) await open.session.save().catch(() => {});
        await lib.saveAs(id, path, await sceneFor(id));
        say(`Saved to ${path}`);
      } catch (err) {
        say(`Couldn't save there: ${err instanceof Error ? err.message : String(err)}`);
      }
    },
    exportBoard: async (id) => {
      const e = lib?.get(id);
      if (!lib || !e) return;
      const path = await dialogs.saveBoardPath(safeFileName(e.name), "Export board");
      if (!path) return;
      try {
        await lib.exportBoard(id, path, await sceneFor(id));
        say(`Exported to ${path}`);
      } catch (err) {
        say(`Export failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    },
    showInFinder: !isTauri()
      ? undefined
      : async (id) => {
          const e = lib?.get(id);
          if (!e || !isTauri()) return;
          try {
            const { invoke } = await import("@tauri-apps/api/core");
            await invoke("reveal_in_finder", { path: e.path });
          } catch (err) {
            say(`Couldn't show it in Finder: ${err instanceof Error ? err.message : String(err)}`);
          }
        },
    relink: async (id) => {
      if (!lib) return;
      const path = await dialogs.openBoardPath("Find the board file");
      if (!path) return;
      try {
        await lib.relink(id, path);
        say("Board relinked");
      } catch (err) {
        say(`Couldn't relink: ${err instanceof Error ? err.message : String(err)}`);
      }
    },
    importBoard: async (folderId) => {
      if (!lib) return;
      const path = await dialogs.openBoardPath("Import a board file");
      if (!path) return;
      try {
        const e = await lib.importBoard(path, folderId);
        say(`Imported “${e.name}”`);
      } catch (err) {
        say(`Import failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    },
  };

  /**
   * Name shown in the board header. `open.entry` is wrapped by Svelte's $state proxy, which caches
   * `name`; Library.rename changes the raw entry, so the cached value stayed "Untitled board".
   * The rename handler therefore records the new name here as well.
   */
  let renamed = $state<{ id: string; name: string } | null>(null);
  const boardTitle = $derived(
    (void libVersion, open ? (renamed && renamed.id === open.entry.id ? renamed.name : open.entry.name) : ""),
  );
  const saveStatus = $derived((void sessionVersion, open?.session.statusText ?? ""));
  const offline = $derived((void sessionVersion, open?.session.state === "offline"));
</script>

{#if lib}
  {#if open}
    {#key open.entry.id}
      <BoardView
        editor={open.editor}
        title={boardTitle}
        status={saveStatus}
        {offline}
        notice={open.notice}
        onHome={() => {
          focusSearch = false;
          void goHome();
        }}
        onSearch={() => {
          focusSearch = true;
          void goHome();
        }}
        onRename={(n) => {
          if (!open || !lib) return;
          const id = open.entry.id;
          const name = n.trim();
          if (name) renamed = { id, name };
          void lib.rename(id, n);
        }}
        onInfo={() => (infoOpen = true)}
        onSaveAs={() => open && actions.saveAs(open.entry.id)}
        onExport={() => open && actions.exportBoard(open.entry.id)}
        onShowInFinder={isTauri() ? () => open && actions.showInFinder?.(open.entry.id) : undefined}
        onCheckUpdates={() => void updater.check(true)}
      />
    {/key}
    {#if infoOpen}
      <BoardInfo
        {lib}
        entry={open.entry}
        version={libVersion}
        onClose={() => (infoOpen = false)}
        onSaveAs={() => open && actions.saveAs(open.entry.id)}
        onExport={() => open && actions.exportBoard(open.entry.id)}
        onRelink={() => open && actions.relink(open.entry.id)}
      />
    {/if}
  {:else}
    <HomeScreen {lib} version={libVersion} {actions} {focusSearch} {updater} {updaterVersion} />
  {/if}
{/if}

<UpdateBanner {updater} version={updaterVersion} where={open ? "board" : "home"} />

{#if toast}<div class="toast glass" role="status">{toast}</div>{/if}

<style>
  .toast {
    position: fixed;
    bottom: 18px;
    left: 50%;
    transform: translateX(-50%);
    padding: 9px 16px;
    border-radius: 12px;
    font-size: 13px;
    z-index: 100;
    background: var(--glass-strong);
  }
</style>
