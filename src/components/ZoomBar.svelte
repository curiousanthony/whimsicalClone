<script lang="ts">
  import { Minus, Plus } from "@lucide/svelte";

  let {
    zoom = 1,
    onZoomIn,
    onZoomOut,
    onReset,
  }: { zoom?: number; onZoomIn?: () => void; onZoomOut?: () => void; onReset?: () => void } = $props();
</script>

<div class="zoombar glass" role="group" aria-label="Zoom">
  <button aria-label="Zoom out" onclick={onZoomOut}><Minus size={16} /></button>
  <button class="pct" aria-label="Reset zoom" onclick={onReset}>{Math.round(zoom * 100)}%</button>
  <button aria-label="Zoom in" onclick={onZoomIn}><Plus size={16} /></button>
</div>

<style>
  .zoombar {
    position: absolute;
    right: 14px;
    bottom: 14px;
    display: flex;
    align-items: center;
    height: 40px;
    padding: 0 4px;
    border-radius: 13px;
    z-index: 10;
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
  button:hover {
    background: var(--glass-hover);
  }
  .pct {
    min-width: 54px;
    font-variant-numeric: tabular-nums;
    font-size: 13px;
  }
</style>
