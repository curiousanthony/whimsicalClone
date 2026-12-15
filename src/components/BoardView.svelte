<script lang="ts">
  import { onMount } from "svelte";
  import Titlebar from "./Titlebar.svelte";
  import Toolbar from "./Toolbar.svelte";
  import ZoomBar from "./ZoomBar.svelte";
  import CanvasView from "./CanvasView.svelte";
  import ContextBar from "./ContextBar.svelte";
  import TextEditor from "./TextEditor.svelte";
  import type { Editor } from "../lib/canvas/editor";
  import { isTypingTarget } from "../lib/canvas/keyboard";

  let {
    editor,
    title,
    status = "",
    offline = false,
    notice = "",
    onHome,
    onRename,
    onInfo,
    onSaveAs,
    onExport,
  }: {
    editor: Editor;
    title: string;
    status?: string;
    offline?: boolean;
    notice?: string;
    onHome: () => void;
    onRename?: (name: string) => void;
    onInfo?: () => void;
    onSaveAs?: () => void;
    onExport?: () => void;
  } = $props();

  let version = $state(0);
  const mode = $derived((void version, editor.mode));

  onMount(() => {
    const unsub = editor.subscribe(() => version++);
    window.__wc = editor;
    if (editor.scene.size > 0) editor.zoomToFit();
    const down = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;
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
  <CanvasView {editor} {version} />
  <TextEditor {editor} {version} />
  <Titlebar {title} {status} {offline} {onHome} {onRename} {onInfo} {onSaveAs} {onExport} />
  {#if notice}<div class="notice glass" role="alert">{notice}</div>{/if}
  <Toolbar {editor} {version} />
  <ContextBar {editor} {version} />
  <ZoomBar {editor} {version} />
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
