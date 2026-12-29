<script lang="ts">
  import { toCssPx } from "../../lib/uiZoom";
  import { CONNECTOR_ARROWHEADS, type Arrowhead, type ConnectorArrowheadKind } from "../../lib/canvas/types";
  import ArrowheadGlyph from "./ArrowheadGlyph.svelte";
  import { barTip } from "./tooltip.svelte";

  const LABELS: Record<ConnectorArrowheadKind, string> = {
    "zero-or-one": "Zero or one",
    one: "One",
    "zero-or-many": "Zero or many",
    "one-or-many": "One or many",
    arrow: "Arrow",
    circle: "Circle",
    diamond: "Diamond",
    fork: "Fork",
  };

  let {
    value,
    direction,
    ariaLabel,
    onSelect,
  }: {
    value: Arrowhead;
    direction: "left" | "right";
    ariaLabel: string;
    onSelect: (kind: ConnectorArrowheadKind) => void;
  } = $props();

  const normalized = $derived(value === "triangle" ? "arrow" : value);

  let below = $state(false);
  function keepOnScreen(node: HTMLElement) {
    const r = node.getBoundingClientRect();
    const pad = 8;
    if (r.left < pad) node.style.left = `calc(50% + ${toCssPx(pad - r.left)}px)`;
    else if (r.right > window.innerWidth - pad)
      node.style.left = `calc(50% - ${toCssPx(r.right - (window.innerWidth - pad))}px)`;
    if (r.top < pad) below = true;
    return {};
  }
</script>

<div class="ah-pop" class:below role="listbox" aria-label={ariaLabel} use:keepOnScreen>
  <span class="ah-caret" aria-hidden="true"></span>
  <div class="ah-grid">
    {#each CONNECTOR_ARROWHEADS as kind (kind)}
      <button
        type="button"
        class="ah-cell"
        class:on={normalized === kind}
        role="option"
        aria-selected={normalized === kind}
        aria-label={LABELS[kind]}
        use:barTip={{ label: LABELS[kind], inPopover: true }}
        onclick={() => onSelect(kind)}
      >
        <ArrowheadGlyph {kind} {direction} size={20} />
      </button>
    {/each}
  </div>
</div>

<style>
  .ah-pop {
    position: absolute;
    bottom: calc(100% + 10px);
    left: 50%;
    transform: translateX(-50%);
    padding: 8px;
    border-radius: 10px;
    background: var(--cb-bg, #293744);
    box-shadow:
      0 10px 28px rgba(10, 18, 26, 0.45),
      0 0 0 1px rgba(255, 255, 255, 0.06);
    z-index: 30;
  }
  .ah-pop.below {
    top: calc(100% + 10px);
    bottom: auto;
  }
  .ah-pop.below .ah-caret {
    top: -4px;
    bottom: auto;
  }
  .ah-caret {
    position: absolute;
    bottom: -4px;
    left: 50%;
    width: 8px;
    height: 8px;
    background: var(--cb-bg, #293744);
    transform: translateX(-50%) rotate(45deg);
    border-radius: 1px;
  }
  .ah-grid {
    display: grid;
    grid-template-columns: repeat(4, 34px);
    gap: 4px;
  }
  .ah-cell {
    width: 34px;
    height: 34px;
    padding: 0;
    border: 0;
    border-radius: 7px;
    background: transparent;
    color: #ffffff;
    display: grid;
    place-items: center;
    cursor: pointer;
    transition: background 0.1s ease;
  }
  .ah-cell:hover:not(.on) {
    background: var(--cb-hover, #3a4a59);
  }
  .ah-cell.on {
    background: var(--cb-active, #2987d7);
    color: #ffffff;
  }
</style>
