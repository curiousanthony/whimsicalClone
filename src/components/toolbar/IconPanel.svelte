<script lang="ts">
  import { X } from "@lucide/svelte";
  import { ICON_CATEGORIES, iconLabel, iconPaths, searchIcons } from "../../lib/canvas/icons";
  import type { IconVariant } from "../../lib/canvas/types";
  import Tip from "./Tip.svelte";

  let {
    variant,
    attaching = false,
    armed = null,
    onClose,
    onPick,
    onVariant,
  }: {
    variant: IconVariant;
    /** ⇧X: the icon goes onto the selected mind map node. */
    attaching?: boolean;
    /** Icon armed on the canvas (follows the cursor until placed). */
    armed?: string | null;
    onClose: () => void;
    onPick: (name: string) => void;
    onVariant: (v: IconVariant) => void;
  } = $props();

  const COLS = 5;
  const PREVIEW = 15;
  let q = $state("");
  let category = $state<string | null>(null);
  let hi = $state(0);
  let input: HTMLInputElement | undefined = $state();
  let grid: HTMLElement | undefined = $state();

  const cat = $derived(ICON_CATEGORIES.find((c) => c.id === category) ?? null);
  const results = $derived(q.trim() ? searchIcons(q) : cat ? cat.icons : null);
  /** Icons in on-screen order, for keyboard navigation. */
  const flat = $derived(results ?? ICON_CATEGORIES.flatMap((c) => c.icons.slice(0, PREVIEW)));

  $effect(() => {
    void q;
    void category;
    hi = 0;
  });
  $effect(() => {
    input?.focus();
  });
  $effect(() => {
    const el = grid?.querySelector<HTMLElement>('[data-hi="true"]');
    el?.scrollIntoView({ block: "nearest" });
  });

  /** Typing keeps going to the search field after any click in the panel. */
  function setCategory(id: string | null) {
    category = id;
    input?.focus();
  }
  function key(e: KeyboardEvent) {
    const n = flat.length;
    if (e.key === "Escape") {
      e.preventDefault();
      if (q) q = "";
      else if (category) category = null;
      else onClose();
    } else if (e.key === "Enter" && n) {
      e.preventDefault();
      onPick(flat[Math.min(hi, n - 1)]!);
      // the icon now follows the cursor: Esc should cancel it, not clear the search
      input?.blur();
    } else if (e.key === "ArrowRight" && n) {
      e.preventDefault();
      hi = Math.min(n - 1, hi + 1);
    } else if (e.key === "ArrowLeft" && n) {
      e.preventDefault();
      hi = Math.max(0, hi - 1);
    } else if (e.key === "ArrowDown" && n) {
      e.preventDefault();
      hi = Math.min(n - 1, hi + COLS);
    } else if (e.key === "ArrowUp" && n) {
      e.preventDefault();
      hi = Math.max(0, hi - COLS);
    }
  }
  const VARIANTS: { id: IconVariant; label: string }[] = [
    { id: "colour", label: "Colour icons" },
    { id: "filled", label: "Filled icons" },
    { id: "outline", label: "Outline icons" },
  ];
</script>

{#snippet icon(name: string, index: number)}
  <button
    class="cell"
    class:hi={index === hi}
    class:armed={name === armed}
    aria-pressed={name === armed}
    data-hi={index === hi}
    title={iconLabel(name)}
    aria-label={iconLabel(name)}
    onpointerenter={() => (hi = index)}
    onclick={() => onPick(name)}
  >
    <svg
      viewBox="0 0 24 24"
      width="22"
      height="22"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      class={variant}
    >
      {#each iconPaths(name) as p, i (i)}
        <path d={p.d} class:closed={p.closed} />
      {/each}
    </svg>
  </button>
{/snippet}

<section class="panel" aria-label="Icons">
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <!-- The whole header row closes the panel, not just the × (Whimsical); the × button keeps keyboard access. -->
  <header
    data-clickable
    onclick={(e) => {
      if (!(e.target as HTMLElement).closest("button")) onClose();
    }}
  >
    <button class="close" aria-label="Unselect tool" onclick={onClose}>
      <X size={16} /><Tip label="Unselect tool" keys={["Esc"]} />
    </button>
    {#if attaching}<span class="hint">Icon for the selected node</span>{/if}
  </header>
  {#if cat}
    <div class="chip">
      <button aria-label="Clear category" onclick={() => setCategory(null)}><X size={14} /></button>
      <span>{cat.label}</span>
    </div>
  {/if}
  <div class="searchrow">
    <input class="search" placeholder="Search icons" bind:this={input} bind:value={q} onkeydown={key} />
    <div class="variants" role="radiogroup" aria-label="Icon style">
      {#each VARIANTS as v (v.id)}
        <button
          class="vbtn {v.id}"
          class:on={variant === v.id}
          role="radio"
          aria-checked={variant === v.id}
          aria-label={v.label}
          title={v.label}
          onclick={() => {
            onVariant(v.id);
            input?.focus();
          }}
        >
          <span></span>
        </button>
      {/each}
    </div>
  </div>
  <div class="body" bind:this={grid}>
    {#if results}
      {#if results.length}
        <div class="grid">
          {#each results as name, i (name)}{@render icon(name, i)}{/each}
        </div>
      {:else}
        <p class="empty">No icons match “{q}”</p>
      {/if}
    {:else}
      {#each ICON_CATEGORIES as c, ci (c.id)}
        <button class="cathead" onclick={() => setCategory(c.id)}>
          <span>{c.label}</span><span class="more">{c.icons.length} ›</span>
        </button>
        <div class="grid">
          {#each c.icons.slice(0, PREVIEW) as name, i (name)}
            {@render icon(name, ci * PREVIEW + i)}
          {/each}
        </div>
      {/each}
    {/if}
  </div>
</section>

<style>
  .panel {
    width: 224px;
    max-height: calc(100vh - 120px);
    display: flex;
    flex-direction: column;
    border-radius: 10px;
    background: #2b3440;
    color: #fff;
    overflow: hidden;
    box-shadow: 0 8px 24px rgba(24, 36, 48, 0.25);
  }
  header {
    background: #3a4552;
    padding: 4px 6px;
    cursor: pointer;
    display: flex;
    align-items: center;
    gap: 6px;
  }
  header:hover {
    background: #44505e;
  }
  header:hover .close {
    background: rgba(255, 255, 255, 0.1);
  }
  .hint {
    font-size: 12px;
    color: rgba(255, 255, 255, 0.7);
  }
  .close {
    position: relative;
    width: 26px;
    height: 24px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    display: grid;
    place-items: center;
  }
  .close:hover {
    background: rgba(255, 255, 255, 0.1);
  }
  .chip {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 6px 6px 0;
    padding: 4px 8px 4px 4px;
    border-radius: 6px;
    background: #7c3aed;
    font-size: 13px;
    font-weight: 600;
  }
  .chip button {
    border: 0;
    background: transparent;
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    border-radius: 4px;
  }
  .chip button:hover {
    background: rgba(255, 255, 255, 0.15);
  }
  .chip span {
    flex: 1;
    text-align: center;
  }
  .searchrow {
    display: flex;
    align-items: center;
    background: #1c232b;
    margin-top: 6px;
  }
  .search {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: none;
    background: transparent;
    color: #fff;
    padding: 11px 10px 11px 12px;
    font-size: 13px;
    user-select: text;
  }
  .search::placeholder {
    color: rgba(255, 255, 255, 0.45);
  }
  .variants {
    display: flex;
    gap: 3px;
    padding-right: 8px;
  }
  .vbtn {
    width: 18px;
    height: 18px;
    border: 0;
    border-radius: 4px;
    background: transparent;
    display: grid;
    place-items: center;
    padding: 0;
  }
  .vbtn.on {
    background: #7c3aed;
  }
  .vbtn span {
    width: 10px;
    height: 10px;
    border-radius: 2px;
    border: 1.5px solid #e8edf2;
  }
  .vbtn.colour span {
    background: rgba(110, 168, 255, 0.55);
    border-color: #6ea8ff;
  }
  .vbtn.filled span {
    background: #e8edf2;
  }
  .body {
    overflow: auto;
    padding: 6px 8px 10px;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: 2px;
  }
  .cell {
    height: 38px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    display: grid;
    place-items: center;
    padding: 0;
  }
  .cell.hi {
    background: rgba(255, 255, 255, 0.1);
  }
  .cell.armed {
    background: rgba(124, 58, 237, 0.55);
  }
  svg {
    fill: none;
    stroke: #e8edf2;
  }
  svg.colour {
    stroke: #6ea8ff;
  }
  svg.colour path.closed {
    fill: rgba(110, 168, 255, 0.3);
  }
  svg.filled path.closed {
    fill: #e8edf2;
  }
  .cathead {
    width: 100%;
    display: flex;
    justify-content: space-between;
    align-items: center;
    border: 0;
    background: transparent;
    color: rgba(255, 255, 255, 0.6);
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    padding: 10px 4px 4px;
  }
  .cathead:hover {
    color: #fff;
  }
  .more {
    text-transform: none;
    font-weight: 500;
  }
  .empty {
    margin: 8px 4px;
    color: rgba(255, 255, 255, 0.55);
    font-size: 13px;
  }
</style>
