<script lang="ts">
  import { onMount } from "svelte";
  import Titlebar from "./Titlebar.svelte";
  import Toolbar from "./Toolbar.svelte";
  import ZoomBar from "./ZoomBar.svelte";
  import CanvasView from "./CanvasView.svelte";
  import ContextBar from "./ContextBar.svelte";
  import { Editor } from "../lib/canvas/editor";
  import { Scene } from "../lib/canvas/scene";
  import { isTypingTarget } from "../lib/canvas/keyboard";

  let {
    onHome,
    editor = new Editor(new Scene()),
    title = "Untitled board",
    status = "",
  }: { onHome: () => void; editor?: Editor; title?: string; status?: string } = $props();

  let version = $state(0);
  const mode = $derived((void version, editor.mode));

  onMount(() => {
    const unsub = editor.subscribe(() => version++);
    window.__wc = editor;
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
  <Titlebar {title} {status} {onHome} />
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
</style>
