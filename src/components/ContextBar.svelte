<script lang="ts">
  import { cssZoomRatio, toCssPx, uiZoomTick } from "../lib/uiZoom";
  let barEl: HTMLDivElement | undefined = $state();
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
    TextAlign,
    WireButtonVariant,
    WireElement,
    WireFillStyle,
    WireIconSide,
    WireShape,
    WireSize,
    WireState,
    WireTabState,
    WireTableStyle,
    ShapeKind,
  } from "../lib/canvas/types";
  import { SHAPE_KINDS } from "../lib/canvas/types";
  import { ICON_PATHS } from "../lib/canvas/icon-data";
  import {
    DEVICE_LABELS,
    activeTabOf,
    addTabPatch,
    buttonIconPatch,
    buttonSizePatch,
    buttonVariant,
    isWireDisabled,
    removeTabPatch,
    tabItemsOf,
    tableColsPatch,
    tableRowsOf,
    tableRowsPatch,
    wireFillStyleOf,
    wireHasLabel,
    wireShapeOf,
    wireSizeOf,
    wireSizePatch,
    wireStateOf,
    wireTableStyleOf,
  } from "../lib/canvas/wireframe";

  let { editor, version }: { editor: Editor; version: number } = $props();

  let paletteOpen = $state(false);
  let shapeOpen = $state(false);
  let moreOpen = $state(false);
  let arrowMenu = $state<"start" | "end" | null>(null);
  let wireIconOpen = $state(false);
  let wireStateOpen = $state(false);
  let wireShapeOpen = $state(false);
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
  const CHECKBOX_STATE_OPTIONS = [
    { id: "normal", label: "Normal" },
    { id: "selected", label: "Selected" },
    { id: "indeterminate", label: "Indeterminate" },
    { id: "focused", label: "Focused" },
    { id: "error", label: "Error" },
    { id: "disabled", label: "Disabled" },
    { id: "disabled-selected", label: "Disabled (S)" },
  ] as const;
  const RADIO_STATE_OPTIONS = [
    { id: "normal", label: "Normal" },
    { id: "selected", label: "Selected" },
    { id: "focused", label: "Focused" },
    { id: "error", label: "Error" },
    { id: "disabled", label: "Disabled" },
    { id: "disabled-selected", label: "Disabled (S)" },
  ] as const;
  const SWITCH_STATE_OPTIONS = [
    { id: "on", label: "On" },
    { id: "off", label: "Off" },
    { id: "disabled", label: "Disabled" },
    { id: "disabled-on", label: "Disabled (On)" },
  ] as const;
  const TAB_STATE_OPTIONS = [
    { id: "normal", label: "Normal" },
    { id: "selected", label: "Selected" },
    { id: "disabled", label: "Disabled" },
  ] as const;
  const TABLE_STYLES: readonly { id: WireTableStyle; label: string }[] = [
    { id: "plain-header", label: "Table with plain header" },
    { id: "contrasting-header", label: "Table with contrasting header" },
    { id: "alternating-rows", label: "Table with alternating rows" },
    { id: "without-header", label: "Table without header" },
    { id: "filled-without-header", label: "Filled table without header" },
  ];
  const WIRE_SHAPES: readonly { id: WireShape; label: string }[] = [
    { id: "rect", label: "Rectangle" },
    { id: "pill", label: "Rounded" },
    { id: "circle", label: "Circle" },
  ];
  const BUTTON_SIZE_OPTIONS = [
    { id: "xs", label: "XS" },
    { id: "s", label: "S" },
    { id: "m", label: "M" },
    { id: "l", label: "L" },
    { id: "xl", label: "XL" },
    { id: "xxl", label: "XXL" },
  ] as const;
  const TEXT_SIZE_OPTIONS = TEXT_SIZES_ALL.map((t) => ({ id: t.id, label: t.label }));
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
    wireShapeOpen = false;
    sizeMenuOpen = false;
    textSizeOpen = false;
  }
  function setWireState(st: WireState) {
    editor.updateSelected("Component state", () => {
      const disabled = st === "disabled" || st === "disabled-selected" || st === "disabled-on";
      const checked = st === "selected" || st === "disabled-selected" || st === "on" || st === "disabled-on";
      return { state: st, disabled, checked };
    });
    wireStateOpen = false;
  }
  function toggleAddLabel(w: WireElement) {
    const next = !w.showLabel;
    editor.updateSelected(next ? "Add label" : "Remove label", () => ({
      showLabel: next,
      label: next ? w.label || "Label" : w.label,
    }));
  }
  function setWireSize(size: WireSize) {
    editor.updateSelected("Size", (e) => (e.type === "wire" ? wireSizePatch(e, size) : {}));
    sizeMenuOpen = false;
  }
  function updateActiveTab(
    w: WireElement,
    patch: Partial<{ icon?: string; iconSide?: WireIconSide; state?: WireTabState }>,
  ) {
    const idx =
      editor.editPart && typeof editor.editPart === "object" && "tab" in editor.editPart
        ? editor.editPart.tab
        : activeTabOf(w);
    const items = tabItemsOf(w).map((item, i) => {
      if (patch.state === "selected") {
        if (i === idx) return { ...item, ...patch, state: "selected" as const };
        return item.state === "selected" ? { ...item, state: "normal" as const } : item;
      }
      return i === idx ? { ...item, ...patch } : item;
    });
    const nextActive = Math.max(
      0,
      items.findIndex((t) => t.state === "selected"),
    );
    editor.updateSelected("Tab style", () => ({ tabItems: items, activeTab: nextActive }));
  }
  function updateTableCell(
    w: WireElement,
    row: number,
    col: number,
    patch: Partial<{
      bold?: boolean;
      align?: TextAlign;
      color?: string;
      fillStyle?: "fill" | "outline";
      icon?: string;
    }>,
  ) {
    const rows = tableRowsOf(w).map((r) => r.map((c) => ({ ...c })));
    if (rows[row]?.[col]) {
      rows[row]![col] = { ...rows[row]![col]!, ...patch };
      editor.updateSelected("Table cell", () => ({ tableRows: rows }));
    }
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
    const n = parseInt(hex.slice(1), 16);
    const mix = (c: number) => Math.round(c + (255 - c) * 0.78);
    const light =
      "#" +
      [mix(n >> 16), mix((n >> 8) & 255), mix(n & 255)].map((c) => c.toString(16).padStart(2, "0")).join("");
    editor.updateSelected("Colour", (e) => {
      // Diagram shapes keep their style (a transparent shape stays transparent).
      if (e.type === "shape") {
        const kind = styleKindOf(e.style);
        const next = styleFor({ name: "Custom", fill: light, stroke: hex }, kind);
        return { style: { ...next, strokeWidth: e.style.strokeWidth, opacity: e.style.opacity } };
      }
      return { style: { ...e.style, stroke: hex, fill: hex } };
    });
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
    // With CSS zoom (browser build) the bar is taller or shorter in viewport pixels: use its measured
    // height so it keeps the same gap and stays on screen. At 100% the original offsets are kept.
    const zrV = (void $uiZoomTick, cssZoomRatio());
    const scaled = zrV !== 1 && !!barEl;
    const barH = scaled ? barEl!.offsetHeight * zrV : 42;
    const gap = 28;
    const top = mindOnly
      ? map.y + map.h + gap <= editor.viewport.h - (scaled ? barH + 22 : 64)
        ? map.y + map.h + gap
        : Math.max(56, map.y - (scaled ? barH + 22 : 64))
      : b.y - (scaled ? barH + gap : 70) >= 56
        ? b.y - (scaled ? barH + gap : 70)
        : Math.min(b.y + b.h + gap, editor.viewport.h - (scaled ? barH + 22 : 64));
    // The 460px-wide assumption holds at 100%; with CSS zoom (browser build) the bar is wider or
    // narrower in viewport pixels, so centre it on its measured width instead.
    const zr = (void $uiZoomTick, cssZoomRatio());
    const barW = zr !== 1 && barEl ? barEl.offsetWidth * zr : 460;
    const left =
      zr !== 1 && barEl
        ? Math.max(80, Math.min(editor.viewport.w - barW - 60, b.x + b.w / 2 - barW / 2))
        : Math.max(80, Math.min(editor.viewport.w - 560, b.x + b.w / 2 - 230));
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
    const editingWire = editor.editingId && wire && editor.editingId === wire.id;
    if (editor.editingId && !editingWire) return null;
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
      editingWire: !!editingWire,
      editPart: editor.editPart,
      tableTarget: editor.tableTarget,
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
        wireShapeOpen ||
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
        wireShapeOpen ||
        sizeMenuOpen
      ) {
        moreOpen = false;
        paletteOpen = false;
        shapeOpen = false;
        arrowMenu = null;
        wireIconOpen = false;
        wireStateOpen = false;
        wireShapeOpen = false;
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
      (info.wire.kind === "button" ||
        info.wire.kind === "link" ||
        info.wire.kind === "input" ||
        info.wire.kind === "textarea" ||
        info.wire.kind === "avatar" ||
        info.wire.kind === "image" ||
        info.wire.kind === "annotation")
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
  <!-- svelte-ignore a11y_interactive_supports_focus -->
  <div
    bind:this={barEl}
    class="contextbar glass"
    style:top="{toCssPx(info.top, $uiZoomTick)}px"
    style:left="{toCssPx(info.left, $uiZoomTick)}px"
    role="toolbar"
    aria-label="Selection"
    onmousedown={(e) => {
      if ((e.target as HTMLElement).tagName !== "INPUT") e.preventDefault();
    }}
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
    {:else if info.wire && (info.wire.kind === "button" || info.wire.kind === "link")}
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
          onSelect={(id) => setWireSize(id as WireSize)}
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
              onSideChange={(side) =>
                editor.updateSelected("Icon side", () => ({ iconSide: side === "right" ? "right" : "left" }))}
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
      {@const ws = wireSizeOf(wire)}
      {@const isEditingTab =
        (wire.kind === "tabs" || wire.kind === "tabs-mobile" || wire.kind === "tabs-vertical") &&
        info.editingWire &&
        info.editPart &&
        typeof info.editPart === "object" &&
        "tab" in info.editPart}
      {@const tableCell =
        wire.kind === "table" && info.tableTarget?.id === wire.id && info.tableTarget.kind === "cell"
          ? info.tableTarget
          : null}
      {@const tableRowOrCol =
        wire.kind === "table" &&
        info.tableTarget?.id === wire.id &&
        (info.tableTarget.kind === "row" || info.tableTarget.kind === "col")
          ? info.tableTarget
          : null}

      {#if wire.kind === "input" || wire.kind === "textarea"}
        {@const st = wireStateOf(wire)}
        {#if info.editingWire || textMode}
          <button
            class="cbtn"
            aria-label="Finish editing"
            title="Finish editing"
            onclick={() => {
              textMode = false;
              editor.stopEditing();
              closeWirePopovers();
            }}
          >
            <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
              <path d="M10.5 3.5L6 8l4.5 4.5" />
            </svg>
          </button>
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
              const found = TEXT_SIZES_ALL.find((t) => t.id === id);
              if (found) editor.setFont({ size: found.size });
              textSizeOpen = false;
            }}
          />
          {#if wire.kind === "textarea"}
            <button
              class="cbtn txt"
              class:active={wire.font.bold}
              aria-pressed={wire.font.bold}
              aria-label="Bold"
              title="Bold"
              onclick={() => editor.setFont({ bold: !wire.font.bold })}
            >
              B
            </button>
          {/if}
        {:else}
          <button
            class="cbtn txt big"
            aria-label="Add text"
            title="Add text (Enter)"
            onclick={() => editor.startEditing(wire.id, "text")}
          >
            T
          </button>
          <SizeStepper
            value={ws}
            options={BUTTON_SIZE_OPTIONS}
            open={sizeMenuOpen}
            ariaLabel="Component size"
            onToggle={() => {
              const next = !sizeMenuOpen;
              closeWirePopovers();
              sizeMenuOpen = next;
            }}
            onSelect={(id) => setWireSize(id as WireSize)}
          />
          <span class="csep"></span>
          <button
            class="cbtn"
            class:active={!!wire.showLabel}
            aria-pressed={!!wire.showLabel}
            aria-label="Add label"
            title={wire.showLabel ? "Remove label" : "Add label"}
            onclick={() => toggleAddLabel(wire)}
          >
            <svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true">
              <path d="M4 5.5h6" stroke-width="2" />
              <rect x="3.5" y="9" width="13" height="6.5" rx="2" />
            </svg>
          </button>
          <div class="pal-wrap">
            <button
              class="cbtn has-corner"
              class:open={wireIconOpen}
              aria-label={wire.icon ? "Change icon" : "Add icon"}
              title={wire.icon ? "Change icon (⇧X)" : "Add icon (⇧X)"}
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
                onSelect={(name) => editor.updateSelected("Icon", () => ({ icon: name }))}
                onRemove={() => editor.updateSelected("Icon", () => ({ icon: undefined }))}
                onClose={() => (wireIconOpen = false)}
              />
            {/if}
          </div>
          <span class="csep"></span>
          <StateDropdown
            value={st}
            options={WIRE_STATE_OPTIONS}
            open={wireStateOpen}
            ariaLabel="State"
            footerToggle={{
              label: "Placeholder",
              checked: wire.placeholder !== false,
              onToggle: () =>
                editor.updateSelected("Placeholder", () => ({ placeholder: wire.placeholder === false })),
            }}
            onToggle={() => {
              const next = !wireStateOpen;
              closeWirePopovers();
              wireStateOpen = next;
            }}
            onSelect={(id) => setWireState(id as WireState)}
          />
        {/if}
      {:else if wire.kind === "dropdown"}
        {@const st = wireStateOf(wire)}
        {#if info.editingWire}
          <button
            class="cbtn"
            aria-label="Finish editing"
            title="Finish editing"
            onclick={() => {
              editor.stopEditing();
              closeWirePopovers();
            }}
          >
            <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
              <path d="M10.5 3.5L6 8l4.5 4.5" />
            </svg>
          </button>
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
              const found = TEXT_SIZES_ALL.find((t) => t.id === id);
              if (found) editor.setFont({ size: found.size });
              textSizeOpen = false;
            }}
          />
          <button
            class="cbtn txt"
            class:active={wire.font.bold}
            aria-pressed={wire.font.bold}
            aria-label="Bold"
            title="Bold"
            onclick={() => editor.setFont({ bold: !wire.font.bold })}
          >
            B
          </button>
        {:else}
          <button
            class="cbtn txt big"
            aria-label="Edit options"
            title="Edit options (Enter)"
            onclick={() => editor.startEditing(wire.id, { dropdown: true })}
          >
            T
          </button>
          <SizeStepper
            value={ws}
            options={BUTTON_SIZE_OPTIONS}
            open={sizeMenuOpen}
            ariaLabel="Component size"
            onToggle={() => {
              const next = !sizeMenuOpen;
              closeWirePopovers();
              sizeMenuOpen = next;
            }}
            onSelect={(id) => setWireSize(id as WireSize)}
          />
          <span class="csep"></span>
          <button
            class="cbtn"
            class:active={!!wire.showLabel}
            aria-pressed={!!wire.showLabel}
            aria-label="Add label"
            title={wire.showLabel ? "Remove label" : "Add label"}
            onclick={() => toggleAddLabel(wire)}
          >
            <svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true">
              <path d="M4 5.5h6" stroke-width="2" />
              <rect x="3.5" y="9" width="13" height="6.5" rx="2" />
            </svg>
          </button>
          <span class="csep"></span>
          <StateDropdown
            value={st}
            options={WIRE_STATE_OPTIONS}
            open={wireStateOpen}
            ariaLabel="State"
            onToggle={() => {
              const next = !wireStateOpen;
              closeWirePopovers();
              wireStateOpen = next;
            }}
            onSelect={(id) => setWireState(id as WireState)}
          />
        {/if}
      {:else if wire.kind === "checkbox" || wire.kind === "radio"}
        {@const st = wireStateOf(wire)}
        {#if info.editingWire || textMode}
          <button
            class="cbtn"
            aria-label="Finish editing"
            title="Finish editing"
            onclick={() => {
              textMode = false;
              editor.stopEditing();
              closeWirePopovers();
            }}
          >
            <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
              <path d="M10.5 3.5L6 8l4.5 4.5" />
            </svg>
          </button>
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
              const found = TEXT_SIZES_ALL.find((t) => t.id === id);
              if (found) editor.setFont({ size: found.size });
              textSizeOpen = false;
            }}
          />
          <button
            class="cbtn txt"
            class:active={wire.font.bold}
            aria-pressed={wire.font.bold}
            aria-label="Bold"
            title="Bold"
            onclick={() => editor.setFont({ bold: !wire.font.bold })}
          >
            B
          </button>
          <span class="csep"></span>
          <StateDropdown
            value={st}
            options={wire.kind === "checkbox" ? CHECKBOX_STATE_OPTIONS : RADIO_STATE_OPTIONS}
            open={wireStateOpen}
            ariaLabel="State"
            onToggle={() => {
              const next = !wireStateOpen;
              closeWirePopovers();
              wireStateOpen = next;
            }}
            onSelect={(id) => setWireState(id as WireState)}
          />
        {:else}
          <button
            class="cbtn txt big"
            aria-label="Edit text"
            title="Edit text (Enter)"
            onclick={() => {
              closeWirePopovers();
              textMode = true;
              editor.startEditing(wire.id, "text");
            }}
          >
            T
          </button>
          <SizeStepper
            value={ws}
            options={BUTTON_SIZE_OPTIONS}
            open={sizeMenuOpen}
            ariaLabel="Component size"
            onToggle={() => {
              const next = !sizeMenuOpen;
              closeWirePopovers();
              sizeMenuOpen = next;
            }}
            onSelect={(id) => setWireSize(id as WireSize)}
          />
          <span class="csep"></span>
          <div class="pal-wrap">
            <button
              class="cbtn has-corner"
              class:open={paletteOpen}
              aria-label="Color"
              title="Color"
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
          <button
            class="cbtn"
            class:active={!!wire.showLabel}
            aria-pressed={!!wire.showLabel}
            aria-label="Add label"
            title={wire.showLabel ? "Remove label" : "Add label"}
            onclick={() => toggleAddLabel(wire)}
          >
            <svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true">
              <path d="M4 5.5h6" stroke-width="2" />
              <rect x="3.5" y="9" width="13" height="6.5" rx="2" />
            </svg>
          </button>
        {/if}
      {:else if wire.kind === "switch"}
        {@const st = wireStateOf(wire)}
        <SizeStepper
          value={ws}
          options={BUTTON_SIZE_OPTIONS}
          open={sizeMenuOpen}
          ariaLabel="Component size"
          onToggle={() => {
            const next = !sizeMenuOpen;
            closeWirePopovers();
            sizeMenuOpen = next;
          }}
          onSelect={(id) => setWireSize(id as WireSize)}
        />
        <span class="csep"></span>
        <div class="pal-wrap">
          <button
            class="cbtn has-corner"
            class:open={paletteOpen}
            aria-label="Color"
            title="Color"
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
        <StateDropdown
          value={st}
          options={SWITCH_STATE_OPTIONS}
          open={wireStateOpen}
          ariaLabel="State"
          onToggle={() => {
            const next = !wireStateOpen;
            closeWirePopovers();
            wireStateOpen = next;
          }}
          onSelect={(id) => setWireState(id as WireState)}
        />
      {:else if wire.kind === "slider" || wire.kind === "progress"}
        {#if wire.showLabel}
          <button
            class="cbtn txt big"
            aria-label="Edit label"
            title="Edit label (Enter)"
            onclick={() => editor.startEditing(wire.id, "label")}
          >
            T
          </button>
        {/if}
        <SizeStepper
          value={ws}
          options={BUTTON_SIZE_OPTIONS}
          open={sizeMenuOpen}
          ariaLabel="Component size"
          onToggle={() => {
            const next = !sizeMenuOpen;
            closeWirePopovers();
            sizeMenuOpen = next;
          }}
          onSelect={(id) => setWireSize(id as WireSize)}
        />
        <span class="csep"></span>
        <div class="pal-wrap">
          <button
            class="cbtn has-corner"
            class:open={paletteOpen}
            aria-label="Color"
            title="Color"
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
        <button
          class="cbtn"
          class:active={!!wire.showLabel}
          aria-pressed={!!wire.showLabel}
          aria-label="Add label"
          title={wire.showLabel ? "Remove label" : "Add label"}
          onclick={() => toggleAddLabel(wire)}
        >
          <svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true">
            <path d="M4 5.5h6" stroke-width="2" />
            <rect x="3.5" y="9" width="13" height="6.5" rx="2" />
          </svg>
        </button>
      {:else if wire.kind === "tabs" || wire.kind === "tabs-mobile" || wire.kind === "tabs-vertical"}
        {#if isEditingTab}
          {@const tabIdx = (info.editPart as { tab: number }).tab}
          {@const items = tabItemsOf(wire)}
          {@const curTab = items[tabIdx] ?? items[0]!}
          <button
            class="cbtn"
            aria-label="Finish editing"
            title="Finish editing"
            onclick={() => {
              editor.stopEditing();
              closeWirePopovers();
            }}
          >
            <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
              <path d="M10.5 3.5L6 8l4.5 4.5" />
            </svg>
          </button>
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
              const found = TEXT_SIZES_ALL.find((t) => t.id === id);
              if (found) editor.setFont({ size: found.size });
              textSizeOpen = false;
            }}
          />
          <button
            class="cbtn txt"
            class:active={wire.font.bold}
            aria-pressed={wire.font.bold}
            aria-label="Bold"
            title="Bold"
            onclick={() => editor.setFont({ bold: !wire.font.bold })}
          >
            B
          </button>
          <span class="csep"></span>
          <div class="pal-wrap">
            <button
              class="cbtn has-corner"
              class:open={wireIconOpen}
              aria-label={curTab.icon ? "Change icon" : "Add icon"}
              title={curTab.icon ? "Change icon" : "Add icon"}
              aria-expanded={wireIconOpen}
              onclick={() => {
                const next = !wireIconOpen;
                closeWirePopovers();
                wireIconOpen = next;
              }}
            >
              {#if curTab.icon}
                <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
                  {#each ICON_PATHS[curTab.icon] ?? [] as d (d)}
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
                value={curTab.icon}
                side={curTab.iconSide ?? (wire.kind === "tabs-mobile" ? "top" : "left")}
                allowTopSide={wire.kind === "tabs-mobile"}
                onSelect={(name) => updateActiveTab(wire, { icon: name })}
                onSideChange={(side) => updateActiveTab(wire, { iconSide: side })}
                onRemove={() => updateActiveTab(wire, { icon: undefined })}
                onClose={() => (wireIconOpen = false)}
              />
            {/if}
          </div>
          <StateDropdown
            value={curTab.state ?? "normal"}
            options={TAB_STATE_OPTIONS}
            open={wireStateOpen}
            ariaLabel="Tab state"
            onToggle={() => {
              const next = !wireStateOpen;
              closeWirePopovers();
              wireStateOpen = next;
            }}
            onSelect={(id) => {
              updateActiveTab(wire, { state: id as WireTabState });
              wireStateOpen = false;
            }}
          />
          <button
            class="cbtn sm txt"
            disabled={items.length >= 8}
            aria-label="Add tab"
            title="Add tab (Enter)"
            onclick={() => {
              const id = wire.id;
              editor.stopEditing();
              const fresh = editor.scene.get(id);
              if (fresh?.type === "wire") {
                editor.scene.transact("Add tab", (tx) => tx.update(id, addTabPatch(fresh, tabIdx)), [id]);
                editor.startEditing(id, { tab: tabIdx + 1 });
              }
            }}
          >
            +
          </button>
          {#if items.length > 1}
            <button
              class="cbtn sm"
              aria-label="Remove tab"
              title="Remove tab"
              onclick={() => {
                const id = wire.id;
                editor.stopEditing();
                const fresh = editor.scene.get(id);
                if (fresh?.type === "wire") {
                  editor.scene.transact("Remove tab", (tx) => tx.update(id, removeTabPatch(fresh, tabIdx)), [
                    id,
                  ]);
                }
              }}
            >
              <Trash2 size={14} />
            </button>
          {/if}
        {:else}
          <button
            class="cbtn txt big"
            aria-label="Edit tab"
            title="Edit tab (Enter)"
            onclick={() => editor.startEditing(wire.id, { tab: activeTabOf(wire) })}
          >
            T
          </button>
          <SizeStepper
            value={ws}
            options={BUTTON_SIZE_OPTIONS}
            open={sizeMenuOpen}
            ariaLabel="Component size"
            onToggle={() => {
              const next = !sizeMenuOpen;
              closeWirePopovers();
              sizeMenuOpen = next;
            }}
            onSelect={(id) => setWireSize(id as WireSize)}
          />
          <span class="csep"></span>
          <div class="seg" role="radiogroup" aria-label="Tabs orientation">
            <button
              class="cbtn sm"
              class:active={wire.kind !== "tabs-vertical"}
              role="radio"
              aria-checked={wire.kind !== "tabs-vertical"}
              aria-label="Horizontal tabs"
              title="Horizontal tabs"
              onclick={() => {
                if (wire.kind === "tabs-vertical") {
                  const count = tabItemsOf(wire).length;
                  editor.updateSelected("Horizontal tabs", () => ({
                    kind: "tabs",
                    w: Math.max(84, count * 84),
                    h: 48,
                  }));
                }
              }}
            >
              <svg viewBox="0 0 18 18" width="16" height="16" aria-hidden="true">
                <rect x="2" y="6" width="4" height="6" rx="1" />
                <rect x="7" y="6" width="4" height="6" rx="1" />
                <rect x="12" y="6" width="4" height="6" rx="1" />
              </svg>
            </button>
            <button
              class="cbtn sm"
              class:active={wire.kind === "tabs-vertical"}
              role="radio"
              aria-checked={wire.kind === "tabs-vertical"}
              aria-label="Vertical tabs"
              title="Vertical tabs"
              onclick={() => {
                if (wire.kind !== "tabs-vertical") {
                  const count = tabItemsOf(wire).length;
                  editor.updateSelected("Vertical tabs", () => ({
                    kind: "tabs-vertical",
                    w: 140,
                    h: Math.max(40, count * 40),
                  }));
                }
              }}
            >
              <svg viewBox="0 0 18 18" width="16" height="16" aria-hidden="true">
                <rect x="3" y="4" width="4" height="4" rx="1" />
                <path d="M9.5 6h5.5" />
                <rect x="3" y="10" width="4" height="4" rx="1" />
                <path d="M9.5 12h5.5" />
              </svg>
            </button>
          </div>
          <span class="csep"></span>
          <div class="pal-wrap">
            <button
              class="cbtn has-corner"
              class:open={paletteOpen}
              aria-label="Color"
              title="Color"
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
        {/if}
      {:else if wire.kind === "table"}
        {#if tableCell}
          {@const rows = tableRowsOf(wire)}
          {@const curCell = rows[tableCell.row]?.[tableCell.col] ?? { text: "" }}
          <button
            class="cbtn"
            aria-label="Back to table"
            title="Select whole table"
            onclick={() => {
              editor.stopEditing();
              editor.clearTableTarget();
            }}
          >
            <svg viewBox="0 0 18 18" width="16" height="16" aria-hidden="true">
              <rect x="2.5" y="3.5" width="13" height="11" rx="1.5" />
              <path d="M2.5 8.5h13M9 3.5v11" />
            </svg>
          </button>
          <span class="csep"></span>
          <button
            class="cbtn txt"
            class:active={!!curCell.bold}
            aria-pressed={!!curCell.bold}
            aria-label="Bold"
            title="Bold"
            onclick={() => updateTableCell(wire, tableCell.row, tableCell.col, { bold: !curCell.bold })}
          >
            B
          </button>
          <div class="seg" role="radiogroup" aria-label="Cell alignment">
            {#each [["left", "Align to left"], ["center", "Center horizontally"], ["right", "Align to right"]] as [al, lbl] (al)}
              <button
                class="cbtn sm"
                class:active={(curCell.align ?? "left") === al}
                role="radio"
                aria-checked={(curCell.align ?? "left") === al}
                aria-label={lbl}
                title={lbl}
                onclick={() =>
                  updateTableCell(wire, tableCell.row, tableCell.col, { align: al as TextAlign })}
              >
                <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                  {#if al === "left"}
                    <path d="M2.5 4h11M2.5 8h7.5M2.5 12h9.5" />
                  {:else if al === "center"}
                    <path d="M2.5 4h11M4.2 8h7.6M3.2 12h9.6" />
                  {:else}
                    <path d="M2.5 4h11M6 8h7.5M4 12h9.5" />
                  {/if}
                </svg>
              </button>
            {/each}
          </div>
          <div class="pal-wrap">
            <button
              class="cbtn has-corner"
              class:open={paletteOpen}
              aria-label="Cell color"
              title="Cell color"
              onclick={() => {
                const next = !paletteOpen;
                closeWirePopovers();
                paletteOpen = next;
              }}
            >
              <span
                class="swatch solid"
                style:background={curCell.color ?? "#ffffff"}
                class:light-swatch={(curCell.color ?? "#ffffff").toLowerCase() === "#ffffff"}
              ></span>
              <span class="btn-corner" aria-hidden="true"></span>
            </button>
            {#if paletteOpen}
              <ColorMenu
                value={curCell.color ?? "#ffffff"}
                onSelect={(hex) => {
                  updateTableCell(wire, tableCell.row, tableCell.col, { color: hex });
                  paletteOpen = false;
                }}
                onClose={() => (paletteOpen = false)}
              />
            {/if}
          </div>
          <div class="seg" role="radiogroup" aria-label="Cell fill style">
            <button
              class="cbtn sm"
              class:active={curCell.fillStyle === "fill"}
              role="radio"
              aria-checked={curCell.fillStyle === "fill"}
              aria-label="Fill"
              title="Fill"
              onclick={() => updateTableCell(wire, tableCell.row, tableCell.col, { fillStyle: "fill" })}
            >
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                <rect x="3" y="3" width="10" height="10" rx="2" fill="currentColor" stroke="none" />
              </svg>
            </button>
            <button
              class="cbtn sm"
              class:active={curCell.fillStyle !== "fill"}
              role="radio"
              aria-checked={curCell.fillStyle !== "fill"}
              aria-label="Outline"
              title="Outline"
              onclick={() => updateTableCell(wire, tableCell.row, tableCell.col, { fillStyle: "outline" })}
            >
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                <rect
                  x="3"
                  y="3"
                  width="10"
                  height="10"
                  rx="2"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.8"
                />
              </svg>
            </button>
          </div>
          <div class="pal-wrap">
            <button
              class="cbtn has-corner"
              class:open={wireIconOpen}
              aria-label={curCell.icon ? "Change cell icon" : "Add icon"}
              title="Add icon"
              aria-expanded={wireIconOpen}
              onclick={() => {
                const next = !wireIconOpen;
                closeWirePopovers();
                wireIconOpen = next;
              }}
            >
              {#if curCell.icon}
                <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
                  {#each ICON_PATHS[curCell.icon] ?? [] as d (d)}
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
                value={curCell.icon}
                showSideToggle={false}
                onSelect={(name) => updateTableCell(wire, tableCell.row, tableCell.col, { icon: name })}
                onRemove={() => updateTableCell(wire, tableCell.row, tableCell.col, { icon: undefined })}
                onClose={() => (wireIconOpen = false)}
              />
            {/if}
          </div>
        {:else if tableRowOrCol}
          <button
            class="cbtn"
            aria-label="Back to table"
            title="Select whole table"
            onclick={() => {
              editor.clearTableTarget();
            }}
          >
            <svg viewBox="0 0 18 18" width="16" height="16" aria-hidden="true">
              <rect x="2.5" y="3.5" width="13" height="11" rx="1.5" />
              <path d="M2.5 8.5h13M9 3.5v11" />
            </svg>
          </button>
          <span class="csep"></span>
          {#if tableRowOrCol.kind === "row"}
            <button
              class="cbtn sm txt wide"
              aria-label="Insert row above"
              title="Insert row above"
              onclick={() =>
                editor.updateSelected("Insert row above", () => tableRowsPatch(wire, 1, tableRowOrCol.row))}
            >
              + Above
            </button>
            <button
              class="cbtn sm txt wide"
              aria-label="Insert row below"
              title="Insert row below"
              onclick={() =>
                editor.updateSelected("Insert row below", () =>
                  tableRowsPatch(wire, 1, tableRowOrCol.row + 1),
                )}
            >
              + Below
            </button>
            <button
              class="cbtn sm"
              disabled={tableRowsOf(wire).length <= 1}
              aria-label="Remove row"
              title="Remove row"
              onclick={() => {
                editor.updateSelected("Remove row", () => tableRowsPatch(wire, -1, tableRowOrCol.row));
                editor.clearTableTarget();
              }}
            >
              <Trash2 size={14} />
            </button>
          {:else}
            <button
              class="cbtn sm txt wide"
              aria-label="Insert column left"
              title="Insert column left"
              onclick={() =>
                editor.updateSelected("Insert column left", () => tableColsPatch(wire, 1, tableRowOrCol.col))}
            >
              + Left
            </button>
            <button
              class="cbtn sm txt wide"
              aria-label="Insert column right"
              title="Insert column right"
              onclick={() =>
                editor.updateSelected("Insert column right", () =>
                  tableColsPatch(wire, 1, tableRowOrCol.col + 1),
                )}
            >
              + Right
            </button>
            <button
              class="cbtn sm"
              disabled={(tableRowsOf(wire)[0]?.length ?? 1) <= 1}
              aria-label="Remove column"
              title="Remove column"
              onclick={() => {
                editor.updateSelected("Remove column", () => tableColsPatch(wire, -1, tableRowOrCol.col));
                editor.clearTableTarget();
              }}
            >
              <Trash2 size={14} />
            </button>
          {/if}
        {:else}
          {@const ts = wireTableStyleOf(wire)}
          <SizeStepper
            value={ws}
            options={BUTTON_SIZE_OPTIONS}
            open={sizeMenuOpen}
            ariaLabel="Text size"
            onToggle={() => {
              const next = !sizeMenuOpen;
              closeWirePopovers();
              sizeMenuOpen = next;
            }}
            onSelect={(id) => setWireSize(id as WireSize)}
          />
          <span class="csep"></span>
          <div class="pal-wrap">
            <button
              class="cbtn has-corner"
              class:open={paletteOpen}
              aria-label="Header color"
              title="Header color"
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
          <div class="seg" role="radiogroup" aria-label="Table style">
            {#each TABLE_STYLES as opt (opt.id)}
              <button
                class="cbtn sm"
                class:active={ts === opt.id}
                role="radio"
                aria-checked={ts === opt.id}
                aria-label={opt.label}
                title={opt.label}
                onclick={() => editor.updateSelected("Table style", () => ({ tableStyle: opt.id }))}
              >
                <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
                  {#if opt.id === "plain-header"}
                    <rect x="2.5" y="3" width="11" height="10" rx="1.5" />
                    <path d="M2.5 6.5h11" />
                  {:else if opt.id === "contrasting-header"}
                    <rect x="2.5" y="3" width="11" height="10" rx="1.5" />
                    <rect x="2.5" y="3" width="11" height="3.5" rx="1" fill="currentColor" stroke="none" />
                  {:else if opt.id === "alternating-rows"}
                    <rect x="2.5" y="3" width="11" height="10" rx="1.5" />
                    <rect x="2.5" y="3" width="11" height="3" fill="currentColor" stroke="none" />
                    <path d="M2.5 9.5h11" />
                  {:else if opt.id === "without-header"}
                    <rect x="2.5" y="3" width="11" height="10" rx="1.5" />
                  {:else}
                    <rect x="2.5" y="3" width="11" height="10" rx="1.5" fill="currentColor" stroke="none" />
                  {/if}
                </svg>
              </button>
            {/each}
          </div>
        {/if}
      {:else if wire.kind === "avatar" || wire.kind === "image"}
        {@const shp = wireShapeOf(wire)}
        {@const fs = wireFillStyleOf(wire)}
        <div class="pal-wrap">
          <button
            class="cbtn has-corner"
            class:open={wireShapeOpen}
            aria-label="Change shape"
            title="Change shape"
            aria-expanded={wireShapeOpen}
            onclick={() => {
              const next = !wireShapeOpen;
              closeWirePopovers();
              wireShapeOpen = next;
            }}
          >
            <svg viewBox="0 0 18 18" width="16" height="16" aria-hidden="true">
              <path d="M4.5 3.5l2.5 2.5-2.5 2.5-2.5-2.5Z" />
              <rect x="9.5" y="3.5" width="5.5" height="5.5" rx="1" />
              <circle cx="6.5" cy="13" r="2.7" />
            </svg>
            <span class="btn-corner" aria-hidden="true"></span>
          </button>
          {#if wireShapeOpen}
            <div class="cb-shape-pop" role="listbox" aria-label="Shape" use:keepOnScreen>
              {#each WIRE_SHAPES as opt (opt.id)}
                <button
                  class="cb-shape-opt"
                  class:active={shp === opt.id}
                  role="option"
                  aria-selected={shp === opt.id}
                  aria-label={opt.label}
                  title={opt.label}
                  onclick={() => {
                    editor.updateSelected("Shape", () => ({
                      wireShape: opt.id,
                      avatarShape: opt.id === "rect" ? "square" : "circle",
                    }));
                    wireShapeOpen = false;
                  }}
                >
                  <svg viewBox="0 0 22 18" width="20" height="16" aria-hidden="true">
                    {#if opt.id === "rect"}
                      <rect x="2.5" y="3" width="17" height="12" rx="1.5" />
                    {:else if opt.id === "pill"}
                      <rect x="2.5" y="3" width="17" height="12" rx="6" />
                    {:else}
                      <circle cx="11" cy="9" r="6" />
                    {/if}
                  </svg>
                </button>
              {/each}
            </div>
          {/if}
        </div>
        <div class="pal-wrap">
          <button
            class="cbtn has-corner"
            class:open={paletteOpen}
            aria-label="Color"
            title="Color"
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
        <div class="seg" role="radiogroup" aria-label="Fill style">
          {#each [["fill", "Fill"], ["outline", "Outline"], ["dash", "Dash"], ["transparent", "Transparent"]] as [id, lbl] (id)}
            <button
              class="cbtn sm"
              class:active={fs === id}
              role="radio"
              aria-checked={fs === id}
              aria-label={lbl}
              title={lbl}
              onclick={() => editor.updateSelected("Fill style", () => ({ fillStyle: id as WireFillStyle }))}
            >
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                {#if id === "fill"}
                  <rect x="3" y="3" width="10" height="10" rx="2" fill="currentColor" stroke="none" />
                {:else if id === "outline"}
                  <rect
                    x="3"
                    y="3"
                    width="10"
                    height="10"
                    rx="2"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.8"
                  />
                {:else if id === "dash"}
                  <rect
                    x="3"
                    y="3"
                    width="10"
                    height="10"
                    rx="2"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.6"
                    stroke-dasharray="2.5 2"
                  />
                {:else}
                  <rect x="3" y="3" width="4" height="4" fill="currentColor" stroke="none" opacity="0.85" />
                  <rect x="9" y="3" width="4" height="4" fill="currentColor" stroke="none" opacity="0.3" />
                  <rect x="3" y="9" width="4" height="4" fill="currentColor" stroke="none" opacity="0.3" />
                  <rect x="9" y="9" width="4" height="4" fill="currentColor" stroke="none" opacity="0.85" />
                {/if}
              </svg>
            </button>
          {/each}
        </div>
        <div class="pal-wrap">
          <button
            class="cbtn has-corner"
            class:open={wireIconOpen}
            aria-label={wire.icon ? "Change icon" : "Add icon"}
            title={wire.icon ? "Change icon (⇧X)" : "Add icon (⇧X)"}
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
              onSelect={(name) => editor.updateSelected("Icon", () => ({ icon: name }))}
              onRemove={() => editor.updateSelected("Icon", () => ({ icon: undefined }))}
              onClose={() => (wireIconOpen = false)}
            />
          {/if}
        </div>
      {:else if wire.kind === "line"}
        <div class="seg" role="radiogroup" aria-label="Line style">
          <button
            class="cbtn sm"
            class:active={wire.style.strokeStyle !== "dashed"}
            role="radio"
            aria-checked={wire.style.strokeStyle !== "dashed"}
            aria-label="Outline"
            title="Outline"
            onclick={() =>
              editor.updateSelected("Line style", (e) => ({ style: { ...e.style, strokeStyle: "solid" } }))}
          >
            <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
              <path d="M3 13L13 3" stroke-width="1.8" />
            </svg>
          </button>
          <button
            class="cbtn sm"
            class:active={wire.style.strokeStyle === "dashed"}
            role="radio"
            aria-checked={wire.style.strokeStyle === "dashed"}
            aria-label="Dash"
            title="Dash"
            onclick={() =>
              editor.updateSelected("Line style", (e) => ({ style: { ...e.style, strokeStyle: "dashed" } }))}
          >
            <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
              <path d="M3 13L13 3" stroke-width="1.8" stroke-dasharray="3 2.5" />
            </svg>
          </button>
        </div>
        <div class="pal-wrap">
          <button
            class="cbtn has-corner"
            class:open={paletteOpen}
            aria-label="Color"
            title="Color"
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
      {:else if wire.kind === "annotation"}
        {@const fs = wireFillStyleOf(wire)}
        {#if info.editingWire || textMode}
          <button
            class="cbtn"
            aria-label="Finish editing"
            title="Finish editing"
            onclick={() => {
              textMode = false;
              editor.stopEditing();
              closeWirePopovers();
            }}
          >
            <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
              <path d="M10.5 3.5L6 8l4.5 4.5" />
            </svg>
          </button>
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
              const found = TEXT_SIZES_ALL.find((t) => t.id === id);
              if (found) editor.setFont({ size: found.size });
              textSizeOpen = false;
            }}
          />
          <button
            class="cbtn txt"
            class:active={wire.font.bold}
            aria-pressed={wire.font.bold}
            aria-label="Bold"
            title="Bold"
            onclick={() => editor.setFont({ bold: !wire.font.bold })}
          >
            B
          </button>
        {:else}
          <button
            class="cbtn txt big"
            aria-label="Add text"
            title="Add text (Enter)"
            onclick={() => editor.startEditing(wire.id, "text")}
          >
            T
          </button>
          <SizeStepper
            value={ws}
            options={BUTTON_SIZE_OPTIONS}
            open={sizeMenuOpen}
            ariaLabel="Component size"
            onToggle={() => {
              const next = !sizeMenuOpen;
              closeWirePopovers();
              sizeMenuOpen = next;
            }}
            onSelect={(id) => setWireSize(id as WireSize)}
          />
          <span class="csep"></span>
          <button
            class="cbtn txt"
            class:active={!!wire.showNumber}
            aria-pressed={!!wire.showNumber}
            aria-label="Show Annotation Number"
            title="Show Annotation Number"
            onclick={() =>
              editor.updateSelected("Annotation number", () => ({ showNumber: !wire.showNumber }))}
          >
            #
          </button>
          <button
            class="cbtn"
            class:active={wire.showAuthor === false}
            aria-pressed={wire.showAuthor === false}
            aria-label={wire.showAuthor === false ? "Show author" : "Hide author"}
            title={wire.showAuthor === false ? "Show author" : "Hide author"}
            onclick={() =>
              editor.updateSelected("Toggle author", () => ({ showAuthor: wire.showAuthor === false }))}
          >
            <svg viewBox="0 0 18 18" width="16" height="16" aria-hidden="true">
              <circle cx="7.5" cy="6" r="2.5" />
              <path d="M3 14.5c0-2.5 2-4 4.5-4s4.5 1.5 4.5 4" />
              <path d="M13 11.5l2.5-2.5 1 1-2.5 2.5-1.5.5Z" />
            </svg>
          </button>
          <div class="pal-wrap">
            <button
              class="cbtn has-corner"
              class:open={wireIconOpen}
              aria-label={wire.icon ? "Change icon" : "Add icon"}
              title={wire.icon ? "Change icon (⇧X)" : "Add icon (⇧X)"}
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
                onSelect={(name) => editor.updateSelected("Icon", () => ({ icon: name }))}
                onRemove={() => editor.updateSelected("Icon", () => ({ icon: undefined }))}
                onClose={() => (wireIconOpen = false)}
              />
            {/if}
          </div>
          <div class="pal-wrap">
            <button
              class="cbtn has-corner"
              class:open={paletteOpen}
              aria-label="Color"
              title="Color"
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
          <div class="seg" role="radiogroup" aria-label="Annotation fill style">
            <button
              class="cbtn sm"
              class:active={fs === "fill"}
              role="radio"
              aria-checked={fs === "fill"}
              aria-label="Fill"
              title="Fill"
              onclick={() => editor.updateSelected("Fill style", () => ({ fillStyle: "fill" }))}
            >
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                <rect x="3" y="3" width="10" height="10" rx="2" fill="currentColor" stroke="none" />
              </svg>
            </button>
            <button
              class="cbtn sm"
              class:active={fs !== "fill"}
              role="radio"
              aria-checked={fs !== "fill"}
              aria-label="Outline"
              title="Outline"
              onclick={() => editor.updateSelected("Fill style", () => ({ fillStyle: "outline" }))}
            >
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                <rect
                  x="3"
                  y="3"
                  width="10"
                  height="10"
                  rx="2"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.8"
                />
              </svg>
            </button>
          </div>
        {/if}
      {:else}
        <div class="pal-wrap">
          <button
            class="cbtn has-corner"
            class:open={paletteOpen}
            aria-label="Color"
            title="Color"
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
      {/if}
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
    {#if !(info.wire && (textMode || info.editingWire || (info.wire.kind === "table" && info.tableTarget)))}
      <span class="csep"></span>
      <button class="cbtn" aria-label="Duplicate" title="Duplicate  ⌘D" onclick={() => editor.duplicate()}>
        <Copy size={16} />
      </button>
    {/if}
    {#if info.wire && (textMode || info.editingWire) && info.wire.kind !== "table"}
      <!-- Wireframe editing toolbar has no trailing actions -->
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
  .cb-shape-pop {
    position: absolute;
    top: calc(100% + 10px);
    left: 50%;
    transform: translateX(-50%);
    padding: 5px;
    border-radius: 9px;
    background: var(--cb-bg, #293744);
    box-shadow:
      0 12px 32px rgba(10, 18, 26, 0.48),
      0 0 0 1px rgba(255, 255, 255, 0.06);
    display: flex;
    align-items: center;
    gap: 4px;
    z-index: 30;
  }
  .cb-shape-pop.up {
    top: auto;
    bottom: calc(100% + 10px);
  }
  .cb-shape-opt {
    width: 34px;
    height: 30px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: #ffffff;
    display: grid;
    place-items: center;
    cursor: pointer;
  }
  .cb-shape-opt:hover {
    background: var(--cb-hover, #3a4a59);
  }
  .cb-shape-opt.active {
    background: var(--cb-active, #2987d7);
  }
  .cb-shape-opt svg {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
  }
</style>
