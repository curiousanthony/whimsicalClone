<script lang="ts">
  import Titlebar from "./Titlebar.svelte";
  import Toolbar from "./Toolbar.svelte";
  import ZoomBar from "./ZoomBar.svelte";

  let { onHome }: { onHome: () => void } = $props();
</script>

<main class="board">
  <div class="canvas" aria-label="Board canvas"></div>
  <Titlebar title="Untitled board" status="Phase 1 shell" {onHome} />
  <Toolbar />
  <ZoomBar />
</main>

<style>
  .board {
    position: absolute;
    inset: 0;
    background: var(--canvas);
  }
  .canvas {
    position: absolute;
    inset: 0;
    background-image: radial-gradient(var(--dot) 1.2px, transparent 1.3px);
    background-size: 24px 24px;
  }
</style>
