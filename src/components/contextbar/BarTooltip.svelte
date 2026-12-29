<script lang="ts">
  import { cssZoomRatio, uiZoomTick } from "../../lib/uiZoom";
  import { barTooltipState } from "./tooltip.svelte";

  let tipEl: HTMLDivElement | undefined = $state();
  let pos = $state<{ left: number; top: number; below: boolean; arrowX: number }>({
    left: 0,
    top: 0,
    below: false,
    arrowX: 0,
  });

  const active = $derived(barTooltipState.current);

  $effect(() => {
    const cur = active;
    const z = (void $uiZoomTick, cssZoomRatio());
    if (!cur || !tipEl) return;
    // Browser UI zoom uses CSS zoom; native Mac webview zoom keeps z = 1.
    const tr = z === 1 ? cur.rect : cur.node.getBoundingClientRect();
    const w = tipEl.offsetWidth || 80;
    const h = tipEl.offsetHeight || 26;
    const vw = window.innerWidth / z;
    const margin = 8;
    const center = (tr.left + tr.width / 2) / z;
    const left = Math.max(margin, Math.min(vw - w - margin, center - w / 2));
    // Place toolbar tooltips 9 px from the outer toolbar, not from the inset button.
    const bar = cur.inPopover ? null : cur.node.closest(".contextbar");
    const anchor = bar ? bar.getBoundingClientRect() : tr;
    const below = anchor.top / z - h - 9 < margin;
    const top = below ? anchor.bottom / z + 9 : anchor.top / z - h - 9;
    const arrowX = Math.max(10, Math.min(w - 10, center - left));
    pos = { left, top, below, arrowX };
  });
</script>

{#if active}
  <div
    bind:this={tipEl}
    class="whimsy-bar-tip"
    class:below={pos.below}
    role="tooltip"
    style:left="{pos.left}px"
    style:top="{pos.top}px"
  >
    <span class="whimsy-tip-label">{active.label}</span>
    {#if active.keys.length > 0}
      <span class="whimsy-tip-keys" aria-hidden="true">
        {#each active.keys as k, idx (idx)}
          <kbd class="whimsy-tip-key">{k}</kbd>
        {/each}
      </span>
    {/if}
    <span class="whimsy-tip-arrow" style:left="{pos.arrowX}px" aria-hidden="true"></span>
  </div>
{/if}

<style>
  .whimsy-bar-tip {
    position: fixed;
    z-index: 9999;
    pointer-events: none;
    display: inline-flex;
    align-items: center;
    gap: 10px;
    height: 26px;
    padding: 0 10px;
    border-radius: 4px;
    background: #293744;
    color: #ffffff;
    font-size: 12px;
    font-weight: 400;
    line-height: 1;
    white-space: nowrap;
    box-shadow: 0 4px 12px rgba(10, 18, 26, 0.34);
  }
  .whimsy-tip-keys {
    display: inline-flex;
    align-items: center;
    gap: 3px;
  }
  .whimsy-tip-key {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 18px;
    min-width: 18px;
    padding: 0 5px;
    border-radius: 3px;
    background: #4e5c6b;
    color: #ffffff;
    font-family: inherit;
    font-size: 12px;
    font-weight: 400;
    line-height: 1;
  }
  .whimsy-tip-arrow {
    position: absolute;
    bottom: -3.5px;
    width: 7px;
    height: 7px;
    background: #293744;
    border-radius: 1px;
    transform: translateX(-50%) rotate(45deg);
  }
  .whimsy-bar-tip.below .whimsy-tip-arrow {
    bottom: auto;
    top: -3.5px;
  }
</style>
