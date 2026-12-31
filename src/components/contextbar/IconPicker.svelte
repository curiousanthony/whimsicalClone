<script lang="ts">
  import type { IconVariant } from "../../lib/canvas/types";
  import {
    DEFAULT_RECENT_ICONS,
    WHIMSICAL_ICON_CATEGORIES,
    hasIcon,
    iconLabel,
    iconPaths,
    searchIcons,
  } from "../../lib/canvas/icons";

  const MULTI_COLORS = [
    "#E85D5D",
    "#2987D7",
    "#26AFA0",
    "#E8843C",
    "#7B5CF3",
    "#D654A8",
    "#F0C54F",
    "#3AA14B",
  ];
  function multiColorFor(name: string): string {
    let h = 0;
    for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
    return MULTI_COLORS[Math.abs(h) % MULTI_COLORS.length]!;
  }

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
    showVariantToggle = false,
    variant = "outline",
    onSelect,
    onSideChange,
    onVariantChange,
    onRemove,
    onClose,
  }: {
    value?: string;
    side?: "left" | "top" | "right";
    showSideToggle?: boolean;
    allowTopSide?: boolean;
    showVariantToggle?: boolean;
    variant?: IconVariant;
    onSelect: (name: string, variant?: IconVariant) => void;
    onSideChange?: (side: "left" | "top" | "right") => void;
    onVariantChange?: (v: IconVariant) => void;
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
    onSelect(name, variant);
  }

  function handleRemove() {
    onRemove();
    onClose();
  }

  let up = $state(false);
  function keepOnScreen(node: HTMLElement) {
    up = false;
    const r = node.getBoundingClientRect();
    // Mind map icon picker opens above the toolbar, matching Whimsical's palettes.
    if (node.closest(".contextbar.mind")) {
      const trigger = node.offsetParent instanceof HTMLElement ? node.offsetParent : node.parentElement;
      const top = trigger?.getBoundingClientRect().top ?? r.bottom;
      if (top - r.height - 10 > 8) {
        up = true;
        return {};
      }
    }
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
    {#if showVariantToggle}
      <div class="cb-var-seg" role="radiogroup" aria-label="Icon style">
        <button
          type="button"
          class="cb-var-btn"
          class:active={variant === "colour"}
          role="radio"
          aria-checked={variant === "colour"}
          aria-label="Multicolor"
          title="Multicolor"
          onclick={() => onVariantChange?.("colour")}
        >
          <svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true">
            <rect x="1.5" y="1.5" width="5.5" height="5.5" rx="1" fill="#e5484d" stroke="none" />
            <rect x="7" y="1.5" width="5.5" height="5.5" rx="1" fill="#f0c54f" stroke="none" />
            <rect x="1.5" y="7" width="5.5" height="5.5" rx="1" fill="#2987d7" stroke="none" />
            <rect x="7" y="7" width="5.5" height="5.5" rx="1" fill="#26afa0" stroke="none" />
            <rect
              x="1.5"
              y="1.5"
              width="11"
              height="11"
              rx="2"
              fill="none"
              stroke="#ffffff"
              stroke-width="1.2"
            />
          </svg>
        </button>
        <button
          type="button"
          class="cb-var-btn"
          class:active={variant === "filled"}
          role="radio"
          aria-checked={variant === "filled"}
          aria-label="Fill"
          title="Fill"
          onclick={() => onVariantChange?.("filled")}
        >
          <svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true">
            <rect x="2" y="2" width="10" height="10" rx="2" fill="#ffffff" stroke="none" />
          </svg>
        </button>
        <button
          type="button"
          class="cb-var-btn"
          class:active={variant === "outline"}
          role="radio"
          aria-checked={variant === "outline"}
          aria-label="Outline"
          title="Outline"
          onclick={() => onVariantChange?.("outline")}
        >
          <svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true">
            <rect
              x="2.2"
              y="2.2"
              width="9.6"
              height="9.6"
              rx="1.8"
              fill="none"
              stroke="#ffffff"
              stroke-width="1.5"
            />
          </svg>
        </button>
      </div>
    {/if}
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
              <svg
                viewBox="0 0 24 24"
                width="20"
                height="20"
                aria-hidden="true"
                style:color={showVariantToggle && variant === "colour" ? multiColorFor(name) : undefined}
              >
                {#each iconPaths(name) as p (p.d)}
                  <path
                    d={p.d}
                    fill={showVariantToggle && p.closed
                      ? variant === "filled"
                        ? "currentColor"
                        : variant === "colour"
                          ? "currentColor"
                          : "none"
                      : "none"}
                    fill-opacity={showVariantToggle && variant === "colour" && p.closed ? 0.35 : 1}
                  />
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
            <svg
              viewBox="0 0 24 24"
              width="20"
              height="20"
              aria-hidden="true"
              style:color={showVariantToggle && variant === "colour" ? multiColorFor(name) : undefined}
            >
              {#each iconPaths(name) as p (p.d)}
                <path
                  d={p.d}
                  fill={showVariantToggle && p.closed
                    ? variant === "filled"
                      ? "currentColor"
                      : variant === "colour"
                        ? "currentColor"
                        : "none"
                    : "none"}
                  fill-opacity={showVariantToggle && variant === "colour" && p.closed ? 0.35 : 1}
                />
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
    display: flex;
    align-items: center;
    gap: 6px;
    background: var(--cb-input-bg, #0f171f);
    padding: 8px 10px 8px 12px;
    flex-shrink: 0;
  }
  .cb-var-seg {
    display: inline-flex;
    align-items: center;
    border-radius: 5px;
    background: rgba(255, 255, 255, 0.08);
    padding: 1px;
    gap: 1px;
    flex-shrink: 0;
  }
  .cb-var-btn {
    width: 24px;
    height: 22px;
    padding: 0;
    border: 0;
    border-radius: 4px;
    background: transparent;
    display: grid;
    place-items: center;
    cursor: pointer;
  }
  .cb-var-btn:hover:not(.active) {
    background: var(--cb-hover, #3a4a59);
  }
  .cb-var-btn.active {
    background: var(--cb-active, #2987d7);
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
