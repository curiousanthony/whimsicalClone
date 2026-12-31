<script lang="ts">
  import { onMount } from "svelte";
  import Titlebar from "./Titlebar.svelte";
  import Toolbar from "./Toolbar.svelte";
  import ZoomBar from "./ZoomBar.svelte";
  import CanvasView from "./CanvasView.svelte";
  import ContextBar from "./ContextBar.svelte";
  import TextEditor from "./TextEditor.svelte";
  import CommandMenu from "./CommandMenu.svelte";
  import ShortcutSheet from "./ShortcutSheet.svelte";
  import ContextMenu from "./ContextMenu.svelte";
  import LinkPopover from "./LinkPopover.svelte";
  import NotePanel from "./NotePanel.svelte";
  import type { UiRequest } from "../lib/canvas/arrange";
  import type { Editor } from "../lib/canvas/editor";
  import { isTypingTarget } from "../lib/canvas/keyboard";
  import { copyPng } from "../lib/canvas/exportImage";

  let {
    editor,
    title,
    status = "",
    offline = false,
    notice = "",
    onHome,
    onSearch,
    onRename,
    onInfo,
    onSaveAs,
    onExport,
    onShowInFinder,
    onCheckUpdates,
  }: {
    editor: Editor;
    title: string;
    status?: string;
    offline?: boolean;
    notice?: string;
    onHome: () => void;
    onSearch?: () => void;
    onRename?: (name: string) => void;
    onInfo?: () => void;
    onSaveAs?: () => void;
    onExport?: () => void;
    onShowInFinder?: () => void;
    onCheckUpdates?: () => void;
  } = $props();

  let version = $state(0);
  let overlay = $state<null | "commands" | "shortcuts" | "link">(null);
  let menuAt = $state<{ x: number; y: number } | null>(null);
  let hint = $state("");
  let hintTimer: ReturnType<typeof setTimeout> | undefined;
  function say(msg: string) {
    hint = msg;
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => (hint = ""), 2600);
  }
  function ui(r: UiRequest) {
    menuAt = null;
    if (r === "copy-png") {
      void copyPng(editor.scene, new Set(editor.scene.selection), false).then(
        () => say("Image copied to the clipboard"),
        (err: unknown) => say("Couldn't copy: " + (err instanceof Error ? err.message : String(err))),
      );
      return;
    }
    if (r === "saved-default") return say("New ones will look like this");
    if (r === "search") return onSearch?.();
    if (r === "link" && editor.scene.selection.size === 0) return say("Select something to add a link to it");
    overlay = overlay === r ? null : r;
  }
  const mode = $derived((void version, editor.mode));

  onMount(() => {
    const unsub = editor.subscribe(() => version++);
    window.__wc = editor;
    editor.onUi = ui;
    if (editor.scene.size > 0) editor.zoomToFit();
    const down = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target) || overlay || menuAt) return;
      if (e.target instanceof Element && e.target.closest(".note-panel")) return;
      // Enter and Space activate a focused control (toolbar buttons, icon options) instead of the canvas.
      const keyTarget = e.target instanceof Element ? e.target : null;
      if (
        (e.key === "Enter" || e.key === " ") &&
        keyTarget?.closest(
          "button, a[href], [role='button'], [role='option'], [role='menuitem'], [role='menuitemradio'], select",
        )
      )
        return;
      if (editor.keyDown(e)) e.preventDefault();
    };
    const up = (e: KeyboardEvent) => editor.keyUp(e);
    const blur = () => editor.blur();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      unsub();
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
      if (window.__wc === editor) delete window.__wc;
    };
  });
</script>

<main class="board" data-mode={mode}>
  <CanvasView {editor} {version} onContextMenu={(x, y) => (menuAt = { x, y })} onNotice={say} />
  <TextEditor {editor} {version} />
  <Titlebar {title} {status} {offline} {onHome} {onRename} {onInfo} {onSaveAs} {onExport} {onShowInFinder} />
  {#if notice}<div class="notice glass" role="alert">{notice}</div>{/if}
  <Toolbar {editor} {version} onNotice={say} />
  <ContextBar {editor} {version} />
  <ZoomBar {editor} {version} />
  {#if hint}<div class="notice glass" role="status">{hint}</div>{/if}
  {#if menuAt}
    <ContextMenu
      {editor}
      x={menuAt.x}
      y={menuAt.y}
      onClose={() => (menuAt = null)}
      onUi={ui}
      onNotice={say}
    />
  {/if}
  {#if overlay === "commands"}<CommandMenu
      {editor}
      {onCheckUpdates}
      onNotice={say}
      onClose={() => (overlay = null)}
    />{/if}
  {#if overlay === "shortcuts"}<ShortcutSheet {editor} onClose={() => (overlay = null)} />{/if}
  {#if overlay === "link"}<LinkPopover {editor} onClose={() => (overlay = null)} />{/if}
  <NotePanel {editor} {version} onNotice={say} />
</main>

<style>
  .board {
    position: absolute;
    inset: 0;
    background: var(--canvas);
  }
  .notice {
    position: absolute;
    top: calc(var(--titlebar-h) + 10px);
    left: 50%;
    transform: translateX(-50%);
    padding: 8px 14px;
    border-radius: 12px;
    font-size: 13px;
    max-width: 560px;
    z-index: 15;
    background: rgba(255, 244, 230, 0.9);
  }
</style>
