<script lang="ts">
  import { ICON_PATHS } from "../../lib/canvas/icon-data";
  import {
    DEFAULT_RECENT_ICONS,
    WHIMSICAL_ICON_CATEGORIES,
    hasIcon,
    iconLabel,
    searchIcons,
  } from "../../lib/canvas/icons";

  const RECENT_KEY = "whimsy:recent-icons";

  function loadRecents(): string[] {
    try {
      const raw = localStorage.getItem(RECENT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const valid = parsed.filter((n): n is string => typeof n === "string" && hasIcon(n));
          if (valid.length) {
            const merged = [...valid];
            for (const d of DEFAULT_RECENT_ICONS) {
              if (merged.length >= 6) break;
              if (!merged.includes(d)) merged.push(d);
            }
            return merged.slice(0, 6);
          }
        }
      }
    } catch {
      // ignore storage errors
    }
    return [...DEFAULT_RECENT_ICONS];
  }

  function saveRecents(list: string[]) {
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 6)));
    } catch {
      // ignore storage errors
    }
  }

  let {
    value = undefined,
    side = "left",
    showSideToggle = true,
    allowTopSide = false,
    onSelect,
    onSideChange,
    onRemove,
    onClose,
  }: {
    value?: string;
    side?: "left" | "top" | "right";
    showSideToggle?: boolean;
    allowTopSide?: boolean;
    onSelect: (name: string) => void;
    onSideChange?: (side: "left" | "top" | "right") => void;
    onRemove: () => void;
    onClose: () => void;
  } = $props();

  let query = $state("");
  let activeCatId = $state<string | null>(null);
  let recents = $state<string[]>(loadRecents());
  let searchEl: HTMLInputElement | undefined = $state();

  let activeCat = $derived(
    activeCatId ? (WHIMSICAL_ICON_CATEGORIES.find((c) => c.id === activeCatId) ?? null) : null,
  );
  let searchResults = $derived(query.trim() ? searchIcons(query, 200) : []);
  let showingGrid = $derived(!!query.trim() || !!activeCat);
  let gridIcons = $derived(query.trim() ? searchResults : activeCat ? activeCat.icons : []);

  $effect(() => {
    searchEl?.focus();
  });

  function chooseIcon(name: string) {
    const next = [name, ...recents.filter((n) => n !== name)].slice(0, 6);
    recents = next;
    saveRecents(next);
    onSelect(name);
  }

  function handleRemove() {
    onRemove();
    onClose();
  }

  let up = $state(false);
  function keepOnScreen(node: HTMLElement) {
    up = false;
    const r = node.getBoundingClientRect();
    if (r.bottom > window.innerHeight - 8 && r.top - r.height > 8) up = true;
    return {};
  }

  function onKeydown(e: KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    }
  }
</script>

<div
  class="cb-icon-picker"
  role="dialog"
  aria-label="Icon picker"
  tabindex="-1"
  class:up
  use:keepOnScreen
  onkeydown={onKeydown}
>
  <span class="cb-caret" aria-hidden="true"></span>

  {#if activeCat && !query.trim()}
    <div class="cb-cat-header">
      <button
        class="cb-cat-back"
        type="button"
        aria-label="Leave {activeCat.label} category"
        title="Leave {activeCat.label} category"
        onclick={() => (activeCatId = null)}
      >
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <path d="M4 4l8 8M12 4l-8 8" />
        </svg>
      </button>
      <span class="cb-cat-title">{activeCat.label}</span>
    </div>
  {/if}

  <div class="cb-search-wrap">
    <input
      class="cb-search-input"
      type="text"
      placeholder="Search icons"
      aria-label="Search icons"
      bind:this={searchEl}
      bind:value={query}
      onkeydown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          onClose();
          return;
        }
        e.stopPropagation();
      }}
    />
  </div>

  <div class="cb-picker-body">
    {#if showingGrid}
      {#if gridIcons.length > 0}
        <div
          class="cb-icon-grid"
          role="listbox"
          aria-label={query.trim() ? "Search results" : (activeCat?.label ?? "Icons")}
        >
          {#each gridIcons as name (name)}
            <button
              class="cb-icon-cell"
              class:selected={value === name}
              type="button"
              role="option"
              aria-selected={value === name}
              title={iconLabel(name)}
              aria-label={name}
              onclick={() => chooseIcon(name)}
            >
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                {#each ICON_PATHS[name] ?? [] as d (d)}
                  <path {d} />
                {/each}
              </svg>
            </button>
          {/each}
        </div>
      {:else}
        <div class="cb-empty" aria-live="polite"></div>
      {/if}
    {:else}
      <div class="cb-icon-grid cb-recents" role="listbox" aria-label="Recent icons">
        {#each recents as name (name)}
          <button
            class="cb-icon-cell"
            class:selected={value === name}
            type="button"
            role="option"
            aria-selected={value === name}
            title={iconLabel(name)}
            aria-label={name}
            onclick={() => chooseIcon(name)}
          >
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              {#each ICON_PATHS[name] ?? [] as d (d)}
                <path {d} />
              {/each}
            </svg>
          </button>
        {/each}
      </div>

      <div class="cb-cat-list" aria-label="Icon categories">
        {#each WHIMSICAL_ICON_CATEGORIES as cat (cat.id)}
          <button class="cb-cat-row" type="button" onclick={() => (activeCatId = cat.id)}>
            {cat.label}
          </button>
        {/each}
      </div>
    {/if}
  </div>

  {#if showSideToggle || value}
    <div class="cb-picker-footer">
      {#if showSideToggle}
        <div class="cb-lr-seg" role="radiogroup" aria-label="Icon position">
          <button
            class="cb-lr-btn"
            class:active={side === "left"}
            type="button"
            role="radio"
            aria-checked={side === "left"}
            title="Icon left"
            aria-label="Icon left"
            onclick={() => onSideChange?.("left")}
          >
            L
          </button>
          {#if allowTopSide}
            <button
              class="cb-lr-btn"
              class:active={side === "top"}
              type="button"
              role="radio"
              aria-checked={side === "top"}
              title="Icon top"
              aria-label="Icon top"
              onclick={() => onSideChange?.("top")}
            >
              T
            </button>
          {/if}
          <button
            class="cb-lr-btn"
            class:active={side === "right"}
            type="button"
            role="radio"
            aria-checked={side === "right"}
            title="Icon right"
            aria-label="Icon right"
            onclick={() => onSideChange?.("right")}
          >
            R
          </button>
        </div>
      {/if}
      {#if value}
        <button class="cb-remove-btn" type="button" onclick={handleRemove}> Remove </button>
      {/if}
    </div>
  {/if}
</div>

<style>
  .cb-icon-picker {
    position: absolute;
    top: calc(100% + 10px);
    left: 50%;
    transform: translateX(-50%);
    width: 236px;
    border-radius: 11px;
    background: var(--cb-bg, #293744);
    box-shadow:
      0 12px 32px rgba(10, 18, 26, 0.5),
      0 0 0 1px rgba(255, 255, 255, 0.06);
    color: #ffffff;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    z-index: 30;
  }
  .cb-icon-picker.up {
    top: auto;
    bottom: calc(100% + 10px);
  }
  .cb-caret {
    display: none;
  }
  .cb-cat-header {
    display: flex;
    align-items: center;
    justify-content: center;
    position: relative;
    height: 36px;
    padding: 0 10px;
    background: var(--cb-active, #2987d7);
    color: #ffffff;
    font-size: 13px;
    font-weight: 600;
    flex-shrink: 0;
  }
  .cb-cat-back {
    position: absolute;
    left: 6px;
    width: 26px;
    height: 26px;
    border: 0;
    border-radius: 5px;
    background: transparent;
    color: #ffffff;
    display: grid;
    place-items: center;
    cursor: pointer;
  }
  .cb-cat-back:hover {
    background: rgba(255, 255, 255, 0.16);
  }
  .cb-cat-back svg {
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
  }
  .cb-cat-title {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    padding: 0 24px;
  }
  .cb-search-wrap {
    background: var(--cb-input-bg, #0f171f);
    padding: 8px 12px;
    flex-shrink: 0;
  }
  .cb-search-input {
    width: 100%;
    border: 0;
    background: transparent;
    color: #ffffff;
    font: inherit;
    font-size: 13px;
    outline: none;
    padding: 2px 0;
  }
  .cb-search-input::placeholder {
    color: var(--cb-muted, #8798a8);
  }
  .cb-picker-body {
    height: 220px;
    overflow-y: auto;
    padding: 8px 8px 6px;
    scrollbar-width: thin;
    scrollbar-color: rgba(255, 255, 255, 0.2) transparent;
  }
  .cb-icon-grid {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: 4px;
  }
  .cb-recents {
    margin-bottom: 8px;
  }
  .cb-icon-cell {
    width: 40px;
    height: 40px;
    padding: 0;
    border: 2px solid transparent;
    border-radius: 6px;
    background: transparent;
    color: #ffffff;
    display: grid;
    place-items: center;
    cursor: pointer;
    transition:
      background 0.1s ease,
      border-color 0.1s ease;
  }
  .cb-icon-cell:hover {
    background: var(--cb-hover, #3a4a59);
  }
  .cb-icon-cell.selected {
    border-color: var(--cb-active, #2987d7);
    background: rgba(41, 135, 215, 0.14);
  }
  .cb-icon-cell:focus-visible {
    outline: 2px solid #ffffff;
    outline-offset: -2px;
  }
  .cb-icon-cell svg {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.9;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .cb-cat-list {
    display: flex;
    flex-direction: column;
    gap: 1px;
  }
  .cb-cat-row {
    width: 100%;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: #ffffff;
    font: inherit;
    font-size: 13px;
    font-weight: 600;
    text-align: left;
    padding: 7px 8px;
    cursor: pointer;
    transition: background 0.1s ease;
  }
  .cb-cat-row:hover {
    background: var(--cb-hover, #3a4a59);
  }
  .cb-cat-row:focus-visible {
    outline: 2px solid var(--cb-active, #2987d7);
    outline-offset: -2px;
  }
  .cb-empty {
    min-height: 180px;
  }
  .cb-picker-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 10px;
    border-top: 1px solid var(--cb-sep, #3f4d5b);
    background: var(--cb-bg, #293744);
    flex-shrink: 0;
  }
  .cb-lr-seg {
    display: inline-flex;
    background: rgba(15, 23, 31, 0.45);
    border-radius: 6px;
    padding: 2px;
    gap: 2px;
  }
  .cb-lr-btn {
    width: 30px;
    height: 26px;
    border: 0;
    border-radius: 5px;
    background: transparent;
    color: #d6e0e9;
    font: inherit;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
  }
  .cb-lr-btn:hover:not(.active) {
    background: var(--cb-hover, #3a4a59);
    color: #ffffff;
  }
  .cb-lr-btn.active {
    background: var(--cb-active, #2987d7);
    color: #ffffff;
  }
  .cb-remove-btn {
    margin-left: auto;
    height: 30px;
    padding: 0 12px;
    border: 0;
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.14);
    color: #ffffff;
    font: inherit;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
  }
  .cb-remove-btn:hover {
    background: rgba(255, 255, 255, 0.24);
  }
</style>
