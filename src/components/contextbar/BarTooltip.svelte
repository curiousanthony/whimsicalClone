<script lang="ts">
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
    if (!cur || !tipEl) return;
    const tr = cur.rect;
    const w = tipEl.offsetWidth || 80;
    const h = tipEl.offsetHeight || 26;
    const vw = window.innerWidth;
    const margin = 8;
    const center = tr.left + tr.width / 2;
    const left = Math.max(margin, Math.min(vw - w - margin, center - w / 2));
    const below = tr.top - h - 9 < margin;
    const top = below ? tr.bottom + 9 : tr.top - h - 9;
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
    gap: 6px;
    height: 26px;
    padding: 0 8px;
    border-radius: 4px;
    background: #293744;
    color: #ffffff;
    font-size: 12px;
    font-weight: 400;
    line-height: 1;
    white-space: nowrap;
    box-shadow:
      0 4px 12px rgba(10, 18, 26, 0.34),
      0 0 0 1px rgba(255, 255, 255, 0.06);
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
    font-size: 11px;
    font-weight: 500;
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
