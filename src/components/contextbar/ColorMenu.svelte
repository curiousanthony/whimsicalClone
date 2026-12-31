<script lang="ts">
  import { toCssPx } from "../../lib/uiZoom";
  import { WHIMSICAL_COLORS } from "../../lib/canvas/style";

  export interface ColorSwatch {
    name: string;
    hex: string;
  }

  let {
    value,
    swatches = WHIMSICAL_COLORS,
    onSelect,
    onClose,
  }: {
    value: string;
    swatches?: readonly ColorSwatch[];
    onSelect: (hex: string) => void;
    onClose?: () => void;
  } = $props();

  let customOpen = $state(false);
  let hsv = $state<{ h: number; s: number; v: number }>({ h: 209, s: 0.29, v: 0.42 });
  let hexInput = $state("#4D5D6C");
  let draggingSV = $state(false);
  let draggingHue = $state(false);
  let svEl: HTMLDivElement | undefined = $state();
  let hueEl: HTMLDivElement | undefined = $state();

  const norm = (c: string) => c.trim().toUpperCase();

  function parseHex(v: string): string | null {
    const t = v.trim().replace(/^#/, "");
    if (/^[0-9a-f]{6}$/i.test(t)) return "#" + t.toUpperCase();
    if (/^[0-9a-f]{3}$/i.test(t))
      return (
        "#" +
        [...t]
          .map((ch) => ch + ch)
          .join("")
          .toUpperCase()
      );
    return null;
  }

  function hexToHsv(hex: string): { h: number; s: number; v: number } {
    const p = parseHex(hex) ?? "#4D5D6C";
    const r = parseInt(p.slice(1, 3), 16) / 255;
    const g = parseInt(p.slice(3, 5), 16) / 255;
    const b = parseInt(p.slice(5, 7), 16) / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;
    let h = 0;
    if (d !== 0) {
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
      else if (max === g) h = ((b - r) / d + 2) * 60;
      else h = ((r - g) / d + 4) * 60;
    }
    const s = max === 0 ? 0 : d / max;
    return { h, s, v: max };
  }

  function hsvToHex(h: number, s: number, v: number): string {
    const c = v * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = v - c;
    let r: number, g: number, b: number;
    if (h < 60) [r, g, b] = [c, x, 0];
    else if (h < 120) [r, g, b] = [x, c, 0];
    else if (h < 180) [r, g, b] = [0, c, x];
    else if (h < 240) [r, g, b] = [0, x, c];
    else if (h < 300) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    const toHex = (n: number) =>
      Math.round((n + m) * 255)
        .toString(16)
        .padStart(2, "0")
        .toUpperCase();
    return "#" + toHex(r) + toHex(g) + toHex(b);
  }

  function openCustom() {
    const start = parseHex(value) ?? "#4D5D6C";
    hsv = hexToHsv(start);
    hexInput = start;
    customOpen = true;
  }

  function updateSV(e: PointerEvent) {
    if (!svEl) return;
    const r = svEl.getBoundingClientRect();
    const s = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    const v = Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height));
    hsv = { ...hsv, s, v };
    hexInput = hsvToHex(hsv.h, hsv.s, hsv.v);
  }

  function updateHue(e: PointerEvent) {
    if (!hueEl) return;
    const r = hueEl.getBoundingClientRect();
    const h = Math.max(0, Math.min(359.99, ((e.clientX - r.left) / r.width) * 360));
    hsv = { ...hsv, h };
    hexInput = hsvToHex(hsv.h, hsv.s, hsv.v);
  }

  function onHexInput(raw: string) {
    hexInput = raw;
    const p = parseHex(raw);
    if (p) hsv = hexToHsv(p);
  }

  async function pickEyeDropper() {
    const Eye = (window as unknown as { EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> } })
      .EyeDropper;
    if (!Eye) return;
    try {
      const res = await new Eye().open();
      const p = parseHex(res.sRGBHex);
      if (p) {
        hexInput = p;
        hsv = hexToHsv(p);
      }
    } catch {
      // User cancelled eyedropper
    }
  }

  function saveCustom() {
    const p = parseHex(hexInput) ?? hsvToHex(hsv.h, hsv.s, hsv.v);
    onSelect(p);
    customOpen = false;
  }

  function cancelCustom() {
    customOpen = false;
  }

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
      // Mind map colour picker opens above the toolbar, as in Whimsical (reference 73a).
      if (node.closest(".contextbar.mind") && r.height <= above) {
        up = true;
        return;
      }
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

  let hasEyeDropper = $derived(typeof window !== "undefined" && "EyeDropper" in window);
  let hueColor = $derived(hsvToHex(hsv.h, 1, 1));
</script>

<svelte:window
  onpointermove={(e) => {
    if (draggingSV) updateSV(e);
    if (draggingHue) updateHue(e);
  }}
  onpointerup={() => {
    draggingSV = false;
    draggingHue = false;
  }}
/>

<div
  class="cb-color-pop"
  class:custom={customOpen}
  role="dialog"
  aria-label={customOpen ? "Add custom color" : "Colours"}
  class:up
  use:keepOnScreen
>
  <span class="cb-caret" aria-hidden="true"></span>
  {#if !customOpen}
    <div class="cb-swatch-grid" role="listbox" aria-label="Colours">
      {#each swatches as c (c.name)}
        {@const selected = norm(c.hex) === norm(value)}
        <button
          class="cb-swatch-cell"
          class:selected
          type="button"
          role="option"
          aria-selected={selected}
          title={c.name}
          aria-label={c.name}
          onclick={() => onSelect(c.hex)}
        >
          <span class="cb-swatch-dot" style:background={c.hex}></span>
        </button>
      {/each}
      <button
        class="cb-swatch-cell cb-add-custom"
        type="button"
        title="Add custom color"
        aria-label="Add custom color"
        onclick={openCustom}
      >
        <span class="cb-plus-dot">
          <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
            <path d="M8 3.5v9M3.5 8h9" />
          </svg>
        </span>
      </button>
    </div>
  {:else}
    <div class="cb-custom-wrap">
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div
        class="cb-sv-area"
        bind:this={svEl}
        style:background={hueColor}
        onpointerdown={(e) => {
          draggingSV = true;
          updateSV(e);
        }}
      >
        <div class="cb-sv-white"></div>
        <div class="cb-sv-black"></div>
        <span class="cb-sv-knob" style:left="{hsv.s * 100}%" style:top="{(1 - hsv.v) * 100}%"></span>
      </div>
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div
        class="cb-hue-bar"
        bind:this={hueEl}
        onpointerdown={(e) => {
          draggingHue = true;
          updateHue(e);
        }}
      >
        <span class="cb-hue-knob" style:left="{(hsv.h / 360) * 100}%"></span>
      </div>
      <div class="cb-hex-row">
        <button
          class="cb-eye-btn"
          type="button"
          title={hasEyeDropper ? "Pick colour from screen" : "Eyedropper not supported in this browser"}
          aria-label="Eyedropper"
          disabled={!hasEyeDropper}
          onclick={pickEyeDropper}
        >
          <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
            <path d="m2 22 1-1h3l9-9" />
            <path d="M3 21v-3l9-9" />
            <path
              d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z"
            />
          </svg>
        </button>
        <input
          class="cb-hex-input"
          type="text"
          aria-label="Custom colour hex"
          placeholder="#4D5D6C"
          value={hexInput}
          oninput={(e) => onHexInput((e.currentTarget as HTMLInputElement).value)}
          onkeydown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") saveCustom();
            if (e.key === "Escape") {
              e.preventDefault();
              if (onClose) onClose();
              else cancelCustom();
            }
          }}
        />
      </div>
      <div class="cb-custom-actions">
        <button class="cb-act-btn cancel" type="button" onclick={cancelCustom}>Cancel</button>
        <button class="cb-act-btn save" type="button" onclick={saveCustom}>Save</button>
      </div>
    </div>
  {/if}
</div>

<style>
  .cb-color-pop {
    position: absolute;
    top: calc(100% + 10px);
    left: 50%;
    transform: translateX(-50%);
    padding: 10px;
    border-radius: 11px;
    background: var(--cb-bg, #293744);
    box-shadow:
      0 12px 32px rgba(10, 18, 26, 0.48),
      0 0 0 1px rgba(255, 255, 255, 0.06);
    z-index: 30;
    color: #ffffff;
  }
  .cb-color-pop.up {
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
  .cb-color-pop.up .cb-caret {
    top: auto;
    bottom: -5px;
  }
  .cb-swatch-grid {
    display: grid;
    grid-template-columns: repeat(4, 34px);
    gap: 4px;
  }
  .cb-swatch-cell {
    width: 34px;
    height: 34px;
    padding: 0;
    border: 0;
    border-radius: 7px;
    background: transparent;
    display: grid;
    place-items: center;
    cursor: pointer;
    transition: background 0.1s ease;
  }
  .cb-swatch-cell:hover {
    background: var(--cb-hover, #3a4a59);
  }
  .cb-swatch-cell.selected {
    background: var(--cb-active, #2987d7);
  }
  .cb-swatch-cell:focus-visible {
    outline: 2px solid #ffffff;
    outline-offset: -2px;
  }
  .cb-swatch-dot {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    box-sizing: border-box;
  }
  .cb-swatch-cell.selected .cb-swatch-dot {
    border: 2px solid #ffffff;
  }
  .cb-plus-dot {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.12);
    color: #c5d1dc;
    display: grid;
    place-items: center;
  }
  .cb-plus-dot svg {
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
  }
  .cb-custom-wrap {
    width: 184px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .cb-sv-area {
    position: relative;
    width: 100%;
    height: 104px;
    border-radius: 4px;
    overflow: hidden;
    cursor: crosshair;
    user-select: none;
  }
  .cb-sv-white {
    position: absolute;
    inset: 0;
    background: linear-gradient(to right, #ffffff, transparent);
  }
  .cb-sv-black {
    position: absolute;
    inset: 0;
    background: linear-gradient(to top, #000000, transparent);
  }
  .cb-sv-knob {
    position: absolute;
    width: 14px;
    height: 14px;
    border-radius: 50%;
    border: 2px solid #ffffff;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.5);
    transform: translate(-50%, -50%);
    pointer-events: none;
  }
  .cb-hue-bar {
    position: relative;
    width: 100%;
    height: 14px;
    border-radius: 3px;
    background: linear-gradient(
      to right,
      #ff0000 0%,
      #ffff00 17%,
      #00ff00 33%,
      #00ffff 50%,
      #0000ff 67%,
      #ff00ff 83%,
      #ff0000 100%
    );
    cursor: ew-resize;
    user-select: none;
  }
  .cb-hue-knob {
    position: absolute;
    top: 50%;
    width: 14px;
    height: 14px;
    border-radius: 50%;
    border: 2px solid #ffffff;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45);
    transform: translate(-50%, -50%);
    pointer-events: none;
  }
  .cb-hex-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .cb-eye-btn {
    width: 28px;
    height: 28px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: #c5d1dc;
    display: grid;
    place-items: center;
    cursor: pointer;
    flex-shrink: 0;
  }
  .cb-eye-btn:hover:not(:disabled) {
    background: var(--cb-hover, #3a4a59);
    color: #ffffff;
  }
  .cb-eye-btn:disabled {
    opacity: 0.45;
    cursor: default;
  }
  .cb-eye-btn svg {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .cb-hex-input {
    flex: 1;
    min-width: 0;
    height: 32px;
    padding: 0 10px;
    border-radius: 5px;
    border: 1px solid var(--cb-sep, #3f4d5b);
    background: rgba(15, 23, 31, 0.55);
    color: #ffffff;
    font: inherit;
    font-size: 13px;
    font-weight: 500;
  }
  .cb-hex-input:focus {
    outline: 2px solid var(--cb-active, #2987d7);
    outline-offset: -1px;
  }
  .cb-custom-actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }
  .cb-act-btn {
    height: 32px;
    padding: 0 14px;
    border-radius: 5px;
    font: inherit;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
  }
  .cb-act-btn.cancel {
    border: 1px solid var(--cb-sep, #3f4d5b);
    background: transparent;
    color: #d6e0e9;
  }
  .cb-act-btn.cancel:hover {
    background: var(--cb-hover, #3a4a59);
    color: #ffffff;
  }
  .cb-act-btn.save {
    border: 0;
    background: #26afa0;
    color: #ffffff;
  }
  .cb-act-btn.save:hover {
    background: #2bc2b2;
  }
</style>
