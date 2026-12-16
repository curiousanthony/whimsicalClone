<script lang="ts">
  import { untrack } from "svelte";
  import {
    AlignCenterHorizontal,
    AlignCenterVertical,
    AlignEndHorizontal,
    AlignEndVertical,
    AlignHorizontalDistributeCenter,
    AlignStartHorizontal,
    AlignStartVertical,
    AlignVerticalDistributeCenter,
    ArrowDownToLine,
    ArrowUpToLine,
    ChevronRight,
    ClipboardPaste,
    Copy,
    CopyPlus,
    Grid3x3,
    Keyboard,
    Layers,
    Link,
    Lock,
    LockOpen,
    MousePointer2,
    Paintbrush,
    PaintBucket,
    Scissors,
    SquareDashed,
    Trash2,
    Maximize,
    AlignLeft,
  } from "@lucide/svelte";
  import type { Component } from "svelte";
  import type { Editor } from "../lib/canvas/editor";
  import { formatBinding } from "../lib/canvas/commands";
  import {
    align,
    copyStyle,
    distribute,
    hasCopiedStyle,
    pasteStyle,
    snapToGrid,
    wrapInSection,
    type UiRequest,
  } from "../lib/canvas/arrange";

  let {
    editor,
    x,
    y,
    onClose,
    onUi,
  }: { editor: Editor; x: number; y: number; onClose: () => void; onUi: (r: UiRequest) => void } = $props();

  interface Item {
    label: string;
    icon: Component;
    keys?: string;
    run?: () => void;
    disabled?: boolean;
    sub?: Item[];
  }
  /** Keeps a submenu on screen: nudged up when it would run past the bottom, flipped left at the right edge. */
  function fit(node: HTMLElement) {
    const r = node.getBoundingClientRect();
    const dy = Math.max(0, r.bottom - (window.innerHeight - 8));
    const dx = r.right > window.innerWidth - 8 ? -(r.width + (node.parentElement?.offsetWidth ?? 0)) : 0;
    if (dx || dy) node.style.transform = "translate(" + dx + "px, " + -dy + "px)";
  }
  /** One chip per key, as Whimsical shows them: "⌥⌘C" → ⌥ ⌘ C, "Ctrl+Alt+C" → Ctrl Alt C. */
  function chips(k: string): string[] {
    if (k.length > 1 && k.includes("+")) return k.split("+");
    const m = /^([⌃⌥⇧⌘]*)(.+)$/u.exec(k);
    return m ? [...Array.from(m[1]!), m[2]!] : [k];
  }
  const keysOf = (id: string) => {
    const b = editor.keymap.list().find((k) => k.id === id);
    return b ? formatBinding(b, editor.mac) : undefined;
  };
  const sel = untrack(() => editor.scene.selected());
  const many = sel.length > 1;
  const locked = sel.length > 0 && sel.every((e) => e.locked);
  const items: (Item | "sep")[] = sel.length
    ? [
        { label: "Copy", icon: Copy, keys: keysOf("copy"), run: () => editor.copy() },
        { label: "Duplicate", icon: CopyPlus, keys: keysOf("duplicate"), run: () => editor.duplicate() },
        { label: "Cut", icon: Scissors, keys: keysOf("cut"), run: () => editor.cut() },
        { label: "Delete", icon: Trash2, keys: keysOf("delete"), run: () => editor.deleteSelection() },
        "sep",
        { label: "Copy style", icon: Paintbrush, keys: keysOf("copy-style"), run: () => copyStyle(editor) },
        {
          label: "Paste style",
          icon: PaintBucket,
          keys: keysOf("paste-style"),
          run: () => pasteStyle(editor),
          disabled: !hasCopiedStyle(),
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
        {
          label: "Align",
          icon: AlignLeft,
          disabled: !many,
          sub: [
            {
              label: "Align left",
              icon: AlignStartVertical,
              keys: keysOf("align-left"),
              run: () => align(editor, "left"),
            },
            {
              label: "Align centre",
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
              label: "Align middle",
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
            {
              label: "Distribute horizontally",
              icon: AlignHorizontalDistributeCenter,
              keys: keysOf("dist-h"),
              run: () => distribute(editor, "h"),
              disabled: sel.length < 3,
            },
            {
              label: "Distribute vertically",
              icon: AlignVerticalDistributeCenter,
              keys: keysOf("dist-v"),
              run: () => distribute(editor, "v"),
              disabled: sel.length < 3,
            },
          ],
        },
        "sep",
        { label: "Link", icon: Link, keys: keysOf("link"), run: () => onUi("link") },
        {
          label: locked ? "Unlock" : "Lock",
          icon: locked ? LockOpen : Lock,
          keys: keysOf("lock"),
          run: () => editor.toggleLock(),
        },
        "sep",
        { label: "Wrap in section", icon: SquareDashed, run: () => wrapInSection(editor) },
        { label: "Snap to grid", icon: Grid3x3, run: () => snapToGrid(editor) },
      ]
    : [
        { label: "Paste", icon: ClipboardPaste, keys: keysOf("paste"), run: () => editor.paste() },
        {
          label: "Select all",
          icon: MousePointer2,
          keys: keysOf("selectAll"),
          run: () => editor.selectAll(),
        },
        "sep",
        { label: "Zoom to content", icon: Maximize, keys: keysOf("zoomFit"), run: () => editor.zoomToFit() },
        {
          label: "Keyboard shortcuts",
          icon: Keyboard,
          keys: keysOf("shortcuts"),
          run: () => onUi("shortcuts"),
        },
      ];

  let open = $state<number | null>(null);
  let menu: HTMLElement | undefined = $state();
  let pos = $state(untrack(() => ({ x, y })));
  $effect(() => {
    if (!menu) return;
    const r = menu.getBoundingClientRect();
    pos = {
      x: Math.min(x, window.innerWidth - r.width - 8),
      y: Math.min(y, window.innerHeight - r.height - 8),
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
  style:left="{pos.x}px"
  style:top="{pos.y}px"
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
