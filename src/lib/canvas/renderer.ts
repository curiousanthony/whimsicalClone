import { visibleWorldRect, worldRectToScreen, worldToScreen, type Camera } from "./camera";
import { rectsIntersect } from "./geometry";
import { connectionDotSides } from "./elements";
import { handlePoint, type Handle } from "./editor";
import { shapePath, textBox, isOpenShape } from "./shapes";
import { FONT_FAMILY, LINE_HEIGHT, fontCss, wrapText } from "./text";
import { distToSegment, flatten, pointAt, sidePoint } from "./connectors";
import type { Guide } from "./snapping";
import {
  MIND_ADD_DOT_R,
  MIND_ADD_HOVER_R,
  MIND_PAD,
  MIND_STUB,
  mindAddDotScreen,
  rootFontKeepingEmphasis,
  mindIconSpace,
  mindLayoutOf,
  mindToggle,
  nodeSize,
  type MindAddKind,
  type MindConnectorShape,
  type MindDropTarget,
  type MindLayout,
} from "./mindmap";
import { drawIcon } from "./icons";
import { noteTitle } from "./notes";
import { drawStroke } from "./strokes";
import {
  FRAME_TITLE,
  annotationArrowTip,
  drawFrame,
  drawWire,
  dropdownShowsMenu,
  isWireTabs,
  MAX_WIRE_TABS,
  tabItemsOf,
  tabEndHandlePoint,
  lineEndpointsOf,
  progressHandlePos,
  tabRectAt,
  tableAddColPos,
  tableAddRowPos,
  tableCellRect,
  tableRowsOf,
  starsHandlePos,
  tooltipArrowHandlePos,
  wireHasNoCornerHandles,
  wireResizeMode,
  wireVisualRect,
} from "./wireframe";
import type {
  StrokeElement,
  Arrowhead,
  BoardElement,
  NoteElement,
  ConnectorElement,
  ElementId,
  MindNodeElement,
  Point,
  Rect,
  SectionElement,
  ShapeElement,
  Side,
  StickyElement,
  TextStyle,
} from "./types";

/**
 * Canvas2D renderer. One <canvas>, redrawn only when something changed (see CanvasView).
 * Elements outside the viewport are culled; tiny elements skip strokes and text (level of detail),
 * which keeps 2,000+ elements well inside a 16 ms frame.
 */
export const COLORS = {
  canvas: "#f3f5f8",
  dot: "#c3cdd7",
  accent: "#2484d4",
  accentFill: "rgba(59, 130, 246, 0.08)",
  handleStroke: "#2484d4",
  guide: "#e5484d",
  ink: "#293845",
};

export const GRID_DOT_SPACING = 24;
export const SIDES: Side[] = ["top", "right", "bottom", "left"];
/** Distance (screen px) of the connection dots from a hovered element's outline. */
export const DOT_OFFSET = 14;

export interface RenderState {
  elements: Record<ElementId, BoardElement>;
  order: ElementId[];
  camera: Camera;
  width: number;
  height: number;
  dpr: number;
  selection?: ReadonlySet<ElementId>;
  hoverId?: ElementId | null;
  hoverLabel?: ElementId | null;
  marquee?: Rect | null;
  showHandles?: boolean;
  /** "240 x 240" badge under the selection while resizing. */
  sizeLabel?: string | null;
  showGrid?: boolean;
  background?: string | null;
  /** Element whose text is being edited in the HTML overlay (its text is not painted). */
  editingId?: ElementId | null;
  /** Sub-part of a wireframe element currently being edited. */
  editingPart?: "text" | "label" | { tab: number } | { cell: { row: number; col: number } } | null;
  /** Selected table cell / row / column when a wireframe table is active. */
  tableTarget?:
    | { id: ElementId; kind: "cell"; row: number; col: number }
    | { id: ElementId; kind: "row"; row: number }
    | { id: ElementId; kind: "col"; col: number }
    | null;
  guides?: Guide[];
  /** Stroke being drawn right now. */
  liveStroke?: StrokeElement | null;
  /** Element the armed tool would place, following the cursor until the click (drawn translucent). */
  ghost?: BoardElement | null;
  /** Eraser position (screen) while the eraser is the drawing tool. */
  eraser?: { x: number; y: number; r: number } | null;
  /** Element highlighted as the drop target of a connector end. */
  targetId?: ElementId | null;
  /** Rectangle that would receive the elements being dragged (blue outline). */
  dropContainerId?: ElementId | null;
  /** Element a dragged standalone note would attach to (blue outline). */
  noteDropTargetId?: ElementId | null;
  /** Gray preview arrow (+ ghost shape) shown while hovering a quick-add trigger. */
  quickPreview?: {
    connector: ConnectorElement;
    ghost: BoardElement | null;
    branched?: boolean;
    target?: BoardElement;
  } | null;
  /** Element showing its four connection dots. */
  dotsFor?: ElementId | null;
  hoverDot?: Side | null;
  hoverTabEnd?: boolean;
  /** Selected mind map node quick-add indicator currently hovered. */
  hoverMindAdd?: { id: ElementId; kind: MindAddKind } | null;
  /** Low-opacity branch preview while dragging a mind map branch. */
  mindDropTarget?: MindDropTarget | null;
  /** Floating card drawn while dragging mind map node(s). */
  mindDragGhost?: { id: ElementId; x: number; y: number; count?: number; isRoot?: boolean } | null;
  /** Mind map subtree ids currently being dragged (drawn at low opacity in place). */
  fadedMindBranchIds?: ReadonlySet<ElementId> | null;
  /** Element whose note badge is hovered. */
  hoverNoteBadgeId?: ElementId | null;
  /** Element whose note is currently open in the side panel. */
  openNoteId?: ElementId | null;
  /** Sides of `dotsFor` that already carry a connector. */
  usedSides?: ReadonlySet<Side>;
}

export interface RenderStats {
  drawn: number;
  culled: number;
}

export function renderScene(ctx: CanvasRenderingContext2D, s: RenderState): RenderStats {
  const { camera: c, dpr, width, height } = s;
  jumpFrameChecked = false;
  jumpIndex = null;
  jumpOrder = s.order;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (s.background === null) ctx.clearRect(0, 0, width, height);
  else {
    ctx.fillStyle = s.background ?? COLORS.canvas;
    ctx.fillRect(0, 0, width, height);
  }
  if (s.showGrid !== false) drawGrid(ctx, c, width, height);

  // world space
  ctx.setTransform(dpr * c.zoom, 0, 0, dpr * c.zoom, dpr * c.ox, dpr * c.oy);
  const view = visibleWorldRect(c, width, height);
  let drawn = 0;
  let culled = 0;
  for (const id of s.order) {
    const el = s.elements[id];
    if (!el) continue;
    if (el.type === "mindnode" && el.hidden) continue;
    const reach =
      el.type === "mindnode" && el.anchor
        ? unionPt(el, el.anchor)
        : el.type === "frame"
          ? unionPt(el, { x: el.x, y: el.y - FRAME_TITLE.height })
          : el.type === "wire"
            ? wireVisualRect(el)
            : el;
    if (!rectsIntersect(view, pad(reach, 8))) {
      culled++;
      continue;
    }
    jumpScene = s.elements;
    // a standalone note held over an attach target turns translucent, so the target's highlight shows through
    const fadedNote = !!s.noteDropTargetId && el.type === "note" && !!s.selection?.has(id);
    const fadedMind = !!s.fadedMindBranchIds?.has(id);
    const renderEl = fadedMind
      ? { ...el, style: { ...el.style, opacity: el.style.opacity * 0.35 } }
      : fadedNote
        ? { ...el, style: { ...el.style, opacity: el.style.opacity * 0.45 } }
        : el;
    drawElement(
      ctx,
      renderEl,
      c.zoom,
      id === s.editingId,
      id === s.editingId ? s.editingPart : null,
      el.type === "wire" && el.kind === "dropdown" ? "control" : "all",
    );
    drawn++;
  }
  // Open dropdown menus extend below the control and should stay readable above elements placed there.
  for (const id of s.order) {
    const el = s.elements[id];
    if (!el || el.type !== "wire" || !dropdownShowsMenu(el)) continue;
    const vis = wireVisualRect(el);
    if (vis.h <= el.h) continue;
    ctx.save();
    ctx.beginPath();
    ctx.rect(vis.x, el.y + el.h, vis.w, vis.h - el.h);
    ctx.clip();
    drawElement(ctx, el, c.zoom, id === s.editingId, null, "menu");
    ctx.restore();
  }

  if (s.mindDropTarget) drawMindDropPreview(ctx, s.mindDropTarget);
  if (s.mindDragGhost) {
    const ghostEl = s.elements[s.mindDragGhost.id];
    if (ghostEl?.type === "mindnode") {
      drawMindDragGhost(
        ctx,
        ghostEl,
        s.mindDragGhost.x,
        s.mindDragGhost.y,
        c.zoom,
        !!s.mindDragGhost.isRoot || !s.mindDropTarget,
        s.mindDragGhost.count,
      );
    }
  }

  // screen-space overlays
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (s.targetId && !s.mindDragGhost) {
    const el = s.elements[s.targetId];
    if (el) drawConnectorTarget(ctx, c, el);
  }
  if (s.dropContainerId) {
    const el = s.elements[s.dropContainerId];
    if (el) mindOrOutline(ctx, c, el, COLORS.accent, 2);
  }
  if (s.noteDropTargetId) {
    const el = s.elements[s.noteDropTargetId];
    if (el) drawNoteDropTarget(ctx, c, el);
  }
  // hovering a component label: text cursor plus Whimsical's thin blue outline around the whole
  // component, label included (reference wireframe-ux item 6)
  if (s.hoverLabel && s.editingId !== s.hoverLabel) {
    const el = s.elements[s.hoverLabel];
    if (el?.type === "wire") {
      const r = worldRectToScreen(c, wireVisualRect(el));
      ctx.save();
      ctx.beginPath();
      ctx.rect(Math.round(r.x) - 2.5, Math.round(r.y) - 2.5, Math.round(r.w) + 5, Math.round(r.h) + 5);
      ctx.strokeStyle = "rgba(41, 135, 215, 0.7)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }
  }
  if (s.hoverId && !s.selection?.has(s.hoverId)) {
    const el = s.elements[s.hoverId];
    if (el?.type === "wire" && el.kind === "line") {
      const { p1, p2 } = lineEndpointsOf(el);
      const sp1 = worldToScreen(c, p1);
      const sp2 = worldToScreen(c, p2);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(sp1.x, sp1.y);
      ctx.lineTo(sp2.x, sp2.y);
      ctx.strokeStyle = "rgba(41, 135, 215, 0.7)";
      ctx.lineWidth = 2.5;
      ctx.lineCap = "round";
      ctx.stroke();
      ctx.restore();
    } else if (el && !(el.type === "wire" && el.kind === "image")) {
      mindOrOutline(ctx, c, el, "rgba(41, 135, 215, 0.7)", 1.5);
    }
  }
  // an open mind map node with children shows its fold ring while hovered or selected
  for (const id of new Set([s.hoverId, ...(s.selection?.size === 1 ? s.selection : [])])) {
    if (id && s.fadedMindBranchIds?.has(id)) continue;
    const el = id ? s.elements[id] : undefined;
    if (el?.type !== "mindnode" || el.collapsed || el.hidden) continue;
    if (!hasKids(s, el.id)) continue;
    const t = mindToggle(el, mindLayoutOf(s.elements, el));
    const p = worldToScreen(c, t);
    const r = t.r * c.zoom;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, 2.2 * c.zoom);
    ctx.strokeStyle = el.colour;
    ctx.stroke();
  }
  const sel = s.selection
    ? [...s.selection].map((id) => s.elements[id]).filter((e): e is BoardElement => !!e)
    : [];
  if (sel.length === 1 && sel[0]!.type === "connector") {
    drawConnectorSelection(ctx, c, sel[0]!);
  } else if (sel.length === 1 && sel[0]!.type === "wire" && sel[0]!.kind === "line") {
    const el = sel[0]!;
    const { p1, p2 } = lineEndpointsOf(el);
    const sp1 = worldToScreen(c, p1);
    const sp2 = worldToScreen(c, p2);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(sp1.x, sp1.y);
    ctx.lineTo(sp2.x, sp2.y);
    ctx.strokeStyle = COLORS.accent;
    ctx.lineWidth = 2;
    ctx.stroke();
    for (const pt of [sp1, sp2]) {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 5, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.strokeStyle = COLORS.accent;
      ctx.lineWidth = 1.75;
      ctx.stroke();
    }
    ctx.restore();
  } else if (sel.length > 0) {
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;
    for (const el of sel) {
      const r = worldRectToScreen(c, el);
      if (sel.length > 1) outline(ctx, c, el, COLORS.accent, 1);
      minX = Math.min(minX, r.x);
      minY = Math.min(minY, r.y);
      maxX = Math.max(maxX, r.x + r.w);
      maxY = Math.max(maxY, r.y + r.h);
    }
    const b = { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
    const onlyConnectors = sel.every((e) => e.type === "connector");
    const onlyMind = sel.every((e) => e.type === "mindnode");
    if (onlyMind) {
      if (!s.mindDragGhost) {
        if (sel.length > 1) {
          // SPEC §40: connected blue outline around multi-selected mind map siblings, no add dots
          strokeScreenRect(ctx, b, COLORS.accent, 1.5);
        } else {
          for (const el of sel) mindOrOutline(ctx, c, el, COLORS.accent, 2, true, hasKids(s, el.id));
        }
      }
      if (sel.length === 1 && s.showHandles !== false && !sel[0]!.locked && sel[0]!.type === "mindnode") {
        drawMindAddIndicators(
          ctx,
          c,
          sel[0]!,
          hasKids(s, sel[0]!.id),
          s.hoverMindAdd ?? null,
          mindLayoutOf(s.elements, sel[0]!),
        );
      }
    } else if (!onlyConnectors) {
      strokeScreenRect(ctx, b, COLORS.accent, 2);
      const editingTabs =
        sel.length === 1 &&
        isWireTabs(sel[0]) &&
        s.editingId === sel[0]!.id &&
        !!s.editingPart &&
        typeof s.editingPart === "object" &&
        "tab" in s.editingPart;
      const noCornerHandles = sel.length === 1 && sel[0]!.type === "wire" && wireHasNoCornerHandles(sel[0]!);
      if (
        s.showHandles !== false &&
        !editingTabs &&
        !noCornerHandles &&
        !sel.some((e) => e.locked || e.type === "mindnode")
      )
        drawHandles(
          ctx,
          b,
          sel.length === 1 &&
            ((sel[0]!.type === "wire" && wireResizeMode(sel[0]!) === "horizontal") || sel[0]!.type === "note")
            ? ["w", "e"]
            : CORNER_HANDLES,
        );
      if (s.sizeLabel && !onlyConnectors) {
        const label = s.sizeLabel;
        ctx.font = "500 11px " + FONT_FAMILY;
        const tw = ctx.measureText(label).width;
        const lw = tw + 12,
          lh = 18;
        const lx = b.x + b.w / 2 - lw / 2,
          ly = b.y + b.h + 8;
        ctx.beginPath();
        ctx.roundRect(lx, ly, lw, lh, 4);
        ctx.fillStyle = COLORS.accent;
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, lx + lw / 2, ly + lh / 2 + 0.5);
      }
    }
  }
  if (sel.length === 1 && sel[0]!.type === "wire" && !sel[0]!.locked) {
    const wel = sel[0]!;
    if (
      s.showHandles !== false &&
      (wel.kind === "progress" || wel.kind === "stars" || wel.kind === "tooltip")
    ) {
      const hp = worldToScreen(
        c,
        wel.kind === "progress"
          ? progressHandlePos(wel)
          : wel.kind === "stars"
            ? starsHandlePos(wel)
            : tooltipArrowHandlePos(wel),
      );
      ctx.save();
      ctx.beginPath();
      ctx.arc(hp.x, hp.y, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.strokeStyle = COLORS.accent;
      ctx.lineWidth = 1.75;
      ctx.stroke();
      ctx.restore();
    } else if (wel.kind === "annotation") {
      const tip = worldToScreen(c, annotationArrowTip(wel));
      ctx.save();
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.strokeStyle = COLORS.accent;
      ctx.lineWidth = 1.75;
      ctx.stroke();
      ctx.restore();
    } else if (wel.kind === "table") {
      const rows = tableRowsOf(wel);
      const rCount = rows.length;
      const cCount = rows[0]?.length ?? 2;
      ctx.save();
      for (let ci = 0; ci < cCount; ci++) {
        const cr = worldRectToScreen(c, tableCellRect(wel, 0, ci));
        const mx = cr.x + cr.w / 2;
        const my = cr.y - 10;
        const active =
          s.tableTarget?.id === wel.id && s.tableTarget.kind === "col" && s.tableTarget.col === ci;
        ctx.strokeStyle = active ? "#1d4ed8" : COLORS.accent;
        ctx.lineWidth = active ? 2 : 1.4;
        for (const dx of [-3, 0, 3]) {
          ctx.beginPath();
          ctx.moveTo(mx + dx, my - 3);
          ctx.lineTo(mx + dx, my + 3);
          ctx.stroke();
        }
      }
      for (let ri = 0; ri < rCount; ri++) {
        const rr = worldRectToScreen(c, tableCellRect(wel, ri, 0));
        const mx = rr.x - 10;
        const my = rr.y + rr.h / 2;
        const active =
          s.tableTarget?.id === wel.id && s.tableTarget.kind === "row" && s.tableTarget.row === ri;
        ctx.strokeStyle = active ? "#1d4ed8" : COLORS.accent;
        ctx.lineWidth = active ? 2 : 1.4;
        for (const dy of [-3, 0, 3]) {
          ctx.beginPath();
          ctx.moveTo(mx - 3, my + dy);
          ctx.lineTo(mx + 3, my + dy);
          ctx.stroke();
        }
      }
      for (const pt of [worldToScreen(c, tableAddColPos(wel)), worldToScreen(c, tableAddRowPos(wel))]) {
        ctx.strokeStyle = COLORS.accent;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(pt.x - 4, pt.y);
        ctx.lineTo(pt.x + 4, pt.y);
        ctx.moveTo(pt.x, pt.y - 4);
        ctx.lineTo(pt.x, pt.y + 4);
        ctx.stroke();
      }
      if (s.tableTarget && s.tableTarget.id === wel.id) {
        if (s.tableTarget.kind === "cell") {
          const cr = worldRectToScreen(c, tableCellRect(wel, s.tableTarget.row, s.tableTarget.col));
          strokeScreenRect(ctx, cr, COLORS.accent, 2);
        } else if (s.tableTarget.kind === "row") {
          const first = worldRectToScreen(c, tableCellRect(wel, s.tableTarget.row, 0));
          const last = worldRectToScreen(c, tableCellRect(wel, s.tableTarget.row, cCount - 1));
          strokeScreenRect(
            ctx,
            { x: first.x, y: first.y, w: last.x + last.w - first.x, h: first.h },
            COLORS.accent,
            2,
          );
        } else if (s.tableTarget.kind === "col") {
          const first = worldRectToScreen(c, tableCellRect(wel, 0, s.tableTarget.col));
          const last = worldRectToScreen(c, tableCellRect(wel, rCount - 1, s.tableTarget.col));
          strokeScreenRect(
            ctx,
            { x: first.x, y: first.y, w: first.w, h: last.y + last.h - first.y },
            COLORS.accent,
            2,
          );
        }
      }
      ctx.restore();
    } else if (
      (wel.kind === "tabs" || wel.kind === "tabs-mobile" || wel.kind === "tabs-vertical") &&
      s.editingId === wel.id &&
      s.editingPart &&
      typeof s.editingPart === "object" &&
      "tab" in s.editingPart
    ) {
      const tr = worldRectToScreen(c, tabRectAt(wel, s.editingPart.tab));
      strokeScreenRect(ctx, tr, COLORS.accent, 2);
      if (tabItemsOf(wel).length < MAX_WIRE_TABS) {
        const pt = tabEndHandlePoint(wel, worldRectToScreen(c, wel));
        ctx.save();
        ctx.fillStyle = COLORS.accent;
        ctx.beginPath();
        if (s.hoverTabEnd) {
          // Hover expands into a 24px circle with a white +.
          const cx = pt.x;
          const cy = pt.y;
          ctx.arc(cx, cy, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 1.6;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(cx - 4, cy);
          ctx.lineTo(cx + 4, cy);
          ctx.moveTo(cx, cy - 4);
          ctx.lineTo(cx, cy + 4);
          ctx.stroke();
        } else {
          const a = wel.kind === "tabs-vertical" ? Math.PI / 2 : 0;
          ctx.arc(pt.x, pt.y, 4.5, a - Math.PI / 2, a + Math.PI / 2);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
    }
  }
  // a selected section's title tab gets the blue selection outline too (Whimsical 10a-section-selected)
  if (sel.length === 1 && sel[0]!.type === "section") {
    const el = sel[0] as SectionElement;
    const r = worldRectToScreen(c, el);
    ctx.save();
    ctx.font = "600 " + SECTION_TITLE.size + "px " + FONT_FAMILY;
    const tw = Math.min(ctx.measureText(el.text || "Section").width, Math.max(20, el.w - 24));
    const tabW = tw + 14;
    const tabH = 22;
    ctx.beginPath();
    ctx.roundRect(Math.round(r.x) + 0.5, Math.round(r.y - tabH + 1) + 0.5, tabW, tabH, [4, 4, 0, 0]);
    ctx.strokeStyle = COLORS.accent;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = el.style.fill;
    ctx.fillRect(r.x + 1.5, r.y - 1.5, tabW - 2, 3);
    ctx.restore();
  }
  // link badges: a small white disc with a link glyph on the top-right corner of linked elements
  for (const id of s.order) {
    const el = s.elements[id];
    if (!el?.link || (el.type === "mindnode" && el.hidden)) continue;
    const b = linkBadge(c, el);
    if (b.x < -20 || b.y < -20 || b.x > width + 20 || b.y > height + 20) continue;
    ctx.beginPath();
    ctx.arc(b.x, b.y, LINK_BADGE_R, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(41, 56, 69, 0.18)";
    ctx.stroke();
    drawIcon(ctx, "link", { x: b.x - 5.5, y: b.y - 5.5, w: 11, h: 11 }, COLORS.accent, "outline");
  }
  // note badges: a small white disc with a note icon on elements that carry a Markdown note (#49).
  // Top-left corner, so it never meets the link badge (top-right) or a mind map's fold circle (right).
  // Sections and frames carry their title along the top edge, so their badge sits bottom-left.
  if (c.zoom >= NOTE_BADGE_MIN_ZOOM) {
    for (const id of s.order) {
      const el = s.elements[id];
      if (!el || el.type === "connector" || el.type === "note" || !el.note) continue;
      if (el.type === "mindnode" && el.hidden) continue;
      const b = noteBadge(c, el);
      if (b.x < -20 || b.y < -20 || b.x > width + 20 || b.y > height + 20) continue;
      const hovered = s.hoverNoteBadgeId === el.id;
      const open = s.openNoteId === el.id;
      const r = hovered ? NOTE_BADGE_R + 1.5 : NOTE_BADGE_R;
      ctx.save();
      if (hovered || open) {
        ctx.shadowColor = "rgba(123, 79, 224, 0.25)";
        ctx.shadowBlur = 6;
        ctx.shadowOffsetY = 1;
      }
      ctx.beginPath();
      ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
      ctx.fillStyle = open ? "#7b4fe0" : hovered ? "#f2ecfc" : "#ffffff";
      ctx.fill();
      ctx.restore();
      ctx.beginPath();
      ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
      ctx.lineWidth = hovered || open ? 1.5 : 1;
      ctx.strokeStyle = hovered || open ? "#7b4fe0" : "rgba(41, 56, 69, 0.18)";
      ctx.stroke();
      drawIcon(
        ctx,
        "sticky-note",
        { x: b.x - 5.5, y: b.y - 5.5, w: 11, h: 11 },
        open ? "#ffffff" : "#7b4fe0",
        "outline",
      );
    }
  }
  if (s.dotsFor) {
    const el = s.elements[s.dotsFor];
    if (el) drawDots(ctx, c, el, s.hoverDot ?? null, s.usedSides, !!s.quickPreview?.branched);
  }
  if (s.liveStroke) {
    ctx.setTransform(dpr * c.zoom, 0, 0, dpr * c.zoom, dpr * c.ox, dpr * c.oy);
    drawStroke(ctx, s.liveStroke);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  if (s.quickPreview) drawQuickPreview(ctx, c, dpr, s.quickPreview);
  if (s.ghost) drawGhost(ctx, c, dpr, s.ghost);
  if (s.eraser) {
    ctx.beginPath();
    ctx.arc(s.eraser.x, s.eraser.y, s.eraser.r, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = "#8a99a8";
    ctx.stroke();
  }
  if (s.guides?.length) drawGuides(ctx, c, s.guides);
  if (s.marquee) {
    const r = worldRectToScreen(c, s.marquee);
    ctx.fillStyle = COLORS.accentFill;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    strokeScreenRect(ctx, r, COLORS.accent, 1);
  }
  jumpFrameChecked = false;
  return { drawn, culled };
}

const hasKids = (s: RenderState, id: ElementId) =>
  s.order.some((k) => (s.elements[k] as { parentId?: string | null } | undefined)?.parentId === id);

/** Placement preview: the element at 55 % opacity with a blue outline and Whimsical's "192 x 96" size tag. */
function drawQuickPreview(
  ctx: CanvasRenderingContext2D,
  c: Camera,
  dpr: number,
  p: { connector: ConnectorElement; ghost: BoardElement | null; branched?: boolean; target?: BoardElement },
) {
  ctx.save();
  ctx.setTransform(dpr * c.zoom, 0, 0, dpr * c.zoom, dpr * c.ox, dpr * c.oy);
  if (p.ghost) {
    ctx.globalAlpha = 0.45;
    drawElement(ctx, p.ghost, c.zoom);
    ctx.globalAlpha = 1;
  }
  if (p.target) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    mindOrOutline(ctx, c, p.target, COLORS.accent, 2);
    ctx.setTransform(dpr * c.zoom, 0, 0, dpr * c.zoom, dpr * c.ox, dpr * c.oy);
  }
  ctx.globalAlpha = 0.9;
  drawConnector(ctx, p.connector, c.zoom, false);
  ctx.restore();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function drawGhost(ctx: CanvasRenderingContext2D, c: Camera, dpr: number, el: BoardElement) {
  const isLineGhost = el.type === "wire" && el.kind === "line";
  ctx.save();
  ctx.setTransform(dpr * c.zoom, 0, 0, dpr * c.zoom, dpr * c.ox, dpr * c.oy);
  if (isLineGhost) {
    ctx.globalAlpha = 0.75;
    drawElement(ctx, { ...el, style: { ...el.style, strokeStyle: "dashed" } }, c.zoom);
  } else {
    ctx.globalAlpha = el.type === "mindnode" ? 0.9 : 0.55;
    drawElement(ctx, el, c.zoom);
  }
  ctx.restore();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (el.type === "icon" || el.type === "mindnode") return;
  const r = worldRectToScreen(c, el);
  if (!isLineGhost) strokeScreenRect(ctx, r, COLORS.accent, 1);
  const label = isLineGhost
    ? el.h > el.w
      ? "0 x " + Math.round(el.h)
      : Math.round(el.w) + " x 0"
    : Math.round(el.w) + " x " + Math.round(el.h);
  ctx.font = "500 11px " + FONT_FAMILY;
  if (el.type === "frame") {
    // frames hang from the pointer's top-left corner, so their size sits just beside the pointer
    const tw = ctx.measureText(label).width;
    ctx.beginPath();
    ctx.roundRect(r.x + 12, r.y + 14, tw + 12, 18, 4);
    ctx.fillStyle = COLORS.accent;
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(label, r.x + 18, r.y + 23.5);
    return;
  }
  ctx.fillStyle = COLORS.accent;
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  ctx.fillText(label, r.x + r.w, r.y + r.h + 6);
}

const unionPt = (r: Rect, p: Point): Rect => {
  const x = Math.min(r.x, p.x);
  const y = Math.min(r.y, p.y);
  return { x, y, w: Math.max(r.x + r.w, p.x) - x, h: Math.max(r.y + r.h, p.y) - y };
};
const pad = (r: Rect, p: number): Rect => ({ x: r.x - p, y: r.y - p, w: r.w + 2 * p, h: r.h + 2 * p });

function drawGrid(ctx: CanvasRenderingContext2D, c: Camera, width: number, height: number) {
  const spacing = GRID_DOT_SPACING * c.zoom;
  if (spacing < 9) return; // too dense when zoomed far out: hide
  const alpha = Math.min(1, (spacing - 9) / 9);
  const startX = (((c.ox % spacing) + spacing) % spacing) - spacing;
  const startY = (((c.oy % spacing) + spacing) % spacing) - spacing;
  const size = 1.6;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = COLORS.dot;
  ctx.beginPath();
  for (let x = startX; x < width + spacing; x += spacing) {
    for (let y = startY; y < height + spacing; y += spacing)
      ctx.rect(Math.round(x) - size / 2, Math.round(y) - size / 2, size, size);
  }
  ctx.fill();
  ctx.globalAlpha = 1;
}

export function drawElement(
  ctx: CanvasRenderingContext2D,
  el: BoardElement,
  zoom: number,
  editing = false,
  editingPart?: "text" | "label" | { tab: number } | { cell: { row: number; col: number } } | null,
  dropdownPass: "all" | "control" | "menu" = "all",
) {
  ctx.globalAlpha = el.style.opacity;
  switch (el.type) {
    case "shape":
      drawShape(ctx, el, zoom, editing);
      break;
    case "icon":
      drawIcon(ctx, el.name, el, el.style.stroke, el.variant);
      break;
    case "text":
      if (!editing) drawTextIn(ctx, el.text, el, el.font, COLORS.ink, zoom, "top");
      break;
    case "sticky":
      drawSticky(ctx, el, zoom, editing);
      break;
    case "section":
      drawSection(ctx, el, zoom, editing);
      break;
    case "connector":
      drawConnector(ctx, el, zoom, editing);
      break;
    case "mindnode": {
      const rootEl = jumpScene?.[el.rootId];
      const layout: MindLayout =
        rootEl?.type === "mindnode" && rootEl.layout === "vertical" ? "vertical" : "horizontal";
      const shape: MindConnectorShape =
        rootEl?.type === "mindnode" && rootEl.connectorShape === "angular" ? "angular" : "curvy";
      drawMindNode(ctx, el, zoom, editing, layout, shape);
      break;
    }
    case "wire":
      drawWire(ctx, el, zoom, editing, editingPart, dropdownPass);
      break;
    case "frame":
      drawFrame(ctx, el, zoom, editing);
      break;
    case "stroke":
      drawStroke(ctx, el);
      break;
    case "note":
      drawNoteCard(ctx, el, zoom);
      break;
  }
  ctx.globalAlpha = 1;
}

function strokeWithStyle(ctx: CanvasRenderingContext2D, st: BoardElement["style"]) {
  if (st.strokeStyle === "none") return;
  ctx.lineWidth = st.strokeWidth;
  ctx.strokeStyle = st.stroke;
  if (st.strokeStyle === "dashed") ctx.setLineDash([6, 4]);
  ctx.stroke();
  if (st.strokeStyle === "dashed") ctx.setLineDash([]);
}

function drawShape(ctx: CanvasRenderingContext2D, el: ShapeElement, zoom: number, editing: boolean) {
  const st = el.style;
  if (Math.min(el.w, el.h) * zoom < 3) {
    ctx.fillStyle = st.strokeStyle === "none" ? st.fill : st.stroke;
    ctx.fillRect(el.x, el.y, el.w, el.h);
    return;
  }
  const rot = el.rotation ?? 0;
  ctx.save();
  if (rot) {
    const cx = el.x + el.w / 2;
    const cy = el.y + el.h / 2;
    const swap = rot === 90 || rot === 270;
    const local: Rect = swap
      ? { x: cx - el.h / 2, y: cy - el.w / 2, w: el.h, h: el.w }
      : { x: el.x, y: el.y, w: el.w, h: el.h };
    ctx.translate(cx, cy);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.translate(-cx, -cy);
    ctx.beginPath();
    shapePath(ctx, el.shape, local, el.radius);
  } else {
    ctx.beginPath();
    shapePath(ctx, el.shape, el, el.radius);
  }
  if (!isOpenShape(el.shape)) {
    ctx.fillStyle = st.fill;
    ctx.fill();
  }
  if (isOpenShape(el.shape)) {
    ctx.lineWidth = Math.max(1.5, st.strokeWidth);
    ctx.strokeStyle = st.strokeStyle === "none" ? st.fill : st.stroke;
    if (st.strokeStyle === "dashed") ctx.setLineDash([6, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
  } else strokeWithStyle(ctx, st);
  ctx.restore();

  // Icon and text stay upright inside the rotated shape's bounding box (Whimsical)
  const ink = st.strokeStyle === "none" && isDark(st.fill) ? "#ffffff" : "#293744";
  const iconColour =
    st.strokeStyle === "none"
      ? isDark(st.fill)
        ? "#ffffff"
        : "#293744"
      : st.stroke.toUpperCase() === "#C4CFDA"
        ? "#293744"
        : st.stroke;
  let tb = textBox(el.shape, el);
  if (el.icon) {
    const s = Math.max(14, Math.min(30, Math.min(el.w, el.h) * 0.34));
    const top = el.text ? el.y + Math.max(10, el.h * 0.14) : el.y + (el.h - s) / 2;
    drawIcon(
      ctx,
      el.icon,
      { x: el.x + (el.w - s) / 2, y: top, w: s, h: s },
      iconColour,
      el.iconVariant ?? "outline",
    );
    if (el.text) tb = { ...tb, y: top + s + 4, h: Math.max(10, el.y + el.h - (top + s + 4) - 6) };
  }
  if (!editing && el.text) {
    drawTextIn(ctx, el.text, tb, el.font, ink, zoom, el.font.valign ?? "middle");
  }
}

function drawSticky(ctx: CanvasRenderingContext2D, el: StickyElement, zoom: number, editing: boolean) {
  if (zoom * el.w > 40) {
    ctx.save();
    ctx.shadowColor = "rgba(41, 56, 69, 0.16)";
    ctx.shadowBlur = 10 * zoom;
    ctx.shadowOffsetY = 3 * zoom;
    ctx.fillStyle = el.style.fill;
    ctx.beginPath();
    ctx.roundRect(el.x, el.y, el.w, el.h, 3);
    ctx.fill();
    ctx.restore();
  } else {
    ctx.fillStyle = el.style.fill;
    ctx.fillRect(el.x, el.y, el.w, el.h);
  }
  if (!editing && el.text)
    drawTextIn(
      ctx,
      el.text,
      { x: el.x + 14, y: el.y + 14, w: el.w - 28, h: el.h - 28 },
      el.font,
      COLORS.ink,
      zoom,
      "top",
    );
}

/** Translucent version of a #rrggbb colour. */
export function tint(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** Hover/selection for a mind map node: a thin blue box hugging the label (Whimsical 06). */
function mindOrOutline(
  ctx: CanvasRenderingContext2D,
  c: Camera,
  el: BoardElement,
  color: string,
  width: number,
  selected = false,
  /** An open node with children shows its fold ring there instead of the add dot. */
  ringed = false,
) {
  if (el.type !== "mindnode") return outline(ctx, c, el, color, width);
  const r = worldRectToScreen(c, el);
  const x = Math.round(r.x) + 0.5,
    y = Math.round(r.y) + 0.5,
    w = Math.round(r.w),
    h = Math.round(r.h);
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.strokeStyle = color;
  ctx.globalAlpha = selected ? 1 : 0.55;
  ctx.lineWidth = selected ? 1.5 : 1;
  ctx.stroke();
  ctx.globalAlpha = 1;
  void ringed;
}

/** Temporary low-opacity branch stripe previewing where a dragged mind map branch will attach. */
function drawMindDropPreview(ctx: CanvasRenderingContext2D, target: MindDropTarget) {
  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.beginPath();
  if (target.layout === "vertical") {
    const dir = target.side === "left" ? -1 : 1;
    const stub = target.fromRoot ? 0 : MIND_STUB * dir;
    const s = { x: target.from.x, y: target.from.y + stub };
    const b = target.to;
    const k = Math.max(10, Math.abs(b.y - s.y) * 0.55) * dir;
    ctx.moveTo(target.from.x, target.from.y);
    if (stub) ctx.lineTo(s.x, s.y);
    ctx.bezierCurveTo(s.x, s.y + k, b.x, b.y - k, b.x, b.y);
  } else {
    const dir = target.side === "left" ? -1 : 1;
    const stub = target.fromRoot ? 0 : MIND_STUB * dir;
    const s = { x: target.from.x + stub, y: target.from.y };
    const b = target.to;
    const k = Math.max(10, Math.abs(b.x - s.x) * 0.55) * dir;
    ctx.moveTo(target.from.x, target.from.y);
    if (stub) ctx.lineTo(s.x, s.y);
    ctx.bezierCurveTo(s.x + k, s.y, b.x - k, b.y, b.x, b.y);
  }
  ctx.strokeStyle = target.colour;
  ctx.lineWidth = target.fromRoot ? 3.5 : 3;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.restore();
}

/** Floating white card drawn under the cursor while dragging a mind map branch (Whimsical 30b/30c/33c). */
function drawMindDragGhost(
  ctx: CanvasRenderingContext2D,
  el: MindNodeElement,
  x: number,
  y: number,
  zoom: number,
  detaching: boolean,
  count?: number,
) {
  // SPEC §14: when dragged past the detach threshold, the pill turns into a white root-style box with larger text
  const font = detaching ? rootFontKeepingEmphasis(el.font) : el.font;
  const size = detaching ? nodeSize(el.text, 0, !!el.icon, font) : { w: el.w, h: el.h };
  const bx = detaching ? x : x - 4;
  const by = detaching ? y - (size.h - el.h) / 2 : y - 2;
  const bw = detaching ? size.w : el.w + 8;
  const bh = detaching ? size.h : el.h + 4;

  ctx.save();
  ctx.shadowColor = detaching ? "rgba(24, 36, 48, 0.16)" : "rgba(24, 36, 48, 0.14)";
  ctx.shadowBlur = detaching ? 12 : 10;
  ctx.shadowOffsetY = 2;
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 6);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.restore();

  const pad = detaching ? MIND_PAD.root.x : MIND_PAD.node.x;
  const textY = detaching ? by : y;
  const textH = detaching ? bh : el.h;
  const mid = textY + textH / 2;
  let lead = 0;
  if (el.icon) {
    const s = Math.round(font.size * 1.25);
    drawIcon(
      ctx,
      el.icon,
      { x: bx + pad, y: mid - s / 2, w: s, h: s },
      detaching ? COLORS.ink : el.colour,
      "colour",
    );
    lead = mindIconSpace(font);
  }
  if (el.text) {
    drawTextIn(
      ctx,
      el.text,
      { x: bx + pad + lead, y: textY, w: (detaching ? bw : el.w) - pad * 2 - lead + 1, h: textH },
      { ...font, align: detaching ? "center" : "left" },
      COLORS.ink,
      zoom,
      "middle",
    );
  }
  // SPEC §41: multi-selection drag carries a small circular count badge on the top-right corner
  if (count && count > 1) {
    const br = 9;
    const bcx = bx + bw;
    const bcy = by;
    ctx.save();
    ctx.beginPath();
    ctx.arc(bcx, bcy, br, 0, Math.PI * 2);
    ctx.fillStyle = "#3d4f5f";
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "600 10px " + FONT_FAMILY;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(count), bcx, bcy + 0.5);
    ctx.restore();
  }
}

/** Interactive child (outer side), root-left (child-left), and bottom (sibling) quick-add indicators. */
function drawMindAddIndicators(
  ctx: CanvasRenderingContext2D,
  c: Camera,
  el: MindNodeElement,
  kids: boolean,
  hover: { id: ElementId; kind: MindAddKind } | null,
  layout: MindLayout = "horizontal",
) {
  for (const kind of ["child", "child-left", "sibling"] as const) {
    const pt = mindAddDotScreen(c, el, kind, kids, layout);
    if (!pt) continue;
    const isHovered = hover?.id === el.id && hover.kind === kind;
    const growsLeft = kind === "child-left" || (kind === "child" && !!el.parentId && el.side === "left");
    ctx.save();
    if (isHovered) {
      ctx.shadowColor = "rgba(24, 36, 48, 0.22)";
      ctx.shadowBlur = 6;
      ctx.shadowOffsetY = 1;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, MIND_ADD_HOVER_R, 0, Math.PI * 2);
      ctx.fillStyle = "#1075c2";
      ctx.fill();
      ctx.shadowColor = "transparent";
      if (kind === "sibling") {
        // Whimsical sibling-branch icon: subtle upper sibling bar + curved line down-right to a white node pill
        ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
        ctx.beginPath();
        ctx.roundRect(pt.x - 1, pt.y - 5.5, 7, 3, 1);
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.6;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(pt.x - 6, pt.y - 4);
        ctx.bezierCurveTo(pt.x - 3.5, pt.y - 4, pt.x - 4.5, pt.y + 3, pt.x - 1, pt.y + 3);
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.roundRect(pt.x - 0.5, pt.y + 0.8, 6.5, 4.4, 1.2);
        ctx.fill();
      } else {
        // Whimsical child-branch icon: horizontal stub into a white child node pill (mirrored for left growth)
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.6;
        ctx.lineCap = "round";
        ctx.beginPath();
        if (growsLeft) {
          ctx.moveTo(pt.x + 6, pt.y);
          ctx.lineTo(pt.x + 1, pt.y);
        } else {
          ctx.moveTo(pt.x - 6, pt.y);
          ctx.lineTo(pt.x - 1, pt.y);
        }
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.roundRect(growsLeft ? pt.x - 6 : pt.x - 0.5, pt.y - 2.5, 6.5, 5, 1.2);
        ctx.fill();
      }
    } else {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, MIND_ADD_DOT_R, 0, Math.PI * 2);
      ctx.fillStyle = QUICK_ADD_BLUE;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawMindNode(
  ctx: CanvasRenderingContext2D,
  el: MindNodeElement,
  zoom: number,
  editing: boolean,
  layout: MindLayout = "horizontal",
  connectorShape: MindConnectorShape = "curvy",
) {
  const root = !el.parentId;
  const mid = el.y + el.h / 2;
  if (el.anchor) {
    const a = el.anchor;
    const fromRoot = el.parentId === el.rootId;
    const dir = el.side === "left" ? -1 : 1;
    ctx.save();
    ctx.beginPath();
    if (layout === "vertical") {
      const b = { x: el.x + el.w / 2, y: dir === -1 ? el.y + el.h : el.y };
      if (connectorShape === "angular") {
        if (Math.abs(b.x - a.x) < 4) {
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
        } else {
          const my = (a.y + b.y) / 2;
          const r = Math.min(8, Math.abs(b.x - a.x) / 2, Math.abs(my - a.y) / 2);
          ctx.moveTo(a.x, a.y);
          ctx.arcTo(a.x, my, b.x, my, r);
          ctx.arcTo(b.x, my, b.x, b.y, r);
          ctx.lineTo(b.x, b.y);
        }
      } else {
        const stub = fromRoot ? 0 : MIND_STUB * dir;
        const s = { x: a.x, y: a.y + stub };
        const k = Math.max(10, Math.abs(b.y - s.y) * 0.55) * dir;
        ctx.moveTo(a.x, a.y);
        if (stub) ctx.lineTo(s.x, s.y);
        ctx.bezierCurveTo(s.x, s.y + k, b.x, b.y - k, b.x, b.y);
      }
    } else {
      const b = { x: dir === -1 ? el.x + el.w : el.x, y: mid };
      if (connectorShape === "angular") {
        if (Math.abs(b.y - a.y) < 4) {
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
        } else {
          const mx = (a.x + b.x) / 2;
          const r = Math.min(8, Math.abs(mx - a.x) / 2, Math.abs(b.y - a.y) / 2);
          ctx.moveTo(a.x, a.y);
          ctx.arcTo(mx, a.y, mx, b.y, r);
          ctx.arcTo(mx, b.y, b.x, b.y, r);
          ctx.lineTo(b.x, b.y);
        }
      } else {
        const stub = fromRoot ? 0 : MIND_STUB * dir;
        const s = { x: a.x + stub, y: a.y };
        const k = Math.max(10, Math.abs(b.x - s.x) * 0.55) * dir;
        ctx.moveTo(a.x, a.y);
        if (stub) ctx.lineTo(s.x, s.y);
        ctx.bezierCurveTo(s.x + k, s.y, b.x - k, b.y, b.x, b.y);
      }
    }
    if (el.lineStyle === "dashed") ctx.setLineDash([8, 6]);
    ctx.strokeStyle = el.colour;
    ctx.lineWidth = fromRoot ? 3 : 2.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.restore();
  }
  if (root) {
    ctx.save();
    ctx.shadowColor = "rgba(24, 36, 48, 0.08)";
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 1;
    ctx.beginPath();
    ctx.roundRect(el.x, el.y, el.w, el.h, 6);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.restore();
  }
  const pad = root ? MIND_PAD.root.x : MIND_PAD.node.x;
  let lead = 0;
  if (el.icon) {
    // the icon sits before the label, one line tall, in the branch colour
    const s = Math.round(el.font.size * 1.25);
    const lines = el.h - (root ? MIND_PAD.root.y : MIND_PAD.node.y) * 2;
    const top = lines > s * 1.6 ? el.y + (root ? MIND_PAD.root.y : MIND_PAD.node.y) + 1 : mid - s / 2;
    drawIcon(ctx, el.icon, { x: el.x + pad, y: top, w: s, h: s }, root ? COLORS.ink : el.colour, "colour");
    lead = mindIconSpace(el.font);
  }
  if (!editing && el.text) {
    drawTextIn(
      ctx,
      el.text,
      { x: el.x + pad + lead, y: el.y, w: el.w - pad * 2 - lead + 1, h: el.h },
      { ...el.font, align: root ? "center" : "left" },
      COLORS.ink,
      zoom,
      "middle",
    );
  }
  if (el.collapsed) {
    // a short coloured stub and a filled circle with the number of folded nodes
    const t = mindToggle(el, layout);
    const r = t.r;
    const isLeft = el.side === "left" && !root;
    ctx.beginPath();
    if (layout === "vertical") {
      ctx.moveTo(t.x, isLeft ? el.y : el.y + el.h);
      ctx.lineTo(t.x, isLeft ? t.y + r : t.y - r);
    } else {
      ctx.moveTo(isLeft ? el.x : el.x + el.w, t.y);
      ctx.lineTo(isLeft ? t.x + r : t.x - r, t.y);
    }
    ctx.strokeStyle = el.colour;
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(t.x, t.y, r, 0, Math.PI * 2);
    ctx.fillStyle = el.colour;
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "600 10px " + FONT_FAMILY;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const n = el.hiddenCount ?? 0;
    ctx.fillText(n > 99 ? "99+" : String(Math.max(1, n)), t.x, t.y + 0.5);
  }
}

export const SECTION_TITLE = { size: 13, pad: 10, height: 30 };

function drawSection(ctx: CanvasRenderingContext2D, el: SectionElement, zoom: number, editing: boolean) {
  ctx.beginPath();
  ctx.roundRect(el.x, el.y, el.w, el.h, 4);
  ctx.fillStyle = el.style.fill;
  ctx.fill();
  strokeWithStyle(ctx, el.style);
  if (zoom * el.w < 60) return;
  // Title tab sitting on the top-left edge, like Whimsical sections.
  const label = el.text || "Section";
  ctx.font = `600 ${SECTION_TITLE.size}px ${FONT_FAMILY}`;
  const tw = Math.min(ctx.measureText(label).width, Math.max(20, el.w - 24));
  const tabW = tw + 14;
  const tabH = 22;
  const ty = el.y - tabH + 1;
  ctx.beginPath();
  ctx.roundRect(el.x, ty, tabW, tabH, [4, 4, 0, 0]);
  ctx.fillStyle = el.style.fill;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = el.style.stroke && el.style.strokeStyle !== "none" ? el.style.stroke : "#c3cdd7";
  ctx.stroke();
  // Hide the seam between tab and body.
  ctx.fillStyle = el.style.fill;
  ctx.fillRect(el.x + 1, el.y - 1, tabW - 2, 3);
  if (editing) return;
  ctx.fillStyle = "#5f6f7e";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(label, el.x + 7, ty + tabH / 2 + 1, tabW - 14);
}

let jumpScene: Record<ElementId, BoardElement> | null = null;
let jumpOrder: ElementId[] | null = null;
let jumpFrameChecked = false;

type JumpBounds = { minX: number; minY: number; maxX: number; maxY: number };
type JumpHit = { p: Point; a: Point; b: Point; other: ConnectorElement };
type JumpGeometry = {
  el: ConnectorElement;
  points: number[];
  routing: ConnectorElement["routing"];
  flat: Point[];
  bounds: JumpBounds;
  segments: JumpBounds[];
};
type JumpCache = {
  geometry: Map<ElementId, JumpGeometry>;
  hits: Map<ElementId, JumpHit[]>;
};
const jumpCaches = new WeakMap<Record<ElementId, BoardElement>, JumpCache>();

function jumpBounds(a: Point, b: Point): JumpBounds {
  return {
    minX: Math.min(a.x, b.x),
    minY: Math.min(a.y, b.y),
    maxX: Math.max(a.x, b.x),
    maxY: Math.max(a.y, b.y),
  };
}
function jumpOverlap(a: JumpBounds, b: JumpBounds): boolean {
  return a.minX <= b.maxX && b.minX <= a.maxX && a.minY <= b.maxY && b.minY <= a.maxY;
}
function hasLineHops(el: ConnectorElement): boolean {
  // The toolbar disables line hops for thick Fill connectors; keep the saved preference.
  return !!el.jump && el.style.strokeWidth < 14;
}
function makeJumpGeometry(el: ConnectorElement): JumpGeometry {
  const flat = flatten(el);
  const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  const segments: JumpBounds[] = [];
  for (const p of flat) {
    bounds.minX = Math.min(bounds.minX, p.x);
    bounds.minY = Math.min(bounds.minY, p.y);
    bounds.maxX = Math.max(bounds.maxX, p.x);
    bounds.maxY = Math.max(bounds.maxY, p.y);
  }
  for (let i = 1; i < flat.length; i++) segments.push(jumpBounds(flat[i - 1]!, flat[i]!));
  return {
    el,
    points: el.points.flatMap((p) => [p.x, p.y]),
    routing: el.routing,
    flat,
    bounds,
    segments,
  };
}
function sameJumpGeometry(g: JumpGeometry, el: ConnectorElement): boolean {
  if (g.routing !== el.routing || g.points.length !== el.points.length * 2) return false;
  for (let i = 0; i < el.points.length; i++) {
    const p = el.points[i]!;
    if (g.points[i * 2] !== p.x || g.points[i * 2 + 1] !== p.y) return false;
  }
  return true;
}
function findJumpHits(a: JumpGeometry, b: JumpGeometry, collectReverse?: JumpHit[]): JumpHit[] {
  const hits: JumpHit[] = [];
  if (!jumpOverlap(a.bounds, b.bounds)) return hits;
  for (let i = 1; i < a.flat.length; i++) {
    for (let j = 1; j < b.flat.length; j++) {
      if (!jumpOverlap(a.segments[i - 1]!, b.segments[j - 1]!)) continue;
      const p = segCross(a.flat[i - 1]!, a.flat[i]!, b.flat[j - 1]!, b.flat[j]!);
      if (p) {
        hits.push({ p, a: a.flat[i - 1]!, b: a.flat[i]!, other: b.el });
        collectReverse?.push({ p, a: b.flat[j - 1]!, b: b.flat[j]!, other: a.el });
      }
    }
  }
  return hits;
}

function getJumpCache(els: Record<ElementId, BoardElement>): JumpCache {
  const old = jumpCaches.get(els);
  if (old && jumpFrameChecked) return old;
  const connectors = Object.values(els).filter(
    (o): o is ConnectorElement => o.type === "connector" && !o.id.startsWith("__"),
  );
  let changed = !old || old.geometry.size !== connectors.length;
  if (!changed && old) {
    for (const c of connectors) {
      const g = old.geometry.get(c.id);
      if (!g || !sameJumpGeometry(g, c)) {
        changed = true;
        break;
      }
    }
  }
  jumpFrameChecked = true;
  if (!changed && old) {
    // Style and hop preferences can change without changing geometry.
    for (const c of connectors) old.geometry.get(c.id)!.el = c;
    for (const hits of old.hits.values()) for (const h of hits) h.other = old.geometry.get(h.other.id)!.el;
    return old;
  }

  const geometry = new Map<ElementId, JumpGeometry>();
  const hits = new Map<ElementId, JumpHit[]>();
  for (const c of connectors) {
    const prev = old?.geometry.get(c.id);
    if (prev && sameJumpGeometry(prev, c)) {
      prev.el = c;
      geometry.set(c.id, prev);
    } else geometry.set(c.id, makeJumpGeometry(c));
    hits.set(c.id, []);
  }

  // Index connectors spatially; unusually large ones are checked against every connector.
  const cell = 256;
  const grid = new Map<string, number[]>();
  const large: number[] = [];
  const list = connectors.map((c) => geometry.get(c.id)!);
  const cellsOf = (b: JumpBounds): [number, number, number, number] | null => {
    const x0 = Math.floor(b.minX / cell),
      x1 = Math.floor(b.maxX / cell);
    const y0 = Math.floor(b.minY / cell),
      y1 = Math.floor(b.maxY / cell);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > 64 || !Number.isFinite(x0 + x1 + y0 + y1)) return null;
    return [x0, x1, y0, y1];
  };
  for (let j = 0; j < list.length; j++) {
    const g = list[j]!;
    const cells = cellsOf(g.bounds);
    const candidates = new Set<number>();
    if (cells) {
      for (const i of large) candidates.add(i);
      for (let x = cells[0]; x <= cells[1]; x++)
        for (let y = cells[2]; y <= cells[3]; y++)
          for (const i of grid.get(x + "," + y) ?? []) candidates.add(i);
    } else {
      for (let i = 0; i < j; i++) candidates.add(i);
    }
    for (const i of [...candidates].sort((x, y) => x - y)) {
      const prev = list[i]!;
      if (!jumpOverlap(prev.bounds, g.bounds)) continue;
      const prevHits = hits.get(prev.el.id)!;
      const ownHits = hits.get(g.el.id)!;
      const reverse: JumpHit[] = [];
      ownHits.push(...findJumpHits(g, prev, reverse));
      prevHits.push(...reverse);
    }
    if (cells) {
      for (let x = cells[0]; x <= cells[1]; x++)
        for (let y = cells[2]; y <= cells[3]; y++) {
          const key = x + "," + y;
          const bucket = grid.get(key);
          if (bucket) bucket.push(j);
          else grid.set(key, [j]);
        }
    } else large.push(j);
  }
  const cache = { geometry, hits };
  jumpCaches.set(els, cache);
  return cache;
}

let jumpIndex: Map<ElementId, number> | null = null;
function connectorJumpHits(el: ConnectorElement, els: Record<ElementId, BoardElement>): JumpHit[] {
  const cache = getJumpCache(els);
  if (els[el.id] === el && cache.hits.has(el.id)) return cache.hits.get(el.id)!;
  // Preview connectors are not necessarily part of the saved scene.
  const existing = cache.geometry.get(el.id);
  if (existing && sameJumpGeometry(existing, el)) return cache.hits.get(el.id)!;
  const g = makeJumpGeometry(el);
  const out: JumpHit[] = [];
  for (const other of cache.geometry.values()) {
    if (other.el.id !== el.id) out.push(...findJumpHits(g, other));
  }
  return out;
}

/** Gaps are cut from the upper connector, preserving everything underneath it. */
function gapHits(el: ConnectorElement, hits: JumpHit[]): JumpHit[] {
  if (!jumpIndex) {
    jumpIndex = new Map((jumpOrder ?? Object.keys(jumpScene ?? {})).map((id, i) => [id, i]));
  }
  const own = jumpIndex.get(el.id) ?? Infinity;
  return hits.filter((h) => {
    const other = jumpScene?.[h.other.id];
    const otherIndex = jumpIndex!.get(h.other.id) ?? -1;
    if (otherIndex <= own) return true;
    return !(other?.type === "connector" && hasLineHops(other));
  });
}

/** Small bridges where `el` crosses other connectors (selection bar ▸ Line jumps). */
function drawJumps(
  ctx: CanvasRenderingContext2D,
  el: ConnectorElement,
  els: Record<ElementId, BoardElement>,
) {
  const R = 6;
  const hits = connectorJumpHits(el, els);
  for (const h of hits) {
    const len = Math.hypot(h.b.x - h.a.x, h.b.y - h.a.y) || 1;
    const ux = (h.b.x - h.a.x) / len;
    const uy = (h.b.y - h.a.y) / len;
    ctx.save();
    ctx.setLineDash([]);
    ctx.fillStyle = COLORS.canvas;
    ctx.beginPath();
    ctx.arc(h.p.x, h.p.y, R + el.style.strokeWidth / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = el.style.stroke;
    ctx.lineWidth = el.style.strokeWidth;
    if (el.hopStyle === "arc") {
      ctx.beginPath();
      const ang = Math.atan2(uy, ux);
      ctx.arc(h.p.x, h.p.y, R, ang + Math.PI, ang, false);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function segCross(a: Point, b: Point, c: Point, d: Point): Point | null {
  const r = { x: b.x - a.x, y: b.y - a.y };
  const s = { x: d.x - c.x, y: d.y - c.y };
  const den = r.x * s.y - r.y * s.x;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / den;
  const u = ((c.x - a.x) * r.y - (c.y - a.y) * r.x) / den;
  if (t <= 0.02 || t >= 0.98 || u <= 0.02 || u >= 0.98) return null;
  return { x: a.x + t * r.x, y: a.y + t * r.y };
}

/** Label box of a connector (world units), or null when it has no label. */
export function connectorLabelBox(
  ctx: CanvasRenderingContext2D,
  el: ConnectorElement,
  text = el.text,
): { box: Rect; lines: string[]; lh: number; font: TextStyle; mid: Point; vertical: boolean } | null {
  if (!text) return null;
  const flat = flatten(el);
  const m = pointAt(flat, el.labelPos ?? 0.5);
  const font: TextStyle = el.font ?? { size: 15, bold: false, align: "center" };
  const lines = wrapText(text, 180, font);
  const lh = font.size * LINE_HEIGHT;
  ctx.save();
  ctx.font = fontCss(font);
  const w = Math.max(...lines.map((l) => ctx.measureText(l).width));
  ctx.restore();
  let vertical = false;
  let best = Infinity;
  for (let i = 1; i < flat.length; i++) {
    const d = distToSegment(m, flat[i - 1]!, flat[i]!);
    if (d < best) {
      best = d;
      vertical = Math.abs(flat[i]!.y - flat[i - 1]!.y) > Math.abs(flat[i]!.x - flat[i - 1]!.x);
    }
  }
  const h = lines.length * lh;
  return { box: { x: m.x - w / 2, y: m.y - h / 2, w, h }, lines, lh, font, mid: m, vertical };
}

/** Whimsical label gap: ~3px clear space on No background, ~12px H / 10px V on Solid background. */
const LABEL_PAD_ALONG = 3;
const LABEL_PAD_ACROSS = 2;
const LABEL_SOLID_PAD_X = 12;
const LABEL_SOLID_PAD_Y = 10;

function labelGap(l: { box: Rect; vertical: boolean }, solid = false, extra = 0): Rect {
  if (solid) {
    const px = LABEL_SOLID_PAD_X + extra;
    const py = LABEL_SOLID_PAD_Y + extra;
    return { x: l.box.x - px, y: l.box.y - py, w: l.box.w + 2 * px, h: l.box.h + 2 * py };
  }
  const px = (l.vertical ? LABEL_PAD_ACROSS : LABEL_PAD_ALONG) + extra;
  const py = (l.vertical ? LABEL_PAD_ALONG : LABEL_PAD_ACROSS) + extra;
  return { x: l.box.x - px, y: l.box.y - py, w: l.box.w + 2 * px, h: l.box.h + 2 * py };
}

function drawConnector(ctx: CanvasRenderingContext2D, el: ConnectorElement, zoom: number, editing: boolean) {
  const pts = el.points;
  if (pts.length < 2) return;
  const st = el.style;
  const isThick = st.strokeWidth >= 14;
  const solidBg = el.labelBg === "solid";
  const label = zoom > 0.25 ? connectorLabelBox(ctx, el, editing ? el.text || "Add text" : el.text) : null;
  const clipped = !!label && (!isThick || solidBg);
  if (clipped && label) {
    const g = labelGap(label, solidBg, editing ? 3 : 0);
    ctx.save();
    ctx.beginPath();
    ctx.rect(-1e6, -1e6, 2e6, 2e6);
    if (solidBg || editing) ctx.roundRect(g.x, g.y, g.w, g.h, 4);
    else ctx.rect(g.x, g.y, g.w, g.h);
    ctx.clip("evenodd");
  }
  ctx.lineWidth = st.strokeWidth;
  ctx.strokeStyle = st.stroke;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  if (st.strokeStyle === "dashed") ctx.setLineDash([6, 5]);
  const jumps = hasLineHops(el) && jumpScene;
  const flat = flatten(el);
  const gaps =
    jumps && el.hopStyle !== "arc" && jumpScene ? gapHits(el, connectorJumpHits(el, jumpScene)) : [];
  if (gaps.length) {
    ctx.save();
    const radius = 6 + st.strokeWidth / 2;
    // Intersecting individual exclusions preserves the union when gap circles overlap.
    const clipGaps = (group: JumpHit[]) => {
      ctx.beginPath();
      ctx.rect(-1e6, -1e6, 2e6, 2e6);
      for (const h of group) {
        ctx.moveTo(h.p.x + radius, h.p.y);
        ctx.arc(h.p.x, h.p.y, radius, 0, Math.PI * 2);
      }
      ctx.clip("evenodd");
    };
    // Put overlapping circles in separate clipping passes; each pass only contains disjoint holes.
    const layers: JumpHit[][] = [];
    for (const h of gaps) {
      const layer = layers.find((layer) =>
        layer.every((o) => Math.hypot(o.p.x - h.p.x, o.p.y - h.p.y) > radius * 2),
      );
      if (layer) layer.push(h);
      else layers.push([h]);
    }
    for (const layer of layers) clipGaps(layer);
  }
  ctx.beginPath();
  const startTrim = el.arrowStart === "none" ? 0 : arrowTrim(el.arrowStart, st.strokeWidth);
  const endTrim = el.arrowEnd === "none" ? 0 : arrowTrim(el.arrowEnd, st.strokeWidth);
  if (el.routing === "curved" && pts.length === 4) {
    const [p0, p1, p2, p3] = pts as [Point, Point, Point, Point];
    const a = trimToward(p0, p1, startTrim);
    const b = trimToward(p3, p2, endTrim);
    ctx.moveTo(a.x, a.y);
    ctx.bezierCurveTo(p1.x, p1.y, p2.x, p2.y, b.x, b.y);
  } else {
    const path = roundedElbow(pts, 8);
    const a = trimToward(pts[0]!, pts[1]!, startTrim);
    ctx.moveTo(a.x, a.y);
    for (let i = 1; i < path.length; i++) {
      const seg = path[i]!;
      const last = i === path.length - 1;
      const to = last ? trimToward(pts[pts.length - 1]!, pts[pts.length - 2]!, endTrim) : seg.to;
      if (seg.ctrl) ctx.quadraticCurveTo(seg.ctrl.x, seg.ctrl.y, to.x, to.y);
      else ctx.lineTo(to.x, to.y);
    }
  }
  ctx.stroke();
  if (gaps.length) ctx.restore();
  ctx.setLineDash([]);
  drawArrow(ctx, el.arrowEnd, flat[flat.length - 1]!, flat[flat.length - 2]!, st);
  drawArrow(ctx, el.arrowStart, flat[0]!, flat[1]!, st);
  if (jumps && el.hopStyle === "arc" && jumpScene) drawJumps(ctx, el, jumpScene);
  if (clipped) ctx.restore();
  if (label && solidBg) {
    const g = labelGap(label, true, 0);
    ctx.save();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.roundRect(g.x, g.y, g.w, g.h, 4);
    ctx.fill();
    ctx.restore();
  }
  if (label && !editing) {
    const { box, lines, lh, font, mid } = label;
    ctx.font = fontCss(font);
    ctx.fillStyle =
      el.labelColor ?? (isThick && !solidBg ? (isDark(st.stroke) ? "#ffffff" : "#293744") : COLORS.ink);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    lines.forEach((l, i) => ctx.fillText(l, mid.x, box.y + lh * (i + 0.5)));
  }
  if (label && editing) {
    const g = labelGap(label, solidBg, 3);
    ctx.save();
    ctx.lineWidth = 1.5 / zoom;
    ctx.strokeStyle = "#2987d7";
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.roundRect(g.x, g.y, g.w, g.h, 4);
    ctx.stroke();
    ctx.restore();
  }
}

/** How far the shaft stops short of the tip so it joins cleanly without poking out or crossing hollow markers. */
function arrowTrim(kind: Arrowhead, w: number): number {
  const s = Math.max(2, w);
  switch (kind) {
    case "none":
      return 0;
    case "arrow":
    case "triangle":
      return Math.max(9, s * 2.25) * 0.72;
    case "circle":
      return Math.max(4.5, s * 1.35) * 0.9;
    case "diamond":
      return Math.max(11, s * 2.8) * 0.8;
    case "fork":
      return Math.max(7, s * 1.9) * 0.85;
    case "zero-or-one":
    case "zero-or-many": {
      // Use the same capped dimensions as drawArrow for thick connectors.
      if (s <= 5) return kind === "zero-or-one" ? Math.max(20, s * 5.2) : Math.max(22, s * 5.6);
      const er = Math.min(s, 5);
      const r = Math.max(5.5, er * 1.38);
      const outer =
        kind === "zero-or-one"
          ? Math.max(5, er * 1.25) + r + Math.max(4.5, er * 1.2) + r
          : Math.max(7.5, er * 1.9) + r + Math.max(4, er) + r;
      // The round end of a thick shaft extends half its width toward the hollow circle.
      return outer + s / 2;
    }
    case "one":
      return Math.max(3, s * 0.8);
    case "one-or-many":
      return Math.max(4, s * 1.1);
  }
}

function trimToward(p: Point, toward: Point, d: number): Point {
  if (d <= 0) return p;
  const len = Math.hypot(toward.x - p.x, toward.y - p.y);
  if (len < 0.001) return p;
  const k = Math.min(d, len / 2) / len;
  return { x: p.x + (toward.x - p.x) * k, y: p.y + (toward.y - p.y) * k };
}

/** Elbow polyline with rounded bends. */
function roundedElbow(pts: Point[], r: number): { to: Point; ctrl?: Point }[] {
  const out: { to: Point; ctrl?: Point }[] = [{ to: pts[0]! }];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1]!,
      b = pts[i]!,
      c = pts[i + 1]!;
    const la = Math.hypot(b.x - a.x, b.y - a.y);
    const lc = Math.hypot(c.x - b.x, c.y - b.y);
    const rr = Math.min(r, la / 2, lc / 2);
    const p1 = { x: b.x + ((a.x - b.x) * rr) / (la || 1), y: b.y + ((a.y - b.y) * rr) / (la || 1) };
    const p2 = { x: b.x + ((c.x - b.x) * rr) / (lc || 1), y: b.y + ((c.y - b.y) * rr) / (lc || 1) };
    out.push({ to: p1 });
    out.push({ to: p2, ctrl: b });
  }
  out.push({ to: pts[pts.length - 1]! });
  return out;
}

/** Traces a closed polygon whose corners are rounded with radius `r`. */
function roundedPolyPath(ctx: CanvasRenderingContext2D, pts: [number, number][], r: number) {
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n]!;
    const curr = pts[i]!;
    const next = pts[(i + 1) % n]!;
    const v1x = prev[0] - curr[0];
    const v1y = prev[1] - curr[1];
    const l1 = Math.hypot(v1x, v1y) || 1;
    const v2x = next[0] - curr[0];
    const v2y = next[1] - curr[1];
    const l2 = Math.hypot(v2x, v2y) || 1;
    const rr = Math.min(r, l1 * 0.4, l2 * 0.4);
    const p1x = curr[0] + (v1x / l1) * rr;
    const p1y = curr[1] + (v1y / l1) * rr;
    const p2x = curr[0] + (v2x / l2) * rr;
    const p2y = curr[1] + (v2y / l2) * rr;
    if (i === 0) ctx.moveTo(p1x, p1y);
    else ctx.lineTo(p1x, p1y);
    ctx.quadraticCurveTo(curr[0], curr[1], p2x, p2y);
  }
  ctx.closePath();
}

function drawArrow(
  ctx: CanvasRenderingContext2D,
  kind: Arrowhead,
  tip: Point,
  from: Point,
  st: BoardElement["style"],
) {
  if (kind === "none" || !from) return;
  const ang = Math.atan2(tip.y - from.y, tip.x - from.x);
  const s = Math.max(2, st.strokeWidth);
  const erStroke = Math.min(s, 5);
  ctx.save();
  ctx.translate(tip.x, tip.y);
  ctx.rotate(ang);
  ctx.fillStyle = st.stroke;
  ctx.strokeStyle = st.stroke;
  ctx.lineWidth = erStroke;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  if (kind === "arrow" || kind === "triangle") {
    // Whimsical rounded triangle: ~9px long x 13px tall on a 4px line, all 3 corners rounded (~1.1px)
    const len = Math.max(9, s * 2.25);
    const half = Math.max(6.5, s * 1.625);
    const rad = Math.max(1.1, s * 0.28);
    ctx.beginPath();
    roundedPolyPath(
      ctx,
      [
        [0, 0],
        [-len, -half],
        [-len, half],
      ],
      rad,
    );
    ctx.fill();
  } else if (kind === "circle") {
    const r = Math.max(4.8, s * 1.35);
    ctx.beginPath();
    ctx.arc(-r * 0.45, 0, r, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === "diamond") {
    const len = Math.max(12, s * 3.0);
    const half = Math.max(6, s * 1.5);
    const rad = Math.max(0.8, s * 0.2);
    ctx.beginPath();
    roundedPolyPath(
      ctx,
      [
        [0, 0],
        [-len / 2, -half],
        [-len, 0],
        [-len / 2, half],
      ],
      rad,
    );
    ctx.fill();
  } else if (kind === "fork") {
    // Widening filled shape whose tip end is concave/notched (matches connector-arrow-fork.png)
    const len = Math.max(8, s * 2.1);
    const half = Math.max(6.5, s * 1.65);
    const neck = s * 0.5;
    ctx.beginPath();
    roundedPolyPath(
      ctx,
      [
        [0, -half],
        [-len * 0.35, 0],
        [0, half],
        [-len, neck],
        [-len, -neck],
      ],
      Math.max(0.8, s * 0.2),
    );
    ctx.fill();
  } else if (kind === "zero-or-one") {
    const r = Math.max(5.5, erStroke * 1.38);
    const barHalf = Math.max(6.5, erStroke * 1.7);
    const barX = -Math.max(5, erStroke * 1.25);
    const circX = barX - r - Math.max(4.5, erStroke * 1.2);
    // short stem from circle to tip
    ctx.beginPath();
    ctx.moveTo(circX + r, 0);
    ctx.lineTo(0, 0);
    // perpendicular bar
    ctx.moveTo(barX, -barHalf);
    ctx.lineTo(barX, barHalf);
    ctx.stroke();
    // hollow circle
    ctx.beginPath();
    ctx.arc(circX, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  } else if (kind === "one") {
    const barHalf = Math.max(6.5, erStroke * 1.7);
    const x1 = -Math.max(4, erStroke * 1.1);
    const x2 = x1 - Math.max(5.5, erStroke * 1.45);
    ctx.beginPath();
    ctx.moveTo(x2, 0);
    ctx.lineTo(0, 0);
    ctx.moveTo(x1, -barHalf);
    ctx.lineTo(x1, barHalf);
    ctx.moveTo(x2, -barHalf);
    ctx.lineTo(x2, barHalf);
    ctx.stroke();
  } else if (kind === "zero-or-many") {
    const r = Math.max(5.5, erStroke * 1.38);
    const footLen = Math.max(7.5, erStroke * 1.9);
    const footHalf = Math.max(6.5, erStroke * 1.7);
    const circX = -footLen - r - Math.max(4, erStroke * 1.0);
    ctx.beginPath();
    ctx.moveTo(circX + r, 0);
    ctx.lineTo(0, 0);
    // rounded crow's foot prongs
    ctx.moveTo(-footLen, 0);
    ctx.quadraticCurveTo(-footLen * 0.4, -footHalf * 0.85, 0, -footHalf);
    ctx.moveTo(-footLen, 0);
    ctx.quadraticCurveTo(-footLen * 0.4, footHalf * 0.85, 0, footHalf);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(circX, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  } else if (kind === "one-or-many") {
    const footLen = Math.max(7.5, erStroke * 1.9);
    const footHalf = Math.max(6.5, erStroke * 1.7);
    const barX = -footLen - Math.max(4.5, erStroke * 1.15);
    ctx.beginPath();
    ctx.moveTo(barX, 0);
    ctx.lineTo(0, 0);
    ctx.moveTo(barX, -footHalf);
    ctx.lineTo(barX, footHalf);
    ctx.moveTo(-footLen, 0);
    ctx.quadraticCurveTo(-footLen * 0.4, -footHalf * 0.85, 0, -footHalf);
    ctx.moveTo(-footLen, 0);
    ctx.quadraticCurveTo(-footLen * 0.4, footHalf * 0.85, 0, footHalf);
    ctx.stroke();
  }
  ctx.restore();
}

/** Paints wrapped text inside `box`, honouring alignment; skipped when too small to read. */
function drawTextIn(
  ctx: CanvasRenderingContext2D,
  text: string,
  box: Rect,
  f: TextStyle,
  colour: string,
  zoom: number,
  valign: "top" | "middle" | "bottom",
) {
  if (f.size * zoom < 4 || !text) return;
  const lines = wrapText(text, Math.max(4, box.w), f);
  const lh = f.size * LINE_HEIGHT;
  const total = lines.length * lh;
  let y =
    valign === "middle"
      ? box.y + (box.h - total) / 2
      : valign === "bottom"
        ? box.y + Math.max(0, box.h - total)
        : box.y;
  ctx.font = fontCss(f);
  ctx.fillStyle = colour;
  ctx.textBaseline = "middle";
  ctx.textAlign = f.align;
  const x = f.align === "left" ? box.x : f.align === "right" ? box.x + box.w : box.x + box.w / 2;
  for (const l of lines) {
    ctx.fillText(l, x, y + lh / 2);
    y += lh;
  }
}

export function isDark(hex: string): boolean {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return false;
  const n = parseInt(m[1]!, 16);
  const l = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return l < 140;
}

function strokeScreenRect(ctx: CanvasRenderingContext2D, r: Rect, color: string, width: number) {
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.strokeRect(Math.round(r.x) + 0.5, Math.round(r.y) + 0.5, Math.round(r.w), Math.round(r.h));
}

/** Hover/target outline that follows the element's real shape. */
function outline(ctx: CanvasRenderingContext2D, c: Camera, el: BoardElement, color: string, width: number) {
  if (el.type === "connector") {
    const pts = flatten(el).map((p) => worldToScreen(c, p));
    const label = el.text && c.zoom > 0.25 ? connectorLabelBox(ctx, el, el.text) : null;
    ctx.save();
    if (label) {
      const g = worldRectToScreen(c, labelGap(label, el.labelBg === "solid", 2));
      ctx.beginPath();
      ctx.rect(-1e6, -1e6, 2e6, 2e6);
      ctx.rect(g.x, g.y, g.w, g.h);
      ctx.clip("evenodd");
    }
    ctx.lineWidth = width + 3;
    ctx.strokeStyle = "rgba(59, 130, 246, 0.3)";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(pts[0]!.x, pts[0]!.y);
    for (const p of pts.slice(1)) ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.restore();
    if (label) {
      const g = worldRectToScreen(c, labelGap(label, el.labelBg === "solid", 2));
      ctx.save();
      ctx.lineWidth = 1;
      ctx.strokeStyle = COLORS.accent;
      ctx.strokeRect(Math.round(g.x) + 0.5, Math.round(g.y) + 0.5, Math.round(g.w), Math.round(g.h));
      for (const hx of [g.x, g.x + g.w]) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(Math.round(hx - 3), Math.round(g.y + g.h / 2 - 3), 6, 6);
        ctx.strokeRect(Math.round(hx - 3) + 0.5, Math.round(g.y + g.h / 2 - 3) + 0.5, 5, 5);
      }
      ctx.restore();
    }
    return;
  }
  if (el.type === "shape" && el.shape !== "rect") {
    const r = worldRectToScreen(c, el);
    ctx.beginPath();
    shapePath(ctx, el.shape, r, el.radius * c.zoom);
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
    return;
  }
  strokeScreenRect(ctx, worldRectToScreen(c, el), color, width);
}

/** Corner handles only, as in Whimsical: the middle of each edge carries a quick-add trigger. */
const CORNER_HANDLES: Handle[] = ["nw", "ne", "se", "sw"];

function drawHandles(ctx: CanvasRenderingContext2D, b: Rect, handles: Handle[] = CORNER_HANDLES) {
  const s = 8;
  ctx.lineWidth = 1;
  for (const h of handles) {
    if (handles.length > 2 && b.w < 24 && (h === "n" || h === "s")) continue;
    if (handles.length > 2 && b.h < 24 && (h === "e" || h === "w")) continue;
    const p = handlePoint(b, h);
    const x = Math.round(p.x - s / 2) + 0.5;
    const y = Math.round(p.y - s / 2) + 0.5;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x, y, s, s);
    ctx.strokeStyle = COLORS.handleStroke;
    ctx.strokeRect(x, y, s, s);
  }
}

function drawConnectorSelection(ctx: CanvasRenderingContext2D, c: Camera, el: BoardElement) {
  if (el.type !== "connector") return;
  outline(ctx, c, el, COLORS.accent, 2);
  for (const end of [el.start, el.end]) {
    const p = worldToScreen(c, end);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = COLORS.accent;
    ctx.stroke();
  }
}

/** Connection dots shown around a hovered/selected element; drag to connect, click to quick-add. */
/** Quick-add triggers sit right on the middle of each edge of the shape (Whimsical). */
export function dotPositions(c: Camera, el: Rect): Record<Side, Point> {
  const r = worldRectToScreen(c, el);
  const out = {} as Record<Side, Point>;
  for (const s of SIDES) out[s] = sidePoint(r, s, 0);
  return out;
}

export const QUICK_ADD_BLUE = "#2484d4";

/** Outward direction of a side, in screen space. */
export function sideDir(s: Side): Point {
  return s === "top"
    ? { x: 0, y: -1 }
    : s === "bottom"
      ? { x: 0, y: 1 }
      : s === "left"
        ? { x: -1, y: 0 }
        : { x: 1, y: 0 };
}

/**
 * Connector-drag target overlay (Whimsical section 19):
 * shape-following blue outline + thin center guide lines + blue center dot with translucent halo.
 * Images omit the outer outline (19i); text places the target dot on its top midpoint (19f).
 */
/**
 * Drop target of a standalone note being dragged onto it: Whimsy's blue outline with a light blue
 * wash, so it reads as "drop here to attach" and not as a connector target (no centre dot).
 */
function drawNoteDropTarget(ctx: CanvasRenderingContext2D, c: Camera, el: BoardElement) {
  const r = worldRectToScreen(c, el);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(r.x - 3, r.y - 3, r.w + 6, r.h + 6, 6);
  ctx.fillStyle = "rgba(36, 132, 212, 0.12)";
  ctx.fill();
  ctx.restore();
  mindOrOutline(ctx, c, el, COLORS.accent, 2.5);
}

function drawConnectorTarget(ctx: CanvasRenderingContext2D, c: Camera, el: BoardElement) {
  const isImage = el.type === "wire" && el.kind === "image";
  if (!isImage) mindOrOutline(ctx, c, el, COLORS.accent, 2);
  const r = worldRectToScreen(c, el);
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  if (el.type === "text") {
    // 19f: blue dot with halo at top midpoint
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, r.y, 11, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(41, 135, 215, 0.24)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, r.y, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.accent;
    ctx.fill();
    ctx.restore();
    return;
  }
  ctx.save();
  if (el.type !== "mindnode" && el.type !== "icon") {
    // thin horizontal & vertical center guide lines across the target
    ctx.strokeStyle = "rgba(215, 75, 110, 0.4)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(r.x, Math.round(cy) + 0.5);
    ctx.lineTo(r.x + r.w, Math.round(cy) + 0.5);
    ctx.moveTo(Math.round(cx) + 0.5, r.y);
    ctx.lineTo(Math.round(cx) + 0.5, r.y + r.h);
    ctx.stroke();
  }
  // center blue dot with translucent halo
  ctx.beginPath();
  ctx.arc(cx, cy, 11, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(41, 135, 215, 0.24)";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = COLORS.accent;
  ctx.fill();
  ctx.restore();
}

function drawDots(
  ctx: CanvasRenderingContext2D,
  c: Camera,
  el: BoardElement,
  hot: Side | null,
  used?: ReadonlySet<Side>,
  branched = false,
) {
  void used;
  if (isWireTabs(el)) return;
  const sides = connectionDotSides(el);
  if (sides.length === 0) return;
  const pos = dotPositions(c, el);
  for (const s of sides) {
    const p = pos[s];
    const d = sideDir(s);
    ctx.fillStyle = QUICK_ADD_BLUE;
    if (s !== hot) {
      // at rest: a small blue semicircle (4.5px radius) protruding outward from the edge
      const a = Math.atan2(d.y, d.x);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4.5, a - Math.PI / 2, a + Math.PI / 2);
      ctx.closePath();
      ctx.fill();
      continue;
    }
    // hovered: a 24px blue circle with a white arrow pointing outward
    ctx.beginPath();
    ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(d.y, d.x));
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 1.8;
    if (!branched) {
      // straight add: a short line ending in a small filled square (–■)
      ctx.beginPath();
      ctx.moveTo(-6, 0);
      ctx.lineTo(1.5, 0);
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(2, -3.2, 6.4, 6.4);
    } else {
      // branch: a line into a square, with a second branch dropping down and turning outward
      ctx.beginPath();
      ctx.moveTo(-6, -3);
      ctx.lineTo(1, -3);
      ctx.moveTo(-2.5, -3);
      ctx.lineTo(-2.5, 3.5);
      ctx.lineTo(2, 3.5);
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(1.5, -6, 5.6, 5.6);
      ctx.beginPath();
      ctx.moveTo(2.5, 1.2);
      ctx.lineTo(5.5, 3.5);
      ctx.lineTo(2.5, 5.8);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawGuides(ctx: CanvasRenderingContext2D, c: Camera, guides: Guide[]) {
  ctx.strokeStyle = COLORS.guide;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const g of guides) {
    if (g.axis === "x") {
      const a = worldToScreen(c, { x: g.at, y: g.from });
      const b = worldToScreen(c, { x: g.at, y: g.to });
      ctx.moveTo(Math.round(a.x) + 0.5, a.y - 6);
      ctx.lineTo(Math.round(b.x) + 0.5, b.y + 6);
    } else {
      const a = worldToScreen(c, { x: g.from, y: g.at });
      const b = worldToScreen(c, { x: g.to, y: g.at });
      ctx.moveTo(a.x - 6, Math.round(a.y) + 0.5);
      ctx.lineTo(b.x + 6, Math.round(b.y) + 0.5);
    }
  }
  ctx.stroke();
  // end ticks across each equal-spacing measurement
  ctx.beginPath();
  for (const g of guides) {
    if (!g.spacing) continue;
    if (g.axis === "y") {
      const a = worldToScreen(c, { x: g.from, y: g.at });
      const b = worldToScreen(c, { x: g.to, y: g.at });
      const y = Math.round(a.y) + 0.5;
      for (const x of [a.x, b.x]) {
        ctx.moveTo(Math.round(x) + 0.5, y - 5);
        ctx.lineTo(Math.round(x) + 0.5, y + 5);
      }
    } else {
      const a = worldToScreen(c, { x: g.at, y: g.from });
      const b = worldToScreen(c, { x: g.at, y: g.to });
      const x = Math.round(a.x) + 0.5;
      for (const y of [a.y, b.y]) {
        ctx.moveTo(x - 5, Math.round(y) + 0.5);
        ctx.lineTo(x + 5, Math.round(y) + 0.5);
      }
    }
  }
  ctx.stroke();
}

export const LINK_BADGE_R = 9;
/** Screen centre of an element's link badge (top-right corner, nudged outwards). */
export function linkBadge(c: Camera, el: BoardElement): { x: number; y: number } {
  const r = worldRectToScreen(c, el);
  return { x: r.x + r.w + 2, y: r.y - 2 };
}

export const NOTE_BADGE_R = 9;
/** Note badges are hidden when zoomed out far, like the issue's 30% threshold. */
export const NOTE_BADGE_MIN_ZOOM = 0.3;

/** Screen centre of an element's note badge: top-left corner, or bottom-left for sections and frames. */
export function noteBadge(c: Camera, el: BoardElement): { x: number; y: number } {
  const r = worldRectToScreen(c, el);
  if (el.type === "section" || el.type === "frame") return { x: r.x - 2, y: r.y + r.h + 2 };
  return { x: r.x - 2, y: r.y - 2 };
}

/** Standalone note, title-only card (Anthony's choice): a white card with a note icon and the title. */
function drawNoteCard(ctx: CanvasRenderingContext2D, el: NoteElement, zoom: number) {
  const radius = 6;
  ctx.save();
  if (zoom * el.w > 40) {
    ctx.shadowColor = "rgba(41, 56, 69, 0.14)";
    ctx.shadowBlur = 8 * zoom;
    ctx.shadowOffsetY = 2 * zoom;
  }
  ctx.beginPath();
  ctx.roundRect(el.x, el.y, el.w, el.h, radius);
  ctx.fillStyle = el.style.fill && el.style.fill !== "transparent" ? el.style.fill : "#ffffff";
  ctx.fill();
  ctx.restore();
  if (el.style.strokeWidth > 0 && el.style.stroke !== "transparent") {
    ctx.beginPath();
    ctx.roundRect(el.x + 0.5, el.y + 0.5, Math.max(0, el.w - 1), Math.max(0, el.h - 1), radius);
    ctx.lineWidth = el.style.strokeWidth;
    ctx.strokeStyle = el.style.stroke || "#d5dde5";
    ctx.stroke();
  }
  const pad = 12;
  const icon = Math.min(18, Math.max(10, el.h - 2 * pad));
  const showIcon = el.w > icon + 2 * pad + 20;
  if (showIcon) {
    drawIcon(
      ctx,
      "sticky-note",
      { x: el.x + pad, y: el.y + (el.h - icon) / 2, w: icon, h: icon },
      "#7b4fe0",
      "outline",
    );
  }
  const size = 16;
  if (size * zoom < 4) return;
  const left = el.x + pad + (showIcon ? icon + 8 : 0);
  const maxW = el.x + el.w - pad - left;
  if (maxW <= 4) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, el.y, maxW, el.h);
  ctx.clip();
  ctx.font = "600 " + size + "px " + FONT_FAMILY;
  ctx.fillStyle = COLORS.ink;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  let title = noteTitle(el.markdown ?? "");
  if (ctx.measureText(title).width > maxW) {
    let lo = 1;
    let hi = title.length;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (ctx.measureText(title.slice(0, mid) + "…").width <= maxW) lo = mid;
      else hi = mid - 1;
    }
    title = title.slice(0, lo).trimEnd() + "…";
  }
  ctx.fillText(title, left, el.y + el.h / 2 + 1);
  ctx.restore();
}
