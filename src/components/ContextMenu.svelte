<script lang="ts">
  import { toCssPx, uiZoomTick } from "../lib/uiZoom";
  import { untrack } from "svelte";
  import {
    AlignCenterHorizontal,
    AlignCenterVertical,
    AlignEndHorizontal,
    AlignEndVertical,
    AlignStartHorizontal,
    AlignStartVertical,
    ArrowDownToLine,
    ArrowLeftRight,
    ArrowUpToLine,
    ChevronRight,
    ChevronsDownUp,
    ChevronsUpDown,
    ClipboardPaste,
    ClipboardType,
    Copy,
    CopyPlus,
    Files,
    GitFork,
    Grid3x3,
    Group,
    Image,
    ImagePlus,
    Keyboard,
    Layers,
    Link,
    ListTree,
    Lock,
    LockOpen,
    Maximize,
    MousePointer2,
    Paintbrush,
    PaintBucket,
    Pencil,
    PanelTop,
    Scissors,
    Smile,
    SquareDashed,
    StickyNote,
    Trash2,
    Type,
    Ungroup,
    Unlink2,
    Workflow,
    Network,
    Search,
    SquarePlus,
    StepForward,
  } from "@lucide/svelte";
  import type { Component } from "svelte";
  import type { Editor } from "../lib/canvas/editor";
  import { formatBinding } from "../lib/canvas/commands";
  import {
    align,
    copyStyle,
    hasCopiedStyle,
    pasteStyle,
    snapToGrid,
    wrapInSection,
    type UiRequest,
  } from "../lib/canvas/arrange";
  import {
    deleteKeepingConnections,
    hasBoardThumbnail,
    mermaidOf,
    pasteAsMindMap,
    pasteAsStickies,
    removeBoardThumbnail,
    reverseConnectors,
    saveAsDefaultStyle,
    selectionIsThumbnail,
    setBoardThumbnail,
    styleKey,
    textOf,
  } from "../lib/canvas/menu";
  import { copyPng, copyText } from "../lib/canvas/exportImage";
  import { childrenOf } from "../lib/canvas/mindmap";
  import { canHoldNote, deleteNote } from "../lib/canvas/notes";
  import { hasText, type BoardElement } from "../lib/canvas/types";

  let {
    editor,
    x,
    y,
    onClose,
    onUi,
    onNotice,
  }: {
    editor: Editor;
    x: number;
    y: number;
    onClose: () => void;
    onUi: (r: UiRequest) => void;
    onNotice?: (msg: string) => void;
  } = $props();

  interface Item {
    label: string;
    icon: Component;
    keys?: string;
    run?: () => void;
    disabled?: boolean;
    sub?: Item[];
  }
  type Entry = Item | "sep" | false | null | undefined | "";

  /** Keeps a submenu on screen: nudged up when it would run past the bottom, flipped left at the right edge. */
  function fit(node: HTMLElement) {
    const r = node.getBoundingClientRect();
    const dy = Math.max(0, r.bottom - (window.innerHeight - 8));
    const dx =
      r.right > window.innerWidth - 8
        ? -(r.width + (node.parentElement?.getBoundingClientRect().width ?? 0))
        : 0;
    if (dx || dy)
      node.style.transform =
        "translate(" + toCssPx(dx, $uiZoomTick) + "px, " + toCssPx(-dy, $uiZoomTick) + "px)";
  }
  /** One chip per key, as Whimsical shows them: "⌥⌘C" → ⌥ ⌘ C, "Ctrl+Alt+C" → Ctrl Alt C. */
  function chips(k: string): string[] {
    if (k.length > 1 && k.includes("+")) return k.split("+");
    const m = /^([⌃⌥⇧⌘]*)(.+)$/u.exec(k);
    return m ? [...Array.from(m[1]!), m[2]!] : [k];
  }
  const binding = (id: string) => editor.keymap.list().find((k) => k.id === id);
  const keysOf = (id: string) => {
    const b = binding(id);
    return b ? formatBinding(b, editor.mac) : undefined;
  };
  /** Runs a keyboard binding as if its keys were pressed (mind map Tab / Enter / ⌘/ …). */
  const press = (id: string) => () => {
    const b = binding(id);
    b?.run({ key: b.key, metaKey: false, ctrlKey: false, shiftKey: !!b.shift, altKey: !!b.alt });
  };
  /** Copies with a short confirmation, or says why it couldn't. */
  function copied(what: string, p: Promise<void>) {
    p.then(
      () => onNotice?.(what + " copied to the clipboard"),
      (err: unknown) => onNotice?.("Couldn't copy: " + (err instanceof Error ? err.message : String(err))),
    );
  }
  /** World point under the right-click, where Paste as… puts things. */
  const clickAt = untrack(() => ({ x, y }));
  function clickWorld() {
    const r = document.querySelector('[data-testid="board-canvas"]')?.getBoundingClientRect();
    return editor.toWorld({ x: clickAt.x - (r?.left ?? 0), y: clickAt.y - (r?.top ?? 0) });
  }
  /** Text for Paste as…: the system clipboard, else the text of what was copied in the app. */
  async function clipboardText(): Promise<string> {
    try {
      const t = await navigator.clipboard?.readText();
      if (t?.trim() && !t.includes("whimsical-clone/elements@")) return t;
    } catch {
      /* no permission: fall back to the in-app clipboard */
    }
    return textOf(editor, editor.copiedElements());
  }
  function pasteAs(kind: "stickies" | "mindmap") {
    const at = clickWorld();
    void clipboardText().then((t) => {
      if (!t.trim()) return onNotice?.("Copy some text first, then Paste as…");
      if (kind === "stickies") pasteAsStickies(editor, t, at);
      else pasteAsMindMap(editor, t, at);
    });
  }

  const sel = untrack(() => editor.scene.selected());
  const ids = new Set(sel.map((e) => e.id));
  const many = sel.length > 1;
  const one: BoardElement | undefined = sel.length === 1 ? sel[0] : undefined;
  const locked = sel.length > 0 && sel.every((e) => e.locked);
  const allConnectors = sel.length > 0 && sel.every((e) => e.type === "connector");
  const mind = one?.type === "mindnode" ? one : undefined;
  const mindKids = untrack(() =>
    mind ? childrenOf(editor.scene.data.elements, editor.scene.data.order, mind.id).length : 0,
  );
  const connected = sel.some((e) => e.type !== "connector" && editor.scene.connectorsOf(e.id).length > 0);
  const grouped = sel.some((e) => e.groupIds.length > 0);
  const styled = sel.some((e) => styleKey(e) !== null);
  const isThumb = untrack(() => selectionIsThumbnail(editor));
  const editable = one && !one.locked && hasText(one) && one.type !== "mindnode" && one.type !== "connector";
  /** Kinds a flowchart arrow attaches to: where "Delete keeping connections" means something. */
  const bridgeable = sel.some((e) => e.type === "shape" || e.type === "sticky" || e.type === "text");

  const copyAs = (scope: Set<string> | null, els: () => BoardElement[]): Item[] => [
    {
      label: "PNG",
      icon: Image,
      keys: scope ? keysOf("copyPng") : undefined,
      run: () => copied("Image", copyPng(editor.scene, scope, false)),
    },
    {
      label: "PNG with background",
      icon: ImagePlus,
      run: () => copied("Image", copyPng(editor.scene, scope, true)),
    },
    {
      label: "Text",
      icon: ClipboardType,
      run: () => copied("Text", copyText(textOf(editor, els()))),
      disabled: !els().some((e) => hasText(e) && e.type !== "connector" && e.text.trim()),
    },
    {
      label: "Mermaid",
      icon: Workflow,
      run: () => copied("Mermaid", copyText(mermaidOf(editor, els()))),
      disabled: !els().some((e) => e.type === "shape" || e.type === "sticky"),
    },
  ];

  const selectionItems: Entry[] = [
    { label: "Copy", icon: Copy, keys: keysOf("copy"), run: () => editor.copy() },
    { label: "Copy as", icon: Files, sub: copyAs(ids, () => sel) },
    { label: "Cut", icon: Scissors, keys: keysOf("cut"), run: () => editor.cut() },
    { label: "Duplicate", icon: CopyPlus, keys: keysOf("duplicate"), run: () => editor.duplicate() },
    { label: "Delete", icon: Trash2, keys: keysOf("delete"), run: () => editor.deleteSelection() },
    (bridgeable || !!mind?.parentId) && {
      label: "Delete keeping connections",
      icon: Unlink2,
      keys: keysOf("deleteKeep"),
      run: () => (mind?.parentId ? editor.mindDeleteKeepChildren() : void deleteKeepingConnections(editor)),
      disabled: mind?.parentId ? mindKids === 0 : !connected,
    },
    "sep",
    // what this kind of element does (mind map node, connector, text)
    mind && { label: "Add child", icon: GitFork, keys: keysOf("mindChild"), run: press("mindChild") },
    mind?.parentId && {
      label: "Add sibling",
      icon: SquarePlus,
      keys: keysOf("mindSibling"),
      run: press("mindSibling"),
    },
    mind?.parentId && {
      label: "Add parent",
      icon: Network,
      keys: keysOf("mindParent"),
      run: press("mindParent"),
    },
    mind &&
      (mindKids > 0 || mind.collapsed) && {
        label: mind.collapsed ? "Expand" : "Collapse",
        icon: mind.collapsed ? ChevronsUpDown : ChevronsDownUp,
        keys: keysOf("mindCollapse"),
        run: () => editor.mindToggleCollapse(mind.id),
      },
    mind && {
      label: mind.icon ? "Change icon" : "Add icon",
      icon: Smile,
      keys: keysOf("mindIcon"),
      run: press("mindIcon"),
    },
    mind && "sep",
    one?.type === "connector" && {
      label: one.text ? "Edit label" : "Add label",
      icon: Pencil,
      keys: keysOf("editText"),
      run: () => editor.startEditing(one.id),
    },
    allConnectors && {
      label: "Reverse direction",
      icon: ArrowLeftRight,
      run: () => reverseConnectors(editor),
    },
    allConnectors && "sep",
    editable && {
      label: one.type === "frame" ? "Rename frame" : one.type === "section" ? "Rename section" : "Edit text",
      icon: one.type === "frame" ? PanelTop : Type,
      keys: keysOf("editText"),
      run: () => editor.startEditing(one.id),
    },
    one?.type === "note" && {
      label: "Open note",
      icon: StickyNote,
      keys: keysOf("open-note"),
      run: () => editor.openNote(one.id),
    },
    one &&
      canHoldNote(one) && {
        label: one.note ? "Open note" : "Add note",
        icon: StickyNote,
        keys: keysOf("open-note"),
        run: () => editor.openOrCreateNote(one.id),
      },
    one &&
      canHoldNote(one) &&
      !!one.note && {
        label: "Remove note",
        icon: Trash2,
        run: () => {
          if (editor.openNoteId === one.id) editor.closeNote();
          deleteNote(editor.scene, one.id);
        },
      },
    editable && "sep",
    { label: "Copy style", icon: Paintbrush, keys: keysOf("copy-style"), run: () => copyStyle(editor) },
    {
      label: "Paste style",
      icon: PaintBucket,
      keys: keysOf("paste-style"),
      run: () => pasteStyle(editor),
      disabled: !hasCopiedStyle(),
    },
    {
      label: "Save as default style",
      icon: StepForward,
      keys: keysOf("defaultStyle"),
      run: () => {
        if (saveAsDefaultStyle(editor)) onNotice?.("New ones will look like this");
      },
      disabled: !styled,
    },
    "sep",
    {
      label: "Arrange",
      icon: Layers,
      sub: [
        {
          label: "Bring to front",
          icon: ArrowUpToLine,
          keys: keysOf("front"),
          run: () => editor.reorder("front"),
        },
        {
          label: "Bring forward",
          icon: Layers,
          keys: keysOf("forward"),
          run: () => editor.reorder("forward"),
        },
        {
          label: "Send backward",
          icon: Layers,
          keys: keysOf("backward"),
          run: () => editor.reorder("backward"),
        },
        {
          label: "Send to back",
          icon: ArrowDownToLine,
          keys: keysOf("back"),
          run: () => editor.reorder("back"),
        },
      ],
    },
    // Whimsical: a single element shows Align › with its six items disabled; a multi-selection has
    // no Align submenu (align and distribute are buttons in the selection bar).
    !many && {
      label: "Align",
      icon: AlignStartVertical,
      disabled: true,
      sub: [
        {
          label: "Align left",
          icon: AlignStartVertical,
          keys: keysOf("align-left"),
          run: () => align(editor, "left"),
        },
        {
          label: "Center horizontally",
          icon: AlignCenterVertical,
          keys: keysOf("align-center"),
          run: () => align(editor, "center"),
        },
        {
          label: "Align right",
          icon: AlignEndVertical,
          keys: keysOf("align-right"),
          run: () => align(editor, "right"),
        },
        {
          label: "Align top",
          icon: AlignStartHorizontal,
          keys: keysOf("align-top"),
          run: () => align(editor, "top"),
        },
        {
          label: "Center vertically",
          icon: AlignCenterHorizontal,
          keys: keysOf("align-middle"),
          run: () => align(editor, "middle"),
        },
        {
          label: "Align bottom",
          icon: AlignEndHorizontal,
          keys: keysOf("align-bottom"),
          run: () => align(editor, "bottom"),
        },
      ],
    },
    many && { label: "Group", icon: Group, keys: keysOf("group"), run: () => editor.group() },
    grouped && { label: "Ungroup", icon: Ungroup, keys: keysOf("ungroup"), run: () => editor.ungroup() },
    "sep",
    { label: "Link", icon: Link, keys: keysOf("link"), run: () => onUi("link") },
    {
      label: locked ? "Unlock" : "Lock",
      icon: locked ? LockOpen : Lock,
      keys: keysOf("lock"),
      run: () => editor.toggleLock(),
    },
    {
      label: "Wrap in section",
      icon: SquareDashed,
      run: () => wrapInSection(editor),
      disabled: allConnectors,
    },
    { label: "Snap to grid", icon: Grid3x3, run: () => snapToGrid(editor), disabled: allConnectors },
    "sep",
    isThumb
      ? { label: "Remove from board thumbnail", icon: Image, run: () => removeBoardThumbnail(editor) }
      : {
          label: "Set as board thumbnail",
          icon: Image,
          run: () => {
            setBoardThumbnail(editor);
            onNotice?.("The home screen will show this as the board's thumbnail");
          },
        },
  ];

  const empty = untrack(() => editor.scene.size === 0);
  const canvasItems: Entry[] = [
    { label: "Paste", icon: ClipboardPaste, keys: keysOf("paste"), run: () => editor.paste() },
    {
      label: "Paste as",
      icon: ClipboardType,
      sub: [
        { label: "Sticky notes", icon: StickyNote, run: () => pasteAs("stickies") },
        { label: "Mind map", icon: ListTree, run: () => pasteAs("mindmap") },
      ],
    },
    { label: "Select all", icon: MousePointer2, keys: keysOf("selectAll"), run: () => editor.selectAll() },
    "sep",
    { label: "Copy board as", icon: Files, disabled: empty, sub: copyAs(null, () => editor.scene.ordered()) },
    "sep",
    {
      label: "Zoom to content",
      icon: Maximize,
      keys: keysOf("zoomFit"),
      run: () => editor.zoomToFit(),
      disabled: empty,
    },
    { label: "Zoom to 100%", icon: Search, keys: keysOf("zoom100"), run: () => editor.zoomTo(1) },
    { label: "Keyboard shortcuts", icon: Keyboard, keys: keysOf("shortcuts"), run: () => onUi("shortcuts") },
    untrack(() => hasBoardThumbnail(editor)) && {
      label: "Remove custom thumbnail",
      icon: Image,
      run: () => removeBoardThumbnail(editor),
    },
  ];

  /** Drops the conditional holes and doubled / leading / trailing separators. */
  function tidy(list: Entry[]): (Item | "sep")[] {
    const out: (Item | "sep")[] = [];
    for (const e of list) {
      if (!e) continue;
      if (e === "sep" && (out.length === 0 || out[out.length - 1] === "sep")) continue;
      out.push(e);
    }
    while (out[out.length - 1] === "sep") out.pop();
    return out;
  }
  // Whimsical's mind map node menu (reference 70a-c): Copy, Copy as…, Cut, Delete,
  // Delete keeping connections, Add comment, plus Wrap in section on the root. Whimsy is offline,
  // so the attached Markdown note stands in for comments.
  const mindSel = sel.length > 0 && sel.every((e) => e.type === "mindnode");
  const mindItems: Entry[] = [
    { label: "Copy", icon: Copy, keys: keysOf("copy"), run: () => editor.copy() },
    { label: "Copy as…", icon: Files, sub: copyAs(ids, () => sel) },
    { label: "Cut", icon: Scissors, keys: keysOf("cut"), run: () => editor.cut() },
    { label: "Delete", icon: Trash2, keys: keysOf("delete"), run: () => editor.deleteSelection() },
    {
      label: "Delete keeping connections",
      icon: Unlink2,
      keys: keysOf("deleteKeep"),
      run: () => editor.mindDeleteKeepChildren(),
      disabled: !sel.some(
        (e) =>
          e.type === "mindnode" &&
          !!e.parentId &&
          childrenOf(editor.scene.data.elements, editor.scene.data.order, e.id).length > 0,
      ),
    },
    "sep",
    one &&
      canHoldNote(one) && {
        label: one.note ? "Open note" : "Add note",
        icon: StickyNote,
        keys: keysOf("open-note"),
        run: () => editor.openOrCreateNote(one.id),
      },
    mindSel &&
      sel.every((e) => e.type === "mindnode" && !e.parentId) && {
        label: "Wrap in section",
        icon: SquareDashed,
        run: () => wrapInSection(editor),
      },
  ];

  const items = tidy(sel.length ? (mindSel ? mindItems : selectionItems) : canvasItems);

  let open = $state<number | null>(null);
  let menu: HTMLElement | undefined = $state();
  let pos = $state(untrack(() => ({ x, y })));
  $effect(() => {
    void $uiZoomTick; // the menu grows or shrinks with UI zoom: fit it again
    if (!menu) return;
    const r = menu.getBoundingClientRect();
    pos = {
      x: Math.min(x, window.innerWidth - r.width - 8),
      y: Math.max(8, Math.min(y, window.innerHeight - r.height - 8)),
    };
  });
  function pick(it: Item) {
    if (it.disabled || !it.run) return;
    onClose();
    it.run();
  }
</script>

<svelte:window onkeydown={(e) => e.key === "Escape" && onClose()} />
<div
  class="scrim"
  role="presentation"
  onpointerdown={onClose}
  oncontextmenu={(e) => {
    e.preventDefault();
    onClose();
  }}
></div>
<div
  class="cmenu"
  role="menu"
  aria-label="Context menu"
  bind:this={menu}
  style:left="{toCssPx(pos.x, $uiZoomTick)}px"
  style:top="{toCssPx(pos.y, $uiZoomTick)}px"
>
  {#each items as it, i (i)}
    {#if it === "sep"}
      <div class="sep" role="separator"></div>
    {:else}
      <div class="wrap" role="none" onpointerenter={() => (open = it.sub ? i : null)}>
        <button
          role="menuitem"
          class:off={it.disabled}
          aria-disabled={it.disabled}
          aria-haspopup={it.sub ? "menu" : undefined}
          onclick={() => (it.sub ? (open = i) : pick(it))}
        >
          <it.icon size={14} />
          <span class="l">{it.label}</span>
          {#if it.keys}<span class="keys">
              {#each chips(it.keys) as c, j (j)}<kbd>{c}</kbd>{/each}
            </span>{/if}
          {#if it.sub}<ChevronRight size={14} />{/if}
        </button>
        {#if it.sub && open === i && !it.disabled}
          <div class="cmenu sub" role="menu" aria-label={it.label} use:fit>
            {#each it.sub as s (s.label)}
              <button
                role="menuitem"
                class:off={s.disabled}
                aria-disabled={s.disabled}
                onclick={() => pick(s)}
              >
                <s.icon size={14} />
                <span class="l">{s.label}</span>
                {#if s.keys}<span class="keys">
                    {#each chips(s.keys) as c, j (j)}<kbd>{c}</kbd>{/each}
                  </span>{/if}
              </button>
            {/each}
          </div>
        {/if}
      </div>
    {/if}
  {/each}
</div>

<style>
  .scrim {
    position: absolute;
    inset: 0;
    z-index: 40;
  }
  .cmenu {
    position: absolute;
    z-index: 41;
    min-width: 220px;
    padding: 5px;
    border-radius: 8px;
    background: #2b3440;
    color: #e8edf2;
    box-shadow: 0 10px 28px rgba(24, 36, 48, 0.3);
  }
  .sub {
    left: calc(100% + 4px);
    top: -5px;
  }
  .wrap {
    position: relative;
  }
  button {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 9px;
    border: 0;
    background: transparent;
    padding: 6px 8px;
    border-radius: 5px;
    font-size: 12.5px;
    font-weight: 500;
    text-align: left;
    color: inherit;
  }
  button:hover:not(.off) {
    background: rgba(255, 255, 255, 0.09);
  }
  .off {
    opacity: 0.4;
  }
  .l {
    flex: 1;
    white-space: nowrap;
  }
  .keys {
    display: inline-flex;
    gap: 2px;
  }
  kbd {
    font-family: inherit;
    font-size: 10.5px;
    min-width: 16px;
    text-align: center;
    padding: 1px 4px;
    border-radius: 4px;
    background: rgba(255, 255, 255, 0.12);
    color: rgba(255, 255, 255, 0.8);
  }
  .sep {
    height: 1px;
    margin: 4px 2px;
    background: rgba(255, 255, 255, 0.1);
  }
</style>
