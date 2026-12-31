<script lang="ts">
  import BarIcon from "./contextbar/BarIcon.svelte";
  import AlignIcon, { type AlignIconName } from "./contextbar/AlignIcon.svelte";
  import {
    selectionFilterCount,
    selectionFilterSections,
    type FilterEntry,
  } from "../lib/canvas/selectionFilter";
  import { cssZoomRatio, toCssPx, uiZoomTick } from "../lib/uiZoom";
  import {
    BringToFront,
    SendToBack,
    Group,
    Ungroup,
    Lock,
    LockOpen,
    Trash2,
    X,
    Funnel,
    Unplug,
    ChevronDown,
  } from "@lucide/svelte";
  import type { Editor } from "../lib/canvas/editor";
  import type { MindNodeElement } from "../lib/canvas/types";
  import { flatten } from "../lib/canvas/connectors";
  import { worldRectToScreen } from "../lib/canvas/camera";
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
  import { normaliseUrl } from "../lib/canvas/arrange";
  import { mindAddDotScreen, mindLayoutOf } from "../lib/canvas/mindmap";
  import {
    align,
    arrangeUnitCount,
    copyStyle,
    distribute,
    hasCopiedStyle,
    pasteStyle,
    snapToGrid,
    wrapInSection,
    type AlignKind,
  } from "../lib/canvas/arrange";
  import { deleteKeepingConnections, saveAsDefaultStyle, setBoardThumbnail } from "../lib/canvas/menu";
  import { copyPng, copyText } from "../lib/canvas/exportImage";
  import { mermaidOf, textOf } from "../lib/canvas/menu";
  import { STICKY_COLOURS } from "../lib/canvas/elements";
  import { LOREM_TEXT_SIZES, TEXT_SIZES, TEXT_SIZES_ALL } from "../lib/canvas/text";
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
    Side,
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
    buttonVariantPatch,
    buttonVariant,
    isWireDisabled,
    removeTabPatch,
    tabItemsOf,
    tableColsPatch,
    tableRowsOf,
    tableRowsPatch,
    wireFillStyleOf,
    wireHasLabel,
    wireLabelRect,
    wireShapeOf,
    wireSizeOf,
    wireSizePatch,
    wireStateOf,
    tagBoundsForText,
    tooltipArrowSideOf,
    tooltipBoundsForText,
    wireTableStyleOf,
  } from "../lib/canvas/wireframe";

  let { editor, version }: { editor: Editor; version: number } = $props();

  let barEl: HTMLDivElement | undefined = $state();

  let paletteOpen = $state(false);
  let mindIconOpen = $state(false);
  let mindLinkOpen = $state(false);
  let mindLinkInput: HTMLInputElement | undefined = $state();
  $effect(() => {
    if (mindLinkOpen) {
      mindLinkInput?.focus();
      mindLinkInput?.select();
    }
  });
  let mindLinkDraft = $state("");
  let shapeOpen = $state(false);
  let moreOpen = $state(false);
  let filterOpen = $state(false);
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
  const TOOLTIP_ARROW_OPTIONS = [
    { id: "top", label: "Top" },
    { id: "right", label: "Right" },
    { id: "bottom", label: "Bottom" },
    { id: "left", label: "Left" },
  ] as const;
  const LOREM_SIZE_OPTIONS = LOREM_TEXT_SIZES.map((s) => ({ id: s.id, label: s.label }));
  function loremSizeIdOf(px: number): string {
    let best: (typeof LOREM_TEXT_SIZES)[number] = LOREM_TEXT_SIZES[2];
    let bestDiff = Infinity;
    for (const s of LOREM_TEXT_SIZES) {
      const d = Math.abs(s.size - px);
      if (d < bestDiff) {
        bestDiff = d;
        best = s;
      }
    }
    return best.id;
  }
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
      // Whimsical opens mind map toolbar palettes and menus above the bar (reference 73a).
      const mind = !!node.closest(".contextbar.mind");
      if (mind) {
        const trigger = node.offsetParent instanceof HTMLElement ? node.offsetParent : node.parentElement;
        const top = trigger?.getBoundingClientRect().top ?? r.bottom;
        if (top - r.height - 10 > 8) {
          node.classList.add("up");
          return;
        }
      }
      if (r.bottom > window.innerHeight - 8 && r.top - r.height > 8) node.classList.add("up");
    };
    place();
    return {};
  }

  function anyPopoverOpen(): boolean {
    return (
      paletteOpen ||
      shapeOpen ||
      moreOpen ||
      filterOpen ||
      !!arrowMenu ||
      hopMenuOpen ||
      shapeIconOpen ||
      connColorOpen ||
      wireIconOpen ||
      wireStateOpen ||
      wireShapeOpen ||
      sizeMenuOpen ||
      textSizeOpen ||
      mindIconOpen ||
      mindLinkOpen
    );
  }
  /**
   * One popover at a time (Whimsical): pressing any other control of the bar closes the open one,
   * e.g. the Avatar icon picker closes when the outline is switched to dotted. Presses inside the
   * open popover, or on the button that opened it (which toggles it), leave it alone.
   */
  function onBarPointerDown(e: PointerEvent) {
    if (!anyPopoverOpen()) return;
    const t = e.target as HTMLElement | null;
    if (!t) return;
    if (
      t.closest(
        '[role="menu"], [role="listbox"], [role="dialog"], .palette, .more, .size-pop, .cb-shape-pop, .cb-hop-pop, .cb-icon-picker, .cb-color-pop, .cb-state-menu, .ah-pop',
      )
    )
      return;
    const btn = t.closest("button");
    if (btn && (btn.classList.contains("open") || btn.getAttribute("aria-expanded") === "true")) return;
    closeWirePopovers();
    filterOpen = false;
  }
  function closeWirePopovers() {
    mindIconOpen = false;
    mindLinkOpen = false;
    paletteOpen = false;
    moreOpen = false;
    wireIconOpen = false;
    wireStateOpen = false;
    wireShapeOpen = false;
    sizeMenuOpen = false;
    textSizeOpen = false;
    shapeOpen = false;
    shapeIconOpen = false;
    hopMenuOpen = false;
    connColorOpen = false;
    arrowMenu = null;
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
    editor.updateSelected("Colour", (e) => {
      // Diagram shapes keep their style (a transparent shape stays transparent).
      if (e.type === "shape") {
        const next = applyShapeStyle(hex, shapeStyleModeOf(e.style), isShapeTransparent(e.style));
        return { style: { ...next, strokeWidth: e.style.strokeWidth, opacity: e.style.opacity } };
      }
      return { style: { ...e.style, stroke: hex, fill: hex } };
    });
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
      filterOpen = false;
      textMode = false;
      barTooltipState.hideAll();
    }
    lastSelectionKey = key;
  });

  /** Objects align / distribute act on: groups count once, connectors not at all. */
  const filterInfo = $derived.by(() => {
    void version;
    const sel = editor.scene.selected();
    return { count: selectionFilterCount(sel), sections: selectionFilterSections(sel) };
  });
  function applyFilter(entry: FilterEntry) {
    filterOpen = false;
    editor.scene.setSelection(entry.ids);
  }

  const alignUnits = $derived.by(() => {
    void version;
    return arrangeUnitCount(editor);
  });
  const ALIGN_H: [AlignIconName, AlignKind, string, string][] = [
    ["left", "left", "Align left", "A"],
    ["center", "center", "Center horizontally", "H"],
    ["right", "right", "Align right", "D"],
  ];
  const ALIGN_V: [AlignIconName, AlignKind, string, string][] = [
    ["top", "top", "Align top", "W"],
    ["middle", "middle", "Center vertically", "V"],
    ["bottom", "bottom", "Align bottom", "S"],
  ];

  const info = $derived.by(() => {
    void version;
    const sel = editor.scene.selected();
    const rawBounds = editor.selectionScreenBounds();
    // a component label sits above the component: the bar sits above the label too.
    // Whimsical leaves a 20 px gap between the toolbar and the top of the label (reference item 17).
    const labelRect =
      sel.length === 1 && rawBounds && sel[0]!.type === "wire" && sel[0]!.showLabel
        ? wireLabelRect(sel[0]! as WireElement)
        : null;
    const labelTop = labelRect ? worldRectToScreen(editor.camera, labelRect).y : null;
    const b =
      rawBounds && labelTop !== null && labelTop < rawBounds.y
        ? { ...rawBounds, y: labelTop, h: rawBounds.h + rawBounds.y - labelTop }
        : rawBounds;
    if (!b || sel.length === 0 || editor.isTransforming || editor.interactionKind === "marquee") return null;
    const first = sel[0]!;
    const colour = PALETTE.find((p) => p.stroke === first.style.stroke) ?? PALETTE[0]!;
    const kind: ShapeStyleKind = styleKindOf(first.style);
    const grouped = sel.some((e) => e.groupIds.length > 0);
    const locked = sel.every((e) => e.locked);
    // above the selection; below it when there is no room; kept on screen for very tall selections
    const mindOnly = sel.every((e) => e.type === "mindnode");
    // With CSS zoom (browser build) the bar is taller or shorter in viewport pixels: use its measured
    // height so it keeps the same gap and stays on screen. At 100% the original offsets are kept.
    const zrV = (void $uiZoomTick, cssZoomRatio());
    const scaled = zrV !== 1 && !!barEl;
    const barH = scaled ? barEl!.offsetHeight * zrV : 42;
    const gap = 28;
    // Unlabeled components keep the usual gap (30 px at 100%). A labeled component uses
    // Whimsical's 20 px gap above the top of the label.
    const measuredBarH = barEl ? barEl.offsetHeight * zrV : 40;
    const aboveOffset = mindOnly
      ? measuredBarH + 16
      : labelTop !== null
        ? measuredBarH + 20
        : scaled
          ? barH + gap
          : 70;
    // 16 px above the selected node, as in Whimsical. Sibling rows are closer together than the
    // bar is tall, so when that spot would hide a neighbouring node's label (making it
    // unclickable), the bar moves just above that neighbour; failing that, just below the node,
    // clear of the bottom sibling dot, or just below the neighbour it would hide there.
    // Near the top of the screen it flips below the node.
    const mindBelow = Math.min(b.y + b.h + 44, editor.viewport.h - (scaled ? barH + 22 : 64));
    const mindAbove = b.y - aboveOffset;
    const barWGuess = barEl ? barEl.offsetWidth * zrV : 420;
    const barLeftGuess = b.x + b.w / 2 - barWGuess / 2;
    const selIds = new Set(sel.map((e) => e.id));
    let others = editor.scene
      .ordered()
      .filter((el) => el.type === "mindnode" && !el.hidden && !selIds.has(el.id))
      .map((el) => worldRectToScreen(editor.camera, el));
    const allOthers = others;
    others = others.filter((r) => r.x < barLeftGuess + barWGuess && r.x + r.w > barLeftGuess);
    const hits = (topY: number) =>
      others.filter((r) => r.y < topY + measuredBarH + 4 && r.y + r.h > topY - 4);
    let mindTop = mindAbove;
    let mindShift: number | null = null;
    // Near the top: just below the node. If a sibling sits there, slide the bar sideways
    // instead of pushing it below the whole map, so it stays next to the node.
    const placeBelow = () => {
      mindTop = mindBelow;
      if (!hits(mindTop).length) return;
      const band = allOthers.filter((r) => r.y < mindTop + measuredBarH + 4 && r.y + r.h > mindTop - 4);
      const candidates = [
        Math.min(...band.map((r) => r.x)) - 12 - barWGuess,
        Math.max(...band.map((r) => r.x + r.w)) + 12,
      ];
      const fits = (l: number) =>
        l >= 80 &&
        l + barWGuess <= editor.viewport.w - 12 &&
        !allOthers.some(
          (r) =>
            r.x < l + barWGuess &&
            r.x + r.w > l &&
            r.y < mindTop + measuredBarH + 4 &&
            r.y + r.h > mindTop - 4,
        );
      const side = candidates.find(fits);
      if (side !== undefined) mindShift = side;
      else {
        const belowHits = hits(mindTop);
        if (belowHits.length)
          mindTop = Math.min(
            Math.max(...belowHits.map((r) => r.y + r.h)) + 12,
            editor.viewport.h - (scaled ? barH + 22 : 64),
          );
      }
    };
    // Whimsical keeps the mind map toolbar 16 px above the selected node, even when that
    // overlaps the sibling label above it (reference 72a / 73a). Climbing above neighbours
    // pushed the branch toolbar far from the node, which is what the user objected to.
    // Only flip below the node when there is no room above it on screen.
    if (mindAbove < 56) {
      placeBelow();
    }
    if (mindOnly) {
      // Never hide the selected node's own quick-add dots (e.g. the root's "above" dot in vertical layout).
      const dots: { x: number; y: number }[] = [];
      for (const n of sel as MindNodeElement[]) {
        const layout = mindLayoutOf(editor.scene.data.elements, n);
        const hasKids = editor.scene.ordered().some((e) => e.type === "mindnode" && e.parentId === n.id);
        for (const kind of ["child", "child-left", "sibling"] as const) {
          const pt = mindAddDotScreen(editor.camera, n, kind, hasKids, layout);
          if (pt) dots.push(pt);
        }
      }
      const halfW = barWGuess / 2;
      const cx = b.x + b.w / 2;
      const dotHit = (topY: number) =>
        dots.filter(
          (d) =>
            d.x >= cx - halfW - 14 &&
            d.x <= cx + halfW + 14 &&
            d.y >= topY - 14 &&
            d.y <= topY + measuredBarH + 14 &&
            mindShift === null,
        );
      const above = dotHit(mindTop).filter((d) => d.y < b.y);
      if (above.length && mindTop < b.y) {
        mindTop = Math.min(...above.map((d) => d.y)) - 16 - measuredBarH;
        if (mindTop < 56) mindTop = mindBelow;
      }
      const below = dotHit(mindTop).filter((d) => d.y > b.y + b.h);
      if (below.length && mindTop > b.y) {
        mindTop = Math.min(
          Math.max(...below.map((d) => d.y)) + 16,
          editor.viewport.h - (scaled ? barH + 22 : 64),
        );
      }
    }
    let top = mindOnly
      ? mindTop
      : b.y - aboveOffset >= 56
        ? b.y - aboveOffset
        : Math.min(b.y + b.h + gap, editor.viewport.h - (scaled ? barH + 22 : 64));
    // The 460px-wide assumption holds at 100%; with CSS zoom (browser build) the bar is wider or
    // narrower in viewport pixels, so centre it on its measured width instead.
    const zr = (void $uiZoomTick, cssZoomRatio());
    // Centre on the measured width: multi-selection bars with align buttons are much wider than 460 px.
    const measuredW = barEl ? barEl.offsetWidth : 0;
    const barW = measuredW ? measuredW * zr : 460;
    const rightLimit = editor.openNoteId ? Math.max(240, editor.viewport.w - 456 * zr) : editor.viewport.w;
    let left = measuredW
      ? Math.max(80, Math.min(rightLimit - barW - (editor.openNoteId ? 0 : 60), b.x + b.w / 2 - barW / 2))
      : Math.max(80, Math.min(rightLimit - (editor.openNoteId ? 460 : 560), b.x + b.w / 2 - 230));
    if (mindOnly && mindShift !== null) left = mindShift;
    // Keep an upward connection and its arrowhead visible: move the bar when it would hide
    // the preview or the existing connector above the selected element.
    if (!mindOnly && sel.length === 1 && first.type !== "connector" && top < b.y) {
      const activeConnection = editor.activeQuickConnection();
      const connections: ConnectorElement[] =
        activeConnection && activeConnection.start.id === first.id ? [activeConnection] : [];
      for (const id of editor.scene.connectorsOf(first.id)) {
        const con = editor.scene.get(id);
        if (con?.type === "connector" && con.start.id !== con.end.id) connections.push(con);
      }
      const cam = editor.camera;
      const height = (barEl?.offsetHeight || 42) * zrV;
      const covered = (l: number, t: number, con: ConnectorElement) => {
        const minX = l - 4,
          maxX = l + barW + 4,
          minY = t - 4,
          maxY = t + height + 4;
        const pts = flatten(con).map((p) => ({ x: p.x * cam.zoom + cam.ox, y: p.y * cam.zoom + cam.oy }));
        for (let k = 1; k < pts.length; k++) {
          const p = pts[k - 1]!,
            q = pts[k]!;
          if (Math.max(p.x, q.x) < minX || Math.min(p.x, q.x) > maxX) continue;
          if (Math.max(p.y, q.y) < minY || Math.min(p.y, q.y) > maxY) continue;
          // Quick-add connectors are elbow routes made of horizontal and vertical segments.
          // For other routes, require the diagonal to cross the bar as well.
          if (p.x === q.x || p.y === q.y) return true;
          const slope = (q.y - p.y) / (q.x - p.x);
          const x1 = Math.max(minX, Math.min(p.x, q.x));
          const x2 = Math.min(maxX, Math.max(p.x, q.x));
          const y1 = p.y + slope * (x1 - p.x);
          const y2 = p.y + slope * (x2 - p.x);
          if (Math.max(y1, y2) >= minY && Math.min(y1, y2) <= maxY) return true;
        }
        return false;
      };
      const upward = connections.filter(
        (con) => con.start.id === first.id && con.start.side === "top" && con.end.id !== null,
      );
      if (upward.some((con) => covered(left, top, con))) {
        const candidates = [{ left, top: b.y + b.h + gap }];
        for (const con of upward) {
          const target = con.end.id ? editor.scene.get(con.end.id) : undefined;
          if (target)
            candidates.push({
              left,
              top: target.y * cam.zoom + cam.oy - height - gap,
            });
        }
        const middle = b.y + b.h / 2 - height / 2;
        candidates.push({ left: b.x + b.w + gap, top: middle }, { left: b.x - barW - gap, top: middle });
        // Side positions must leave room for the whole bar on screen.
        const visible = candidates.filter(
          (p) =>
            p.top >= 56 &&
            p.top + height <= editor.viewport.h - 22 &&
            p.left >= 60 &&
            p.left + barW <= rightLimit - 12,
        );
        const score = (p: { left: number; top: number }) =>
          connections.reduce(
            (n, con) => n + (covered(p.left, p.top, con) ? (con === activeConnection ? 10 : 1) : 0),
            0,
          );
        let best: { left: number; top: number } | undefined;
        let bestScore = Infinity;
        for (const p of visible) {
          const n = score(p);
          if (n < bestScore) {
            best = p;
            bestScore = n;
          }
        }
        if (best) {
          top = best.top;
          left = best.left;
        }
      }
    }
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
    const mindNodes = only === "mindnode" ? (sel as MindNodeElement[]) : [];
    const mindIcon = mindNodes.some((e) => !!e.icon);
    const mindRoot = mindNodes.length > 0 && mindNodes.every((e) => !e.parentId) ? mindNodes[0]! : null;
    const mindBranch = mindNodes.length > 0 && mindNodes.some((e) => !!e.parentId) ? mindNodes[0]! : null;
    const mindHasKids =
      mindNodes.length === 1 &&
      editor.scene.ordered().some((e) => e.type === "mindnode" && e.parentId === mindNodes[0]!.id);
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
      mindRoot,
      mindBranch,
      mindHasKids,
      mindNodes,
      mindOnly,
      size: fontEl?.font.size ?? null,
      fill: first.style.fill,
      editingWire: !!editingWire,
      editPart: editor.editPart,
      tableTarget: editor.tableTarget,
      // one element (not a connector or a note card) carrying an attached note
      hasNote:
        sel.length === 1 &&
        first.type !== "connector" &&
        first.type !== "note" &&
        !!first.note &&
        !first.locked,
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
        wireShapeOpen ||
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
        info.wire.kind === "circle" ||
        info.wire.kind === "video" ||
        info.wire.kind === "tag" ||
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
    class="contextbar"
    class:mind={info.mindOnly}
    style:top="{toCssPx(info.top, $uiZoomTick)}px"
    style:left="{toCssPx(info.left, $uiZoomTick)}px"
    role="toolbar"
    aria-label="Selection"
    onpointerdowncapture={onBarPointerDown}
    onmousedown={(e) => {
      if ((e.target as HTMLElement).tagName !== "INPUT") e.preventDefault();
    }}
  >
    {#snippet filterControl()}
      {#if info.count > 1}
        <div class="pal-wrap filter-wrap">
          <button
            class="cbtn filter-btn"
            class:open={filterOpen}
            aria-label="Filter selection"
            aria-expanded={filterOpen}
            use:barTip={"Filter selection"}
            onclick={() => {
              filterOpen = !filterOpen;
              moreOpen = false;
              closeWirePopovers();
              paletteOpen = false;
            }}
          >
            <Funnel size={16} strokeWidth={1.8} />
            <span class="filter-count">{filterInfo.count}</span>
            <ChevronDown size={10} strokeWidth={2.2} class="filter-caret" />
          </button>
          {#if filterOpen}
            <div class="more filter-menu" role="menu" aria-label="Filter selection" use:keepOnScreen>
              {#each filterInfo.sections as section (section.title)}
                <div class="filter-title">{section.title}</div>
                {#each section.entries as entry (entry.id)}
                  <button role="menuitem" onclick={() => applyFilter(entry)}>
                    <span class="filter-row">
                      {#if entry.swatch}
                        <span class="filter-dot" style:background={entry.swatch}></span>
                      {:else if entry.icon === "connector"}
                        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" class="filter-ico">
                          <path d="M2 12c4 0 3-8 7-8h4" /><path d="m11 2 2.5 2L11 6" />
                        </svg>
                      {:else if entry.icon === "group"}
                        <Group size={14} strokeWidth={1.7} />
                      {:else}
                        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" class="filter-ico">
                          <rect x="2" y="3.5" width="12" height="9" rx="1.5" />
                        </svg>
                      {/if}
                      <span>{entry.label}</span>
                    </span>
                    <span class="filter-badge">{entry.count}</span>
                  </button>
                {/each}
              {/each}
            </div>
          {/if}
        </div>
      {/if}
    {/snippet}
    {#snippet arrangeControls()}
      {#if info.grouped && info.count > 1 && alignUnits < 2}
        <!-- A selected group is one object: Whimsical shows Ungroup instead of the align buttons -->
        <span class="csep"></span>
        <button
          class="cbtn"
          aria-label="Ungroup"
          use:barTip={{ label: "Ungroup", keys: [MOD_KEY, "⇧G"] }}
          onclick={() => editor.ungroup()}
        >
          <Ungroup size={18} strokeWidth={1.67} />
        </button>
      {/if}
      {#if alignUnits >= 2 && !(info.wire && (textMode || info.editingWire)) && !((info.shapes || info.conn) && (textMode || info.editingShape || info.editingConn))}
        <!-- Whimsical multi-selection bar: Group | align horizontal | align vertical | distribute -->
        <span class="csep"></span>
        {#if info.grouped}
          <button
            class="cbtn"
            aria-label="Ungroup"
            use:barTip={{ label: "Ungroup", keys: [MOD_KEY, "⇧G"] }}
            onclick={() => editor.ungroup()}
          >
            <Ungroup size={18} strokeWidth={1.67} />
          </button>
        {:else}
          <button
            class="cbtn"
            aria-label="Group"
            use:barTip={{ label: "Group", keys: [MOD_KEY, "G"] }}
            onclick={() => editor.group()}
          >
            <Group size={18} strokeWidth={1.67} />
          </button>
        {/if}

        <div class="seg group align-seg" role="group" aria-label="Align horizontally">
          {#each ALIGN_H as [icon, kind, label, key] (kind)}
            <button
              class="cbtn sm"
              aria-label={label}
              use:barTip={{ label, keys: [ALT_KEY, key] }}
              onclick={() => align(editor, kind)}
            >
              <AlignIcon name={icon} />
            </button>
          {/each}
        </div>
        <div class="seg group align-seg" role="group" aria-label="Align vertically">
          {#each ALIGN_V as [icon, kind, label, key] (kind)}
            <button
              class="cbtn sm"
              aria-label={label}
              use:barTip={{ label, keys: [ALT_KEY, key] }}
              onclick={() => align(editor, kind)}
            >
              <AlignIcon name={icon} />
            </button>
          {/each}
        </div>
        {#if alignUnits >= 3}
          <div class="seg group align-seg" role="group" aria-label="Distribute">
            <button
              class="cbtn sm"
              aria-label="Distribute horizontally"
              use:barTip={"Distribute horizontally"}
              onclick={() => distribute(editor, "h")}
            >
              <AlignIcon name="dist-h" />
            </button>
            <button
              class="cbtn sm"
              aria-label="Distribute vertically"
              use:barTip={"Distribute vertically"}
              onclick={() => distribute(editor, "v")}
            >
              <AlignIcon name="dist-v" />
            </button>
          </div>
        {/if}
      {/if}
    {/snippet}
    {#if info.shapes && info.shapeEl}
      {@const sh = info.shapeEl}
      {#if !(info.editingShape || textMode)}{@render filterControl()}{/if}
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
          <X size={20} strokeWidth={1.5} />
        </button>
        <span class="csep"></span>
        <div class="seg" role="group" aria-label="Text size">
          <button
            class="cbtn sm"
            aria-label="Decrease text size"
            use:barTip={{ label: "Decrease text size", keys: [MOD_KEY, ALT_KEY, "-"] }}
            onclick={() => stepGenericTextSize(sh.font.size, -1)}
          >
            <BarIcon name="minus" />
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
              <span class="btn-corner" aria-hidden="true"></span>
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
            <BarIcon name="plus" />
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
          <BarIcon name="bold" />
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
              <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                {#if al === "left"}<path d="M4 6h16M4 12h11M4 18h16" />
                {:else if al === "center"}<path d="M4 6h16M6.5 12h11M4 18h16" />
                {:else}<path d="M4 6h16M9 12h11M4 18h16" />{/if}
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
              <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                {#if va === "top"}<path d="M5 4h14M12 8v12M8.5 11.5 12 8l3.5 3.5" />
                {:else if va === "middle"}<path
                    d="M5 12h14M12 3v5M8.5 4.5 12 8l3.5-3.5M12 21v-5M8.5 19.5 12 16l3.5 3.5"
                  />
                {:else}<path d="M5 20h14M12 4v12M8.5 12.5 12 16l3.5-3.5" />{/if}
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
          <BarIcon name="text" />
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
            <BarIcon name="shapes" />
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
            <span class="swatch solid" style:background={info.shapeColorHex}></span>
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
              <BarIcon name={k === "fill" ? "fill" : k === "outline" ? "outline" : "dash"} />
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
          <BarIcon name="transparent" />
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
            <BarIcon name="icons" />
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
          <BarIcon name="rotate" />
        </button>
      {/if}
    {:else if info.sticky}
      <div class="pal-wrap">
        <button
          class="cbtn"
          class:open={paletteOpen}
          aria-expanded={paletteOpen}
          aria-label="Colour"
          onclick={() => (paletteOpen = !paletteOpen)}
        >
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
          <BarIcon name="back" />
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
            <BarIcon name="bold" />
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
          <BarIcon name="text" />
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
              editor.updateSelected("Button style", (e) =>
                e.type === "wire" ? buttonVariantPatch(e, "solid") : {},
              )}
          >
            <BarIcon name="fill" />
          </button>
          <button
            class="cbtn sm"
            class:active={bv === "outline"}
            role="radio"
            aria-checked={bv === "outline"}
            aria-label="Outline"
            use:barTip={"Outline"}
            onclick={() =>
              editor.updateSelected("Button style", (e) =>
                e.type === "wire" ? buttonVariantPatch(e, "outline") : {},
              )}
          >
            <BarIcon name="outline" />
          </button>
          <button
            class="cbtn sm"
            class:active={bv === "text"}
            role="radio"
            aria-checked={bv === "text"}
            aria-label="Link"
            use:barTip={"Link"}
            onclick={() =>
              editor.updateSelected("Button style", (e) =>
                e.type === "wire" ? buttonVariantPatch(e, "text") : {},
              )}
          >
            <BarIcon name="link" />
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
            <span class="swatch solid" style:background={wireColour(wire)}></span>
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
              <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
                {#each ICON_PATHS[wire.icon] ?? [] as d (d)}
                  <path {d} />
                {/each}
              </svg>
            {:else}
              <BarIcon name="icons" />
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
            <BarIcon name="back" />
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
              <BarIcon name="bold" />
            </button>
          {/if}
        {:else}
          <button
            class="cbtn txt big"
            aria-label="Add text"
            use:barTip={{ label: "Add text", keys: ["Enter"] }}
            onclick={() => editor.startEditing(wire.id, "text")}
          >
            <BarIcon name="text" />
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
            <BarIcon name="label" />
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
                <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
                  {#each ICON_PATHS[wire.icon] ?? [] as d (d)}
                    <path {d} />
                  {/each}
                </svg>
              {:else}
                <BarIcon name="icons" />
              {/if}
              <span class="btn-corner" aria-hidden="true"></span>
            </button>
            {#if wireIconOpen}
              <IconPicker
                value={wire.icon}
                showSideToggle={false}
                onSelect={(name) => editor.updateSelected("Icon", () => ({ icon: name }))}
                onRemove={() =>
                  editor.updateSelected("Icon", () => ({ icon: wire.kind === "video" ? "" : undefined }))}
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
            <BarIcon name="back" />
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
            <BarIcon name="bold" />
          </button>
        {:else}
          <button
            class="cbtn txt big"
            aria-label="Edit options"
            use:barTip={{ label: "Edit options", keys: ["Enter"] }}
            onclick={() => editor.startEditing(wire.id, { dropdown: true })}
          >
            <BarIcon name="text" />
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
            <BarIcon name="label" />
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
            <BarIcon name="back" />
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
            <BarIcon name="bold" />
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
            <BarIcon name="text" />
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
              <span class="swatch solid" style:background={wireColour(wire)}></span>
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
            <BarIcon name="label" />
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
            <span class="swatch solid" style:background={wireColour(wire)}></span>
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
      {:else if wire.kind === "slider" || wire.kind === "progress" || wire.kind === "stars"}
        {#if wire.showLabel}
          <button
            class="cbtn txt big"
            aria-label="Edit label"
            use:barTip={{ label: "Edit label", keys: ["Enter"] }}
            onclick={() => editor.startEditing(wire.id, "label")}
          >
            <BarIcon name="text" />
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
            <span class="swatch solid" style:background={wireColour(wire)}></span>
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
          <BarIcon name="label" />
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
            <BarIcon name="back" />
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
            <BarIcon name="bold" />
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
                <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
                  {#each ICON_PATHS[curTab.icon] ?? [] as d (d)}
                    <path {d} />
                  {/each}
                </svg>
              {:else}
                <BarIcon name="icons" />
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
            <BarIcon name="plus" />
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
              <Trash2 size={18} strokeWidth={1.67} />
            </button>
          {/if}
        {:else}
          <button
            class="cbtn txt big"
            aria-label="Edit tab"
            use:barTip={{ label: "Edit tab", keys: ["Enter"] }}
            onclick={() => editor.startEditing(wire.id, { tab: activeTabOf(wire) })}
          >
            <BarIcon name="text" />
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
              <BarIcon name="tabs-horizontal" />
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
              <BarIcon name="tabs-vertical" />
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
              <span class="swatch solid" style:background={wireColour(wire)}></span>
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
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
              <rect x="4" y="4" width="16" height="16" rx="1.8" /><path d="M4 12h16M12 4v16" />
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
            <BarIcon name="bold" />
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
                <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                  {#if al === "left"}<path d="M4 6h16M4 12h11M4 18h16" />
                  {:else if al === "center"}<path d="M4 6h16M6.5 12h11M4 18h16" />
                  {:else}<path d="M4 6h16M9 12h11M4 18h16" />{/if}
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
              <span class="swatch solid" style:background={curCell.color ?? "#ffffff"}></span>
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
              <BarIcon name="fill" />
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
              <BarIcon name="outline" />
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
                <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
                  {#each ICON_PATHS[curCell.icon] ?? [] as d (d)}
                    <path {d} />
                  {/each}
                </svg>
              {:else}
                <BarIcon name="icons" />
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
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
              <rect x="4" y="4" width="16" height="16" rx="1.8" /><path d="M4 12h16M12 4v16" />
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
              <Trash2 size={18} strokeWidth={1.67} />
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
              <Trash2 size={18} strokeWidth={1.67} />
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
              <span class="swatch solid" style:background={wireColour(wire)}></span>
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
                <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                  {#if opt.id === "plain-header"}
                    <rect x="5" y="5" width="14" height="14" rx="1.8" />
                    <path d="M5 9h14" />
                  {:else if opt.id === "contrasting-header"}
                    <rect x="5" y="5" width="14" height="14" rx="1.8" />
                    <path d="M5.5 9V6.5q0-1 1-1h11q1 0 1 1V9Z" fill="currentColor" stroke="none" />
                    <path d="M5 9h14" />
                  {:else if opt.id === "alternating-rows"}
                    <rect x="5" y="5" width="14" height="14" rx="1.8" />
                    <path d="M5.5 9V6.5q0-1 1-1h11q1 0 1 1V9Z" fill="currentColor" stroke="none" />
                    <path d="M5 13.5h14" />
                  {:else if opt.id === "without-header"}
                    <rect x="5" y="5" width="14" height="14" rx="1.8" />
                  {:else}
                    <rect x="5" y="5" width="14" height="14" rx="1.8" fill="currentColor" stroke="none" />
                  {/if}
                </svg>
              </button>
            {/each}
          </div>
        {/if}
      {:else if wire.kind === "avatar" || wire.kind === "image" || wire.kind === "circle" || wire.kind === "video"}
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
            <BarIcon name="shapes" />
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
            <span class="swatch solid" style:background={wireColour(wire)}></span>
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
              <BarIcon
                name={id === "fill"
                  ? "fill"
                  : id === "outline"
                    ? "outline"
                    : id === "dash"
                      ? "dash"
                      : "transparent"}
              />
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
              <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
                {#each ICON_PATHS[wire.icon] ?? [] as d (d)}
                  <path {d} />
                {/each}
              </svg>
            {:else}
              <BarIcon name="icons" />
            {/if}
            <span class="btn-corner" aria-hidden="true"></span>
          </button>
          {#if wireIconOpen}
            <IconPicker
              value={wire.icon}
              showSideToggle={false}
              onSelect={(name) => editor.updateSelected("Icon", () => ({ icon: name }))}
              onRemove={() =>
                editor.updateSelected("Icon", () => ({ icon: wire.kind === "video" ? "" : undefined }))}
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
            <BarIcon name="line" />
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
            <BarIcon name="line-dash" />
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
            <span class="swatch solid" style:background={wireColour(wire)}></span>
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
            <BarIcon name="back" />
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
            <BarIcon name="bold" />
          </button>
        {:else}
          <button
            class="cbtn txt big"
            aria-label="Add text"
            use:barTip={{ label: "Add text", keys: ["Enter"] }}
            onclick={() => editor.startEditing(wire.id, "text")}
          >
            <BarIcon name="text" />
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
            <BarIcon name="hash" />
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
            <BarIcon name="author" />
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
                <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
                  {#each ICON_PATHS[wire.icon] ?? [] as d (d)}
                    <path {d} />
                  {/each}
                </svg>
              {:else}
                <BarIcon name="icons" />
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
              <span class="swatch solid" style:background={wireColour(wire)}></span>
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
              <BarIcon name="fill" />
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
              <BarIcon name="outline" />
            </button>
          </div>
        {/if}
      {:else if wire.kind === "lorem" || wire.kind === "block"}
        {@const isLorem = wire.kind === "lorem"}
        <SizeStepper
          value={loremSizeIdOf(wire.font.size)}
          options={LOREM_SIZE_OPTIONS}
          open={textSizeOpen}
          ariaLabel="Text size"
          onToggle={() => {
            const next = !textSizeOpen;
            closeWirePopovers();
            textSizeOpen = next;
          }}
          onSelect={(id) => {
            const found = LOREM_TEXT_SIZES.find((t) => t.id === id);
            if (found)
              editor.updateSelected("Text size", () => ({ font: { ...wire.font, size: found.size } }));
            textSizeOpen = false;
          }}
        />
        <span class="csep"></span>
        <button
          class="cbtn txt"
          class:active={!!wire.font.bold}
          aria-pressed={!!wire.font.bold}
          aria-label="Bold"
          use:barTip={{ label: "Bold", keys: [MOD_KEY, "B"] }}
          onclick={() =>
            editor.updateSelected("Bold", () => ({ font: { ...wire.font, bold: !wire.font.bold } }))}
        >
          <BarIcon name="bold" />
        </button>
        <button
          class="cbtn txt"
          class:active={!!wire.font.italic}
          aria-pressed={!!wire.font.italic}
          aria-label="Italic"
          use:barTip={{ label: "Italic", keys: [MOD_KEY, "I"] }}
          onclick={() =>
            editor.updateSelected("Italic", () => ({ font: { ...wire.font, italic: !wire.font.italic } }))}
        >
          <BarIcon name="italic" />
        </button>
        <span class="csep"></span>
        <div class="seg" role="radiogroup" aria-label="Alignment">
          <button
            class="cbtn sm"
            class:active={wire.font.align === "left"}
            role="radio"
            aria-checked={wire.font.align === "left"}
            aria-label="Align to left"
            use:barTip={"Align to left"}
            onclick={() => editor.updateSelected("Align", () => ({ font: { ...wire.font, align: "left" } }))}
          >
            <BarIcon name="align-left" />
          </button>
          <button
            class="cbtn sm"
            class:active={wire.font.align === "center"}
            role="radio"
            aria-checked={wire.font.align === "center"}
            aria-label="Center horizontally"
            use:barTip={"Center horizontally"}
            onclick={() =>
              editor.updateSelected("Align", () => ({ font: { ...wire.font, align: "center" } }))}
          >
            <BarIcon name="align-center" />
          </button>
          <button
            class="cbtn sm"
            class:active={wire.font.align === "right"}
            role="radio"
            aria-checked={wire.font.align === "right"}
            aria-label="Align to right"
            use:barTip={"Align to right"}
            onclick={() => editor.updateSelected("Align", () => ({ font: { ...wire.font, align: "right" } }))}
          >
            <BarIcon name="align-right" />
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
            <span class="swatch solid" style:background={wireColour(wire)}></span>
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
        <div class="seg" role="group" aria-label="Placeholder mode">
          <button
            class="cbtn sm"
            class:active={isLorem}
            aria-pressed={isLorem}
            aria-label={isLorem ? "Lorem Ipsum (Regenerate)" : "Lorem Ipsum"}
            use:barTip={isLorem ? { label: "Lorem Ipsum (Regenerate)", keys: ["Enter"] } : "Lorem Ipsum"}
            onclick={() => {
              if (isLorem) editor.regenerateLorem(wire.id);
              else editor.updateSelected("Switch to Lorem Ipsum", () => ({ kind: "lorem" }));
            }}
          >
            <BarIcon name="lorem" />
          </button>
          <button
            class="cbtn sm"
            class:active={!isLorem}
            aria-pressed={!isLorem}
            aria-label={!isLorem ? "Blocks (Regenerate)" : "Blocks"}
            use:barTip={!isLorem ? { label: "Blocks (Regenerate)", keys: ["Enter"] } : "Blocks"}
            onclick={() => {
              if (!isLorem) editor.regenerateLorem(wire.id);
              else editor.updateSelected("Switch to Blocks", () => ({ kind: "block" }));
            }}
          >
            <BarIcon name="blocks" />
          </button>
        </div>
        <span class="csep"></span>
        <button
          class="cbtn"
          aria-label="Convert To Text"
          use:barTip={"Convert To Text"}
          onclick={() => editor.convertLoremToText(wire.id)}
        >
          <BarIcon name="convert-text" />
        </button>
      {:else if wire.kind === "tooltip"}
        {@const arrowSide = tooltipArrowSideOf(wire)}
        <button
          class="cbtn txt big"
          aria-label="Edit text"
          use:barTip={{ label: "Edit text", keys: ["Enter"] }}
          onclick={() => editor.startEditing(wire.id, "text")}
        >
          <BarIcon name="text" />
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
            <span class="swatch solid" style:background={wireColour(wire)}></span>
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
        <StateDropdown
          value={arrowSide}
          caption="Arrow"
          ariaLabel="Arrow"
          options={TOOLTIP_ARROW_OPTIONS}
          open={wireStateOpen}
          onToggle={() => {
            const next = !wireStateOpen;
            closeWirePopovers();
            wireStateOpen = next;
          }}
          onSelect={(id) => {
            const nextSide = id as Side;
            const b = tooltipBoundsForText(wire, wire.text, ws, nextSide);
            editor.updateSelected("Tooltip arrow", () => ({ arrowSide: nextSide, w: b.w, h: b.h }));
            wireStateOpen = false;
          }}
        />
      {:else if wire.kind === "tag"}
        {@const fs = wireFillStyleOf(wire)}
        <button
          class="cbtn txt big"
          aria-label="Edit text"
          use:barTip={{ label: "Edit text", keys: ["Enter"] }}
          onclick={() => editor.startEditing(wire.id, "text")}
        >
          <BarIcon name="text" />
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
        <div class="seg" role="radiogroup" aria-label="Tag fill style">
          <button
            class="cbtn sm"
            class:active={fs !== "outline"}
            role="radio"
            aria-checked={fs !== "outline"}
            aria-label="Fill"
            use:barTip={"Fill"}
            onclick={() => editor.updateSelected("Fill style", () => ({ fillStyle: "fill" }))}
          >
            <BarIcon name="fill" />
          </button>
          <button
            class="cbtn sm"
            class:active={fs === "outline"}
            role="radio"
            aria-checked={fs === "outline"}
            aria-label="Outline"
            use:barTip={"Outline"}
            onclick={() => editor.updateSelected("Fill style", () => ({ fillStyle: "outline" }))}
          >
            <BarIcon name="outline" />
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
            <span class="swatch solid" style:background={wireColour(wire)}></span>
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
        <div class="pal-wrap">
          <button
            class="cbtn has-corner"
            class:open={wireIconOpen}
            aria-label={wire.icon ? "Change icon" : "Add icon"}
            use:barTip={{ label: wire.icon ? "Change icon" : "Add icon", keys: ["⇧", "X"] }}
            aria-expanded={wireIconOpen}
            onclick={() => {
              const next = !wireIconOpen;
              closeWirePopovers();
              wireIconOpen = next;
            }}
          >
            {#if wire.icon}
              <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
                {#each ICON_PATHS[wire.icon] ?? [] as d (d)}
                  <path {d} />
                {/each}
              </svg>
            {:else}
              <BarIcon name="icons" />
            {/if}
            <span class="btn-corner" aria-hidden="true"></span>
          </button>
          {#if wireIconOpen}
            <IconPicker
              value={wire.icon}
              showSideToggle={false}
              onSelect={(name) => {
                const b = tagBoundsForText(wire, wire.text, ws, name);
                editor.updateSelected("Icon", () => ({ icon: name, w: b.w, h: b.h }));
              }}
              onRemove={() => {
                // Explicit "" means no icon; undefined would fall back to the current icon.
                const b = tagBoundsForText(wire, wire.text, ws, "");
                editor.updateSelected("Icon", () => ({ icon: undefined, w: b.w, h: b.h }));
              }}
              onClose={() => (wireIconOpen = false)}
            />
          {/if}
        </div>
      {:else if wire.kind === "map"}
        <!-- Map has only shared controls (Duplicate, More) matching Whimsical -->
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
            <span class="swatch solid" style:background={wireColour(wire)}></span>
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
        <button
          class="cbtn"
          class:open={paletteOpen}
          aria-expanded={paletteOpen}
          aria-label="Icon colour"
          onclick={() => (paletteOpen = !paletteOpen)}
        >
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
            <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor">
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
    {:else if info.mindOnly}
      {@const mNode = info.mindNodes[0]!}
      {@const mFont = mNode.font}
      {@const mRoot = info.mindRoot}
      {@const mBranch = info.mindBranch}
      <!-- Text formatting: Bold, Italic -->
      <div class="seg group" role="group" aria-label="Text formatting">
        <button
          class="cbtn sm txt"
          class:active={mFont.bold}
          aria-pressed={mFont.bold}
          aria-label="Bold"
          use:barTip={{ label: "Bold", keys: [MOD_KEY, "B"] }}
          onclick={() => editor.setFont({ bold: !mFont.bold })}
        >
          <BarIcon name="bold" />
        </button>
        <button
          class="cbtn sm txt"
          class:active={!!mFont.italic}
          aria-pressed={!!mFont.italic}
          aria-label="Italic"
          use:barTip={{ label: "Italic", keys: [MOD_KEY, "I"] }}
          onclick={() => editor.setFont({ italic: !mFont.italic })}
        >
          <BarIcon name="italic" />
        </button>
      </div>
      <span class="csep"></span>
      <!-- Link -->
      <div class="pal-wrap">
        <button
          class="cbtn"
          class:active={!!mNode.link}
          class:open={mindLinkOpen}
          aria-expanded={mindLinkOpen}
          aria-label={mNode.link ? "Edit link" : "Add link"}
          use:barTip={mNode.link ? "Edit link" : "Add link"}
          onclick={() => {
            const next = !mindLinkOpen;
            closeWirePopovers();
            paletteOpen = false;
            moreOpen = false;
            mindLinkDraft = mNode.link ?? "";
            mindLinkOpen = next;
          }}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <path
              d="M6.75 9.25l2.5-2.5M5.5 11.5h-.75a2.75 2.75 0 0 1 0-5.5H6m4.5-1.5h.75a2.75 2.75 0 0 1 0 5.5H10"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
            />
          </svg>
        </button>
        {#if mindLinkOpen}
          <div class="more mind-link-pop" role="dialog" aria-label="Node link" use:keepOnScreen>
            <input
              bind:this={mindLinkInput}
              type="url"
              class="mind-link-input"
              placeholder="https://..."
              bind:value={mindLinkDraft}
              onkeydown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  editor.setLink(mindLinkDraft.trim() ? normaliseUrl(mindLinkDraft.trim()) : null);
                  mindLinkOpen = false;
                } else if (e.key === "Escape") {
                  mindLinkOpen = false;
                }
              }}
            />
            <div class="mind-link-actions">
              <button
                type="button"
                class="mind-link-btn primary"
                onclick={() => {
                  editor.setLink(mindLinkDraft.trim() ? normaliseUrl(mindLinkDraft.trim()) : null);
                  mindLinkOpen = false;
                }}
              >
                Save
              </button>
              {#if mNode.link}
                <button
                  type="button"
                  class="mind-link-btn"
                  onclick={() => {
                    editor.setLink(null);
                    mindLinkOpen = false;
                  }}
                >
                  Remove
                </button>
              {/if}
            </div>
          </div>
        {/if}
      </div>
      <span class="csep"></span>
      {#if mRoot}
        {@const mLayout = mRoot.layout === "vertical" ? "vertical" : "horizontal"}
        {@const mShape = mRoot.connectorShape === "angular" ? "angular" : "curvy"}
        <!-- Root layout: Horizontal / Vertical (SPEC §37) -->
        <div class="seg group" role="radiogroup" aria-label="Mind map layout">
          <button
            class="cbtn sm"
            class:active={mLayout === "horizontal"}
            role="radio"
            aria-checked={mLayout === "horizontal"}
            aria-label="Horizontal layout"
            use:barTip={"Horizontal layout"}
            onclick={() => editor.setMindLayout("horizontal")}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <rect x="2" y="6" width="4" height="4" rx="1" stroke="currentColor" stroke-width="1.4" />
              <path
                d="M6 8h3c1 0 1-3 2-3h3M9 8c1 0 1 3 2 3h3"
                stroke="currentColor"
                stroke-width="1.4"
                stroke-linecap="round"
              />
            </svg>
          </button>
          <button
            class="cbtn sm"
            class:active={mLayout === "vertical"}
            role="radio"
            aria-checked={mLayout === "vertical"}
            aria-label="Vertical layout"
            use:barTip={"Vertical layout"}
            onclick={() => editor.setMindLayout("vertical")}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <rect x="6" y="2" width="4" height="4" rx="1" stroke="currentColor" stroke-width="1.4" />
              <path
                d="M8 6v3c0 1-3 1-3 2v3M8 9c0 1 3 1 3 2v3"
                stroke="currentColor"
                stroke-width="1.4"
                stroke-linecap="round"
              />
            </svg>
          </button>
        </div>
        <span class="csep"></span>
        <!-- Root connector shape: Curvy / Angular (SPEC §37) -->
        <div class="seg group" role="radiogroup" aria-label="Connector shape">
          <button
            class="cbtn sm"
            class:active={mShape === "curvy"}
            role="radio"
            aria-checked={mShape === "curvy"}
            aria-label="Curvy connectors"
            use:barTip={"Curvy connectors"}
            onclick={() => editor.setMindConnectorShape("curvy")}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M3 4c4 0 6 8 10 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
            </svg>
          </button>
          <button
            class="cbtn sm"
            class:active={mShape === "angular"}
            role="radio"
            aria-checked={mShape === "angular"}
            aria-label="Angular connectors"
            use:barTip={"Angular connectors"}
            onclick={() => editor.setMindConnectorShape("angular")}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path
                d="M3 4h5v8h5"
                stroke="currentColor"
                stroke-width="1.6"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </button>
        </div>
      {:else if mBranch}
        {@const lineStyle = mBranch.lineStyle === "dashed" ? "dashed" : "solid"}
        <!-- Branch line style: Solid / Dashed (SPEC §35) -->
        <div class="seg group" role="radiogroup" aria-label="Branch line style">
          <button
            class="cbtn sm"
            class:active={lineStyle === "solid"}
            role="radio"
            aria-checked={lineStyle === "solid"}
            aria-label="Solid branch"
            use:barTip={"Solid branch"}
            onclick={() => editor.setMindLineStyle("solid")}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M3 13L13 3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
            </svg>
          </button>
          <button
            class="cbtn sm"
            class:active={lineStyle === "dashed"}
            role="radio"
            aria-checked={lineStyle === "dashed"}
            aria-label="Dashed branch"
            use:barTip={"Dashed branch"}
            onclick={() => editor.setMindLineStyle("dashed")}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path
                d="M3 13L13 3"
                stroke="currentColor"
                stroke-width="1.6"
                stroke-linecap="round"
                stroke-dasharray="2.5 2.5"
              />
            </svg>
          </button>
        </div>
        <span class="csep"></span>
        <!-- Branch color swatch (SPEC §36) -->
        <div class="pal-wrap">
          <button
            class="cbtn has-corner"
            class:open={paletteOpen}
            aria-expanded={paletteOpen}
            aria-label="Branch colour"
            use:barTip={"Branch colour"}
            onclick={() => {
              const next = !paletteOpen;
              closeWirePopovers();
              moreOpen = false;
              paletteOpen = next;
            }}
          >
            <span class="swatch solid" style:background={mBranch.colour}></span>
            <span class="btn-corner" aria-hidden="true"></span>
          </button>
          {#if paletteOpen}
            <ColorMenu
              value={mBranch.colour}
              onSelect={(hex) => {
                editor.setMindColour(hex);
                paletteOpen = false;
              }}
              onClose={() => (paletteOpen = false)}
            />
          {/if}
        </div>
      {/if}
      <span class="csep"></span>
      <!-- Node icon picker -->
      <div class="pal-wrap">
        <button
          class="cbtn has-corner"
          class:active={!!mNode.icon}
          class:open={mindIconOpen}
          aria-expanded={mindIconOpen}
          aria-label={mNode.icon ? "Change icon" : "Add icon"}
          use:barTip={mNode.icon ? "Change icon" : "Add icon"}
          onclick={() => {
            const next = !mindIconOpen;
            closeWirePopovers();
            paletteOpen = false;
            moreOpen = false;
            mindIconOpen = next;
          }}
        >
          <BarIcon name="icons" />
          <span class="btn-corner" aria-hidden="true"></span>
        </button>
        {#if mindIconOpen}
          <IconPicker
            value={mNode.icon ?? info.mindNodes.find((n) => n.icon)?.icon ?? undefined}
            showSideToggle={false}
            onSelect={(name) => {
              editor.setMindIcon(name);
              mindIconOpen = false;
            }}
            onRemove={() => {
              editor.clearMindIcon();
              mindIconOpen = false;
            }}
            onClose={() => (mindIconOpen = false)}
          />
        {/if}
      </div>
      {#if info.mindHasKids}
        <button
          class="cbtn"
          class:active={!!mNode.collapsed}
          aria-label={mNode.collapsed ? "Expand branch" : "Collapse branch"}
          use:barTip={{ label: mNode.collapsed ? "Expand" : "Collapse", keys: [MOD_KEY, "/"] }}
          onclick={() => editor.mindToggleCollapse(mNode.id)}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <path d="M2 8h4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
            <circle cx="9.5" cy="8" r="3.5" stroke="currentColor" stroke-width="1.5" />
            {#if mNode.collapsed}
              <circle cx="9.5" cy="8" r="1.4" fill="currentColor" />
            {/if}
          </svg>
        </button>
      {/if}
      <button
        class="cbtn"
        class:active={info.hasNote}
        aria-label={info.hasNote ? "Open note" : "Add note"}
        use:barTip={{ label: info.hasNote ? "Open note" : "Add note", keys: [MOD_KEY, "⇧", "M"] }}
        onclick={() => editor.openOrCreateNote(mNode.id)}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
          <path
            d="M3.5 3.5h9a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H6.5L3.5 14v-2.5h0a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1Z"
            stroke="currentColor"
            stroke-width="1.4"
            stroke-linejoin="round"
          />
        </svg>
      </button>
    {:else if info.conn}
      {#if !(info.editingConn || textMode)}{@render filterControl()}{/if}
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
          <X size={20} strokeWidth={1.5} />
        </button>
        <span class="csep"></span>
        <div class="seg" role="group" aria-label="Text size">
          <button
            class="cbtn sm"
            aria-label="Decrease text size"
            use:barTip={{ label: "Decrease text size", keys: [MOD_KEY, ALT_KEY, "-"] }}
            onclick={() => stepGenericTextSize(connFont.size, -1)}
          >
            <BarIcon name="minus" />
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
              <span class="btn-corner" aria-hidden="true"></span>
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
            <BarIcon name="plus" />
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
          <BarIcon name="bold" />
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
            <BarIcon name="transparent" />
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
            <BarIcon name="fill" />
          </button>
        </div>
      {:else}
        <button
          class="cbtn txt big"
          aria-label={conn.text ? "Edit text" : "Add text"}
          use:barTip={{ label: conn.text ? "Edit text" : "Add text", keys: ["Enter"] }}
          onclick={() => editor.startEditing(conn.id)}
        >
          <BarIcon name="text" />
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
            <span class="swatch solid" style:background={conn.style.stroke}></span>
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
            <BarIcon name="line" />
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
            <BarIcon name="line-dash" />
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
            <BarIcon name="line-fill" />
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
                size={20}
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
                <circle cx="3" cy="2.5" r="1.35" fill="currentColor" stroke="none" />
                <circle cx="3" cy="8" r="1.35" fill="currentColor" stroke="none" />
                <circle cx="3" cy="13.5" r="1.35" fill="currentColor" stroke="none" />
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
          <svg viewBox="0 0 11 10" width="11" height="10" aria-hidden="true">
            <path d="M4.4 1 0.8 5l3.6 4Z" fill="currentColor" stroke="none" />
            <path d="M6.6 1l3.6 4-3.6 4Z" fill="currentColor" stroke="none" />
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
                size={20}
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
                <circle cx="3" cy="2.5" r="1.35" fill="currentColor" stroke="none" />
                <circle cx="3" cy="8" r="1.35" fill="currentColor" stroke="none" />
                <circle cx="3" cy="13.5" r="1.35" fill="currentColor" stroke="none" />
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
              <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
                {#if conn.hopStyle === "arc"}
                  <path d="M4 12h5a3 3 0 0 1 6 0h5M12 4v3M12 17v3" />
                {:else}
                  <path d="M4 12h16M12 4v5M12 15v5" />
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
                <circle cx="3" cy="2.5" r="1.35" fill="currentColor" stroke="none" />
                <circle cx="3" cy="8" r="1.35" fill="currentColor" stroke="none" />
                <circle cx="3" cy="13.5" r="1.35" fill="currentColor" stroke="none" />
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
                <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
                  <path d="M4 12h5a3 3 0 0 1 6 0h5M12 4v3M12 17v3" />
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
                <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
                  <path d="M4 12h16M12 4v5M12 15v5" />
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
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path d="M6 18v-3.5A2.5 2.5 0 0 1 8.5 12h7a2.5 2.5 0 0 0 2.5-2.5V6" /><circle
              cx="6"
              cy="19"
              r="1.6"
              fill="currentColor"
              stroke="none"
            /><circle cx="18" cy="5" r="1.6" fill="currentColor" stroke="none" />
          </svg>
        </button>
      {/if}
    {/if}
    {#if info.size !== null && !info.shapes && !info.wire && !info.multiWire && info.count < 2}
      <div class="seg" role="radiogroup" aria-label="Text size">
        {#each TEXT_SIZES as t (t.label)}
          <button
            class="cbtn sm txt"
            class:active={info.size === t.size}
            role="radio"
            aria-checked={info.size === t.size}
            aria-label="Text size {t.label}"
            use:barTip={`Text size ${t.label}`}
            onclick={() => editor.setFont({ size: t.size })}
          >
            {t.label}
          </button>
        {/each}
      </div>
      <span class="csep"></span>
    {/if}
    {#if info.shapes || info.conn || info.wire}{@render arrangeControls()}{/if}
    {#if info.hasNote}
      <button
        class="cbtn txt detach-note"
        aria-label="Detach note"
        use:barTip={"Detach note"}
        onclick={() => editor.detachSelectedNote()}
      >
        <Unplug size={18} strokeWidth={1.67} />
        <span>Detach note</span>
      </button>
    {/if}
    {#if info.count < 2 && !(info.wire && (textMode || info.editingWire || (info.wire.kind === "table" && info.tableTarget))) && !((info.shapes || info.conn) && (textMode || info.editingShape || info.editingConn))}
      {#if info.wire?.kind !== "map"}<span class="csep"></span>{/if}
      <button
        class="cbtn"
        aria-label={info.conn ? "Add like this" : "Duplicate"}
        use:barTip={info.conn ? { label: "Add like this" } : { label: "Duplicate", keys: [MOD_KEY, "D"] }}
        onclick={() => editor.duplicate()}
      >
        <BarIcon name="copy" />
      </button>
    {/if}
    {#if (info.wire && (textMode || info.editingWire) && info.wire.kind !== "table") || ((info.shapes || info.conn) && (textMode || info.editingShape || info.editingConn))}
      <!-- Text editing toolbar has no trailing actions -->
    {:else if info.shapes || info.conn || info.wire || info.mindOnly || info.count > 1}
      {#if !(info.shapes || info.conn || info.wire || info.mindOnly)}
        {#if info.multiWire && info.multiButtons}
          {@const lead = info.wires[0]!}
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
          {@render filterControl()}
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
                    e.type === "wire" && e.kind === "button"
                      ? buttonVariantPatch(e, v as WireButtonVariant)
                      : {},
                  )}
              >
                {name}
              </button>
            {/each}
          </div>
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
              <span class="swatch solid" style:background={wireColour(lead)}></span>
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
        {:else if info.multiWire}
          {@const lead = info.wires[0]!}
          {@render filterControl()}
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
              <span class="swatch solid" style:background={wireColour(lead)}></span>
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
        {:else}
          {@render filterControl()}
        {/if}
        {@render arrangeControls()}
      {/if}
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
            (mindIconOpen = false),
            (mindLinkOpen = false),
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
            {#if info.count > 1}
              <button role="menuitem" onclick={() => run(() => editor.duplicate())}>
                <span>Duplicate</span><kbd>⌘D</kbd>
              </button>
            {/if}
            <button role="menuitem" onclick={() => run(() => editor.deleteSelection())}>
              <span>Delete</span><kbd>⌫</kbd>
            </button>
            {#if info.shapes || info.wire}
              <button role="menuitem" onclick={() => run(() => deleteKeepingConnections(editor))}>
                <span>Delete keeping connections</span><kbd>⌘⌫</kbd>
              </button>
            {/if}
            {#if info.mindOnly}
              <button
                role="menuitem"
                disabled={!info.mindNodes.some(
                  (n) =>
                    !!n.parentId &&
                    editor.scene.ordered().some((e) => e.type === "mindnode" && e.parentId === n.id),
                )}
                onclick={() => run(() => editor.mindDeleteKeepChildren())}
              >
                <span>Delete keeping connections</span><kbd>⌘⌫</kbd>
              </button>
              <div class="msep" role="separator"></div>
              <button
                role="menuitem"
                onclick={() => run(() => editor.openOrCreateNote(info.mindNodes[0]!.id))}
              >
                <span>{info.hasNote ? "Open note" : "Add note"}</span><kbd>⌘⇧M</kbd>
              </button>
              {#if info.mindNodes.every((n) => !n.parentId)}
                <button role="menuitem" onclick={() => run(() => wrapInSection(editor))}>
                  <span>Wrap in section</span>
                </button>
              {/if}
            {:else}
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
              {#if info.count < 2}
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
                    </div>
                  {/if}
                </div>
              {/if}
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
            {/if}
          </div>
        {/if}
      </div>
    {:else}
      {#if info.multiWire && info.multiButtons}
        {@const lead = info.wires[0]!}
        <!-- Whimsical multi-button bar: size | Filter selection | Fill/Outline/Link | Color | State | Group | align… -->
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
        {@render filterControl()}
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
            <span class="swatch solid" style:background={wireColour(lead)}></span>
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
      {:else if info.multiWire}
        {@const lead = info.wires[0]!}
        {@render filterControl()}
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
            <span class="swatch solid" style:background={wireColour(lead)}></span>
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
      {/if}
      {@render arrangeControls()}
      {#if info.count < 2}
        <button
          class="cbtn"
          aria-label="Bring to front"
          use:barTip={{ label: "Bring to front", keys: ["]"] }}
          onclick={() => editor.reorder("front")}
        >
          <BringToFront size={18} strokeWidth={1.67} />
        </button>
        <button
          class="cbtn"
          aria-label="Send to back"
          use:barTip={{ label: "Send to back", keys: ["["] }}
          onclick={() => editor.reorder("back")}
        >
          <SendToBack size={18} strokeWidth={1.67} />
        </button>
        {#if alignUnits >= 2}
          <!-- Group / Ungroup already shown before the align buttons -->
        {:else if info.grouped}
          <button
            class="cbtn"
            aria-label="Ungroup"
            use:barTip={{ label: "Ungroup", keys: [MOD_KEY, "⇧G"] }}
            onclick={() => editor.ungroup()}
          >
            <Ungroup size={18} strokeWidth={1.67} />
          </button>
        {:else if info.count > 1}
          <button
            class="cbtn"
            aria-label="Group"
            use:barTip={{ label: "Group", keys: [MOD_KEY, "G"] }}
            onclick={() => editor.group()}
          >
            <Group size={18} strokeWidth={1.67} />
          </button>
        {/if}
        <button
          class="cbtn"
          aria-label={info.locked ? "Unlock" : "Lock"}
          use:barTip={{ label: info.locked ? "Unlock" : "Lock", keys: [MOD_KEY, "⇧L"] }}
          onclick={() => editor.toggleLock()}
        >
          {#if info.locked}<Lock size={18} strokeWidth={1.67} />{:else}<LockOpen
              size={18}
              strokeWidth={1.67}
            />{/if}
        </button>
        <button
          class="cbtn"
          aria-label="Delete"
          use:barTip={{ label: "Delete", keys: ["⌫"] }}
          onclick={() => editor.deleteSelection()}
        >
          <Trash2 size={18} strokeWidth={1.67} />
        </button>
        <span class="csep"></span>
        <button
          class="cbtn"
          aria-label="Deselect"
          use:barTip={{ label: "Deselect", keys: ["Esc"] }}
          onclick={() => editor.scene.setSelection([])}
        >
          <X size={20} strokeWidth={1.5} />
        </button>
      {/if}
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
    padding: 6px 5px;
    border-radius: 10px;
    background: var(--cb-bg);
    box-shadow: 0 8px 24px rgba(10, 18, 26, 0.38);
    z-index: 12;
    color: #ffffff;
  }
  .cbtn {
    position: relative;
    min-width: 32px;
    height: 28px;
    padding: 0 7px;
    border: 0;
    border-radius: 4px;
    background: transparent;
    color: #ffffff;
    display: inline-grid;
    place-items: center;
    cursor: pointer;
    transition:
      background 0.1s ease,
      color 0.1s ease;
    flex-shrink: 0;
  }
  .cbtn.sm {
    min-width: 32px;
    padding: 0 4px;
  }
  .cbtn:has(> :global(svg:not(.ah-glyph))),
  .cbtn.has-corner {
    padding: 0 4px;
  }
  .btn-corner {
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
    height: 20px;
    background: var(--cb-sep);
    margin: 0 2.25px;
    flex-shrink: 0;
  }
  .swatch {
    width: 16px;
    height: 16px;
    border-radius: 50%;
    border: 2px solid;
    box-sizing: border-box;
  }
  .swatch.solid {
    border: 0;
  }
  .seg {
    display: flex;
    align-items: center;
    gap: 2px;
  }
  .pal-wrap {
    position: relative;
    display: flex;
    align-items: center;
    flex-shrink: 0;
  }
  :global(.palette.up),
  :global(.more.up) {
    top: auto;
    bottom: calc(100% + 10px);
  }
  /* Mind map toolbar palettes and menus open above the bar, as in Whimsical (reference 73a).
     Scoped selectors so this wins over each popover's default "below" top. */
  .contextbar.mind :global(.cb-color-pop),
  .contextbar.mind :global(.cb-icon-picker),
  .contextbar.mind .more,
  .contextbar.mind .palette {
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
    flex-shrink: 0;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.5;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .cbtn.txt {
    font-size: 12px;
    font-weight: 500;
    min-width: 32px;
  }
  .cbtn.txt:has(> :global(svg)) {
    padding: 0 4px;
  }
  .detach-note {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 0 8px;
    white-space: nowrap;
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
    border-radius: 4px;
    padding: 0;
    gap: 0;
    overflow: hidden;
    margin: 0 5px;
    flex-shrink: 0;
  }
  .seg.group .cbtn {
    border-radius: 0;
  }
  /* Align / distribute segments sit closer together, as in Whimsical's multi-selection bar. */
  .seg.group.align-seg {
    margin: 0 2px;
  }
  .seg.group.align-seg + .seg.group.align-seg {
    margin-left: 3px;
  }
  .cbtn :global(svg.align-icon) {
    fill: currentColor;
    stroke: none;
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
    height: 28px;
    border-radius: 4px;
    background: rgba(255, 255, 255, 0.08);
    overflow: hidden;
  }
  .cb-split.disabled {
    opacity: 0.4;
  }
  .cb-split-main,
  .cb-split-more {
    height: 28px;
    border: 0;
    background: transparent;
    color: #ffffff;
    display: inline-grid;
    place-items: center;
    cursor: pointer;
    transition: background 0.1s ease;
  }
  .cb-split-main {
    min-width: 32px;
    padding: 0 4px;
  }
  .cb-split-more {
    width: 16px;
    box-sizing: border-box;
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

  .cbtn :global(svg path:not([stroke-dasharray])),
  .cbtn :global(svg rect:not([stroke-dasharray])),
  .cbtn :global(svg circle),
  .cbtn :global(svg ellipse),
  .cbtn :global(svg line),
  .cbtn :global(svg polyline),
  .cbtn :global(svg polygon),
  .cb-split-main :global(svg :is(path, circle)),
  .cb-hop-opt :global(svg :is(path, circle)),
  .pcell.shape :global(svg :is(path, rect, circle, ellipse)) {
    stroke-width: 1.25px;
    vector-effect: non-scaling-stroke;
  }
  .cbtn :global(svg :is(.thick, path[stroke-width="4"])) {
    stroke-width: 4px;
  }
  .cbtn :global(svg [stroke-dasharray]) {
    stroke-width: 1.25px;
    vector-effect: non-scaling-stroke;
  }

  .contextbar > .seg.group,
  .contextbar > .pal-wrap:has(> .cb-split) {
    margin-left: 6px;
    margin-right: 6px;
    flex-shrink: 0;
  }
  .contextbar > .pal-wrap:has(> .cb-split) + .pal-wrap:has(> .cb-split) {
    margin-left: 2px;
  }
  .contextbar > .seg.group + .cbtn {
    margin-left: 2px;
    margin-right: 5px;
  }
  .cbtn.cb-swap-btn {
    width: 15px;
    min-width: 15px;
    padding: 0;
    margin-left: -5px;
    margin-right: -5px;
  }

  .filter-btn {
    width: auto;
    padding: 0 5px 0 7px;
    gap: 3px;
    display: inline-flex;
    align-items: center;
  }
  .filter-count {
    font-size: 13px;
    font-weight: 600;
    line-height: 1;
    min-width: 8px;
    text-align: center;
  }
  .filter-btn :global(.filter-caret) {
    opacity: 0.7;
    margin-left: -1px;
  }
  .filter-wrap {
    margin-right: 2px;
  }
  .filter-menu {
    left: -6px;
    right: auto;
    min-width: 190px;
  }
  .filter-title {
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: rgba(255, 255, 255, 0.5);
    padding: 7px 10px 3px;
  }
  .filter-row {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  .filter-ico {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.4;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .filter-dot {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    display: inline-block;
  }
  .filter-badge {
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    border-radius: 9px;
    background: rgba(255, 255, 255, 0.12);
    font-size: 11px;
    font-weight: 600;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: rgba(255, 255, 255, 0.85);
  }
  .mind-link-pop {
    padding: 8px;
    min-width: 220px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .mind-link-input {
    width: 100%;
    padding: 5px 8px;
    border-radius: 5px;
    border: 1px solid rgba(255, 255, 255, 0.16);
    background: rgba(255, 255, 255, 0.08);
    color: #fff;
    font-size: 12.5px;
    outline: none;
  }
  .mind-link-input:focus {
    border-color: #2484d4;
  }
  .mind-link-actions {
    display: flex;
    gap: 6px;
    justify-content: flex-end;
  }
  .mind-link-btn {
    padding: 4px 10px;
    border-radius: 5px;
    border: 0;
    background: rgba(255, 255, 255, 0.12);
    color: #fff;
    font-size: 12px;
    cursor: pointer;
  }
  .mind-link-btn.primary {
    background: #2484d4;
  }
</style>
