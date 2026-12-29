<script lang="ts">
  import { Copy, BringToFront, SendToBack, Group, Ungroup, Lock, LockOpen, Trash2, X } from "@lucide/svelte";
  import type { Editor } from "../lib/canvas/editor";
  import { isMac } from "../lib/platform";
  import {
    PALETTE,
    applyShapeStyle,
    isShapeTransparent,
    shapeColorHexOf,
    shapeStyleModeOf,
    styleKindOf,
    type ShapeStyleKind,
    type ShapeStyleMode,
  } from "../lib/canvas/style";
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
  import ArrowheadGlyph from "./contextbar/ArrowheadGlyph.svelte";
  import ArrowheadMenu from "./contextbar/ArrowheadMenu.svelte";
  import BarTooltip from "./contextbar/BarTooltip.svelte";
  import { barTip, barTooltipState } from "./contextbar/tooltip.svelte";
  import type {
    ConnectorArrowheadKind,
    ConnectorElement,
    ConnectorHopStyle,
    ShapeElement,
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
  let hopMenuOpen = $state(false);
  let shapeIconOpen = $state(false);
  let shapeIconVariant = $state<IconVariant>("outline");
  let connColorOpen = $state(false);
  let wireIconOpen = $state(false);
  const MOD_KEY = isMac ? "⌘" : "Ctrl";
  const ALT_KEY = isMac ? "⌥" : "Alt";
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
      hopMenuOpen = false;
      shapeIconOpen = false;
      connColorOpen = false;
      sub = null;
      textMode = false;
      barTooltipState.hideAll();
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
    const shapeEl = only === "shape" ? (first as ShapeElement) : null;
    const editingWire = !!(editor.editingId && wire && editor.editingId === wire.id);
    const editingShape = !!(
      editor.editingId &&
      shapeEl &&
      sel.length === 1 &&
      editor.editingId === shapeEl.id
    );
    const editingConn = !!(editor.editingId && conn && sel.length === 1 && editor.editingId === conn.id);
    if (editor.editingId && !editingWire && !editingShape && !editingConn) return null;
    return {
      colour,
      kind,
      grouped,
      locked,
      count: sel.length,
      top,
      left,
      shapes: only === "shape",
      shapeEl,
      shapeKind: shapeEl ? shapeEl.shape : null,
      shapeMode: shapeEl ? shapeStyleModeOf(shapeEl.style) : ("outline" as ShapeStyleMode),
      shapeTransparent: shapeEl ? isShapeTransparent(shapeEl.style) : false,
      shapeColorHex: shapeEl ? shapeColorHexOf(shapeEl.style) : "#FFFFFF",
      rotation: shapeEl ? (shapeEl.rotation ?? 0) : 0,
      editingShape,
      editingConn,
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

  function setShapeColorHex(hex: string) {
    const mode = info?.shapeMode ?? "outline";
    const transparent = info?.shapeTransparent ?? false;
    editor.updateSelected("Color", () => ({ style: applyShapeStyle(hex, mode, transparent) }));
  }
  function setShapeMode(mode: ShapeStyleMode) {
    const hex = info?.shapeColorHex ?? "#FFFFFF";
    const transparent = mode === "fill" ? false : (info?.shapeTransparent ?? false);
    editor.updateSelected("Style", () => ({ style: applyShapeStyle(hex, mode, transparent) }));
  }
  function toggleShapeTransparent() {
    const hex = info?.shapeColorHex ?? "#FFFFFF";
    const curTransparent = info?.shapeTransparent ?? false;
    const curMode = info?.shapeMode ?? "outline";
    const nextTransparent = !curTransparent;
    const nextMode: ShapeStyleMode = nextTransparent && curMode === "fill" ? "outline" : curMode;
    editor.updateSelected("Transparent", () => ({ style: applyShapeStyle(hex, nextMode, nextTransparent) }));
  }
  function setConnLineStyle(kind: "outline" | "dash" | "fill") {
    editor.updateSelected("Line style", (e) =>
      e.type === "connector"
        ? {
            style: {
              ...e.style,
              strokeStyle: kind === "dash" ? "dashed" : "solid",
              strokeWidth: kind === "fill" ? 20 : 4,
            },
          }
        : {},
    );
  }
  function toggleConnStart(c: ConnectorElement) {
    if (c.arrowStart === "none") {
      const next = c.arrowStartLast ?? "arrow";
      editor.setConnector({ arrowStart: next, arrowStartLast: next });
    } else {
      const remember = c.arrowStart === "triangle" ? "arrow" : c.arrowStart;
      editor.setConnector({ arrowStart: "none", arrowStartLast: remember });
    }
  }
  function toggleConnEnd(c: ConnectorElement) {
    if (c.arrowEnd === "none") {
      const next = c.arrowEndLast ?? "arrow";
      editor.setConnector({ arrowEnd: next, arrowEndLast: next });
    } else {
      const remember = c.arrowEnd === "triangle" ? "arrow" : c.arrowEnd;
      editor.setConnector({ arrowEnd: "none", arrowEndLast: remember });
    }
  }
  function selectConnStart(kind: ConnectorArrowheadKind) {
    editor.setConnector({ arrowStart: kind, arrowStartLast: kind });
    arrowMenu = null;
  }
  function selectConnEnd(kind: ConnectorArrowheadKind) {
    editor.setConnector({ arrowEnd: kind, arrowEndLast: kind });
    arrowMenu = null;
  }
  function stepGenericTextSize(current: number, dir: -1 | 1) {
    const idx = TEXT_SIZES_ALL.reduce(
      (best, t, i) =>
        Math.abs(t.size - current) < Math.abs(TEXT_SIZES_ALL[best]!.size - current) ? i : best,
      0,
    );
    const next = Math.max(0, Math.min(TEXT_SIZES_ALL.length - 1, idx + dir));
    editor.setFont({ size: TEXT_SIZES_ALL[next]!.size });
  }
  function textSizeLabelOf(size: number): string {
    return TEXT_SIZES_ALL.reduce((best, t) =>
      Math.abs(t.size - size) < Math.abs(best.size - size) ? t : best,
    ).label;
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
        hopMenuOpen ||
        shapeIconOpen ||
        connColorOpen ||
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
        hopMenuOpen ||
        shapeIconOpen ||
        connColorOpen ||
        wireIconOpen ||
        wireStateOpen ||
        sizeMenuOpen
      ) {
        moreOpen = false;
        paletteOpen = false;
        shapeOpen = false;
        arrowMenu = null;
        hopMenuOpen = false;
        shapeIconOpen = false;
        connColorOpen = false;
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
      info?.shapes
    ) {
      e.preventDefault();
      e.stopPropagation();
      const next = !shapeIconOpen;
      closeWirePopovers();
      if (next && info.shapeEl?.iconVariant) shapeIconVariant = info.shapeEl.iconVariant;
      shapeIconOpen = next;
      return;
    }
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
    class="contextbar"
    style:top="{info.top}px"
    style:left="{info.left}px"
    role="toolbar"
    aria-label="Selection"
    onmousedown={(e) => {
      if ((e.target as HTMLElement).tagName !== "INPUT") e.preventDefault();
    }}
  >
    {#if info.shapes && info.shapeEl}
      {@const sh = info.shapeEl}
      {#if info.editingShape || textMode}
        <button
          class="cbtn"
          aria-label="Finish editing"
          use:barTip={{ label: "Finish editing", keys: ["Esc"] }}
          onclick={() => {
            if (editor.editingId) editor.stopEditing();
            textMode = false;
          }}
        >
          <X size={16} />
        </button>
        <span class="csep"></span>
        <div class="seg" role="group" aria-label="Text size">
          <button
            class="cbtn sm"
            aria-label="Decrease text size"
            use:barTip={{ label: "Decrease text size", keys: [MOD_KEY, ALT_KEY, "-"] }}
            onclick={() => stepGenericTextSize(sh.font.size, -1)}
          >
            −
          </button>
          <div class="pal-wrap">
            <button
              class="cbtn sm txt"
              aria-label="Select text size"
              aria-expanded={textSizeOpen}
              use:barTip={{ label: "Select text size" }}
              onclick={() => {
                const next = !textSizeOpen;
                closeWirePopovers();
                textSizeOpen = next;
              }}
            >
              {textSizeLabelOf(sh.font.size)}
            </button>
            {#if textSizeOpen}
              <div class="size-pop" role="listbox" aria-label="Text sizes" use:keepOnScreen>
                {#each TEXT_SIZES_ALL as t (t.label)}
                  <button
                    class="size-row"
                    class:on={t.size === sh.font.size}
                    role="option"
                    aria-selected={t.size === sh.font.size}
                    onclick={() => {
                      editor.setFont({ size: t.size });
                      textSizeOpen = false;
                    }}
                  >
                    {t.label}
                  </button>
                {/each}
              </div>
            {/if}
          </div>
          <button
            class="cbtn sm"
            aria-label="Increase text size"
            use:barTip={{ label: "Increase text size", keys: [MOD_KEY, ALT_KEY, "="] }}
            onclick={() => stepGenericTextSize(sh.font.size, 1)}
          >
            +
          </button>
        </div>
        <span class="csep"></span>
        <button
          class="cbtn sm txt"
          class:active={sh.font.bold}
          aria-pressed={sh.font.bold}
          aria-label="Bold"
          use:barTip={{ label: "Bold", keys: [MOD_KEY, "B"] }}
          onclick={() => editor.setFont({ bold: !sh.font.bold })}
        >
          <strong>B</strong>
        </button>
        <span class="csep"></span>
        <div class="seg group" role="radiogroup" aria-label="Horizontal alignment">
          {#each [["left", "Align to left"], ["center", "Center horizontally"], ["right", "Align to right"]] as [al, lbl] (al)}
            <button
              class="cbtn sm"
              class:active={sh.font.align === al}
              role="radio"
              aria-checked={sh.font.align === al}
              aria-label={lbl}
              use:barTip={lbl}
              onclick={() => editor.setFont({ align: al as TextAlign })}
            >
              <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
                {#if al === "left"}<path d="M2 4h12M2 8h8M2 12h10" />
                {:else if al === "center"}<path d="M2 4h12M4 8h8M3 12h10" />
                {:else}<path d="M2 4h12M6 8h8M4 12h10" />{/if}
              </svg>
            </button>
          {/each}
        </div>
        <span class="csep"></span>
        <div class="seg group" role="radiogroup" aria-label="Vertical alignment">
          {#each [["top", "Align to top"], ["middle", "Center vertically"], ["bottom", "Align to bottom"]] as [va, lbl] (va)}
            {@const curVa = sh.font.valign ?? "middle"}
            <button
              class="cbtn sm"
              class:active={curVa === va}
              role="radio"
              aria-checked={curVa === va}
              aria-label={lbl}
              use:barTip={lbl}
              onclick={() => editor.setFont({ valign: va as "top" | "middle" | "bottom" })}
            >
              <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
                {#if va === "top"}<path d="M2 3h12M8 5.5v8M5.5 8 8 5.5 10.5 8" />
                {:else if va === "middle"}<path
                    d="M2 8h12M8 2v4M5.5 4.2 8 6.4 10.5 4.2M8 14v-4M5.5 11.8 8 9.6 10.5 11.8"
                  />
                {:else}<path d="M2 13h12M8 2.5v8M5.5 8 8 10.5 10.5 8" />{/if}
              </svg>
            </button>
          {/each}
        </div>
      {:else}
        <button
          class="cbtn txt big"
          aria-label={sh.text ? "Edit text" : "Add text"}
          use:barTip={{ label: sh.text ? "Edit text" : "Add text", keys: ["Enter"] }}
          onclick={() => editor.startEditing(sh.id)}
        >
          T
        </button>
        <span class="csep"></span>
        <div class="pal-wrap">
          <button
            class="cbtn has-corner"
            class:open={shapeOpen}
            aria-label="Change shape"
            aria-expanded={shapeOpen}
            use:barTip={"Change shape"}
            onclick={() => {
              const next = !shapeOpen;
              closeWirePopovers();
              shapeOpen = next;
            }}
          >
            <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
              <path d="M6.5 3.5 9.5 6.5 6.5 9.5 3.5 6.5Z" />
              <rect x="11" y="5" width="5.5" height="5.5" rx="0.8" />
              <circle cx="7" cy="14" r="2.8" />
            </svg>
            <span class="btn-corner" aria-hidden="true"></span>
          </button>
          {#if shapeOpen}
            <div class="palette shapes shape-grid-13" role="listbox" aria-label="Shapes" use:keepOnScreen>
              {#each SHAPE_KINDS as k (k)}
                <button
                  class="pcell shape"
                  role="option"
                  aria-selected={info.shapeKind === k}
                  class:on={info.shapeKind === k}
                  aria-label={k}
                  onclick={() => (editor.setShapeKind(k), (shapeOpen = false))}
                >
                  <svg
                    viewBox="0 0 24 24"
                    width="20"
                    height="20"
                    aria-hidden="true"
                    style:transform={k !== "rect" && k !== "oval" && info.rotation
                      ? `rotate(${info.rotation}deg)`
                      : undefined}
                  >
                    {#if k === "rect"}<rect x="3" y="5" width="18" height="14" rx="2" />
                    {:else if k === "pill"}<rect x="2" y="6" width="20" height="12" rx="6" />
                    {:else if k === "oval"}<ellipse cx="12" cy="12" rx="9" ry="8" />
                    {:else if k === "diamond"}<path d="M12 3 22 12 12 21 2 12Z" />
                    {:else if k === "parallelogram"}<path d="M6 5h15l-3 14H3Z" />
                    {:else if k === "parallelogram-flipped"}<path d="M3 5h15l3 14H6Z" />
                    {:else if k === "trapezoid"}<path d="M7 5h10l5 14H2Z" />
                    {:else if k === "triangle"}<path d="M12 4 22 20H2Z" />
                    {:else if k === "hexagon"}<path d="M7 4h10l5 8-5 8H7l-5-8Z" />
                    {:else if k === "cylinder"}<path
                        d="M4 7c0-2 16-2 16 0v10c0 2-16 2-16 0Z M4 7c0 2 16 2 16 0"
                      />
                    {:else if k === "bracket"}<path
                        d="M13.5 4c-2 0-2.5 1-2.5 2.5v3.3c0 1.2-.8 2-2 2.2 1.2.2 2 1 2 2.2v3.3c0 1.5.5 2.5 2.5 2.5"
                      />
                    {:else if k === "cloud"}<path
                        d="M7 18a4 4 0 0 1-.5-8A5.5 5.5 0 0 1 17 8.5 4.5 4.5 0 0 1 17.5 18Z"
                      />
                    {:else}<path
                        d="m12 3 2.7 5.8 6.3.7-4.7 4.3 1.3 6.2L12 17l-5.6 3 1.3-6.2L3 9.5l6.3-.7Z"
                      />{/if}
                  </svg>
                </button>
              {/each}
            </div>
          {/if}
        </div>
        <span class="csep"></span>
        <div class="pal-wrap">
          <button
            class="cbtn has-corner"
            class:open={paletteOpen}
            aria-label="Color"
            aria-expanded={paletteOpen}
            use:barTip={"Color"}
            onclick={() => {
              const next = !paletteOpen;
              closeWirePopovers();
              paletteOpen = next;
            }}
          >
            <span
              class="swatch"
              style:background={info.shapeColorHex}
              style:border-color={info.shapeColorHex.toUpperCase() === "#FFFFFF"
                ? "rgba(255,255,255,0.4)"
                : "rgba(255,255,255,0.22)"}
            ></span>
            <span class="btn-corner" aria-hidden="true"></span>
          </button>
          {#if paletteOpen}
            <ColorMenu
              value={info.shapeColorHex}
              onSelect={(hex) => setShapeColorHex(hex)}
              onClose={() => (paletteOpen = false)}
            />
          {/if}
        </div>
        <span class="csep"></span>
        <div class="seg group" role="radiogroup" aria-label="Style">
          {#each [["fill", "Fill"], ["outline", "Outline"], ["dash", "Dash"]] as [k, label] (k)}
            <button
              class="cbtn sm"
              class:active={info.shapeMode === k}
              role="radio"
              aria-checked={info.shapeMode === k}
              aria-label={label}
              use:barTip={label}
              onclick={() => setShapeMode(k as ShapeStyleMode)}
            >
              <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
                {#if k === "fill"}<rect
                    x="2.5"
                    y="2.5"
                    width="11"
                    height="11"
                    rx="2"
                    fill="currentColor"
                    stroke="none"
                  />
                {:else if k === "outline"}<rect x="2.5" y="2.5" width="11" height="11" rx="2" />
                {:else}<rect x="2.5" y="2.5" width="11" height="11" rx="2" stroke-dasharray="3 2" />{/if}
              </svg>
            </button>
          {/each}
        </div>
        <button
          class="cbtn sm"
          class:active={info.shapeTransparent}
          aria-pressed={info.shapeTransparent}
          aria-label="Transparent"
          use:barTip={"Transparent"}
          onclick={toggleShapeTransparent}
        >
          <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
            <rect x="2" y="2" width="4" height="4" fill="currentColor" stroke="none" />
            <rect x="10" y="2" width="4" height="4" fill="currentColor" stroke="none" />
            <rect x="6" y="6" width="4" height="4" fill="currentColor" stroke="none" />
            <rect x="2" y="10" width="4" height="4" fill="currentColor" stroke="none" />
            <rect x="10" y="10" width="4" height="4" fill="currentColor" stroke="none" />
            <rect x="2" y="2" width="12" height="12" rx="1.5" opacity="0.45" />
          </svg>
        </button>
        <span class="csep"></span>
        <div class="pal-wrap">
          <button
            class="cbtn has-corner"
            class:open={shapeIconOpen}
            class:active={!!sh.icon}
            aria-label={sh.icon ? "Change icon" : "Add icon"}
            aria-expanded={shapeIconOpen}
            use:barTip={{ label: sh.icon ? "Change icon" : "Add icon", keys: ["Shift", "X"] }}
            onclick={() => {
              const next = !shapeIconOpen;
              closeWirePopovers();
              if (next && sh.iconVariant) shapeIconVariant = sh.iconVariant;
              shapeIconOpen = next;
            }}
          >
            <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
              <path d="M5.5 6.8a1.8 1.8 0 0 1 3-1.3 1.8 1.8 0 0 1 3 1.3c0 1.8-3 3.7-3 3.7s-3-1.9-3-3.7Z" />
              <path d="M13 11V5.5l4-1v5.5" />
              <circle cx="11.8" cy="11.2" r="1.4" />
              <circle cx="15.8" cy="10.2" r="1.4" />
              <path d="M6.5 13.5a2.5 2.5 0 1 0 3.2 2.4 2 2 0 0 1-3.2-2.4Z" />
            </svg>
            <span class="btn-corner" aria-hidden="true"></span>
          </button>
          {#if shapeIconOpen}
            <IconPicker
              value={sh.icon ?? undefined}
              showSideToggle={false}
              showVariantToggle={true}
              variant={shapeIconVariant}
              onVariantChange={(v) => (shapeIconVariant = v)}
              onSelect={(name, v) => editor.setShapeIcon(name, v ?? shapeIconVariant)}
              onRemove={() => editor.setShapeIcon(null)}
              onClose={() => (shapeIconOpen = false)}
            />
          {/if}
        </div>
        <span class="csep"></span>
        <button
          class="cbtn"
          aria-label="Rotate"
          use:barTip={"Rotate"}
          onclick={() => editor.rotateSelection()}
        >
          <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
            <path d="M15.5 10a5.5 5.5 0 1 1-1.6-3.9M14 3.5v3h-3" />
          </svg>
        </button>
      {/if}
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
          use:barTip={{ label: "Finish editing", keys: ["Esc"] }}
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
            use:barTip={"Bold"}
            onclick={() => editor.setFont({ bold: !wire.font.bold })}
          >
            B
          </button>
        </div>
        <span class="csep"></span>
        <button
          class="cbtn sm txt wide"
          aria-label="Edit label"
          use:barTip={"Edit label text"}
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
          use:barTip={"Text options"}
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
            use:barTip={"Fill"}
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
            use:barTip={"Outline"}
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
            use:barTip={"Link"}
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
            use:barTip={"Colour"}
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
            use:barTip={"Finish editing"}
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
              use:barTip={"Bold"}
              onclick={() => editor.setFont({ bold: !wire.font.bold })}
            >
              B
            </button>
          {/if}
        {:else}
          <button
            class="cbtn txt big"
            aria-label="Add text"
            use:barTip={{ label: "Add text", keys: ["Enter"] }}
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
            use:barTip={"Finish editing"}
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
            use:barTip={"Bold"}
            onclick={() => editor.setFont({ bold: !wire.font.bold })}
          >
            B
          </button>
        {:else}
          <button
            class="cbtn txt big"
            aria-label="Edit options"
            use:barTip={{ label: "Edit options", keys: ["Enter"] }}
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
            use:barTip={"Finish editing"}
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
            use:barTip={"Bold"}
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
            use:barTip={{ label: "Edit text", keys: ["Enter"] }}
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
              use:barTip={"Color"}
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
            use:barTip={"Color"}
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
            use:barTip={{ label: "Edit label", keys: ["Enter"] }}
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
            use:barTip={"Color"}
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
            use:barTip={"Finish editing"}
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
            use:barTip={"Bold"}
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
            use:barTip={{ label: "Add tab", keys: ["Enter"] }}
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
              use:barTip={"Remove tab"}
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
            use:barTip={{ label: "Edit tab", keys: ["Enter"] }}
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
              use:barTip={"Horizontal tabs"}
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
              use:barTip={"Vertical tabs"}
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
              use:barTip={"Color"}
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
            use:barTip={"Select whole table"}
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
            use:barTip={"Bold"}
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
              use:barTip={"Cell color"}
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
              use:barTip={"Fill"}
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
              use:barTip={"Outline"}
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
              use:barTip={"Add icon"}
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
            use:barTip={"Select whole table"}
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
              use:barTip={"Insert row above"}
              onclick={() =>
                editor.updateSelected("Insert row above", () => tableRowsPatch(wire, 1, tableRowOrCol.row))}
            >
              + Above
            </button>
            <button
              class="cbtn sm txt wide"
              aria-label="Insert row below"
              use:barTip={"Insert row below"}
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
              use:barTip={"Remove row"}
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
              use:barTip={"Insert column left"}
              onclick={() =>
                editor.updateSelected("Insert column left", () => tableColsPatch(wire, 1, tableRowOrCol.col))}
            >
              + Left
            </button>
            <button
              class="cbtn sm txt wide"
              aria-label="Insert column right"
              use:barTip={"Insert column right"}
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
              use:barTip={"Remove column"}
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
              use:barTip={"Header color"}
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
            use:barTip={"Change shape"}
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
            use:barTip={"Color"}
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
            use:barTip={"Outline"}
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
            use:barTip={"Dash"}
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
            use:barTip={"Color"}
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
            use:barTip={"Finish editing"}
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
            use:barTip={"Bold"}
            onclick={() => editor.setFont({ bold: !wire.font.bold })}
          >
            B
          </button>
        {:else}
          <button
            class="cbtn txt big"
            aria-label="Add text"
            use:barTip={{ label: "Add text", keys: ["Enter"] }}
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
            use:barTip={"Show Annotation Number"}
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
              use:barTip={"Color"}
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
              use:barTip={"Fill"}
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
              use:barTip={"Outline"}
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
            use:barTip={"Color"}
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
      {@const connStyle =
        conn.style.strokeWidth >= 14 ? "fill" : conn.style.strokeStyle === "dashed" ? "dash" : "outline"}
      {@const connFont = conn.font ?? { size: 15, bold: false, align: "center" }}
      {@const connSolidBg = conn.labelBg === "solid"}
      {#if info.editingConn || textMode}
        <button
          class="cbtn"
          aria-label="Finish editing"
          use:barTip={{ label: "Finish editing", keys: ["Esc"] }}
          onclick={() => {
            if (editor.editingId) editor.stopEditing();
            textMode = false;
          }}
        >
          <X size={16} />
        </button>
        <span class="csep"></span>
        <div class="seg" role="group" aria-label="Text size">
          <button
            class="cbtn sm"
            aria-label="Decrease text size"
            use:barTip={{ label: "Decrease text size", keys: [MOD_KEY, ALT_KEY, "-"] }}
            onclick={() => stepGenericTextSize(connFont.size, -1)}
          >
            −
          </button>
          <div class="pal-wrap">
            <button
              class="cbtn sm txt"
              aria-label="Select text size"
              aria-expanded={textSizeOpen}
              use:barTip={"Select text size"}
              onclick={() => {
                const next = !textSizeOpen;
                closeWirePopovers();
                textSizeOpen = next;
              }}
            >
              {textSizeLabelOf(connFont.size)}
            </button>
            {#if textSizeOpen}
              <div class="size-pop" role="listbox" aria-label="Text sizes" use:keepOnScreen>
                {#each TEXT_SIZES_ALL as t (t.label)}
                  <button
                    class="size-row"
                    class:on={t.size === connFont.size}
                    role="option"
                    aria-selected={t.size === connFont.size}
                    onclick={() => {
                      editor.setFont({ size: t.size });
                      textSizeOpen = false;
                    }}
                  >
                    {t.label}
                  </button>
                {/each}
              </div>
            {/if}
          </div>
          <button
            class="cbtn sm"
            aria-label="Increase text size"
            use:barTip={{ label: "Increase text size", keys: [MOD_KEY, ALT_KEY, "="] }}
            onclick={() => stepGenericTextSize(connFont.size, 1)}
          >
            +
          </button>
        </div>
        <span class="csep"></span>
        <button
          class="cbtn sm txt"
          class:active={connFont.bold}
          aria-pressed={connFont.bold}
          aria-label="Bold"
          use:barTip={{ label: "Bold", keys: [MOD_KEY, "B"] }}
          onclick={() => editor.setFont({ bold: !connFont.bold })}
        >
          <strong>B</strong>
        </button>
        <span class="csep"></span>
        <div class="pal-wrap">
          <button
            class="cbtn has-corner"
            class:open={connColorOpen}
            aria-label="Text color"
            aria-expanded={connColorOpen}
            use:barTip={"Text color"}
            onclick={() => {
              const next = !connColorOpen;
              closeWirePopovers();
              connColorOpen = next;
            }}
          >
            <span
              class="swatch"
              style:background={conn.labelColor ?? "#293744"}
              style:border-color="rgba(255,255,255,0.28)"
            ></span>
            <span class="btn-corner" aria-hidden="true"></span>
          </button>
          {#if connColorOpen}
            <ColorMenu
              value={conn.labelColor ?? "#293744"}
              onSelect={(hex) => editor.setConnector({ labelColor: hex })}
              onClose={() => (connColorOpen = false)}
            />
          {/if}
        </div>
        <span class="csep"></span>
        <div class="seg group" role="radiogroup" aria-label="Label background">
          <button
            class="cbtn sm"
            class:active={!connSolidBg}
            role="radio"
            aria-checked={!connSolidBg}
            aria-label="No background"
            use:barTip={"No background"}
            onclick={() => editor.setConnector({ labelBg: "none" })}
          >
            <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
              <rect x="2" y="2" width="4" height="4" fill="currentColor" stroke="none" />
              <rect x="10" y="2" width="4" height="4" fill="currentColor" stroke="none" />
              <rect x="6" y="6" width="4" height="4" fill="currentColor" stroke="none" />
              <rect x="2" y="10" width="4" height="4" fill="currentColor" stroke="none" />
              <rect x="10" y="10" width="4" height="4" fill="currentColor" stroke="none" />
            </svg>
          </button>
          <button
            class="cbtn sm"
            class:active={connSolidBg}
            role="radio"
            aria-checked={connSolidBg}
            aria-label="Solid background"
            use:barTip={"Solid background"}
            onclick={() => editor.setConnector({ labelBg: "solid" })}
          >
            <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
              <rect x="2.5" y="2.5" width="11" height="11" rx="2" fill="currentColor" stroke="none" />
            </svg>
          </button>
        </div>
      {:else}
        <button
          class="cbtn txt big"
          aria-label={conn.text ? "Edit text" : "Add text"}
          use:barTip={{ label: conn.text ? "Edit text" : "Add text", keys: ["Enter"] }}
          onclick={() => editor.startEditing(conn.id)}
        >
          T
        </button>
        <span class="csep"></span>
        <div class="pal-wrap">
          <button
            class="cbtn has-corner"
            class:open={paletteOpen}
            aria-label="Color"
            aria-expanded={paletteOpen}
            use:barTip={"Color"}
            onclick={() => {
              const next = !paletteOpen;
              closeWirePopovers();
              paletteOpen = next;
            }}
          >
            <span
              class="swatch"
              style:background={conn.style.stroke}
              style:border-color="rgba(255,255,255,0.22)"
            ></span>
            <span class="btn-corner" aria-hidden="true"></span>
          </button>
          {#if paletteOpen}
            <ColorMenu
              value={conn.style.stroke}
              onSelect={(hex) => setLineColour(hex)}
              onClose={() => (paletteOpen = false)}
            />
          {/if}
        </div>
        <span class="csep"></span>
        <div class="seg group" role="radiogroup" aria-label="Line style">
          <button
            class="cbtn sm"
            class:active={connStyle === "outline"}
            role="radio"
            aria-checked={connStyle === "outline"}
            aria-label="Outline"
            use:barTip={"Outline"}
            onclick={() => setConnLineStyle("outline")}
          >
            <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
              <path d="M3 13 13 3" stroke-width="1.8" />
            </svg>
          </button>
          <button
            class="cbtn sm"
            class:active={connStyle === "dash"}
            role="radio"
            aria-checked={connStyle === "dash"}
            aria-label="Dash"
            use:barTip={"Dash"}
            onclick={() => setConnLineStyle("dash")}
          >
            <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
              <path d="M3 13 13 3" stroke-width="1.8" stroke-dasharray="3.2 2.4" />
            </svg>
          </button>
          <button
            class="cbtn sm"
            class:active={connStyle === "fill"}
            role="radio"
            aria-checked={connStyle === "fill"}
            aria-label="Fill"
            use:barTip={"Fill"}
            onclick={() => setConnLineStyle("fill")}
          >
            <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
              <path d="M3.5 12.5 12.5 3.5" stroke-width="4" />
            </svg>
          </button>
        </div>
        <span class="csep"></span>
        <div class="pal-wrap">
          <div class="cb-split" class:active={conn.arrowStart !== "none"}>
            <button
              type="button"
              class="cb-split-main"
              class:active={conn.arrowStart !== "none"}
              aria-pressed={conn.arrowStart !== "none"}
              aria-label="From endpoint"
              use:barTip={"From endpoint"}
              onclick={() => toggleConnStart(conn)}
            >
              <ArrowheadGlyph
                kind={conn.arrowStart !== "none" ? conn.arrowStart : (conn.arrowStartLast ?? "arrow")}
                direction="left"
                size={18}
              />
            </button>
            <button
              type="button"
              class="cb-split-more"
              class:open={arrowMenu === "start"}
              aria-label="From endpoint style"
              aria-expanded={arrowMenu === "start"}
              onclick={() => {
                const next = arrowMenu === "start" ? null : "start";
                closeWirePopovers();
                arrowMenu = next;
              }}
            >
              <svg viewBox="0 0 6 16" width="6" height="16" aria-hidden="true">
                <circle cx="3" cy="4" r="1.15" fill="currentColor" stroke="none" />
                <circle cx="3" cy="8" r="1.15" fill="currentColor" stroke="none" />
                <circle cx="3" cy="12" r="1.15" fill="currentColor" stroke="none" />
              </svg>
            </button>
          </div>
          {#if arrowMenu === "start"}
            <ArrowheadMenu
              value={conn.arrowStart}
              direction="left"
              ariaLabel="From endpoint arrowheads"
              onSelect={selectConnStart}
            />
          {/if}
        </div>
        <button
          class="cbtn cb-swap-btn"
          aria-label="Swap endpoints"
          use:barTip={"Swap endpoints"}
          onclick={() => reverseConnectors(editor)}
        >
          <svg viewBox="0 0 14 14" width="13" height="13" aria-hidden="true">
            <path d="M5.5 3.5 2 7l3.5 3.5Z" fill="currentColor" stroke="none" />
            <path d="M8.5 3.5 12 7l-3.5 3.5Z" fill="currentColor" stroke="none" />
          </svg>
        </button>
        <div class="pal-wrap">
          <div class="cb-split" class:active={conn.arrowEnd !== "none"}>
            <button
              type="button"
              class="cb-split-main"
              class:active={conn.arrowEnd !== "none"}
              aria-pressed={conn.arrowEnd !== "none"}
              aria-label="To endpoint"
              use:barTip={"To endpoint"}
              onclick={() => toggleConnEnd(conn)}
            >
              <ArrowheadGlyph
                kind={conn.arrowEnd !== "none" ? conn.arrowEnd : (conn.arrowEndLast ?? "arrow")}
                direction="right"
                size={18}
              />
            </button>
            <button
              type="button"
              class="cb-split-more"
              class:open={arrowMenu === "end"}
              aria-label="To endpoint style"
              aria-expanded={arrowMenu === "end"}
              onclick={() => {
                const next = arrowMenu === "end" ? null : "end";
                closeWirePopovers();
                arrowMenu = next;
              }}
            >
              <svg viewBox="0 0 6 16" width="6" height="16" aria-hidden="true">
                <circle cx="3" cy="4" r="1.15" fill="currentColor" stroke="none" />
                <circle cx="3" cy="8" r="1.15" fill="currentColor" stroke="none" />
                <circle cx="3" cy="12" r="1.15" fill="currentColor" stroke="none" />
              </svg>
            </button>
          </div>
          {#if arrowMenu === "end"}
            <ArrowheadMenu
              value={conn.arrowEnd}
              direction="right"
              ariaLabel="To endpoint arrowheads"
              onSelect={selectConnEnd}
            />
          {/if}
        </div>
        <div class="pal-wrap">
          <div
            class="cb-split"
            class:active={!!conn.jump && connStyle !== "fill"}
            class:disabled={connStyle === "fill"}
          >
            <button
              type="button"
              class="cb-split-main"
              class:active={!!conn.jump && connStyle !== "fill"}
              disabled={connStyle === "fill"}
              aria-pressed={!!conn.jump}
              aria-label="Line hops"
              use:barTip={"Line hops"}
              onclick={() => editor.setConnector({ jump: !conn.jump })}
            >
              <svg viewBox="0 0 18 16" width="17" height="15" aria-hidden="true">
                {#if conn.hopStyle === "arc"}
                  <path d="M2 8h4.2a2.8 2.8 0 0 1 5.6 0H16M9 2v2M9 12v2" />
                {:else}
                  <path d="M2 8h14M9 2v3.2M9 10.8V14" />
                {/if}
              </svg>
            </button>
            <button
              type="button"
              class="cb-split-more"
              class:open={hopMenuOpen}
              disabled={connStyle === "fill"}
              aria-label="Line hops style"
              aria-expanded={hopMenuOpen}
              onclick={() => {
                const next = !hopMenuOpen;
                closeWirePopovers();
                hopMenuOpen = next;
              }}
            >
              <svg viewBox="0 0 6 16" width="6" height="16" aria-hidden="true">
                <circle cx="3" cy="4" r="1.15" fill="currentColor" stroke="none" />
                <circle cx="3" cy="8" r="1.15" fill="currentColor" stroke="none" />
                <circle cx="3" cy="12" r="1.15" fill="currentColor" stroke="none" />
              </svg>
            </button>
          </div>
          {#if hopMenuOpen}
            <div class="cb-hop-pop" role="listbox" aria-label="Line hop style" use:keepOnScreen>
              <span class="cb-hop-caret" aria-hidden="true"></span>
              <button
                type="button"
                class="cb-hop-opt"
                class:on={conn.hopStyle === "arc"}
                role="option"
                aria-selected={conn.hopStyle === "arc"}
                aria-label="Arc hop"
                use:barTip={{ label: "Arc hop", inPopover: true }}
                onclick={() => {
                  editor.setConnector({ jump: true, hopStyle: "arc" as ConnectorHopStyle });
                  hopMenuOpen = false;
                }}
              >
                <svg viewBox="0 0 18 16" width="18" height="16" aria-hidden="true">
                  <path d="M2 8h4.2a2.8 2.8 0 0 1 5.6 0H16M9 2v2M9 12v2" />
                </svg>
              </button>
              <button
                type="button"
                class="cb-hop-opt"
                class:on={conn.hopStyle !== "arc"}
                role="option"
                aria-selected={conn.hopStyle !== "arc"}
                aria-label="Gap hop"
                use:barTip={{ label: "Gap hop", inPopover: true }}
                onclick={() => {
                  editor.setConnector({ jump: true, hopStyle: "gap" as ConnectorHopStyle });
                  hopMenuOpen = false;
                }}
              >
                <svg viewBox="0 0 18 16" width="18" height="16" aria-hidden="true">
                  <path d="M2 8h14M9 2v3.2M9 10.8V14" />
                </svg>
              </button>
            </div>
          {/if}
        </div>
        <span class="csep"></span>
        <button
          class="cbtn sm"
          class:active={conn.routing === "elbow"}
          aria-pressed={conn.routing === "elbow"}
          aria-label="Elbow"
          use:barTip={"Elbow"}
          onclick={() => setRouting(conn.routing === "elbow" ? "straight" : "elbow")}
        >
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <path d="M3.5 12.5V9.5a1.5 1.5 0 0 1 1.5-1.5h6a1.5 1.5 0 0 0 1.5-1.5v-3" />
            <circle cx="3.5" cy="12.5" r="1.4" fill="currentColor" stroke="none" />
            <circle cx="12.5" cy="3.5" r="1.4" fill="currentColor" stroke="none" />
          </svg>
        </button>
      {/if}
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
            use:barTip={"Text size {t.label}"}
            onclick={() => editor.setFont({ size: t.size })}
          >
            {t.label}
          </button>
        {/each}
      </div>
      <span class="csep"></span>
    {/if}
    {#if !(info.wire && (textMode || info.editingWire || (info.wire.kind === "table" && info.tableTarget))) && !((info.shapes || info.conn) && (textMode || info.editingShape || info.editingConn))}
      <span class="csep"></span>
      <button
        class="cbtn"
        aria-label={info.conn ? "Add like this" : "Duplicate"}
        use:barTip={info.conn ? { label: "Add like this" } : { label: "Duplicate", keys: [MOD_KEY, "D"] }}
        onclick={() => editor.duplicate()}
      >
        <Copy size={16} />
      </button>
    {/if}
    {#if (info.wire && (textMode || info.editingWire) && info.wire.kind !== "table") || ((info.shapes || info.conn) && (textMode || info.editingShape || info.editingConn))}
      <!-- Text editing toolbar has no trailing actions -->
    {:else if info.shapes || info.conn || info.wire}
      <span class="csep"></span>
      <div class="pal-wrap">
        <button
          class="cbtn"
          class:open={moreOpen}
          aria-label="More"
          aria-expanded={moreOpen}
          use:barTip={{ label: "More", keys: ["Right-click"] }}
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
            use:barTip={"Colour"}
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
        use:barTip={{ label: "Bring to front", keys: ["]"] }}
        onclick={() => editor.reorder("front")}
      >
        <BringToFront size={17} />
      </button>
      <button
        class="cbtn"
        aria-label="Send to back"
        use:barTip={{ label: "Send to back", keys: ["["] }}
        onclick={() => editor.reorder("back")}
      >
        <SendToBack size={17} />
      </button>
      {#if info.grouped}
        <button
          class="cbtn"
          aria-label="Ungroup"
          use:barTip={{ label: "Ungroup", keys: [MOD_KEY, "⇧G"] }}
          onclick={() => editor.ungroup()}
        >
          <Ungroup size={17} />
        </button>
      {:else if info.count > 1}
        <button
          class="cbtn"
          aria-label="Group"
          use:barTip={{ label: "Group", keys: [MOD_KEY, "G"] }}
          onclick={() => editor.group()}
        >
          <Group size={17} />
        </button>
      {/if}
      <button
        class="cbtn"
        aria-label={info.locked ? "Unlock" : "Lock"}
        use:barTip={{ label: "Lock", keys: [MOD_KEY, "⇧L"] }}
        onclick={() => editor.toggleLock()}
      >
        {#if info.locked}<Lock size={17} />{:else}<LockOpen size={17} />{/if}
      </button>
      <button
        class="cbtn"
        aria-label="Delete"
        use:barTip={{ label: "Delete", keys: ["⌫"] }}
        onclick={() => editor.deleteSelection()}
      >
        <Trash2 size={17} />
      </button>
      <span class="csep"></span>
      <button
        class="cbtn"
        aria-label="Deselect"
        use:barTip={{ label: "Deselect", keys: ["Esc"] }}
        onclick={() => editor.scene.setSelection([])}
      >
        <X size={17} />
      </button>
    {/if}
  </div>
{/if}

<BarTooltip />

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
  .pal-wrap {
    position: relative;
  }
  :global(.palette.up),
  :global(.more.up) {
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
  .seg.group {
    background: rgba(255, 255, 255, 0.08);
    border-radius: 6px;
    padding: 0;
    gap: 0;
  }
  .seg.group .cbtn {
    border-radius: 6px;
  }
  .palette.shapes {
    grid-template-columns: repeat(4, 34px);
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
  :global(.cb-shape-pop.up) {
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

  .shape-grid-13 {
    grid-template-columns: repeat(4, 34px);
    gap: 4px;
    padding: 8px;
  }
  .cb-split {
    display: inline-flex;
    align-items: center;
    height: 30px;
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.08);
    overflow: hidden;
  }
  .cb-split.disabled {
    opacity: 0.4;
  }
  .cb-split-main,
  .cb-split-more {
    height: 30px;
    border: 0;
    background: transparent;
    color: #ffffff;
    display: inline-grid;
    place-items: center;
    cursor: pointer;
    transition: background 0.1s ease;
  }
  .cb-split-main {
    min-width: 30px;
    padding: 0 6px;
  }
  .cb-split-more {
    width: 16px;
    padding: 0;
    border-left: 1px solid rgba(255, 255, 255, 0.12);
  }
  .cb-split-main:hover:not(:disabled):not(.active),
  .cb-split-more:hover:not(:disabled),
  .cb-split-more.open {
    background: var(--cb-hover);
  }
  .cb-split-main.active {
    background: var(--cb-active);
    color: #ffffff;
  }
  .cb-split-main:disabled,
  .cb-split-more:disabled {
    cursor: default;
  }
  .cb-split-main svg,
  .cb-split-more svg,
  .cb-hop-opt svg {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.7;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .cb-swap-btn {
    min-width: 22px;
    padding: 0 3px;
    color: #c5d1dc;
  }
  .cb-swap-btn:hover {
    color: #ffffff;
  }
  .cb-hop-pop {
    position: absolute;
    bottom: calc(100% + 10px);
    left: 50%;
    transform: translateX(-50%);
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 6px;
    border-radius: 9px;
    background: var(--cb-bg);
    box-shadow:
      0 10px 28px rgba(10, 18, 26, 0.45),
      0 0 0 1px rgba(255, 255, 255, 0.06);
    z-index: 30;
  }
  .cb-hop-caret {
    position: absolute;
    bottom: -4px;
    left: 50%;
    width: 8px;
    height: 8px;
    background: var(--cb-bg);
    transform: translateX(-50%) rotate(45deg);
    border-radius: 1px;
  }
  .cb-hop-opt {
    width: 34px;
    height: 32px;
    padding: 0;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: #ffffff;
    display: grid;
    place-items: center;
    cursor: pointer;
  }
  .cb-hop-opt:hover:not(.on) {
    background: var(--cb-hover);
  }
  .cb-hop-opt.on {
    background: var(--cb-active);
  }
</style>
