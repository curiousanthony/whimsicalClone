<script lang="ts">
  import { toCssPx } from "../../lib/uiZoom";
  import { barTip } from "./tooltip.svelte";
  export interface StateOption {
    id: string;
    label: string;
  }

  let {
    value,
    options,
    open = false,
    caption = "State",
    ariaLabel = "State",
    footerToggle = undefined,
    onToggle,
    onSelect,
  }: {
    value: string;
    options: readonly StateOption[];
    open?: boolean;
    caption?: string;
    ariaLabel?: string;
    footerToggle?: { label: string; checked: boolean; onToggle: () => void };
    onToggle: () => void;
    onSelect: (id: string) => void;
  } = $props();

  let current = $derived(options.find((o) => o.id === value) ?? options[0]!);

  let up = $state(false);
  function keepOnScreen(node: HTMLElement) {
    const place = () => {
      // Measure the default (below) placement, even if a previous opening flipped the menu up.
      up = false;
      node.classList.remove("up");
      node.style.maxHeight = "";
      node.style.overflowY = "";
      const r = node.getBoundingClientRect();
      const trigger = node.offsetParent instanceof HTMLElement ? node.offsetParent : node.parentElement;
      const tr = trigger?.getBoundingClientRect() ?? r;
      const margin = 8;
      const gap = 10;
      const below = window.innerHeight - margin - tr.bottom - gap;
      const above = tr.top - margin - gap;
      if (r.height <= below) return;
      if (r.height <= above) {
        up = true;
        return;
      }
      // Neither side fits: use the larger side and scroll inside the menu.
      up = above > below;
      node.style.maxHeight = `${Math.max(80, Math.floor(toCssPx(up ? above : below)))}px`;
      node.style.overflowY = "auto";
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(node);
    return {
      destroy() {
        ro.disconnect();
        up = false;
      },
    };
  }
</script>

<div class="cb-state-wrap">
  <button
    class="cb-state-btn"
    class:open
    type="button"
    aria-label={ariaLabel}
    use:barTip={`${caption}: ${current.label}`}
    aria-haspopup="menu"
    aria-expanded={open}
    onclick={onToggle}
  >
    <span class="cb-state-cap">{caption}</span>
    <span class="cb-state-val">{current.label}</span>
    <span class="cb-corner" aria-hidden="true"></span>
  </button>

  {#if open}
    <div class="cb-state-menu" role="menu" aria-label={ariaLabel} class:up use:keepOnScreen>
      <span class="cb-caret" aria-hidden="true"></span>
      {#each options as opt (opt.id)}
        {@const checked = opt.id === value}
        <button
          class="cb-state-row"
          type="button"
          role="menuitemradio"
          aria-checked={checked}
          onclick={() => onSelect(opt.id)}
        >
          <span class="cb-state-check" aria-hidden="true">
            {#if checked}
              <svg viewBox="0 0 16 16" width="13" height="13">
                <path d="M3 8.5l3.2 3.2L13 4.8" />
              </svg>
            {/if}
          </span>
          <span>{opt.label}</span>
        </button>
      {/each}
      {#if footerToggle}
        <div class="cb-state-sep" role="separator"></div>
        <button
          class="cb-state-row"
          type="button"
          role="menuitemcheckbox"
          aria-checked={footerToggle.checked}
          onclick={() => footerToggle.onToggle()}
        >
          <span class="cb-state-check" aria-hidden="true">
            {#if footerToggle.checked}
              <svg viewBox="0 0 16 16" width="13" height="13">
                <path d="M3 8.5l3.2 3.2L13 4.8" />
              </svg>
            {/if}
          </span>
          <span>{footerToggle.label}</span>
        </button>
      {/if}
    </div>
  {/if}
</div>

<style>
  .cb-state-wrap {
    position: relative;
  }
  .cb-state-btn {
    position: relative;
    height: 28px;
    padding: 2px 14px 2px 11px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: #ffffff;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    line-height: 1.1;
    cursor: pointer;
    transition: background 0.1s ease;
  }
  .cb-state-btn:hover,
  .cb-state-btn.open {
    background: var(--cb-hover, #3a4a59);
  }
  .cb-state-btn:focus-visible {
    outline: 2px solid var(--cb-active, #2987d7);
    outline-offset: -2px;
  }
  .cb-state-cap {
    font-size: 9px;
    font-weight: 500;
    color: var(--cb-muted, #9fb0c0);
  }
  .cb-state-val {
    font-size: 12px;
    font-weight: 600;
    color: #ffffff;
  }
  .cb-corner {
    position: absolute;
    right: 2px;
    bottom: 1px;
    width: 0;
    height: 0;
    border-style: solid;
    border-width: 0 0 4px 4px;
    border-color: transparent transparent #79b3e8 transparent;
    pointer-events: none;
  }
  .cb-state-menu {
    position: absolute;
    top: calc(100% + 10px);
    left: 50%;
    transform: translateX(-50%);
    min-width: 124px;
    padding: 6px;
    border-radius: 10px;
    background: var(--cb-bg, #293744);
    box-shadow:
      0 12px 32px rgba(10, 18, 26, 0.48),
      0 0 0 1px rgba(255, 255, 255, 0.06);
    display: flex;
    flex-direction: column;
    gap: 2px;
    z-index: 30;
    color: #ffffff;
  }
  .cb-state-menu.up {
    top: auto;
    bottom: calc(100% + 10px);
  }
  .cb-caret {
    position: absolute;
    top: -5px;
    left: 50%;
    width: 10px;
    height: 10px;
    background: var(--cb-bg, #293744);
    transform: translateX(-50%) rotate(45deg);
    border-radius: 1px;
    pointer-events: none;
  }
  .cb-state-menu.up .cb-caret {
    top: auto;
    bottom: -5px;
  }
  .cb-state-row {
    display: flex;
    align-items: center;
    gap: 8px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: #ffffff;
    font: inherit;
    font-size: 13px;
    font-weight: 500;
    padding: 7px 10px 7px 8px;
    cursor: pointer;
    text-align: left;
    white-space: nowrap;
  }
  .cb-state-row:hover {
    background: var(--cb-hover, #3a4a59);
  }
  .cb-state-row:focus-visible {
    outline: 2px solid var(--cb-active, #2987d7);
    outline-offset: -2px;
  }
  .cb-state-check {
    width: 14px;
    height: 14px;
    display: grid;
    place-items: center;
    flex-shrink: 0;
  }
  .cb-state-sep {
    height: 1px;
    background: rgba(255, 255, 255, 0.12);
    margin: 4px 2px;
  }
  .cb-state-check svg {
    fill: none;
    stroke: #ffffff;
    stroke-width: 2.2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
