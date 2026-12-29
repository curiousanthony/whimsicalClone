<script lang="ts">
  import { Copy, BringToFront, SendToBack, Group, Ungroup, Lock, LockOpen, Trash2, X } from "@lucide/svelte";
  import type { Editor } from "../lib/canvas/editor";
  import { PALETTE, applyStyleKind, styleKindOf, type ShapeStyleKind } from "../lib/canvas/style";
  import { reverseConnectors } from "../lib/canvas/menu";
  import {
    align,
    copyStyle,
    distribute,
    hasCopiedStyle,
    pasteStyle,
    snapToGrid,
    wrapInSection,
  } from "../lib/canvas/arrange";
  import { deleteKeepingConnections, saveAsDefaultStyle, setBoardThumbnail } from "../lib/canvas/menu";
  import { copyPng, copyText } from "../lib/canvas/exportImage";
  import { mermaidOf, textOf } from "../lib/canvas/menu";
  import { STICKY_COLOURS } from "../lib/canvas/elements";
  import { TEXT_SIZES, TEXT_SIZES_ALL } from "../lib/canvas/text";
  import ColorMenu from "./contextbar/ColorMenu.svelte";
  import IconPicker from "./contextbar/IconPicker.svelte";
  import MoreDotsIcon from "./contextbar/MoreDotsIcon.svelte";
  import SizeStepper from "./contextbar/SizeStepper.svelte";
  import StateDropdown from "./contextbar/StateDropdown.svelte";
  import type {
    Arrowhead,
    ConnectorElement,
    DeviceKind,
    FrameElement,
    IconElement,
    IconVariant,
    Routing,
    TextStyle,
    WireButtonVariant,
    WireElement,
    WireSize,
    WireState,
    ShapeKind,
  } from "../lib/canvas/types";
  import { SHAPE_KINDS } from "../lib/canvas/types";
  import { ICON_PATHS } from "../lib/canvas/icon-data";
  import {
    DEVICE_LABELS,
    activeTabOf,
    addTabPatch,
    avatarShapeOf,
    avatarSizePatch,
    buttonIconPatch,
    buttonSizePatch,
    buttonVariant,
    isWireDisabled,
    removeTabPatch,
    tabNamesOf,
    cells,
    tableColsPatch,
    tableRowsPatch,
    wireHasLabel,
    wireSizeOf,
    wireStateOf,
  } from "../lib/canvas/wireframe";

  let { editor, version }: { editor: Editor; version: number } = $props();

  let paletteOpen = $state(false);
  let shapeOpen = $state(false);
  let moreOpen = $state(false);
  let arrowMenu = $state<"start" | "end" | null>(null);
  let wireIconOpen = $state(false);
  let wireStateOpen = $state(false);
  let sizeMenuOpen = $state(false);
  let textMode = $state(false);
  let textSizeOpen = $state(false);
  const BUTTON_STATE_OPTIONS = [
    { id: "normal", label: "Normal" },
    { id: "disabled", label: "Disabled" },
  ] as const;
  const WIRE_STATE_OPTIONS = [
    { id: "normal", label: "Normal" },
    { id: "focused", label: "Focused" },
    { id: "error", label: "Error" },
    { id: "disabled", label: "Disabled" },
  ] as const;
  const BUTTON_SIZE_OPTIONS = [
    { id: "xs", label: "XS" },
    { id: "s", label: "S" },
    { id: "m", label: "M" },
    { id: "l", label: "L" },
    { id: "xl", label: "XL" },
    { id: "xxl", label: "XXL" },
  ] as const;
  const TEXT_SIZE_OPTIONS = TEXT_SIZES_ALL.map((t) => ({ id: t.id, label: t.label }));
  const WIRE_SIZES_LIST: [WireSize, string, string][] = [
    ["s", "S", "Small"],
    ["m", "M", "Medium"],
    ["l", "L", "Large"],
  ];
  function textSizeIdOf(px: number): string {
    let best: (typeof TEXT_SIZES_ALL)[number] = TEXT_SIZES_ALL[2];
    let dist = Infinity;
    for (const t of TEXT_SIZES_ALL) {
      const d = Math.abs(t.size - px);
      if (d < dist) {
        dist = d;
        best = t;
      }
    }
    return best.id;
  }
  /** Open palettes and menus below the bar, or above it when they would run off the bottom. */
  function keepOnScreen(node: HTMLElement) {
    const place = () => {
      node.classList.remove("up");
      const r = node.getBoundingClientRect();
      if (r.bottom > window.innerHeight - 8 && r.top - r.height > 8) node.classList.add("up");
    };
    place();
    return {};
  }

  function closeWirePopovers() {
    paletteOpen = false;
    moreOpen = false;
    wireIconOpen = false;
    wireStateOpen = false;
    sizeMenuOpen = false;
    textSizeOpen = false;
  }
  function setWireState(st: WireState) {
    editor.updateSelected("Component state", () => ({
      state: st,
      disabled: st === "disabled",
    }));
    wireStateOpen = false;
  }
  function toggleWireDisabled(w: WireElement) {
    const next = !isWireDisabled(w);
    editor.updateSelected("Disabled", () => ({
      disabled: next,
      state: next ? "disabled" : "normal",
    }));
  }
  function stepWireValue(w: WireElement, delta: number) {
    const next = Math.round(Math.max(0, Math.min(1, w.value + delta)) * 10) / 10;
    editor.updateSelected("Value", () => ({ value: next }));
  }
  let sub = $state<"copyas" | "arrange" | "align" | null>(null);
  const ARROWS: [Arrowhead, string][] = [
    ["none", "None"],
    ["arrow", "Arrow"],
    ["triangle", "Triangle"],
    ["circle", "Circle"],
  ];
  const hexOf = (c: string) => (/^#[0-9a-f]{6}$/i.test(c) ? c : "#ffffff");
  function parseHex(v: string): string | null {
    const t = v.trim().replace(/^#/, "");
    if (/^[0-9a-f]{6}$/i.test(t)) return "#" + t.toLowerCase();
    if (/^[0-9a-f]{3}$/i.test(t))
      return (
        "#" +
        [...t]
          .map((ch) => ch + ch)
          .join("")
          .toLowerCase()
      );
    return null;
  }
  /** Custom colour: keeps the current style kind, derives a light fill from the chosen colour. */
  function setCustom(v: string) {
    const hex = parseHex(v);
    if (!hex) return;
    const kind = info?.kind ?? "border";
    const n = parseInt(hex.slice(1), 16);
    const mix = (c: number) => Math.round(c + (255 - c) * 0.78);
    const fill =
      "#" +
      [mix(n >> 16), mix((n >> 8) & 255), mix(n & 255)].map((c) => c.toString(16).padStart(2, "0")).join("");
    editor.updateSelected("Colour", () => ({ style: styleFor({ name: "Custom", fill, stroke: hex }, kind) }));
  }
  function run(fn: () => unknown) {
    moreOpen = false;
    sub = null;
    fn();
  }
  /** Colour shown for a wireframe component: its picked colour, else Whimsical's default grey. */
  function wireColour(w: WireElement) {
    return w.style.stroke && w.style.stroke.toLowerCase() !== "#b4bfca" ? w.style.stroke : "#4d5d6c";
  }
  function setWireColour(v: string) {
    const hex = parseHex(v);
    if (!hex) return;
    editor.updateSelected("Colour", (e) => ({ style: { ...e.style, stroke: hex, fill: hex } }));
    paletteOpen = false;
  }
  function setLineStyle(k: string) {
    editor.updateSelected("Line style", (e) => ({
      style: {
        ...e.style,
        strokeStyle: k === "dashed" ? "dashed" : "solid",
        strokeWidth: k === "thick" ? 7 : 4,
      },
    }));
  }

  const selectionKey = $derived.by(() => {
    void version;
    return [...editor.scene.selection].sort().join(",");
  });
  let lastSelectionKey = "";
  $effect(() => {
    const key = selectionKey;
    if (lastSelectionKey && key !== lastSelectionKey) {
      closeWirePopovers();
      shapeOpen = false;
      arrowMenu = null;
      sub = null;
      textMode = false;
    }
    lastSelectionKey = key;
  });

  const info = $derived.by(() => {
    void version;
    const sel = editor.scene.selected();
    const b = editor.selectionScreenBounds();
    if (!b || sel.length === 0 || editor.isTransforming || editor.interactionKind === "marquee") return null;
    const first = sel[0]!;
    const colour = PALETTE.find((p) => p.stroke === first.style.stroke) ?? PALETTE[0]!;
    const kind: ShapeStyleKind = styleKindOf(first.style);
    const grouped = sel.some((e) => e.groupIds.length > 0);
    const locked = sel.every((e) => e.locked);
    // above the selection; below it when there is no room; kept on screen for very tall selections
    // Mind map nodes carry their bar clear of the map, as in Whimsical (below the selected node),
    const mindOnly = sel.every((e) => e.type === "mindnode");
    // ...placed under the whole map (or above it when there is no room below).
    const map = mindOnly ? (editor.mindMapScreenBounds() ?? b) : b;
    // clear of the whole map, so the bar never covers sibling branches: below it, or above it
    const top = mindOnly
      ? map.y + map.h + 28 <= editor.viewport.h - 64
        ? map.y + map.h + 28
        : Math.max(56, map.y - 64)
      : b.y - 70 >= 56
        ? b.y - 70
        : Math.min(b.y + b.h + 28, editor.viewport.h - 64);
    const left = Math.max(80, Math.min(editor.viewport.w - 560, b.x + b.w / 2 - 230));
    const types = new Set(sel.map((e) => e.type));
    const only = types.size === 1 ? first.type : null;
    const conn = only === "connector" ? (first as ConnectorElement) : null;
    const fontEl = sel.find(
      (e) =>
        e.type === "shape" ||
        e.type === "text" ||
        e.type === "sticky" ||
        (e.type === "wire" && wireHasLabel(e.kind) && e.kind !== "annotation"),
    ) as { font: TextStyle } | undefined;
    const wire = only === "wire" && sel.length === 1 ? (first as WireElement) : null;
    const wires = sel.filter((e): e is WireElement => e.type === "wire");
    // Several wireframe components (optionally with diagram shapes) share a colour.
    const multiWire =
      sel.length > 1 && wires.length > 0 && sel.every((e) => e.type === "wire" || e.type === "shape");
    const multiButtons =
      sel.length > 1 && wires.length === sel.length && wires.every((e) => e.kind === "button");
    const frame = only === "frame" ? (first as FrameElement) : null;
    const icon = only === "icon" ? (first as IconElement) : null;
    const mindIcon = only === "mindnode" && sel.some((e) => e.type === "mindnode" && !!e.icon);
    if (editor.editingId) return null;
    return {
      colour,
      kind,
      grouped,
      locked,
      count: sel.length,
      top,
      left,
      shapes: only === "shape",
      shapeKind: only === "shape" ? (first as { shape: ShapeKind }).shape : null,
      stroke: first.style.stroke,
      sticky: only === "sticky",
      conn,
      wire,
      multiWire,
      multiButtons,
      wires,
      frame,
      icon,
      mindIcon,
      size: fontEl?.font.size ?? null,
      fill: first.style.fill,
    };
  });

  function setColour(c: (typeof PALETTE)[number]) {
    const kind = info?.kind ?? "border";
    editor.updateSelected("Colour", () => ({ style: styleFor(c, kind) }));
    paletteOpen = false;
  }
  function setKind(kind: ShapeStyleKind) {
    const c = info?.colour ?? PALETTE[0]!;
    editor.updateSelected("Style", () => ({ style: styleFor(c, kind) }));
  }
  function setSticky(fill: string) {
    editor.updateSelected("Colour", (e) => ({ style: { ...e.style, fill } }));
    paletteOpen = false;
  }
  function setRouting(routing: Routing) {
    editor.setConnector({ routing });
  }
  function setLineColour(stroke: string) {
    editor.updateSelected("Colour", (e) => ({ style: { ...e.style, stroke } }));
    paletteOpen = false;
  }
  function setIconColour(stroke: string) {
    editor.updateSelected("Colour", (e) => ({ style: { ...e.style, stroke } }));
    paletteOpen = false;
  }
  const ICON_VARIANTS: [IconVariant, string][] = [
    ["colour", "Colour"],
    ["filled", "Filled"],
    ["outline", "Outline"],
  ];
  const TOGGLES: Partial<Record<WireElement["kind"], string>> = {
    button: "Filled",
    checkbox: "Checked",
    radio: "Selected",
    switch: "On",
  };
  function styleFor(c: (typeof PALETTE)[number], kind: ShapeStyleKind) {
    const s = applyStyleKind(c, kind);
    if (kind === "fill" && c.name === "White") s.fill = "#ffffff";
    return s;
  }
</script>

<svelte:window
  onkeydowncapture={(e) => {
    if (
      e.key === "Escape" &&
      !editor.editingId &&
      (moreOpen ||
        paletteOpen ||
        shapeOpen ||
        arrowMenu ||
        wireIconOpen ||
        wireStateOpen ||
        sizeMenuOpen ||
        textSizeOpen ||
        textMode)
    ) {
      e.preventDefault();
      e.stopPropagation();
      if (textSizeOpen) {
        textSizeOpen = false;
      } else if (
        moreOpen ||
        paletteOpen ||
        shapeOpen ||
        arrowMenu ||
        wireIconOpen ||
        wireStateOpen ||
        sizeMenuOpen
      ) {
        moreOpen = false;
        paletteOpen = false;
        shapeOpen = false;
        arrowMenu = null;
        wireIconOpen = false;
        wireStateOpen = false;
        sizeMenuOpen = false;
        sub = null;
      } else if (textMode) {
        textMode = false;
      }
      return;
    }
    const tgt = e.target as HTMLElement | null;
    const inField = tgt && (tgt.tagName === "INPUT" || tgt.tagName === "TEXTAREA" || tgt.isContentEditable);
    if (
      !inField &&
      !editor.editingId &&
      e.shiftKey &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey &&
      e.key.toLowerCase() === "x" &&
      info?.wire &&
      (info.wire.kind === "button" || info.wire.kind === "input")
    ) {
      e.preventDefault();
      e.stopPropagation();
      const next = !wireIconOpen;
      closeWirePopovers();
      wireIconOpen = next;
    }
  }}
/>
{#if info}
  <div
    class="contextbar"
    style:top="{info.top}px"
    style:left="{info.left}px"
    role="toolbar"
    aria-label="Selection"
  >
    {#if info.shapes}
      <button
        class="cbtn txt big"
        aria-label="Edit text"
        title="Edit text"
        onclick={() => editor.startEditing(editor.scene.selected()[0]!.id)}
      >
        T
      </button>
      <div class="pal-wrap">
        <button
          class="cbtn"
          aria-label="Switch shape"
          title="Switch shape"
          aria-expanded={shapeOpen}
          onclick={() => ((shapeOpen = !shapeOpen), (paletteOpen = false), (moreOpen = false))}
        >
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
            <rect x="2.5" y="4" width="11" height="8" rx="1.5" />
            <circle cx="13.5" cy="13" r="4" />
          </svg>
          <svg class="chev" viewBox="0 0 8 8" width="7" height="7" aria-hidden="true">
            <path d="M1.5 3 4 5.5 6.5 3" />
          </svg>
        </button>
        {#if shapeOpen}
          <div class="palette shapes" role="listbox" aria-label="Shapes" use:keepOnScreen>
            {#each SHAPE_KINDS as k (k)}
              <button
                class="pcell shape"
                role="option"
                aria-selected={info.shapeKind === k}
                class:on={info.shapeKind === k}
                aria-label={k}
                title={k}
                onclick={() => (editor.setShapeKind(k), (shapeOpen = false))}
              >
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                  {#if k === "rect"}<rect x="3" y="5" width="18" height="14" rx="2" />
                  {:else if k === "pill"}<rect x="2" y="6" width="20" height="12" rx="6" />
                  {:else if k === "oval"}<ellipse cx="12" cy="12" rx="9" ry="8" />
                  {:else if k === "diamond"}<path d="M12 3 22 12 12 21 2 12Z" />
                  {:else if k === "triangle"}<path d="M12 4 22 20H2Z" />
                  {:else if k === "trapezoid"}<path d="M7 5h10l5 14H2Z" />
                  {:else if k === "hexagon"}<path d="M7 4h10l5 8-5 8H7l-5-8Z" />
                  {:else if k === "cylinder"}<path
                      d="M4 7c0-2 16-2 16 0v10c0 2-16 2-16 0Z M4 7c0 2 16 2 16 0"
                    />
                  {:else if k === "star"}<path
                      d="m12 3 2.7 5.8 6.3.7-4.7 4.3 1.3 6.2L12 17l-5.6 3 1.3-6.2L3 9.5l6.3-.7Z"
                    />
                  {:else if k === "cloud"}<path
                      d="M7 18a4 4 0 0 1-.5-8A5.5 5.5 0 0 1 17 8.5 4.5 4.5 0 0 1 17.5 18Z"
                    />
                  {:else}<path d="M8 4H4v16h4M16 4h4v16h-4" />{/if}
                </svg>
              </button>
            {/each}
          </div>
        {/if}
      </div>
      <div class="pal-wrap">
        <button
          class="cbtn"
          aria-label="Colour"
          title="Colour"
          onclick={() => ((paletteOpen = !paletteOpen), (shapeOpen = false), (moreOpen = false))}
        >
          <span
            class="swatch"
            style:background={info.kind === "fill"
              ? info.stroke
              : info.fill === "transparent"
                ? "#ffffff"
                : info.fill}
            style:border-color={info.stroke}
          ></span>
        </button>
        {#if paletteOpen}
          <div class="palette" role="listbox" aria-label="Colours" use:keepOnScreen>
            {#each PALETTE as c (c.name)}
              <button
                class="pcell"
                class:on={c.stroke === info.stroke}
                title={c.name}
                aria-label={c.name}
                onclick={() => setColour(c)}
                style:background={c.fill}
                style:border-color={c.stroke}
              ></button>
            {/each}
            <label class="custom">
              <span>Custom</span>
              <input
                type="color"
                aria-label="Custom colour"
                value={hexOf(info.kind === "fill" ? info.stroke : info.fill)}
                oninput={(e) => setCustom((e.currentTarget as HTMLInputElement).value)}
              />
              <input
                class="hex"
                type="text"
                aria-label="Custom colour hex"
                placeholder="#hex"
                value={hexOf(info.kind === "fill" ? info.stroke : info.fill)}
                onchange={(e) => setCustom((e.currentTarget as HTMLInputElement).value)}
                onkeydown={(e) => e.stopPropagation()}
              />
            </label>
          </div>
        {/if}
      </div>
      <div class="seg group" role="radiogroup" aria-label="Shape style">
        {#each [["fill", "Solid"], ["border", "Outline"], ["dashed", "Dashed"]] as [k, label] (k)}
          <button
            class="cbtn sm"
            class:active={info.kind === k}
            role="radio"
            aria-checked={info.kind === k}
            aria-label={label}
            title={label}
            onclick={() => setKind(k as ShapeStyleKind)}
          >
            <span class="kind {k}"></span>
          </button>
        {/each}
      </div>
      <button
        class="cbtn sm"
        class:active={info.kind === "transparent"}
        aria-pressed={info.kind === "transparent"}
        aria-label="Transparent"
        title="Transparent"
        onclick={() => setKind(info.kind === "transparent" ? "border" : "transparent")}
      >
        <span class="kind transparent"></span>
      </button>
      <span class="csep"></span>
      <button class="cbtn" aria-label="Add icon" title="Add icon" onclick={() => editor.requestShapeIcon()}>
        <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
          <circle cx="8" cy="8" r="2.2" />
          <path d="M3 15.5 7.5 11l3 3 2-2 4 3.5" />
          <rect x="2.5" y="2.5" width="15" height="15" rx="3" />
        </svg>
      </button>
      <button class="cbtn" aria-label="Rotate" title="Rotate" onclick={() => editor.rotateSelection()}>
        <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
          <path d="M15.5 8A6 6 0 1 0 16 12" />
          <path d="M16 3.5V8h-4.5" />
        </svg>
      </button>
      <span class="csep"></span>
    {:else if info.sticky}
      <div class="pal-wrap">
        <button class="cbtn" aria-label="Colour" onclick={() => (paletteOpen = !paletteOpen)}>
          <span class="swatch" style:background={info.fill} style:border-color="rgba(41,56,69,.25)"></span>
        </button>
        {#if paletteOpen}
          <div class="palette sticky" role="listbox" aria-label="Colours" use:keepOnScreen>
            {#each STICKY_COLOURS as c (c.name)}
              <button
                class="pcell"
                class:on={c.fill === info.fill}
                title={c.name}
                aria-label={c.name}
                onclick={() => setSticky(c.fill)}
                style:background={c.fill}
                style:border-color="rgba(41,56,69,.2)"
              ></button>
            {/each}
          </div>
        {/if}
      </div>
      <span class="csep"></span>
    {:else if info.frame}
      {@const frame = info.frame}
      <div class="seg" role="radiogroup" aria-label="Device">
        {#each ["plain", "window", "iphone", "android", "tablet", "watch", "iphone-duo"] as const as d (d)}
          <button
            class="cbtn sm txt wide"
            class:active={frame.device === d}
            role="radio"
            aria-checked={frame.device === d}
            onclick={() => editor.setDevice(d as DeviceKind)}
          >
            {DEVICE_LABELS[d]}
          </button>
        {/each}
      </div>
      <span class="csep"></span>
    {:else if info.wire && info.wire.kind === "button"}
      {@const wire = info.wire}
      {@const bv = buttonVariant(wire)}
      {@const bs = wireSizeOf(wire)}
      {@const bst = isWireDisabled(wire) ? "disabled" : "normal"}
      {#if textMode}
        <button
          class="cbtn"
          aria-label="Finish editing"
          title="Finish editing  Esc"
          onclick={() => {
            textMode = false;
            textSizeOpen = false;
          }}
        >
          <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
            <path d="M10 3.5 5.5 8 10 12.5" />
          </svg>
        </button>
        <span class="csep"></span>
        <SizeStepper
          value={textSizeIdOf(wire.font.size)}
          options={TEXT_SIZE_OPTIONS}
          open={textSizeOpen}
          ariaLabel="Text size"
          onToggle={() => {
            const next = !textSizeOpen;
            closeWirePopovers();
            textSizeOpen = next;
          }}
          onSelect={(id) => {
            const spec = TEXT_SIZES_ALL.find((t) => t.id === id);
            if (spec) editor.setFont({ size: spec.size });
            textSizeOpen = false;
          }}
        />
        <span class="csep"></span>
        <div class="seg group" role="group" aria-label="Text formatting">
          <button
            class="cbtn sm txt"
            class:active={wire.font.bold}
            aria-pressed={wire.font.bold}
            aria-label="Bold"
            title="Bold"
            onclick={() => editor.setFont({ bold: !wire.font.bold })}
          >
            B
          </button>
        </div>
        <span class="csep"></span>
        <button
          class="cbtn sm txt wide"
          aria-label="Edit label"
          title="Edit label text"
          onclick={() => {
            textMode = false;
            editor.startEditing(wire.id);
          }}
        >
          Edit label
        </button>
      {:else}
        <button
          class="cbtn txt big"
          aria-label="Text options"
          title="Text options"
          onclick={() => {
            closeWirePopovers();
            textMode = true;
          }}
        >
          <svg viewBox="0 0 18 18" width="16" height="16" aria-hidden="true">
            <path d="M4 4h10M9 4v10M6.5 14h5M4 4v2M14 4v2" />
          </svg>
        </button>
        <span class="csep"></span>
        <SizeStepper
          value={bs}
          options={BUTTON_SIZE_OPTIONS}
          open={sizeMenuOpen}
          ariaLabel="Button size"
          onToggle={() => {
            const next = !sizeMenuOpen;
            closeWirePopovers();
            sizeMenuOpen = next;
          }}
          onSelect={(id) => {
            editor.updateSelected("Button size", () => buttonSizePatch(wire, id as WireSize));
            sizeMenuOpen = false;
          }}
        />
        <span class="csep"></span>
        <div class="seg group" role="radiogroup" aria-label="Button style">
          <button
            class="cbtn sm"
            class:active={bv === "solid"}
            role="radio"
            aria-checked={bv === "solid"}
            aria-label="Fill"
            title="Fill"
            onclick={() =>
              editor.updateSelected("Button style", () => ({
                variant: "solid" as WireButtonVariant,
              }))}
          >
            <span class="kind fill"></span>
          </button>
          <button
            class="cbtn sm"
            class:active={bv === "outline"}
            role="radio"
            aria-checked={bv === "outline"}
            aria-label="Outline"
            title="Outline"
            onclick={() =>
              editor.updateSelected("Button style", () => ({
                variant: "outline" as WireButtonVariant,
              }))}
          >
            <span class="kind border"></span>
          </button>
          <button
            class="cbtn sm"
            class:active={bv === "text"}
            role="radio"
            aria-checked={bv === "text"}
            aria-label="Link"
            title="Link"
            onclick={() =>
              editor.updateSelected("Button style", () => ({
                variant: "text" as WireButtonVariant,
              }))}
          >
            <svg viewBox="0 0 18 18" width="16" height="16" aria-hidden="true">
              <path d="M3 8.5c1-1.3 2-1.3 3 0s2 1.3 3 0 2-1.3 3 0 2 1.3 3 0" />
              <path d="M3 13h12" opacity="0.6" />
            </svg>
          </button>
        </div>
        <span class="csep"></span>
        <div class="pal-wrap">
          <button
            class="cbtn has-corner"
            class:open={paletteOpen}
            aria-label="Colour"
            title="Colour"
            aria-expanded={paletteOpen}
            onclick={() => {
              const next = !paletteOpen;
              closeWirePopovers();
              paletteOpen = next;
            }}
          >
            <span
              class="swatch solid"
              style:background={wireColour(wire)}
              class:light-swatch={wireColour(wire).toLowerCase() === "#ffffff"}
            ></span>
            <span class="btn-corner" aria-hidden="true"></span>
          </button>
          {#if paletteOpen}
            <ColorMenu
              value={wireColour(wire)}
              onSelect={(hex) => setWireColour(hex)}
              onClose={() => (paletteOpen = false)}
            />
          {/if}
        </div>
        <span class="csep"></span>
        <div class="pal-wrap">
          <button
            class="cbtn has-corner"
            class:open={wireIconOpen}
            aria-label={wire.icon ? "Change icon" : "Add icon"}
            title={wire.icon ? "Change icon  ⇧X" : "Add icon  ⇧X"}
            aria-expanded={wireIconOpen}
            onclick={() => {
              const next = !wireIconOpen;
              closeWirePopovers();
              wireIconOpen = next;
            }}
          >
            {#if wire.icon}
              <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
                {#each ICON_PATHS[wire.icon] ?? [] as d (d)}
                  <path {d} />
                {/each}
              </svg>
            {:else}
              <svg viewBox="0 0 22 22" width="18" height="18" aria-hidden="true">
                <path
                  d="M7 9.8C4.8 8.3 3.5 7 3.5 5.4a2 2 0 0 1 3.5-1.3A2 2 0 0 1 10.5 5.4c0 1.6-1.3 2.9-3.5 4.4Z"
                />
                <path d="M14 11.5V5.5l4-1v6" />
                <circle cx="12.7" cy="11.5" r="1.3" />
                <circle cx="16.7" cy="10.5" r="1.3" />
                <path d="M8.5 14.5a3 3 0 1 0 3.2 3.6 2.3 2.3 0 0 1-3.2-3.6Z" />
              </svg>
            {/if}
            <span class="btn-corner" aria-hidden="true"></span>
          </button>
          {#if wireIconOpen}
            <IconPicker
              value={wire.icon}
              side={wire.iconSide ?? "left"}
              showSideToggle={true}
              onSelect={(name) => editor.updateSelected("Button icon", () => buttonIconPatch(wire, name))}
              onSideChange={(side) => editor.updateSelected("Icon side", () => ({ iconSide: side }))}
              onRemove={() => editor.updateSelected("Button icon", () => buttonIconPatch(wire, undefined))}
              onClose={() => (wireIconOpen = false)}
            />
          {/if}
        </div>
        <span class="csep"></span>
        <StateDropdown
          value={bst}
          options={BUTTON_STATE_OPTIONS}
          open={wireStateOpen}
          ariaLabel="State"
          onToggle={() => {
            const next = !wireStateOpen;
            closeWirePopovers();
            wireStateOpen = next;
          }}
          onSelect={(id) => {
            const dis = id === "disabled";
            editor.updateSelected("State", () => ({
              disabled: dis,
              state: dis ? "disabled" : "normal",
            }));
            wireStateOpen = false;
          }}
        />
      {/if}
    {:else if info.wire}
      {@const wire = info.wire}
      {#if wireHasLabel(wire.kind)}
        <button
          class="cbtn txt big"
          aria-label="Edit text"
          title="Edit text"
          onclick={() => editor.startEditing(wire.id)}
        >
          T
        </button>
      {/if}
      <div class="pal-wrap">
        <button
          class="cbtn has-corner"
          class:open={paletteOpen}
          aria-label="Colour"
          title="Colour"
          onclick={() => {
            const next = !paletteOpen;
            closeWirePopovers();
            paletteOpen = next;
          }}
        >
          <span
            class="swatch solid"
            style:background={wireColour(wire)}
            class:light-swatch={wireColour(wire).toLowerCase() === "#ffffff"}
          ></span>
          <span class="btn-corner" aria-hidden="true"></span>
        </button>
        {#if paletteOpen}
          <ColorMenu
            value={wireColour(wire)}
            onSelect={(hex) => setWireColour(hex)}
            onClose={() => (paletteOpen = false)}
          />
        {/if}
      </div>

      {#if wire.kind === "tabs" || wire.kind === "tabs-mobile" || wire.kind === "tabs-vertical"}
        {@const names = tabNamesOf(wire)}
        {@const activeIdx = activeTabOf(wire)}
        <div class="seg group" role="radiogroup" aria-label="Active tab">
          {#each names as name, idx (idx)}
            <button
              class="cbtn sm txt"
              class:active={activeIdx === idx}
              role="radio"
              aria-checked={activeIdx === idx}
              aria-label="Active tab {idx + 1}"
              title={name}
              onclick={() => editor.updateSelected("Active tab", () => ({ activeTab: idx }))}
            >
              {idx + 1}
            </button>
          {/each}
        </div>
        <div class="seg group" aria-label="Tab count">
          <button
            class="cbtn sm txt"
            disabled={names.length <= 2}
            aria-label="Remove tab"
            title="Remove tab"
            onclick={() => editor.updateSelected("Remove tab", () => removeTabPatch(wire))}
          >
            −
          </button>
          <button
            class="cbtn sm txt"
            disabled={names.length >= 6}
            aria-label="Add tab"
            title="Add tab"
            onclick={() => editor.updateSelected("Add tab", () => addTabPatch(wire))}
          >
            +
          </button>
        </div>
        {#if wire.kind === "tabs-mobile"}
          <button
            class="cbtn sm txt wide"
            class:active={wire.showIcons !== false}
            aria-pressed={wire.showIcons !== false}
            aria-label="Show icons"
            title="Toggle tab icons"
            onclick={() =>
              editor.updateSelected("Tab icons", () => ({ showIcons: wire.showIcons === false }))}
          >
            Icons
          </button>
        {/if}
      {:else if wire.kind === "input" || wire.kind === "textarea"}
        {@const st = wireStateOf(wire)}
        <StateDropdown
          value={st}
          options={WIRE_STATE_OPTIONS}
          open={wireStateOpen}
          ariaLabel="Component state"
          onToggle={() => {
            const next = !wireStateOpen;
            closeWirePopovers();
            wireStateOpen = next;
          }}
          onSelect={(id) => setWireState(id as WireState)}
        />
        {#if wire.kind === "input"}
          <div class="pal-wrap">
            <button
              class="cbtn has-corner"
              class:open={wireIconOpen}
              aria-label={wire.icon ? "Change icon" : "Add icon"}
              title={wire.icon ? "Change icon  ⇧X" : "Add icon  ⇧X"}
              aria-expanded={wireIconOpen}
              onclick={() => {
                const next = !wireIconOpen;
                closeWirePopovers();
                wireIconOpen = next;
              }}
            >
              {#if wire.icon}
                <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
                  {#each ICON_PATHS[wire.icon] ?? [] as d (d)}
                    <path {d} />
                  {/each}
                </svg>
              {:else}
                <svg viewBox="0 0 22 22" width="18" height="18" aria-hidden="true">
                  <path
                    d="M7 9.8C4.8 8.3 3.5 7 3.5 5.4a2 2 0 0 1 3.5-1.3A2 2 0 0 1 10.5 5.4c0 1.6-1.3 2.9-3.5 4.4Z"
                  />
                  <path d="M14 11.5V5.5l4-1v6" />
                  <circle cx="12.7" cy="11.5" r="1.3" />
                  <circle cx="16.7" cy="10.5" r="1.3" />
                  <path d="M8.5 14.5a3 3 0 1 0 3.2 3.6 2.3 2.3 0 0 1-3.2-3.6Z" />
                </svg>
              {/if}
              <span class="btn-corner" aria-hidden="true"></span>
            </button>
            {#if wireIconOpen}
              <IconPicker
                value={wire.icon}
                showSideToggle={false}
                onSelect={(name) => editor.updateSelected("Input icon", () => ({ icon: name }))}
                onRemove={() => editor.updateSelected("Input icon", () => ({ icon: undefined }))}
                onClose={() => (wireIconOpen = false)}
              />
            {/if}
          </div>
        {/if}
      {:else if wire.kind === "dropdown"}
        <button
          class="cbtn sm txt wide"
          class:active={!!wire.open && !isWireDisabled(wire)}
          aria-pressed={!!wire.open && !isWireDisabled(wire)}
          disabled={isWireDisabled(wire)}
          aria-label="Open menu"
          title="Preview open menu"
          onclick={() => editor.updateSelected("Dropdown open", () => ({ open: !wire.open }))}
        >
          Open
        </button>
        <button
          class="cbtn sm txt wide"
          class:active={isWireDisabled(wire)}
          aria-pressed={isWireDisabled(wire)}
          aria-label="Disabled"
          title="Disabled state"
          onclick={() => toggleWireDisabled(wire)}
        >
          Disabled
        </button>
      {:else if TOGGLES[wire.kind]}
        <button
          class="cbtn sm txt wide"
          class:active={wire.checked}
          aria-pressed={wire.checked}
          onclick={() => editor.updateSelected("Component state", () => ({ checked: !wire.checked }))}
        >
          {TOGGLES[wire.kind]}
        </button>
        <button
          class="cbtn sm txt wide"
          class:active={isWireDisabled(wire)}
          aria-pressed={isWireDisabled(wire)}
          aria-label="Disabled"
          title="Disabled state"
          onclick={() => toggleWireDisabled(wire)}
        >
          Disabled
        </button>
      {:else if wire.kind === "slider" || wire.kind === "progress"}
        <div class="seg group" aria-label="Value">
          <button
            class="cbtn sm txt"
            disabled={wire.value <= 0}
            aria-label="Decrease value"
            title="−10%"
            onclick={() => stepWireValue(wire, -0.1)}
          >
            −
          </button>
          <span class="val-readout">{Math.round(wire.value * 100)}%</span>
          <button
            class="cbtn sm txt"
            disabled={wire.value >= 1}
            aria-label="Increase value"
            title="+10%"
            onclick={() => stepWireValue(wire, 0.1)}
          >
            +
          </button>
        </div>
        {#if wire.kind === "slider"}
          <button
            class="cbtn sm txt wide"
            class:active={isWireDisabled(wire)}
            aria-pressed={isWireDisabled(wire)}
            aria-label="Disabled"
            title="Disabled state"
            onclick={() => toggleWireDisabled(wire)}
          >
            Disabled
          </button>
        {:else}
          <button
            class="cbtn sm txt wide"
            class:active={!!wire.showValue}
            aria-pressed={!!wire.showValue}
            aria-label="Show percentage"
            title="Show percentage label"
            onclick={() => editor.updateSelected("Progress label", () => ({ showValue: !wire.showValue }))}
          >
            %
          </button>
        {/if}
      {:else if wire.kind === "avatar"}
        {@const shape = avatarShapeOf(wire)}
        {@const sz = wireSizeOf(wire)}
        <div class="seg group" role="radiogroup" aria-label="Avatar shape">
          <button
            class="cbtn sm txt wide"
            class:active={shape === "circle"}
            role="radio"
            aria-checked={shape === "circle"}
            aria-label="Circle"
            onclick={() => editor.updateSelected("Avatar shape", () => ({ avatarShape: "circle" }))}
          >
            Circle
          </button>
          <button
            class="cbtn sm txt wide"
            class:active={shape === "square"}
            role="radio"
            aria-checked={shape === "square"}
            aria-label="Square"
            onclick={() => editor.updateSelected("Avatar shape", () => ({ avatarShape: "square" }))}
          >
            Square
          </button>
        </div>
        <div class="seg group" role="radiogroup" aria-label="Avatar size">
          {#each WIRE_SIZES_LIST as [k, short, full] (k)}
            <button
              class="cbtn sm txt"
              class:active={sz === k}
              role="radio"
              aria-checked={sz === k}
              aria-label={full}
              title={full}
              onclick={() => editor.updateSelected("Avatar size", () => avatarSizePatch(k))}
            >
              {short}
            </button>
          {/each}
        </div>
      {:else if wire.kind === "link"}
        <button
          class="cbtn sm txt wide"
          class:active={isWireDisabled(wire)}
          aria-pressed={isWireDisabled(wire)}
          aria-label="Disabled"
          title="Disabled state"
          onclick={() => toggleWireDisabled(wire)}
        >
          Disabled
        </button>
      {:else if wire.kind === "table"}
        <div class="seg group" aria-label="Columns">
          <span class="val-readout">Cols</span>
          <button
            class="cbtn sm txt"
            disabled={cells(wire.text).length <= 1}
            aria-label="Remove column"
            title="Remove column"
            onclick={() => editor.updateSelected("Remove column", () => tableColsPatch(wire, -1))}
          >
            −
          </button>
          <button
            class="cbtn sm txt"
            disabled={cells(wire.text).length >= 6}
            aria-label="Add column"
            title="Add column"
            onclick={() => editor.updateSelected("Add column", () => tableColsPatch(wire, 1))}
          >
            +
          </button>
        </div>
        <div class="seg group" aria-label="Rows">
          <span class="val-readout">Rows</span>
          <button
            class="cbtn sm txt"
            disabled={Math.max(2, Math.floor(wire.h / 36)) <= 2}
            aria-label="Remove row"
            title="Remove row"
            onclick={() => editor.updateSelected("Remove row", () => tableRowsPatch(wire, -1))}
          >
            −
          </button>
          <button
            class="cbtn sm txt"
            disabled={Math.max(2, Math.floor(wire.h / 36)) >= 10}
            aria-label="Add row"
            title="Add row"
            onclick={() => editor.updateSelected("Add row", () => tableRowsPatch(wire, 1))}
          >
            +
          </button>
        </div>
      {:else if wire.kind === "line"}
        <div class="seg group" role="radiogroup" aria-label="Line style">
          <button
            class="cbtn sm txt wide"
            class:active={wire.style.strokeStyle !== "dashed"}
            role="radio"
            aria-checked={wire.style.strokeStyle !== "dashed"}
            aria-label="Solid"
            onclick={() =>
              editor.updateSelected("Line style", (e) => ({ style: { ...e.style, strokeStyle: "solid" } }))}
          >
            Solid
          </button>
          <button
            class="cbtn sm txt wide"
            class:active={wire.style.strokeStyle === "dashed"}
            role="radio"
            aria-checked={wire.style.strokeStyle === "dashed"}
            aria-label="Dashed"
            onclick={() =>
              editor.updateSelected("Line style", (e) => ({ style: { ...e.style, strokeStyle: "dashed" } }))}
          >
            Dashed
          </button>
        </div>
      {/if}
      <span class="csep"></span>
    {:else if info.icon}
      {@const icon = info.icon}
      <div class="pal-wrap">
        <button class="cbtn" aria-label="Icon colour" onclick={() => (paletteOpen = !paletteOpen)}>
          <span class="swatch" style:background={icon.style.stroke}></span>
        </button>
        {#if paletteOpen}
          <div class="palette" role="listbox" aria-label="Colours" use:keepOnScreen>
            {#each PALETTE as c (c.name)}
              <button
                class="pcell"
                class:on={c.stroke === icon.style.stroke}
                title={c.name}
                aria-label={c.name}
                onclick={() => setIconColour(c.stroke)}
                style:background={c.stroke}
                style:border-color={c.stroke}
              ></button>
            {/each}
          </div>
        {/if}
      </div>
      <div class="seg" role="radiogroup" aria-label="Icon style">
        {#each ICON_VARIANTS as [v, label] (v)}
          <button
            class="cbtn sm"
            class:active={icon.variant === v}
            role="radio"
            aria-checked={icon.variant === v}
            aria-label="{label} icon"
            title={label}
            onclick={() => editor.updateSelected("Icon style", () => ({ variant: v }))}
          >
            <svg
              viewBox="0 0 16 16"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
            >
              <rect
                x="3"
                y="3"
                width="10"
                height="10"
                rx="2"
                fill={v === "outline" ? "none" : "currentColor"}
                fill-opacity={v === "colour" ? 0.3 : 1}
              />
            </svg>
          </button>
        {/each}
      </div>
      <span class="csep"></span>
    {:else if info.mindIcon}
      <button class="cbtn txt" aria-label="Remove icon" onclick={() => editor.clearMindIcon()}>
        Remove icon
      </button>
      <span class="csep"></span>
    {:else if info.conn}
      {@const conn = info.conn}
      <button
        class="cbtn txt big"
        aria-label="Edit label"
        title="Edit label"
        onclick={() => editor.startEditing(conn.id)}
      >
        T
      </button>
      <div class="pal-wrap">
        <button
          class="cbtn"
          aria-label="Line colour"
          title="Colour"
          onclick={() => ((paletteOpen = !paletteOpen), (moreOpen = false), (arrowMenu = null))}
        >
          <span class="swatch" style:background={conn.style.stroke} style:border-color={conn.style.stroke}
          ></span>
        </button>
        {#if paletteOpen}
          <div class="palette" role="listbox" aria-label="Colours" use:keepOnScreen>
            {#each PALETTE as c (c.name)}
              <button
                class="pcell"
                class:on={c.stroke === conn.style.stroke}
                title={c.name}
                aria-label={c.name}
                onclick={() => setLineColour(c.stroke)}
                style:background={c.stroke}
                style:border-color={c.stroke}
              ></button>
            {/each}
            <label class="custom">
              <span>Custom</span>
              <input
                type="color"
                aria-label="Custom colour"
                value={hexOf(conn.style.stroke)}
                oninput={(e) => setLineColour((e.currentTarget as HTMLInputElement).value)}
              />
              <input
                class="hex"
                type="text"
                aria-label="Custom colour hex"
                placeholder="#hex"
                value={conn.style.stroke}
                onchange={(e) => setLineColour((e.currentTarget as HTMLInputElement).value)}
                onkeydown={(e) => e.stopPropagation()}
              />
            </label>
          </div>
        {/if}
      </div>
      <div class="seg group" role="radiogroup" aria-label="Line style">
        {#each [["solid", "Solid"], ["dashed", "Dashed"], ["thick", "Thick"]] as [k, label] (k)}
          {@const on =
            k === "dashed"
              ? conn.style.strokeStyle === "dashed"
              : k === "thick"
                ? conn.style.strokeStyle !== "dashed" && conn.style.strokeWidth >= 6
                : conn.style.strokeStyle !== "dashed" && conn.style.strokeWidth < 6}
          <button
            class="cbtn sm"
            class:active={on}
            role="radio"
            aria-checked={on}
            aria-label="{label} line"
            title="{label} line"
            onclick={() => setLineStyle(k)}
          >
            <svg
              viewBox="0 0 16 16"
              width="16"
              height="16"
              aria-hidden="true"
              stroke-width={k === "thick" ? 3.2 : 1.6}
            >
              {#if k === "dashed"}<path d="M2.5 13.5 6 10M8 8l2-2M12 4l1.5-1.5" />{:else}<path
                  d="M2.5 13.5 13.5 2.5"
                />{/if}
            </svg>
          </button>
        {/each}
      </div>
      <span class="csep"></span>
      <div class="pal-wrap">
        <button
          class="cbtn sm"
          aria-label="Start arrowhead"
          title="Start arrowhead"
          aria-expanded={arrowMenu === "start"}
          onclick={() => (
            (arrowMenu = arrowMenu === "start" ? null : "start"),
            (paletteOpen = false),
            (moreOpen = false)
          )}
        >
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            {#if conn.arrowStart === "none"}<path d="M14 8H2" />{:else}<path
                d="M14 8H4M7.5 4.5 4 8l3.5 3.5"
              />{/if}
          </svg>
          <svg class="chev" viewBox="0 0 8 8" width="7" height="7" aria-hidden="true">
            <path d="M1.5 3 4 5.5 6.5 3" />
          </svg>
        </button>
        {#if arrowMenu === "start"}
          <div class="palette heads" role="listbox" aria-label="Start arrowheads" use:keepOnScreen>
            {#each ARROWS as [a, label] (a)}
              <button
                class="pcell shape"
                class:on={conn.arrowStart === a}
                role="option"
                aria-selected={conn.arrowStart === a}
                aria-label="Start: {label}"
                title={label}
                onclick={() => (editor.setConnector({ arrowStart: a }), (arrowMenu = null))}
              >
                <svg viewBox="0 0 20 16" width="20" height="16" aria-hidden="true">
                  <path d="M18 8H6" />
                  {#if a === "arrow"}<path d="M8 4 3 8l5 4" />{:else if a === "triangle"}<path
                      d="M9 3.5 3 8l6 4.5Z"
                      fill="currentColor"
                    />{:else if a === "circle"}<circle cx="5.5" cy="8" r="2.8" fill="currentColor" />{/if}
                </svg>
              </button>
            {/each}
          </div>
        {/if}
      </div>
      <button
        class="cbtn sm"
        aria-label="Reverse direction"
        title="Reverse direction"
        onclick={() => reverseConnectors(editor)}
      >
        <svg viewBox="0 0 18 16" width="18" height="16" aria-hidden="true">
          <path d="M7 5H2m0 0 2.5-2.5M2 5l2.5 2.5M11 11h5m0 0-2.5-2.5M16 11l-2.5 2.5" />
        </svg>
      </button>
      <div class="pal-wrap">
        <button
          class="cbtn sm"
          aria-label="End arrowhead"
          title="End arrowhead"
          aria-expanded={arrowMenu === "end"}
          onclick={() => (
            (arrowMenu = arrowMenu === "end" ? null : "end"),
            (paletteOpen = false),
            (moreOpen = false)
          )}
        >
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            {#if conn.arrowEnd === "none"}<path d="M2 8h12" />{:else}<path
                d="M2 8h8M8.5 4.5 12 8l-3.5 3.5"
              />{/if}
          </svg>
          <svg class="chev" viewBox="0 0 8 8" width="7" height="7" aria-hidden="true">
            <path d="M1.5 3 4 5.5 6.5 3" />
          </svg>
        </button>
        {#if arrowMenu === "end"}
          <div class="palette heads" role="listbox" aria-label="End arrowheads" use:keepOnScreen>
            {#each ARROWS as [a, label] (a)}
              <button
                class="pcell shape"
                class:on={conn.arrowEnd === a}
                role="option"
                aria-selected={conn.arrowEnd === a}
                aria-label="End: {label}"
                title={label}
                onclick={() => (editor.setConnector({ arrowEnd: a }), (arrowMenu = null))}
              >
                <svg viewBox="0 0 20 16" width="20" height="16" aria-hidden="true">
                  <path d="M2 8h12" />
                  {#if a === "arrow"}<path d="M12 4l5 4-5 4" />{:else if a === "triangle"}<path
                      d="M11 3.5 17 8l-6 4.5Z"
                      fill="currentColor"
                    />{:else if a === "circle"}<circle cx="14.5" cy="8" r="2.8" fill="currentColor" />{/if}
                </svg>
              </button>
            {/each}
          </div>
        {/if}
      </div>
      <span class="csep"></span>
      <button
        class="cbtn sm"
        class:active={!!conn.jump}
        aria-pressed={!!conn.jump}
        aria-label="Line jumps"
        title="Line jumps over crossing lines"
        onclick={() =>
          editor.updateSelected("Line jumps", (e) => (e.type === "connector" ? { jump: !e.jump } : {}))}
      >
        <svg viewBox="0 0 18 16" width="18" height="16" aria-hidden="true">
          <path d="M2 8h4.5a2.5 2.5 0 0 1 5 0H16M9 2v2M9 12v2" />
        </svg>
      </button>
      <span class="csep"></span>
      <div class="seg group" role="radiogroup" aria-label="Line type">
        {#each [["elbow", "Elbow"], ["curved", "Curved"], ["straight", "Straight"]] as [k, label] (k)}
          <button
            class="cbtn sm"
            class:active={conn.routing === k}
            role="radio"
            aria-checked={conn.routing === k}
            aria-label={label}
            title={label}
            onclick={() => setRouting(k as Routing)}
          >
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
              {#if k === "elbow"}<path d="M3 13V8h10V3" />{:else if k === "straight"}<path
                  d="M3 13 13 3"
                />{:else}<path d="M3 13C3 6 13 10 13 3" />{/if}
            </svg>
          </button>
        {/each}
      </div>
      <span class="csep"></span>
    {/if}
    {#if info.size !== null && !info.shapes && !info.wire && !info.multiWire}
      <div class="seg" role="radiogroup" aria-label="Text size">
        {#each TEXT_SIZES as t (t.label)}
          <button
            class="cbtn sm txt"
            class:active={info.size === t.size}
            role="radio"
            aria-checked={info.size === t.size}
            aria-label="Text size {t.label}"
            title="Text size {t.label}"
            onclick={() => editor.setFont({ size: t.size })}
          >
            {t.label}
          </button>
        {/each}
      </div>
      <span class="csep"></span>
    {/if}
    {#if !(info.wire?.kind === "button" && textMode)}
      <span class="csep"></span>
      <button class="cbtn" aria-label="Duplicate" title="Duplicate  ⌘D" onclick={() => editor.duplicate()}>
        <Copy size={16} />
      </button>
    {/if}
    {#if info.wire?.kind === "button" && textMode}
      <!-- Button Text Options bar has no trailing actions -->
    {:else if info.shapes || info.conn || info.wire}
      <span class="csep"></span>
      <div class="pal-wrap">
        <button
          class="cbtn"
          class:open={moreOpen}
          aria-label="More actions"
          title="More actions"
          aria-expanded={moreOpen}
          onclick={() => (
            (moreOpen = !moreOpen),
            (sub = null),
            (paletteOpen = false),
            (shapeOpen = false),
            (arrowMenu = null),
            (wireIconOpen = false),
            (wireStateOpen = false),
            (sizeMenuOpen = false)
          )}
        >
          <MoreDotsIcon size={18} />
        </button>
        {#if moreOpen}
          <div class="more" role="menu" aria-label="Selection actions" use:keepOnScreen>
            <button role="menuitem" onclick={() => run(() => editor.copy())}>
              <span>Copy</span><kbd>⌘C</kbd>
            </button>
            <div class="subwrap">
              <button
                role="menuitem"
                aria-expanded={sub === "copyas"}
                onclick={() => (sub = sub === "copyas" ? null : "copyas")}
              >
                <span>Copy as…</span><span class="arrow">›</span>
              </button>
              {#if sub === "copyas"}
                <div class="more submenu" role="menu" aria-label="Copy as">
                  <button
                    role="menuitem"
                    onclick={() =>
                      run(() => void copyPng(editor.scene, new Set(editor.scene.selection), false))}
                  >
                    <span>PNG</span>
                  </button>
                  <button
                    role="menuitem"
                    onclick={() =>
                      run(() => void copyPng(editor.scene, new Set(editor.scene.selection), true))}
                  >
                    <span>PNG with background</span>
                  </button>
                  <button
                    role="menuitem"
                    onclick={() => run(() => void copyText(textOf(editor, editor.scene.selected())))}
                  >
                    <span>Text</span>
                  </button>
                  <button
                    role="menuitem"
                    onclick={() => run(() => void copyText(mermaidOf(editor, editor.scene.selected())))}
                  >
                    <span>Mermaid</span>
                  </button>
                </div>
              {/if}
            </div>
            <button role="menuitem" onclick={() => run(() => editor.cut())}>
              <span>Cut</span><kbd>⌘X</kbd>
            </button>
            <button role="menuitem" onclick={() => run(() => editor.deleteSelection())}>
              <span>Delete</span><kbd>⌫</kbd>
            </button>
            {#if info.shapes || info.wire}
              <button role="menuitem" onclick={() => run(() => deleteKeepingConnections(editor))}>
                <span>Delete keeping connections</span><kbd>⌘⌫</kbd>
              </button>
            {/if}
            <div class="msep" role="separator"></div>
            <button role="menuitem" onclick={() => run(() => copyStyle(editor))}>
              <span>Copy style</span><kbd>⌘⌥C</kbd>
            </button>
            <button
              role="menuitem"
              disabled={!hasCopiedStyle()}
              onclick={() => run(() => pasteStyle(editor))}
            >
              <span>Paste style</span><kbd>⌘⌥V</kbd>
            </button>
            <button role="menuitem" onclick={() => run(() => saveAsDefaultStyle(editor))}>
              <span>Save as default style</span>
            </button>
            <div class="msep" role="separator"></div>
            <div class="subwrap">
              <button
                role="menuitem"
                aria-expanded={sub === "arrange"}
                onclick={() => (sub = sub === "arrange" ? null : "arrange")}
              >
                <span>Arrange</span><span class="arrow">›</span>
              </button>
              {#if sub === "arrange"}
                <div class="more submenu" role="menu" aria-label="Arrange">
                  <button role="menuitem" onclick={() => run(() => editor.reorder("front"))}>
                    <span>Bring to front</span>
                  </button>
                  <button role="menuitem" onclick={() => run(() => editor.reorder("forward"))}>
                    <span>Bring forward</span>
                  </button>
                  <button role="menuitem" onclick={() => run(() => editor.reorder("backward"))}>
                    <span>Send backward</span>
                  </button>
                  <button role="menuitem" onclick={() => run(() => editor.reorder("back"))}>
                    <span>Send to back</span>
                  </button>
                </div>
              {/if}
            </div>
            <div class="subwrap">
              <button
                role="menuitem"
                aria-expanded={sub === "align"}
                onclick={() => (sub = sub === "align" ? null : "align")}
              >
                <span>Align</span><span class="arrow">›</span>
              </button>
              {#if sub === "align"}
                <div class="more submenu" role="menu" aria-label="Align">
                  <button
                    role="menuitem"
                    disabled={info.count < 2}
                    onclick={() => run(() => align(editor, "left"))}
                  >
                    <span>Align left</span>
                  </button>
                  <button
                    role="menuitem"
                    disabled={info.count < 2}
                    onclick={() => run(() => align(editor, "center"))}
                  >
                    <span>Center horizontally</span>
                  </button>
                  <button
                    role="menuitem"
                    disabled={info.count < 2}
                    onclick={() => run(() => align(editor, "right"))}
                  >
                    <span>Align right</span>
                  </button>
                  <button
                    role="menuitem"
                    disabled={info.count < 2}
                    onclick={() => run(() => align(editor, "top"))}
                  >
                    <span>Align top</span>
                  </button>
                  <button
                    role="menuitem"
                    disabled={info.count < 2}
                    onclick={() => run(() => align(editor, "middle"))}
                  >
                    <span>Center vertically</span>
                  </button>
                  <button
                    role="menuitem"
                    disabled={info.count < 2}
                    onclick={() => run(() => align(editor, "bottom"))}
                  >
                    <span>Align bottom</span>
                  </button>
                  <button
                    role="menuitem"
                    disabled={info.count < 3}
                    onclick={() => run(() => distribute(editor, "h"))}
                  >
                    <span>Distribute horizontally</span>
                  </button>
                  <button
                    role="menuitem"
                    disabled={info.count < 3}
                    onclick={() => run(() => distribute(editor, "v"))}
                  >
                    <span>Distribute vertically</span>
                  </button>
                </div>
              {/if}
            </div>
            <div class="msep" role="separator"></div>
            <button role="menuitem" onclick={() => run(() => editor.toggleLock())}>
              <span>{info.locked ? "Unlock" : "Lock"}</span><kbd>⌘⇧L</kbd>
            </button>
            {#if info.shapes || info.wire}
              <button role="menuitem" onclick={() => run(() => wrapInSection(editor))}>
                <span>Wrap in section</span>
              </button>
              <button role="menuitem" onclick={() => run(() => snapToGrid(editor))}>
                <span>Snap to grid</span>
              </button>
            {/if}
            <button role="menuitem" onclick={() => run(() => setBoardThumbnail(editor))}>
              <span>Set as board thumbnail</span>
            </button>
          </div>
        {/if}
      </div>
    {:else}
      {#if info.multiWire}
        {@const lead = info.wires[0]!}
        <div class="pal-wrap">
          <button
            class="cbtn has-corner"
            class:open={paletteOpen}
            aria-label="Colour"
            title="Colour"
            onclick={() => {
              const next = !paletteOpen;
              closeWirePopovers();
              paletteOpen = next;
            }}
          >
            <span
              class="swatch solid"
              style:background={wireColour(lead)}
              class:light-swatch={wireColour(lead).toLowerCase() === "#ffffff"}
            ></span>
            <span class="btn-corner" aria-hidden="true"></span>
          </button>
          {#if paletteOpen}
            <ColorMenu
              value={wireColour(lead)}
              onSelect={(hex) => setWireColour(hex)}
              onClose={() => (paletteOpen = false)}
            />
          {/if}
        </div>
        {#if info.multiButtons}
          {@const leadSize = wireSizeOf(lead)}
          <SizeStepper
            value={leadSize}
            options={BUTTON_SIZE_OPTIONS}
            open={sizeMenuOpen}
            ariaLabel="Button size"
            onToggle={() => {
              const next = !sizeMenuOpen;
              closeWirePopovers();
              sizeMenuOpen = next;
            }}
            onSelect={(id) => {
              editor.updateSelected("Button size", (e) =>
                e.type === "wire" && e.kind === "button" ? buttonSizePatch(e, id as WireSize) : {},
              );
              sizeMenuOpen = false;
            }}
          />
          <div class="seg group" role="radiogroup" aria-label="Button style">
            {#each [["solid", "Fill"], ["outline", "Outline"], ["text", "Link"]] as [v, name] (v)}
              <button
                class="cbtn sm txt"
                class:active={info.wires.every((w) => buttonVariant(w) === v)}
                role="radio"
                aria-checked={info.wires.every((w) => buttonVariant(w) === v)}
                aria-label={name}
                title={name}
                onclick={() =>
                  editor.updateSelected("Button style", (e) =>
                    e.type === "wire" && e.kind === "button" ? { variant: v as WireButtonVariant } : {},
                  )}
              >
                {name}
              </button>
            {/each}
          </div>
          <StateDropdown
            value={info.wires.every((w) => isWireDisabled(w)) ? "disabled" : "normal"}
            options={BUTTON_STATE_OPTIONS}
            open={wireStateOpen}
            ariaLabel="State"
            onToggle={() => {
              const next = !wireStateOpen;
              closeWirePopovers();
              wireStateOpen = next;
            }}
            onSelect={(id) => {
              const next = id === "disabled";
              editor.updateSelected("State", (e) =>
                e.type === "wire" ? { disabled: next, state: next ? "disabled" : "normal" } : {},
              );
              wireStateOpen = false;
            }}
          />
        {/if}
        <span class="csep"></span>
      {/if}
      <button
        class="cbtn"
        aria-label="Bring to front"
        title="Bring to front  ]"
        onclick={() => editor.reorder("front")}
      >
        <BringToFront size={17} />
      </button>
      <button
        class="cbtn"
        aria-label="Send to back"
        title="Send to back  ["
        onclick={() => editor.reorder("back")}
      >
        <SendToBack size={17} />
      </button>
      {#if info.grouped}
        <button class="cbtn" aria-label="Ungroup" title="Ungroup  ⌘⇧G" onclick={() => editor.ungroup()}>
          <Ungroup size={17} />
        </button>
      {:else if info.count > 1}
        <button class="cbtn" aria-label="Group" title="Group  ⌘G" onclick={() => editor.group()}>
          <Group size={17} />
        </button>
      {/if}
      <button
        class="cbtn"
        aria-label={info.locked ? "Unlock" : "Lock"}
        title="Lock  ⌘⇧L"
        onclick={() => editor.toggleLock()}
      >
        {#if info.locked}<Lock size={17} />{:else}<LockOpen size={17} />{/if}
      </button>
      <button class="cbtn" aria-label="Delete" title="Delete  ⌫" onclick={() => editor.deleteSelection()}>
        <Trash2 size={17} />
      </button>
      <span class="csep"></span>
      <button
        class="cbtn"
        aria-label="Deselect"
        title="Deselect  Esc"
        onclick={() => editor.scene.setSelection([])}
      >
        <X size={17} />
      </button>
    {/if}
  </div>
{/if}

<style>
  .contextbar {
    --cb-bg: #293744;
    --cb-hover: #3a4a59;
    --cb-active: #2987d7;
    --cb-sep: #3f4d5b;
    --cb-input-bg: #0f171f;
    --cb-muted: #93a3b1;
    position: absolute;
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 4px 6px;
    border-radius: 10px;
    background: var(--cb-bg);
    box-shadow:
      0 8px 24px rgba(10, 18, 26, 0.38),
      0 0 0 1px rgba(255, 255, 255, 0.06);
    z-index: 12;
    color: #ffffff;
  }
  .cbtn {
    position: relative;
    min-width: 32px;
    height: 30px;
    padding: 0 7px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: #ffffff;
    display: inline-grid;
    place-items: center;
    cursor: pointer;
    transition:
      background 0.1s ease,
      color 0.1s ease;
  }
  .cbtn.sm {
    min-width: 28px;
    padding: 0 6px;
  }
  .cbtn.has-corner {
    padding-right: 9px;
  }
  .btn-corner {
    position: absolute;
    right: 3px;
    bottom: 3px;
    width: 0;
    height: 0;
    border-style: solid;
    border-width: 0 0 5px 5px;
    border-color: transparent transparent rgba(255, 255, 255, 0.55) transparent;
    pointer-events: none;
  }
  .cbtn:hover:not(:disabled),
  .cbtn.open {
    background: var(--cb-hover);
  }
  .cbtn:focus-visible {
    outline: 2px solid var(--cb-active);
    outline-offset: -2px;
  }
  .cbtn.active {
    background: var(--cb-active);
    color: #ffffff;
  }
  .csep {
    width: 1px;
    height: 18px;
    background: var(--cb-sep);
    margin: 0 4px;
    flex-shrink: 0;
  }
  .swatch {
    width: 18px;
    height: 18px;
    border-radius: 50%;
    border: 2px solid;
    box-sizing: border-box;
  }
  .swatch.solid {
    border: 0;
  }
  .swatch.light-swatch {
    box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.2);
  }
  .seg {
    display: flex;
    align-items: center;
    gap: 2px;
  }
  .kind {
    width: 14px;
    height: 14px;
    border-radius: 3px;
    border: 1.5px solid currentColor;
    box-sizing: border-box;
  }
  .kind.fill {
    background: currentColor;
  }
  .kind.dashed {
    border-style: dashed;
  }
  .kind.transparent {
    border-style: dotted;
    opacity: 0.75;
  }
  .pal-wrap {
    position: relative;
  }
  .palette.up,
  .more.up {
    top: auto;
    bottom: calc(100% + 10px);
  }
  .palette {
    position: absolute;
    top: calc(100% + 10px);
    left: -5px;
    display: grid;
    grid-template-columns: repeat(5, 28px);
    gap: 6px;
    padding: 10px;
    border-radius: 11px;
    background: var(--cb-bg);
    box-shadow:
      0 12px 32px rgba(10, 18, 26, 0.48),
      0 0 0 1px rgba(255, 255, 255, 0.06);
    color: #ffffff;
    z-index: 30;
  }
  .pcell {
    width: 28px;
    height: 28px;
    border-radius: 50%;
    border: 2px solid;
    padding: 0;
    cursor: pointer;
    box-sizing: border-box;
  }
  .pcell:hover {
    transform: scale(1.06);
  }
  .pcell:focus-visible {
    outline: 2px solid #ffffff;
    outline-offset: 1px;
  }
  .pcell.on {
    outline: 2px solid var(--cb-active);
    outline-offset: 2px;
  }
  .cbtn svg {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.65;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .cbtn.txt {
    font-size: 12px;
    font-weight: 600;
    min-width: 26px;
  }
  .swatch.line {
    height: 4px;
    border-radius: 2px;
    border: 0;
  }
  .cbtn.wide {
    padding: 0 9px;
  }
  .palette.sticky {
    grid-template-columns: repeat(7, 1fr);
  }
  .cbtn.txt.big {
    font-size: 15px;
    font-weight: 600;
  }
  .chev {
    margin-left: 2px;
    opacity: 0.7;
  }
  .seg.group {
    background: rgba(255, 255, 255, 0.08);
    border-radius: 6px;
    padding: 0;
    gap: 0;
  }
  .seg.group .cbtn {
    border-radius: 6px;
  }
  .palette.shapes,
  .palette.heads {
    grid-template-columns: repeat(4, 30px);
  }
  .palette.heads {
    grid-template-columns: repeat(2, 34px);
  }
  .pcell.shape {
    width: 30px;
    height: 30px;
    border-radius: 6px;
    border: 0;
    display: grid;
    place-items: center;
    background: transparent;
    color: #ffffff;
  }
  .pcell.shape:hover {
    background: var(--cb-hover);
    transform: none;
  }
  .pcell.shape svg {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.6;
  }
  .pcell.shape.on {
    background: var(--cb-active);
    color: #ffffff;
    outline: none;
  }
  .custom {
    grid-column: 1 / -1;
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    color: #d6e0e9;
    margin-top: 4px;
    padding-top: 6px;
    border-top: 1px solid var(--cb-sep);
  }
  .custom input[type="color"] {
    width: 26px;
    height: 26px;
    padding: 0;
    border: 0;
    background: transparent;
    cursor: pointer;
  }
  .custom .hex {
    width: 82px;
    height: 26px;
    border-radius: 5px;
    border: 1px solid var(--cb-sep);
    padding: 0 7px;
    font: inherit;
    color: #ffffff;
    background: var(--cb-input-bg);
  }
  .custom .hex:focus {
    outline: 2px solid var(--cb-active);
    outline-offset: -1px;
  }
  .more {
    position: absolute;
    top: calc(100% + 10px);
    right: -6px;
    min-width: 248px;
    padding: 6px;
    border-radius: 11px;
    background: var(--cb-bg);
    box-shadow:
      0 12px 32px rgba(10, 18, 26, 0.5),
      0 0 0 1px rgba(255, 255, 255, 0.06);
    display: flex;
    flex-direction: column;
    gap: 1px;
    z-index: 30;
    color: #ffffff;
  }
  .more button {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    border: 0;
    background: transparent;
    border-radius: 6px;
    padding: 7px 10px;
    font: inherit;
    font-size: 13px;
    font-weight: 500;
    color: #ffffff;
    text-align: left;
    white-space: nowrap;
    cursor: pointer;
    transition: background 0.1s ease;
  }
  .more button:hover:not(:disabled) {
    background: var(--cb-hover);
    color: #ffffff;
  }
  .more button:focus-visible {
    outline: 2px solid var(--cb-active);
    outline-offset: -2px;
  }
  .more button:disabled {
    color: var(--cb-muted);
    opacity: 0.48;
    cursor: default;
  }
  .more kbd {
    font: inherit;
    font-size: 11px;
    font-weight: 600;
    color: #c5d1dc;
    background: rgba(255, 255, 255, 0.11);
    border-radius: 4px;
    padding: 2px 5px;
    letter-spacing: 0.02em;
  }
  .more button:disabled kbd {
    opacity: 0.55;
  }
  .msep {
    height: 1px;
    background: var(--cb-sep);
    margin: 5px -6px;
  }
  .subwrap {
    position: relative;
  }
  .subwrap > button {
    width: 100%;
  }
  .more.submenu {
    top: -6px;
    right: calc(100% + 4px);
    min-width: 204px;
  }
  .arrow {
    color: var(--cb-muted);
    font-size: 15px;
    line-height: 1;
  }
  .val-readout {
    display: inline-flex;
    align-items: center;
    padding: 0 5px;
    font-size: 11px;
    font-weight: 600;
    color: #d6e0e9;
    user-select: none;
  }
  .cbtn:disabled {
    color: var(--cb-muted);
    opacity: 0.4;
    pointer-events: none;
  }
</style>
