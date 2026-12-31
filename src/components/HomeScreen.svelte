<script lang="ts">
  import { toCssPx, uiZoomTick } from "../lib/uiZoom";
  import { onMount } from "svelte";
  import whimsyIcon from "../assets/whimsy-icon.png";
  import {
    Clock,
    LayoutGrid,
    Trash2,
    Search,
    Workflow,
    Plus,
    FolderPlus,
    Folder as FolderIcon,
    FolderX,
    Ellipsis,
    HardDrive,
    CloudOff,
    FileQuestion,
    RotateCw,
    Link2,
    Upload,
    Undo2,
    Server,
    FolderOpen,
    Pencil,
    FolderInput,
    Info,
    FolderSearch,
    Save,
    Download,
    Copy,
  } from "@lucide/svelte";
  import type { BoardEntry, Library } from "../lib/storage/library";
  import { relativeTime } from "../lib/time";
  import BoardInfo from "./BoardInfo.svelte";
  import type { HomeActions } from "../lib/actions";
  import VersionPill from "./VersionPill.svelte";
  import type { Updater } from "../lib/updater/updater";

  let {
    lib,
    version,
    actions,
    focusSearch = false,
    updater = null,
    updaterVersion = 0,
  }: {
    lib: Library;
    version: number;
    actions: HomeActions;
    focusSearch?: boolean;
    updater?: Updater | null;
    updaterVersion?: number;
  } = $props();

  type View =
    | { kind: "recent" }
    | { kind: "all" }
    | { kind: "folder"; id: string }
    | { kind: "nofolder" }
    | { kind: "trash" };
  let view = $state<View>({ kind: "recent" });
  let query = $state("");
  let searchEl: HTMLInputElement;
  let menuFor = $state<string | null>(null);
  /** Right-click: the menu opens at the cursor (viewport coords). Null: opened with "…", anchored to the card. */
  let menuCursor = $state<{ x: number; y: number } | null>(null);
  let menuPos = $state<{ x: number; y: number }>({ x: 0, y: 0 });

  function closeMenu() {
    menuFor = null;
    moveFor = null;
    menuCursor = null;
  }
  /** Moves a cursor-placed menu to <body>, so no scrolling or filtered ancestor can clip or offset it. */
  function portal(node: HTMLElement, _at: { x: number; y: number } | null) {
    const home = node.parentElement;
    const place = (_next: { x: number; y: number } | null = _at) => {
      void _next;
      if (menuCursor) {
        if (node.parentElement !== document.body) document.body.appendChild(node);
      } else if (home && node.parentElement !== home) {
        // back to the "…" menu anchored to the card
        home.appendChild(node);
      }
    };
    place();
    return {
      update: place,
      destroy() {
        node.remove();
      },
    };
  }
  /** Keeps a cursor-placed menu fully inside the window. */
  let cursorMenuEl = $state<HTMLElement | null>(null);
  /** "…" menu on a card near the bottom of the window opens upward instead of running off-screen. */
  function placeAtCursor(node: HTMLElement) {
    cursorMenuEl = node;
    return {
      destroy() {
        if (cursorMenuEl === node) cursorMenuEl = null;
      },
    };
  }
  // Re-clamp whenever the cursor, the menu size (e.g. "Move to folder" expands) or the window changes.
  $effect(() => {
    const c = menuCursor;
    const node = cursorMenuEl;
    void moveFor;
    void $uiZoomTick;
    if (!node) return;
    if (!c) {
      const fit = () => {
        node.classList.remove("up");
        const r = node.getBoundingClientRect();
        const up = r.bottom > window.innerHeight - 8 && r.height + 8 < r.top;
        node.classList.toggle("up", up);
      };
      fit();
      const ro = new ResizeObserver(fit);
      ro.observe(node);
      return () => ro.disconnect();
    }
    const clamp = () => {
      const r = node.getBoundingClientRect();
      const pad = 8;
      const x = Math.max(pad, Math.min(c.x, window.innerWidth - r.width - pad));
      const y = Math.max(pad, Math.min(c.y, window.innerHeight - r.height - pad));
      if (x !== menuPos.x || y !== menuPos.y) menuPos = { x, y };
    };
    clamp();
    const ro = new ResizeObserver(clamp);
    ro.observe(node);
    window.addEventListener("resize", clamp);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", clamp);
    };
  });
  let moveFor = $state<string | null>(null);
  let infoFor = $state<string | null>(null);
  let renaming = $state<string | null>(null);
  let renameValue = $state("");
  let newFolder = $state<string | null>(null);
  let renamingFolder = $state<string | null>(null);
  let thumbs = $state<Record<string, string>>({});
  let dropTarget = $state<string | null>(null);

  function boardName(b: { name: string }) {
    void version;
    return b.name;
  }
  const folders = $derived((void version, [...lib.folders].sort((a, b) => a.order - b.order)));
  const counts = $derived.by(() => {
    void version;
    const c: Record<string, number> = { all: 0, none: 0 };
    for (const b of lib.recent()) {
      c.all!++;
      const k = b.folderId ?? "none";
      c[k] = (c[k] ?? 0) + 1;
    }
    return c;
  });
  const boards = $derived.by((): BoardEntry[] => {
    void version;
    if (query.trim()) return lib.search(query);
    switch (view.kind) {
      case "recent":
        return lib.recent().slice(0, 24);
      case "all":
        return lib.recent();
      case "folder":
        return lib.inFolder(view.id);
      case "nofolder":
        return lib.inFolder(null);
      case "trash":
        return lib.trashed();
    }
  });
  const title = $derived.by(() => {
    void version;
    if (query.trim()) return "Search results";
    if (view.kind === "folder") {
      const id = view.id;
      return lib.folders.find((f) => f.id === id)?.name ?? "Folder";
    }
    return { recent: "Recent", all: "All boards", nofolder: "No folder", trash: "Trash" }[view.kind];
  });
  const currentFolderId = $derived(view.kind === "folder" ? view.id : null);

  // load thumbnails for what is on screen (cached per thumbHash in the library)
  $effect(() => {
    const list = boards;
    void version;
    for (const b of list) {
      const want = b.thumbHash;
      void lib.thumbnailUrl(b).then((url) => {
        // ignore late answers for an older thumbnail
        if (url && lib.get(b.id)?.thumbHash === want && thumbs[b.id] !== url) thumbs[b.id] = url;
      });
    }
  });

  function badge(b: BoardEntry) {
    void version;
    const st = lib.status.get(b.id);
    if (st === "unreachable")
      return {
        kind: "offline",
        text: b.path.startsWith("/Volumes/") ? "Unavailable: NAS offline" : "Unavailable: location offline",
      };
    if (st === "missing") return { kind: "missing", text: "File not found" };
    if (lib.locationOf(b) === "external")
      return { kind: "external", text: b.path.startsWith("/Volumes/") ? "On NAS" : "Saved elsewhere" };
    return null;
  }
  function folderName(id: string | null) {
    return lib.folders.find((f) => f.id === id)?.name ?? null;
  }

  let renameCancelled = false;
  function startRename(b: BoardEntry) {
    menuFor = null;
    renameCancelled = false;
    renaming = b.id;
    renameValue = b.name;
  }
  async function commitRename() {
    const id = renaming;
    if (!id) return;
    renaming = null;
    if (renameCancelled) return;
    await lib.rename(id, renameValue);
  }
  /** Focus the field and select the current name, so typing replaces it. */
  function focusSelect(node: HTMLInputElement) {
    // focus synchronously, so the very next keystroke already goes into the field
    node.focus();
    node.select();
    // the click that opened the field may still move the caret to its end: select again after it
    queueMicrotask(() => {
      if (document.activeElement === node) node.select();
    });
  }
  async function commitNewFolder() {
    if (newFolder !== null && newFolder.trim()) {
      const f = await lib.createFolder(newFolder);
      view = { kind: "folder", id: f.id };
    }
    newFolder = null;
  }
  async function deleteForever(b: BoardEntry) {
    if (window.confirm(`Delete "${b.name}" forever? This can't be undone.`)) await lib.deleteForever(b.id);
  }
  function selectView(v: View) {
    view = v;
    query = "";
  }

  onMount(() => {
    // ⌘J on a board comes back here with the search field ready
    if (focusSearch) queueMicrotask(() => searchEl?.focus());
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (
        mod &&
        (e.key.toLowerCase() === "j" ||
          (e.shiftKey && e.key.toLowerCase() === "f") ||
          e.key.toLowerCase() === "f")
      ) {
        e.preventDefault();
        searchEl.focus();
        searchEl.select();
      } else if (mod && !e.shiftKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        actions.newBoard(currentFolderId);
      } else if (e.key === "Escape") {
        menuFor = moveFor = null;
        if (document.activeElement === searchEl) {
          query = "";
          searchEl.blur();
        }
      }
    };
    const onClick = () => {
      closeMenu();
    };
    // scrolling the board grid would leave a cursor-placed menu floating away from its card
    const onScroll = () => {
      if (menuCursor) closeMenu();
    };
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("click", onClick);
      window.removeEventListener("scroll", onScroll, true);
    };
  });
</script>

<div class="home">
  <div class="drag" data-tauri-drag-region></div>
  <aside class="sidebar glass">
    <div class="brand"><img class="logo" src={whimsyIcon} alt="" draggable="false" />Whimsy</div>
    <nav aria-label="Boards">
      <button
        class="nav"
        class:active={view.kind === "recent" && !query}
        onclick={() => selectView({ kind: "recent" })}
      >
        <Clock size={16} /> Recent
      </button>
      <button
        class="nav"
        class:active={view.kind === "all" && !query}
        onclick={() => selectView({ kind: "all" })}
      >
        <LayoutGrid size={16} /> All boards <span class="count">{counts.all}</span>
      </button>
      <div class="section">
        Folders
        <button
          class="mini"
          aria-label="New folder"
          title="New folder"
          onclick={(e) => {
            e.stopPropagation();
            newFolder = "";
          }}
        >
          <FolderPlus size={14} />
        </button>
      </div>
      {#each folders as f (f.id)}
        {#if renamingFolder === f.id}
          <!-- svelte-ignore a11y_autofocus -->
          <input
            class="inline"
            autofocus
            value={f.name}
            onkeydown={async (e) => {
              if (e.key === "Enter") {
                await lib.renameFolder(f.id, e.currentTarget.value);
                renamingFolder = null;
              }
              if (e.key === "Escape") renamingFolder = null;
            }}
            onblur={async (e) => {
              await lib.renameFolder(f.id, e.currentTarget.value);
              renamingFolder = null;
            }}
          />
        {:else}
          <button
            class="nav"
            class:active={view.kind === "folder" && view.id === f.id && !query}
            class:drop={dropTarget === f.id}
            ondblclick={() => (renamingFolder = f.id)}
            onclick={() => selectView({ kind: "folder", id: f.id })}
            ondragover={(e) => {
              e.preventDefault();
              dropTarget = f.id;
            }}
            ondragleave={() => (dropTarget = null)}
            ondrop={async (e) => {
              e.preventDefault();
              dropTarget = null;
              const id = e.dataTransfer?.getData("text/board-id");
              if (id) await lib.moveToFolder(id, f.id);
            }}
          >
            <FolderIcon size={16} /> <span class="fname">{f.name}</span>
            <span class="count">{counts[f.id] ?? 0}</span>
          </button>
        {/if}
      {/each}
      {#if newFolder !== null}
        <!-- svelte-ignore a11y_autofocus -->
        <input
          class="inline"
          placeholder="Folder name"
          aria-label="Folder name"
          autofocus
          bind:value={newFolder}
          onclick={(e) => e.stopPropagation()}
          onkeydown={(e) => {
            if (e.key === "Enter") commitNewFolder();
            if (e.key === "Escape") newFolder = null;
          }}
          onblur={commitNewFolder}
        />
      {/if}
      <button
        class="nav"
        class:active={view.kind === "nofolder" && !query}
        class:drop={dropTarget === "none"}
        onclick={() => selectView({ kind: "nofolder" })}
        ondragover={(e) => {
          e.preventDefault();
          dropTarget = "none";
        }}
        ondragleave={() => (dropTarget = null)}
        ondrop={async (e) => {
          e.preventDefault();
          dropTarget = null;
          const id = e.dataTransfer?.getData("text/board-id");
          if (id) await lib.moveToFolder(id, null);
        }}
      >
        <FolderX size={16} /> No folder <span class="count">{counts.none ?? 0}</span>
      </button>
      <div class="gap"></div>
      <button
        class="nav"
        class:active={view.kind === "trash" && !query}
        onclick={() => selectView({ kind: "trash" })}
      >
        <Trash2 size={16} /> Trash
      </button>
    </nav>
    <div class="foot">
      <button class="link" onclick={() => actions.importBoard(currentFolderId)}>
        <Upload size={13} /> Import board…
      </button>
      {#if view.kind === "folder"}
        {@const fid = view.id}
        <button
          class="link danger"
          onclick={async () => {
            if (window.confirm("Delete this folder? Its boards move to No folder.")) {
              await lib.deleteFolder(fid);
              selectView({ kind: "recent" });
            }
          }}
        >
          Delete folder
        </button>
      {/if}
      {#if updater}<VersionPill {updater} version={updaterVersion} />{/if}
    </div>
  </aside>

  <section class="main">
    <header class="top" data-tauri-drag-region>
      <label class="search glass">
        <Search size={16} />
        <input
          bind:this={searchEl}
          bind:value={query}
          placeholder="Search all boards and their content…"
          aria-label="Search boards"
        />
        <kbd>⌘J</kbd>
      </label>
      <span class="spacer" data-tauri-drag-region></span>
      <button class="new" onclick={() => actions.newBoard(currentFolderId)}>
        <Plus size={16} /> New board
      </button>
    </header>
    <div class="heading">
      <h1>{title}</h1>
      <span class="sub">
        {#if query.trim()}{boards.length} board{boards.length === 1 ? "" : "s"} found{:else if view.kind === "trash"}Boards
          here can be restored{:else}Boards you made with this app{/if}
      </span>
    </div>

    {#if boards.length === 0}
      <div class="empty">
        {#if query.trim()}No board matches “{query}”.{:else if view.kind === "trash"}The Trash is empty.{:else}No
          boards yet. <button class="inline-new" onclick={() => actions.newBoard(currentFolderId)}>
            Create one
          </button>{/if}
      </div>
    {:else}
      <div class="grid" role="list">
        {#each boards as b (b.id)}
          {@const bd = badge(b)}
          <div
            class="card"
            class:dim={bd?.kind === "offline" || bd?.kind === "missing"}
            role="listitem"
            aria-label={boardName(b)}
            draggable={view.kind !== "trash"}
            ondragstart={(e) => e.dataTransfer?.setData("text/board-id", b.id)}
            oncontextmenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              menuFor = b.id;
              moveFor = null;
              menuCursor = { x: e.clientX, y: e.clientY };
              menuPos = { x: e.clientX, y: e.clientY };
            }}
          >
            <button
              class="thumb"
              aria-label="Open {boardName(b)}"
              aria-disabled={view.kind === "trash" ? "true" : undefined}
              ondblclick={() => view.kind !== "trash" && actions.open(b.id)}
              onclick={() => view.kind !== "trash" && actions.open(b.id)}
            >
              {#if thumbs[b.id]}<img src={thumbs[b.id]} alt="" />{:else}<span class="placeholder">
                  <Workflow size={28} />
                </span>{/if}
              {#if bd}
                <span class="badge {bd.kind}">
                  {#if bd.kind === "offline"}<CloudOff
                      size={12}
                    />{:else if bd.kind === "missing"}<FileQuestion
                      size={12}
                    />{:else if bd.text === "On NAS"}<Server size={12} />{:else}<HardDrive size={12} />{/if}
                  {bd.text}
                </span>
              {/if}
            </button>
            <div class="meta">
              {#if renaming === b.id}
                <input
                  class="rename"
                  aria-label="Board name"
                  use:focusSelect
                  bind:value={renameValue}
                  onkeydown={(e) => {
                    e.stopPropagation();
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void commitRename();
                    }
                    if (e.key === "Escape") {
                      renameCancelled = true;
                      renaming = null;
                    }
                  }}
                  onblur={commitRename}
                />
              {:else}
                <span class="name">{b.name}</span>
              {/if}
              <span class="when">{relativeTime(Math.max(b.modifiedAt, b.lastOpenedAt))}</span>
              <button
                class="more"
                aria-label="Board actions"
                onclick={(e) => {
                  e.stopPropagation();
                  const same = menuFor === b.id && !menuCursor;
                  menuFor = same ? null : b.id;
                  moveFor = null;
                  menuCursor = null;
                }}
              >
                <Ellipsis size={16} />
              </button>
            </div>
            <div class="folder-line"><FolderIcon size={11} /> {folderName(b.folderId) ?? "No folder"}</div>
            {#if bd?.kind === "offline" || bd?.kind === "missing"}
              <div class="fix">
                <button onclick={() => lib.refreshStatus([b.id])}><RotateCw size={12} /> Retry</button>
                <button onclick={() => actions.relink(b.id)}><Link2 size={12} /> Relink…</button>
              </div>
            {/if}
            {#if menuFor === b.id}
              <div
                class="menu glass"
                class:at-cursor={!!menuCursor}
                style:left={menuCursor ? `${toCssPx(menuPos.x, $uiZoomTick)}px` : undefined}
                style:top={menuCursor ? `${toCssPx(menuPos.y, $uiZoomTick)}px` : undefined}
                use:portal={menuCursor}
                use:placeAtCursor
                role="menu"
                tabindex="-1"
                onclick={(e) => e.stopPropagation()}
                oncontextmenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                onkeydown={() => {}}
              >
                {#if view.kind === "trash"}
                  <button
                    role="menuitem"
                    onclick={() => {
                      lib.restore(b.id);
                      menuFor = null;
                    }}
                  >
                    <Undo2 size={14} /> Restore
                  </button>
                  <button
                    role="menuitem"
                    class="danger"
                    onclick={() => {
                      menuFor = null;
                      deleteForever(b);
                    }}
                  >
                    <Trash2 size={15} /> Delete forever
                  </button>
                {:else}
                  <button
                    role="menuitem"
                    onclick={() => {
                      menuFor = null;
                      actions.open(b.id);
                    }}
                  >
                    <FolderOpen size={15} /> Open
                  </button>
                  <button role="menuitem" onclick={() => startRename(b)}><Pencil size={15} /> Rename</button>
                  <button role="menuitem" onclick={() => (moveFor = moveFor === b.id ? null : b.id)}>
                    <FolderInput size={15} /> Move to folder ›
                  </button>
                  {#if moveFor === b.id}
                    <div class="submenu">
                      {#each folders as f (f.id)}
                        <button
                          role="menuitem"
                          class:on={b.folderId === f.id}
                          onclick={() => {
                            lib.moveToFolder(b.id, f.id);
                            menuFor = moveFor = null;
                          }}
                        >
                          {f.name}
                        </button>
                      {/each}
                      <button
                        role="menuitem"
                        class:on={b.folderId === null}
                        onclick={() => {
                          lib.moveToFolder(b.id, null);
                          menuFor = moveFor = null;
                        }}
                      >
                        No folder
                      </button>
                    </div>
                  {/if}
                  <button
                    role="menuitem"
                    onclick={() => {
                      menuFor = null;
                      infoFor = b.id;
                    }}
                  >
                    <Info size={15} /> Board info
                  </button>
                  {#if actions.showInFinder}
                    <button
                      role="menuitem"
                      onclick={() => {
                        closeMenu();
                        actions.showInFinder?.(b.id);
                      }}
                    >
                      <FolderSearch size={15} /> Show in Finder
                    </button>
                  {/if}
                  <button
                    role="menuitem"
                    onclick={() => {
                      menuFor = null;
                      actions.saveAs(b.id);
                    }}
                  >
                    <Save size={15} /> Save as…
                  </button>
                  <button
                    role="menuitem"
                    onclick={() => {
                      menuFor = null;
                      actions.exportBoard(b.id);
                    }}
                  >
                    <Download size={15} /> Export…
                  </button>
                  <button
                    role="menuitem"
                    onclick={() => {
                      menuFor = null;
                      lib.duplicate(b.id);
                    }}
                  >
                    <Copy size={15} /> Duplicate
                  </button>
                  <div class="msep"></div>
                  <button
                    role="menuitem"
                    class="danger"
                    onclick={() => {
                      menuFor = null;
                      lib.trash(b.id);
                    }}
                  >
                    <Trash2 size={15} /> Move to Trash
                  </button>
                {/if}
              </div>
            {/if}
          </div>
        {/each}
      </div>
    {/if}
  </section>
</div>

{#if infoFor}
  {@const e = lib.get(infoFor)}
  {#if e}
    <BoardInfo
      {lib}
      entry={e}
      {version}
      onClose={() => (infoFor = null)}
      onSaveAs={() => actions.saveAs(e.id)}
      onExport={() => actions.exportBoard(e.id)}
      onRelink={() => actions.relink(e.id)}
    />
  {/if}
{/if}

<style>
  .home {
    position: absolute;
    inset: 0;
    display: flex;
    gap: 8px;
    padding: 8px;
    background:
      radial-gradient(1200px 600px at 90% 0%, rgba(123, 79, 224, 0.08), transparent 60%),
      radial-gradient(900px 500px at 60% 100%, rgba(45, 180, 160, 0.06), transparent 60%),
      rgba(236, 240, 246, 0.82);
  }
  .drag {
    position: absolute;
    inset: 0 0 auto 0;
    height: 40px;
  }
  .sidebar {
    position: relative;
    width: 228px;
    flex: none;
    padding: 44px 10px 12px;
    display: flex;
    flex-direction: column;
    background: rgba(255, 255, 255, 0.7);
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    font-weight: 700;
    padding: 0 8px 14px;
  }
  /* The Liquid Glass app icon already carries its own ~10 % transparent margin. */
  .logo {
    width: 30px;
    height: 30px;
    margin: -3px -3px -3px -3px;
    display: block;
    user-select: none;
  }
  nav {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 1px;
    overflow: auto;
  }
  .nav {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 10px;
    border: 0;
    background: transparent;
    padding: 7px 8px;
    border-radius: 9px;
    text-align: left;
  }
  .nav:hover {
    background: var(--glass-hover);
  }
  .nav.active {
    background: var(--accent-soft);
    color: var(--accent);
    font-weight: 600;
  }
  .nav.drop {
    outline: 2px dashed var(--accent);
  }
  .fname {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .count {
    margin-left: auto;
    font-size: 11.5px;
    color: var(--muted);
    font-weight: 400;
  }
  .section {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
    padding: 16px 8px 6px;
  }
  .mini {
    border: 0;
    background: transparent;
    border-radius: 6px;
    padding: 2px;
    display: grid;
    color: var(--muted);
  }
  .mini:hover {
    background: var(--glass-hover);
  }
  .inline {
    margin: 2px 0;
    padding: 6px 8px;
    border-radius: 8px;
    border: 1px solid var(--accent);
    outline: none;
    background: #fff;
    user-select: text;
  }
  .gap {
    height: 10px;
  }
  .foot {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 8px 8px 0;
  }
  .link {
    display: flex;
    align-items: center;
    gap: 6px;
    border: 0;
    background: transparent;
    color: var(--muted);
    font-size: 12.5px;
    padding: 2px 0;
  }
  .link:hover {
    color: var(--ink);
  }
  .danger {
    color: var(--danger) !important;
  }
  .main {
    position: relative;
    flex: 1;
    padding: 4px 8px;
    min-width: 0;
    overflow: auto;
  }
  .top {
    display: flex;
    align-items: center;
    gap: 10px;
    height: 44px;
  }
  .search {
    display: flex;
    align-items: center;
    gap: 8px;
    width: min(420px, 50%);
    padding: 7px 10px;
    border-radius: 12px;
    color: var(--muted);
  }
  .search input {
    flex: 1;
    border: 0;
    background: transparent;
    outline: none;
    color: var(--ink);
    user-select: text;
  }
  .search kbd {
    font-size: 11px;
    background: rgba(41, 56, 69, 0.07);
    padding: 1px 6px;
    border-radius: 6px;
  }
  .spacer {
    flex: 1;
    align-self: stretch;
  }
  .new {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border: 0;
    background: var(--accent);
    color: #fff;
    font-weight: 600;
    padding: 8px 14px;
    border-radius: 11px;
    box-shadow: 0 4px 14px rgba(123, 79, 224, 0.35);
  }
  .heading {
    display: flex;
    align-items: baseline;
    gap: 10px;
    margin: 18px 0 14px;
  }
  h1 {
    font-size: 22px;
    margin: 0;
  }
  .sub {
    color: var(--muted);
    font-size: 12.5px;
  }
  .empty {
    color: var(--muted);
    padding: 30px 0;
  }
  .inline-new {
    border: 0;
    background: none;
    color: var(--accent);
    font-weight: 600;
    padding: 0;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(232px, 1fr));
    gap: 16px;
    padding-bottom: 30px;
  }
  .card {
    position: relative;
    background: rgba(255, 255, 255, 0.85);
    border: 1px solid rgba(255, 255, 255, 0.9);
    border-radius: 14px;
    box-shadow: 0 6px 18px rgba(24, 36, 48, 0.08);
    padding-bottom: 10px;
  }
  .card:hover {
    box-shadow: 0 10px 26px rgba(24, 36, 48, 0.14);
  }
  .thumb {
    position: relative;
    display: block;
    width: 100%;
    aspect-ratio: 16 / 10;
    border: 0;
    padding: 0;
    border-radius: 14px 14px 0 0;
    background: #f6f8fa;
    overflow: hidden;
    border-bottom: 1px solid rgba(41, 56, 69, 0.06);
  }
  .thumb img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .placeholder {
    display: grid;
    place-items: center;
    height: 100%;
    color: rgba(41, 56, 69, 0.18);
  }
  .card.dim .thumb img,
  .card.dim .placeholder {
    opacity: 0.4;
    filter: grayscale(1);
  }
  .badge {
    position: absolute;
    top: 8px;
    left: 8px;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 11px;
    font-weight: 600;
    padding: 3px 8px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.92);
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
  }
  .badge.offline,
  .badge.missing {
    color: #b4232a;
  }
  .meta {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 10px 0 12px;
  }
  .name {
    flex: 1;
    font-weight: 600;
    font-size: 13.5px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .rename {
    flex: 1;
    min-width: 0;
    font-weight: 600;
    border: 1px solid var(--accent);
    border-radius: 6px;
    padding: 2px 5px;
    outline: none;
    user-select: text;
  }
  .when {
    font-size: 12px;
    color: var(--muted);
  }
  .more {
    border: 0;
    background: transparent;
    border-radius: 6px;
    padding: 2px;
    display: grid;
    color: var(--muted);
  }
  .more:hover {
    background: var(--glass-hover);
  }
  .folder-line {
    display: flex;
    align-items: center;
    gap: 5px;
    font-size: 11.5px;
    color: var(--muted);
    padding: 4px 12px 0;
  }
  .fix {
    display: flex;
    gap: 6px;
    padding: 8px 12px 0;
  }
  .fix button {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    border: 0;
    border-radius: 8px;
    padding: 4px 9px;
    font-size: 12px;
    font-weight: 600;
    background: rgba(41, 56, 69, 0.07);
  }
  .fix button:hover {
    background: rgba(41, 56, 69, 0.13);
  }
  .menu {
    position: absolute;
    right: 6px;
    top: calc(100% - 34px);
    width: 200px;
    padding: 6px;
    border-radius: 12px;
    background: var(--glass-strong);
    z-index: 30;
    display: flex;
    flex-direction: column;
  }
  .menu.up {
    top: auto;
    bottom: 30px;
  }
  .menu.at-cursor {
    position: fixed;
    right: auto;
    z-index: 90;
  }
  .menu button {
    display: flex;
    align-items: center;
    gap: 9px;
    white-space: nowrap;
    border: 0;
    background: transparent;
    text-align: left;
    padding: 6px 9px;
    border-radius: 7px;
    font-size: 13px;
  }
  .menu button :global(svg) {
    flex: none;
    color: var(--muted);
  }
  .menu button.danger :global(svg) {
    color: var(--danger);
  }
  .menu button:hover {
    background: var(--glass-hover);
  }
  .menu button.on {
    color: var(--accent);
    font-weight: 600;
  }
  .submenu {
    margin: 2px 0 4px 10px;
    padding-left: 6px;
    border-left: 2px solid rgba(41, 56, 69, 0.1);
    display: flex;
    flex-direction: column;
  }
  .msep {
    height: 1px;
    background: rgba(41, 56, 69, 0.1);
    margin: 4px 0;
  }
</style>
