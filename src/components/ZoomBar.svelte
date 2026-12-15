<script lang="ts">
  import { Minus, Plus, Undo2, Redo2, Hand } from "@lucide/svelte";
  import type { Editor } from "../lib/canvas/editor";
  import { ZOOM_STEPS } from "../lib/canvas/camera";

  let { editor, version }: { editor: Editor; version: number } = $props();
  let menuOpen = $state(false);
  const zoom = $derived((void version, editor.camera.zoom));
  const canUndo = $derived((void version, editor.scene.canUndo));
  const canRedo = $derived((void version, editor.scene.canRedo));
  const hand = $derived((void version, editor.tool === "hand"));
</script>

<div class="zoomarea">
  <div class="cluster glass" role="group" aria-label="History">
    <button aria-label="Undo" title="Undo  ⌘Z" disabled={!canUndo} onclick={() => editor.undo()}>
      <Undo2 size={16} />
    </button>
    <button aria-label="Redo" title="Redo  ⌘⇧Z" disabled={!canRedo} onclick={() => editor.redo()}>
      <Redo2 size={16} />
    </button>
  </div>
  <div class="cluster glass">
    <button
      class:on={hand}
      aria-label="Hand tool"
      title="Pan  Space + drag"
      onclick={() => editor.setTool(hand ? "select" : "hand")}
    >
      <Hand size={16} />
    </button>
  </div>
  <div class="cluster glass" role="group" aria-label="Zoom">
    <button aria-label="Zoom out" title="Zoom out  -" onclick={() => editor.zoomOut()}>
      <Minus size={16} />
    </button>
    <div class="pct-wrap">
      <button class="pct" aria-label="Zoom level" onclick={() => (menuOpen = !menuOpen)}>
        {Math.round(zoom * 100)}%
      </button>
      {#if menuOpen}
        <div class="menu glass" role="menu">
          <button
            role="menuitem"
            onclick={() => {
              editor.zoomToFit();
              menuOpen = false;
            }}
          >
            Zoom to fit <kbd>1</kbd>
          </button>
          <button
            role="menuitem"
            onclick={() => {
              editor.zoomToSelection();
              menuOpen = false;
            }}
          >
            Zoom to selection <kbd>2</kbd>
          </button>
          {#each ZOOM_STEPS.filter((s) => s >= 0.25 && s <= 2) as s (s)}
            <button
              role="menuitem"
              onclick={() => {
                editor.zoomTo(s);
                menuOpen = false;
              }}
            >
              {s * 100}% {#if s === 1}<kbd>0</kbd>{/if}
            </button>
          {/each}
        </div>
      {/if}
    </div>
    <button aria-label="Zoom in" title="Zoom in  =" onclick={() => editor.zoomIn()}>
      <Plus size={16} />
    </button>
  </div>
</div>

<style>
  .zoomarea {
    position: absolute;
    right: 14px;
    bottom: 14px;
    display: flex;
    gap: 8px;
    z-index: 10;
  }
  .cluster {
    display: flex;
    align-items: center;
    height: 40px;
    padding: 0 4px;
    border-radius: 13px;
  }
  button {
    border: 0;
    background: transparent;
    min-width: 34px;
    height: 32px;
    border-radius: 9px;
    display: grid;
    place-items: center;
  }
  button:hover:not(:disabled) {
    background: var(--glass-hover);
  }
  button:disabled {
    opacity: 0.35;
  }
  button.on {
    background: var(--accent);
    color: #fff;
  }
  .pct {
    min-width: 54px;
    font-variant-numeric: tabular-nums;
    font-size: 13px;
  }
  .pct-wrap {
    position: relative;
  }
  .menu {
    position: absolute;
    bottom: 44px;
    right: -40px;
    width: 190px;
    padding: 6px;
    border-radius: 12px;
    background: var(--glass-strong);
    display: flex;
    flex-direction: column;
  }
  .menu button {
    display: flex;
    justify-content: space-between;
    width: 100%;
    padding: 0 10px;
    font-size: 13px;
  }
  kbd {
    opacity: 0.55;
  }
</style>
