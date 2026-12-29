<script lang="ts">
  export interface SizeOption {
    id: string;
    label: string;
  }

  let {
    value,
    options,
    open = false,
    ariaLabel = "Size",
    onToggle,
    onSelect,
  }: {
    value: string;
    options: readonly SizeOption[];
    open?: boolean;
    ariaLabel?: string;
    onToggle: () => void;
    onSelect: (id: string) => void;
  } = $props();

  let index = $derived(
    Math.max(
      0,
      options.findIndex((o) => o.id === value),
    ),
  );
  let current = $derived(options[index] ?? options[0]!);
  let canDecrease = $derived(index > 0);
  let canIncrease = $derived(index < options.length - 1);
  // Dropdown lists largest at top (XXL -> XS), matching Whimsical
  let menuOptions = $derived([...options].reverse());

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
      node.style.maxHeight = `${Math.max(80, Math.floor(up ? above : below))}px`;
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

<div class="cb-stepper" role="group" aria-label={ariaLabel}>
  <button
    class="cb-step-btn"
    type="button"
    disabled={!canDecrease}
    aria-label="Decrease size"
    title="Decrease size"
    onclick={() => canDecrease && onSelect(options[index - 1]!.id)}
  >
    <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
      <path d="M3.5 8h9" />
    </svg>
  </button>
  <div class="cb-step-mid-wrap">
    <button
      class="cb-step-btn cb-step-mid"
      class:open
      type="button"
      aria-label="Select size"
      title="Select size"
      aria-haspopup="listbox"
      aria-expanded={open}
      onclick={onToggle}
    >
      <span class="cb-step-label">{current.label}</span>
      <span class="cb-corner" aria-hidden="true"></span>
    </button>
    {#if open}
      <div class="cb-pop cb-size-menu" role="listbox" aria-label={ariaLabel} class:up use:keepOnScreen>
        <span class="cb-caret" aria-hidden="true"></span>
        {#each menuOptions as opt (opt.id)}
          <button
            class="cb-size-opt"
            class:active={opt.id === value}
            type="button"
            role="option"
            aria-selected={opt.id === value}
            onclick={() => onSelect(opt.id)}
          >
            {opt.label}
          </button>
        {/each}
      </div>
    {/if}
  </div>
  <button
    class="cb-step-btn"
    type="button"
    disabled={!canIncrease}
    aria-label="Increase size"
    title="Increase size"
    onclick={() => canIncrease && onSelect(options[index + 1]!.id)}
  >
    <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
      <path d="M3.5 8h9M8 3.5v9" />
    </svg>
  </button>
</div>

<style>
  .cb-stepper {
    display: inline-flex;
    align-items: center;
    background: rgba(255, 255, 255, 0.08);
    border-radius: 6px;
    padding: 0;
    height: 30px;
  }
  .cb-step-mid-wrap {
    position: relative;
    height: 100%;
    display: flex;
  }
  .cb-step-btn {
    position: relative;
    height: 30px;
    min-width: 28px;
    padding: 0 7px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: #ffffff;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font: inherit;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.1s ease;
  }
  .cb-step-btn:hover:not(:disabled),
  .cb-step-btn.open {
    background: var(--cb-hover, #3a4a59);
  }
  .cb-step-btn:focus-visible {
    outline: 2px solid var(--cb-active, #2987d7);
    outline-offset: -2px;
  }
  .cb-step-btn:disabled {
    color: var(--cb-muted, #8798a8);
    opacity: 0.45;
    cursor: default;
  }
  .cb-step-btn svg {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
  }
  .cb-step-mid {
    min-width: 34px;
    border-left: 1px solid rgba(255, 255, 255, 0.08);
    border-right: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 0;
  }
  .cb-corner {
    position: absolute;
    right: 3px;
    bottom: 3px;
    width: 0;
    height: 0;
    border-style: solid;
    border-width: 0 0 5px 5px;
    border-color: transparent transparent rgba(255, 255, 255, 0.55) transparent;
  }
  .cb-size-menu {
    position: absolute;
    top: calc(100% + 10px);
    left: 50%;
    transform: translateX(-50%);
    min-width: 56px;
    padding: 5px;
    border-radius: 10px;
    background: var(--cb-bg, #293744);
    box-shadow:
      0 10px 28px rgba(10, 18, 26, 0.45),
      0 0 0 1px rgba(255, 255, 255, 0.06);
    display: flex;
    flex-direction: column;
    gap: 2px;
    z-index: 30;
  }
  .cb-size-menu.up {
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
  .cb-size-menu.up .cb-caret {
    top: auto;
    bottom: -5px;
  }
  .cb-size-opt {
    position: relative;
    height: 30px;
    padding: 0 10px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: #ffffff;
    font: inherit;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    text-align: center;
  }
  .cb-size-opt:hover {
    background: var(--cb-hover, #3a4a59);
  }
  .cb-size-opt.active {
    background: var(--cb-active, #2987d7);
    color: #ffffff;
  }
  .cb-size-opt:focus-visible {
    outline: 2px solid #ffffff;
    outline-offset: -2px;
  }
</style>
