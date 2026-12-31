import {
  defaultCamera,
  fitRect,
  nextZoomStep,
  panBy,
  screenToWorld,
  worldRectToScreen,
  worldToScreen as worldToScreenPt,
  zoomAt,
  type Camera,
} from "./camera";
import { rectContainsRect, rectContainsPoint, rectFromPoints, rectsIntersect, snap } from "./geometry";
import { newId } from "./ids";
import { Keymap, isModPressed, type BoardMode, type KeyInput } from "./keyboard";
import { Scene, type Transaction } from "./scene";
import {
  SHAPE_SIZES,
  STICKY_SIZE,
  TEXT_DEFAULT_W,
  SECTION_DEFAULT,
  freeEnd,
  connectionDotSides,
  isConnectable,
  makeConnector,
  makeSection,
  makeIcon,
  makeShape,
  makeSticky,
  makeText,
} from "./elements";
import { NOTE_CARD_SIZE, addNote, appendNoteMarkdown, canHoldNote, detachNote, makeNote } from "./notes";
import {
  connectorLayout,
  distToPolyline,
  flatten,
  nearestSide,
  pointAt,
  projectOntoPolyline,
} from "./connectors";
import { snapSpacing, snapToObjects, type Guide, type SpacingCache } from "./snapping";
import { directionalRect, findQuickAddTarget, OPPOSITE_SIDE, quickAddConnector } from "./quickAdd";
import {
  DEVICE_LABELS,
  DEVICE_SIZES,
  FRAME_TITLE,
  WIRE_SIZES,
  deviceOf,
  fitWidth,
  isFrameTool,
  isWireTool,
  makeFrame,
  makeWire,
  wireKindOf,
  wireTextBox,
} from "./wireframe";
import {
  ERASER_RADIUS,
  STROKE_WIDTHS,
  distToStroke,
  makeStroke,
  recogniseShape,
  scaleStroke,
  speedPressure,
  strokeHitBySweep,
  type StrokePoint,
} from "./strokes";
import {
  BRANCH_COLOURS,
  changedOnly,
  childrenOf,
  findMindDropTarget,
  inMindToggle,
  inMindTogglePath,
  isMind,
  layoutMindMap,
  makeMindNode,
  MIND_ADD_HIT_R,
  MIND_PAD,
  mindAddDotScreen,
  rootFontKeepingEmphasis,
  mindIconSpace,
  mindLayoutOf,
  mindSideOf,
  mindToggle,
  nodeSize,
  subtree,
  indicesInGap,
  type MindAddKind,
  type MindConnectorShape,
  type MindDropTarget,
  type MindLayout,
  type MindSide,
} from "./mindmap";
import { ICON_DEFAULT } from "./icons";
import { normaliseUrl, registerArrangeBindings, type UiRequest } from "./arrange";
import { isWireRectangle, liftWireContents, wireContents } from "./containers";
import { PANELS } from "./toolbar";
import { deleteKeepingConnections, saveAsDefaultStyle, withDefaultStyle } from "./menu";
import { textHeight, LINE_HEIGHT, wrapText, measurer, TEXT_SIZES_ALL } from "./text";
import { nextLoremSeed, visibleLoremText } from "./lorem";
import {
  WF,
  WIRE_SLIDER_HEIGHTS,
  activeTabOf,
  addTabPatch,
  isWireTabs,
  MAX_WIRE_TABS,
  tabEndHandleHit,
  annotationArrowTip,
  dropdownOptionsOf,
  isWireDisabled,
  lineEndpointsOf,
  linePatchFromPoints,
  snapLinePoint,
  progressHandlePos,
  sliderKnobPos,
  tabItemsOf,
  tabRectAt,
  tableAddColPos,
  tableAddRowPos,
  tableCellRect,
  tableColsPatch,
  tableRowsOf,
  tableRowsPatch,
  starsHandlePos,
  starsRatingFromX,
  tooltipArrowHandlePos,
  tooltipArrowOffsetFromPoint,
  tooltipBoundsForText,
  wireCanEditText,
  wireHasNoCornerHandles,
  dropdownShowsMenu,
  wireLabelRect,
  wireMinSize,
  wireResizeMode,
  starsLabelFontSize,
  wireSizeOf,
  wireStateOf,
  wireVisualRect,
} from "./wireframe";

function distToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  if (l2 === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}
import { textBox } from "./shapes";
import { DRAW_CURSORS } from "./cursors";
import { get as getStore } from "svelte/store";
import { pointerCursor } from "../pointerCursor";
import {
  LINK_BADGE_R,
  NOTE_BADGE_MIN_ZOOM,
  NOTE_BADGE_R,
  SECTION_TITLE,
  dotPositions,
  isDark,
  linkBadge,
  noteBadge,
} from "./renderer";
import {
  SHAPE_KINDS,
  hasText,
  isContainer,
  type BoardElement,
  type ConnectorElement,
  type DeviceKind,
  type ElementId,
  type MindNodeElement,
  type Point,
  type Rect,
  type RectElement,
  type ShapeKind,
  type Side,
  type StrokeElement,
  type TextStyle,
  type IconVariant,
} from "./types";

export const GRID = 12;

/** The "Section" title tab drawn above a section's top-left corner (22px tall, see renderer). */
function onSectionTab(el: Rect, world: Point): boolean {
  return (
    world.y >= el.y - 22 && world.y < el.y && world.x >= el.x - 2 && world.x <= el.x + Math.min(el.w, 220)
  );
}
export const DRAG_THRESHOLD = 3;
export const HANDLE_HIT = 7;
export const DUPLICATE_OFFSET = 24;
export const DEFAULT_RECT = SHAPE_SIZES.rect;
/** Gap between a shape and the one quick-added next to it. */
export const QUICK_ADD_GAP = 96;
/** Gap between sibling shapes stacked by a branching quick add (Whimsical ~56px). */
export const QUICK_ADD_SIBLING_GAP = 56;
/** Object snapping distance, in screen pixels. */
export const SNAP_DISTANCE = 6;
export const MIN_SIZE = 4;
/** Narrowest a standalone note card can be resized to (icon + a few title letters). */
export const NOTE_MIN_W = 96;

/** Tools available in Phase 2; later phases register more ids. */
export type Tool =
  "select" | "hand" | ShapeKind | "text" | "sticky" | "section" | "connector" | (string & {});

export const isShapeTool = (t: Tool): t is ShapeKind => (SHAPE_KINDS as readonly string[]).includes(t);
/** Tools that place an element by click or drag. */
const CREATE_TOOL_SET = new Set<string>([...SHAPE_KINDS, "text", "sticky", "note", "section", "mindmap"]);
const CREATE_TOOLS = {
  has: (t: string) => CREATE_TOOL_SET.has(t) || isWireTool(t) || isFrameTool(t) || isIconTool(t),
};
/** "icon:cloud": an icon picked in the Icons panel, following the cursor until a click places it. */
export const isIconTool = (t: string) => t.startsWith("icon:");

export interface DrawSettings {
  tool: "marker" | "highlighter" | "eraser" | "lasso";
  thick: boolean;
  colour: string;
  detectShapes: boolean;
}

export type Handle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";
export const HANDLES: Handle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

export interface PointerInput {
  /** CSS pixels relative to the canvas top-left. */
  x: number;
  y: number;
  button: number;
  shiftKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  ctrlKey: boolean;
  /** Stylus pressure 0..1; undefined or 0.5 for a mouse. */
  pressure?: number;
  /** Event time in ms, for speed-based stroke pressure. */
  time?: number;
}

export interface WheelInput {
  x: number;
  y: number;
  deltaX: number;
  deltaY: number;
  /** 0 pixels, 1 lines, 2 pages */
  deltaMode: number;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
}

type Interaction =
  | { kind: "idle" }
  | { kind: "pan"; last: Point }
  | {
      kind: "mind-add";
      id: ElementId;
      addKind: MindAddKind;
      startScreen: Point;
      /** Set once the pointer moved past the drag threshold: releasing must not add a node (SPEC §8). */
      dragged?: boolean;
    }
  | {
      kind: "marquee";
      start: Point;
      current: Point;
      base: Set<ElementId>;
      click: ElementId | null;
      startScreen: Point;
    }
  | {
      kind: "move";
      startScreen: Point;
      start: Point;
      tx: Transaction | null;
      ids: ElementId[];
      origins: Map<ElementId, Point>;
      bounds0: Rect;
      duplicate: boolean;
      connOrigins?: Map<ElementId, { start: Point; end: Point }>;
      /** Original anchors of moving mind map nodes whose parents move with them. */
      mindAnchorOrigins?: Map<ElementId, Point>;
      /** Dragging a mind map branch: dropped on another node, it moves there. */
      mindBranch?: ElementId;
      /** Dragging a mind map root: original map stays faded in place while root box follows cursor (SPEC §15). */
      mindRoot?: ElementId;
      /** Dragging multiple selected mind map branches at once (SPEC §41). */
      mindMultiBranches?: ElementId[];
      /** Branch the multi-drag started on: the ghost follows it, not the last branch in order. */
      mindMultiPrimary?: ElementId;
      /** Node pressed when the drag started. */
      pressedId?: ElementId;
      wasSelected?: boolean;
      clickWorld?: Point;
    }
  | {
      kind: "resize";
      tx: Transaction;
      handle: Handle;
      bounds0: Rect;
      origins: Map<ElementId, Rect>;
      lineOrigins: Map<ElementId, { p1: Point; p2: Point }>;
    }
  | {
      kind: "create";
      startScreen: Point;
      start: Point;
      dragStart: Point;
      tx: Transaction | null;
      id: ElementId | null;
      tool: string;
    }
  | {
      kind: "connect";
      startScreen: Point;
      tx: Transaction | null;
      id: ElementId | null;
      from: { id: ElementId | null; side: Side | null; x: number; y: number };
      /** Started on a connection dot: a click without drag quick-adds a shape on that side. */
      dot: Side | null;
      /** Existing element the quick-add handle pointed to when the gesture began. */
      suggested?: ElementId | null;
    }
  | { kind: "endpoint"; tx: Transaction; id: ElementId; which: "start" | "end" }
  | {
      kind: "draw";
      pen: "marker" | "highlighter";
      size: number;
      pts: StrokePoint[];
      lastTime: number;
      pressure: number;
    }
  | { kind: "erase"; tx: Transaction; last: Point; removed: number }
  | { kind: "wire-slider"; tx: Transaction; id: ElementId }
  | { kind: "connector-label"; startScreen: Point; tx: Transaction | null; id: ElementId }
  | { kind: "wire-line-end"; tx: Transaction; id: ElementId; end: "p1" | "p2" }
  | { kind: "wire-ann-arrow"; tx: Transaction; id: ElementId }
  | { kind: "wire-stars"; tx: Transaction; id: ElementId }
  | { kind: "wire-tooltip-arrow"; tx: Transaction; id: ElementId }
  | { kind: "wire-tab-end"; id: ElementId; tab: number; startScreen: Point; dragged: boolean };

export type WireEditPart =
  "text" | "label" | { tab: number } | { cell: { row: number; col: number } } | { dropdown: true };

export type TableTarget =
  | { id: ElementId; kind: "cell"; row: number; col: number }
  | { id: ElementId; kind: "row"; row: number }
  | { id: ElementId; kind: "col"; col: number };

interface Clip {
  elements: BoardElement[];
}

/** In-app clipboard shared by every open board (survives switching boards). */
let clipboard: Clip | null = null;
const CLIP_MARKER = "whimsical-clone/elements@1";

export function groupMembers(scene: Scene, el: BoardElement): ElementId[] {
  const outer = el.groupIds[el.groupIds.length - 1];
  if (!outer) return [el.id];
  return scene.data.order.filter((id) => scene.data.elements[id]!.groupIds.includes(outer));
}

/** Copies elements with fresh ids and fresh group ids (kept consistent across the copied set). */
export function cloneElements(els: BoardElement[], dx: number, dy: number): BoardElement[] {
  const groupMap = new Map<string, string>();
  const idMap = new Map<string, string>(els.map((e) => [e.id, newId("e")]));
  const clones = els.map((e) => {
    const c = {
      ...structuredClone(e),
      id: idMap.get(e.id)!,
      x: e.x + dx,
      y: e.y + dy,
      thumb: undefined,
      groupIds: e.groupIds.map((g) => {
        if (!groupMap.has(g)) groupMap.set(g, newId("g"));
        return groupMap.get(g)!;
      }),
    } as BoardElement;
    if (c.type === "connector") {
      // ends attached inside the copied set follow the copies; others become free ends
      const remap = (end: ConnectorElement["start"]) =>
        end.id && idMap.has(end.id)
          ? { ...end, id: idMap.get(end.id)!, x: end.x + dx, y: end.y + dy }
          : { id: null, side: null, x: end.x + dx, y: end.y + dy };
      c.start = remap(c.start);
      c.end = remap(c.end);
      c.points = c.points.map((p) => ({ x: p.x + dx, y: p.y + dy }));
    }
    return c;
  });
  // mind nodes: parents inside the copied set follow; the topmost copied node becomes a new root
  const byId = new Map(clones.map((c) => [c.id, c]));
  for (const c of clones) {
    if (c.type !== "mindnode") continue;
    c.parentId = c.parentId && idMap.has(c.parentId) ? idMap.get(c.parentId)! : null;
  }
  for (const c of clones) {
    if (c.type !== "mindnode") continue;
    let top = c;
    for (let n = 0; top.parentId && n < 200; n++) {
      const p = byId.get(top.parentId);
      if (!p || p.type !== "mindnode") break;
      top = p;
    }
    c.rootId = top.id;
    if (!c.parentId) c.anchor = null;
  }
  // connectors last, so their attached copies exist when they are added and routed
  return [...clones.filter((c) => c.type !== "connector"), ...clones.filter((c) => c.type === "connector")];
}

export function makeRect(r: Rect, extra: Partial<RectElement> = {}): RectElement {
  return makeShape("rect", r, extra);
}

/** Creates the element a create tool places (shape kinds, text, sticky note, section). */
export function makeForTool(
  tool: string,
  r: Rect,
  icon: { variant: IconVariant; colour: string } = ICON_DEFAULT,
): BoardElement {
  if (isShapeTool(tool)) return makeShape(tool, r);
  if (isIconTool(tool)) return makeIcon(tool.slice(5), r, icon.variant, icon.colour);
  if (tool === "sticky") return makeSticky(r);
  if (tool === "note") return makeNote(r);
  if (tool === "section") return makeSection(r);
  if (isWireTool(tool)) return makeWire(wireKindOf(tool), r);
  if (isFrameTool(tool)) return makeFrame(deviceOf(tool), r);
  if (tool === "mindmap") {
    // SPEC §1: a new root is labeled "Mind map", selected and ready to be replaced by typing.
    const s = nodeSize("Mind map", 0);
    return makeMindNode({ x: r.x, y: r.y + r.h / 2 - s.h / 2 }, { w: s.w, h: s.h, text: "Mind map" });
  }
  return makeText(r);
}

export function defaultSizeFor(tool: string): { w: number; h: number } {
  if (isShapeTool(tool)) return SHAPE_SIZES[tool];
  if (isIconTool(tool)) return { w: ICON_DEFAULT.size, h: ICON_DEFAULT.size };
  if (tool === "sticky") return STICKY_SIZE;
  if (tool === "note") return NOTE_CARD_SIZE;
  if (tool === "section") return SECTION_DEFAULT;
  if (isWireTool(tool)) return WIRE_SIZES[wireKindOf(tool)];
  if (isFrameTool(tool)) return DEVICE_SIZES[deviceOf(tool)];
  if (tool === "mindmap") return nodeSize("Mind map", 0);
  return { w: TEXT_DEFAULT_W, h: 24 };
}

const TOOL_LABEL: Record<string, string> = {
  text: "Add text",
  sticky: "Add sticky note",
  note: "Add note",
  section: "Add section",
  mindmap: "Add mind map",
};
const labelFor = (tool: string) =>
  TOOL_LABEL[tool] ??
  (isWireTool(tool)
    ? "Add component"
    : isFrameTool(tool)
      ? "Add frame"
      : isIconTool(tool)
        ? "Add icon"
        : "Add shape");

/**
 * Framework-free board editor: camera, tools, modes, pointer gestures, keyboard shortcuts and commands.
 * UI components feed it input events and re-render when it notifies.
 */
function connectorLabelHitSize(el: ConnectorElement): { lw: number; lh: number } {
  const font = { size: el.font?.size ?? 15, bold: el.font?.bold ?? false };
  const lines = wrapText(el.text, 180, font);
  const measure = measurer(font);
  const width = Math.max(0, ...lines.map((line) => measure(line)));
  const solid = el.labelBg === "solid";
  return {
    lw: Math.max(24, width + (solid ? 28 : 14)),
    lh: font.size * LINE_HEIGHT * lines.length + (solid ? 22 : 8),
  };
}

export class Editor {
  readonly scene: Scene;
  camera: Camera = defaultCamera();
  mode: BoardMode = "diagram";
  tool: Tool = "select";
  viewport = { w: 800, h: 600 };
  /** Drawing-mode toolbar state (strokes arrive in Phase 7). */
  draw: DrawSettings = { tool: "marker", thick: false, colour: "#2f80ed", detectShapes: false };
  hoverId: ElementId | null = null;
  private lastPressMindToggle = false;
  /** Element whose text is being edited in the overlay, and the open edit transaction. */
  editingId: ElementId | null = null;
  editPart: WireEditPart | null = null;
  private pendingEditPart: WireEditPart | null = null;
  private wireSeqSAt = 0;
  tableTarget: TableTarget | null = null;
  clearTableTarget() {
    this.tableTarget = null;
    this.notify();
  }
  private editTx: Transaction | null = null;
  /** Snap guides shown during a move. */
  guides: Guide[] = [];
  /** Element showing connection dots, and the dot under the pointer. */
  dotsFor: ElementId | null = null;
  hoverDot: Side | null = null;
  /** After connecting to an existing element, keep the result visible until the pointer leaves. */
  private dismissedQuickPreview: { id: ElementId; side: Side; revision: number } | null = null;
  /** Drop target while dragging a connector end. */
  targetId: ElementId | null = null;
  hoverHandle: Handle | null = null;
  hoverTabEnd: boolean = false;
  /** Selected mind map node quick-add indicator currently under the pointer (right child / bottom sibling). */
  hoverMindAdd: { id: ElementId; kind: MindAddKind } | null = null;
  /** Prospective parent and sibling slot while dragging a mind map branch. */
  mindDropTarget: MindDropTarget | null = null;
  /** Floating card position while dragging mind map node(s) (original subtree(s) stay dimmed in place). */
  mindDragGhost: { id: ElementId; x: number; y: number; count?: number; isRoot?: boolean } | null = null;
  /** The pointer is over a wireframe component's label (above the component): show it is editable. */
  hoverLabel: ElementId | null = null;

  /** The wireframe component whose label band is under `world`, if any. */
  labelAt(world: Point): BoardElement | null {
    if (this.tool !== "select" || this.editingId) return null;
    const hit = this.hitTest(world);
    if (!hit || hit.type !== "wire" || !hit.showLabel || hit.locked) return null;
    const lr = wireLabelRect(hit);
    return lr && rectContainsPoint(lr, world, 4 / this.camera.zoom) ? hit : null;
  }
  spaceHeld = false;
  backtickHeld = false;
  zHeld = false;
  readonly keymap = new Keymap();
  readonly mac: boolean;
  private interaction: Interaction = { kind: "idle" };
  private pasteCount = 0;
  private gestureZoom0 = 1;
  private listeners = new Set<() => void>();
  private notifyQueued = false;
  /** Camera/UI-only version (content changes are tracked by scene.revision). */
  viewVersion = 0;

  constructor(scene = new Scene(), opts: { mac?: boolean } = {}) {
    this.scene = scene;
    this.mac =
      opts.mac ?? (typeof navigator !== "undefined" && /Mac/.test(navigator.platform || navigator.userAgent));
    scene.subscribe(() => this.notify());
    this.registerCoreBindings();
    registerArrangeBindings(this, (r) => this.onUi?.(r));
  }

  /** World point under a screen point. */
  toWorld(p: Point): Point {
    return screenToWorld(this.camera, p);
  }

  /** Link of the badge under a screen point, if any (topmost first). */
  linkAt(screen: Point): string | null {
    const order = this.scene.data.order;
    for (let i = order.length - 1; i >= 0; i--) {
      const el = this.scene.data.elements[order[i]!]!;
      if (!el.link || (el.type === "mindnode" && el.hidden)) continue;
      const b = linkBadge(this.camera, el);
      if (Math.hypot(screen.x - b.x, screen.y - b.y) <= LINK_BADGE_R + 2) return el.link;
    }
    return null;
  }

  /** Set by the board view: opens the command menu, shortcut sheet, link popover or board search. */
  onUi: ((r: UiRequest) => void) | null = null;

  /** Element whose Markdown note is currently open in the side panel (#49). */
  openNoteId: ElementId | null = null;
  /** Element whose note badge is currently hovered. */
  hoverNoteBadgeId: ElementId | null = null;
  /** Registered by NotePanel: flushes any debounced Markdown edit into the scene immediately. */
  flushNote: (() => void) | null = null;

  /** Element id whose note badge is under a screen point, if any (topmost first). */
  noteBadgeAt(screen: Point): ElementId | null {
    if (this.camera.zoom < NOTE_BADGE_MIN_ZOOM) return null;
    const order = this.scene.data.order;
    for (let i = order.length - 1; i >= 0; i--) {
      const el = this.scene.data.elements[order[i]!]!;
      if (!el || el.type === "connector" || el.type === "note" || !el.note) continue;
      if (el.type === "mindnode" && el.hidden) continue;
      const b = noteBadge(this.camera, el);
      if (Math.hypot(screen.x - b.x, screen.y - b.y) <= NOTE_BADGE_R + 2) return el.id;
    }
    return null;
  }

  /** Opens an element's note in the side panel, creating an empty attached note if needed (⌘⇧M). */
  openOrCreateNote(id?: ElementId): boolean {
    const targetId = id ?? (this.scene.selection.size === 1 ? [...this.scene.selection][0] : undefined);
    if (!targetId) return false;
    const el = this.scene.get(targetId);
    if (!el || el.type === "connector") return false;
    if (el.type === "note") {
      this.openNote(el.id);
      return true;
    }
    if (!canHoldNote(el)) return false;
    if (!el.note) addNote(this.scene, el.id, "");
    this.openNote(el.id);
    return true;
  }

  openNote(id: ElementId) {
    const el = this.scene.get(id);
    if (!el || el.type === "connector") return;
    if (this.openNoteId === id) return;
    this.openNoteId = id;
    this.viewVersion++;
    this.notify();
  }

  closeNote() {
    if (this.openNoteId === null) return;
    this.openNoteId = null;
    this.viewVersion++;
    this.notify();
  }

  // ---------------------------------------------------------------- subscriptions
  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private notify() {
    if (this.openNoteId && !this.scene.get(this.openNoteId)) {
      this.openNoteId = null;
    }
    if (this.tableTarget) {
      const target = this.tableTarget;
      const el = this.scene.get(target.id);
      if (
        this.scene.selection.size !== 1 ||
        !this.scene.selection.has(target.id) ||
        !el ||
        el.type !== "wire" ||
        el.kind !== "table"
      ) {
        this.tableTarget = null;
      } else {
        // Undo/redo can shrink the table while a cell, row or column stays targeted.
        const rows = tableRowsOf(el);
        const rowCount = Math.max(1, rows.length);
        const colCount = Math.max(1, rows[0]?.length ?? 1);
        if (target.kind === "cell") {
          const row = Math.max(0, Math.min(rowCount - 1, target.row));
          const col = Math.max(0, Math.min(colCount - 1, target.col));
          if (row !== target.row || col !== target.col) this.tableTarget = { ...target, row, col };
        } else if (target.kind === "row" && (target.row < 0 || target.row >= rowCount)) {
          this.tableTarget = { ...target, row: Math.max(0, Math.min(rowCount - 1, target.row)) };
        } else if (target.kind === "col" && (target.col < 0 || target.col >= colCount)) {
          this.tableTarget = { ...target, col: Math.max(0, Math.min(colCount - 1, target.col)) };
        }
      }
    }
    this.viewVersion++;
    if (this.notifyQueued) return;
    this.notifyQueued = true;
    queueMicrotask(() => {
      this.notifyQueued = false;
      for (const l of this.listeners) l();
    });
  }
  /** Synchronous notification for callers that need it (tests). */
  flush() {
    for (const l of this.listeners) l();
  }

  // ---------------------------------------------------------------- derived state
  get interactionKind(): Interaction["kind"] {
    return this.interaction.kind;
  }

  /** The mind map subtree ids currently being dragged (dimmed in place while floating card moves). */
  get fadedMindBranchIds(): ReadonlySet<ElementId> | null {
    return this.interaction.kind === "move" &&
      this.interaction.tx &&
      (this.interaction.mindBranch || this.interaction.mindRoot || this.interaction.mindMultiBranches)
      ? new Set(this.interaction.ids)
      : null;
  }
  get marqueeRect(): Rect | null {
    const i = this.interaction;
    return i.kind === "marquee" ? rectFromPoints(i.start, i.current) : null;
  }
  get isTransforming(): boolean {
    const k = this.interaction.kind;
    return k === "move" || k === "resize" || k === "create";
  }
  selectionBounds(): Rect | null {
    return this.scene.bounds(this.scene.selection);
  }
  selectionScreenBounds(): Rect | null {
    const b = this.selectionBounds();
    return b ? worldRectToScreen(this.camera, b) : null;
  }
  /** Screen bounds of every visible node of the mind maps touched by the selection. */
  mindMapScreenBounds(): Rect | null {
    const roots = new Set<ElementId>();
    for (const id of this.scene.selection) {
      const el = this.scene.get(id);
      if (el?.type === "mindnode") roots.add(el.rootId);
    }
    if (!roots.size) return null;
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity;
    for (const el of this.scene.ordered()) {
      if (el.type !== "mindnode" || el.hidden || !roots.has(el.rootId)) continue;
      x0 = Math.min(x0, el.x);
      y0 = Math.min(y0, el.y);
      x1 = Math.max(x1, el.x + el.w + (el.collapsed ? 24 : 0));
      y1 = Math.max(y1, el.y + el.h);
    }
    return worldRectToScreen(this.camera, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
  }
  /** Canvas controls that take a click, such as wireframe checkboxes and connector ends. */
  private clickableCanvasControl(): boolean {
    const screen = this.pointerScreen;
    if (!screen || this.interaction.kind !== "idle" || this.tool !== "select" || this.mode === "drawing")
      return false;
    if (this.endpointAt(screen)) return true;
    // The camera can move without a pointer event, leaving hoverId stale.
    const el = this.hitTest(this.toWorld(screen));
    if (!el || el.locked) return false;
    if (el.type === "note") return true;
    if (el.type !== "wire") return false;
    const world = this.toWorld(screen);
    if (el.showLabel && world.y < el.y && this.labelAt(world)?.id === el.id) return false;
    if (isWireDisabled(el)) return false;
    if (el.kind === "checkbox" || el.kind === "radio" || el.kind === "switch") {
      // Clicks toggle these controls only when the resulting selection contains one element.
      const mod = this.lastPointer ? isModPressed(this.lastPointer, this.mac) : false;
      const target = mod ? [el.id] : groupMembers(this.scene, el);
      const sel = new Set(this.scene.selection);
      if (this.lastPointer?.shiftKey) {
        if (target.every((id) => sel.has(id))) return false;
        for (const id of target) sel.add(id);
      } else if (!sel.has(el.id)) {
        sel.clear();
        for (const id of target) sel.add(id);
      }
      const ids = [...sel];
      const active = ids.filter((id) => {
        const item = this.scene.get(id);
        return item && !item.locked;
      });
      if (active.length !== 1 || active[0] !== el.id) return false;
    }
    if (el.kind === "checkbox" || el.kind === "radio") {
      const s = Math.round(el.font.size * 1.25);
      return world.x >= el.x - 4 && world.x <= el.x + s + 6;
    }
    if (el.kind === "switch") return true;
    if (el.kind === "slider") {
      const kp = worldToScreenPt(this.camera, sliderKnobPos(el));
      return Math.hypot(screen.x - kp.x, screen.y - kp.y) <= 14;
    }
    return false;
  }

  /** Wireframe handles shown on the selected component. */
  private wireControlHandle(): boolean {
    const screen = this.pointerScreen;
    if (!screen || this.interaction.kind !== "idle" || this.tool !== "select" || this.mode === "drawing")
      return false;
    if (this.scene.selection.size !== 1) return false;
    const el = this.scene.selected()[0];
    if (!el || el.type !== "wire" || el.locked) return false;
    const near = (p: Point, r = 10) => Math.hypot(screen.x - p.x, screen.y - p.y) <= r;
    const at = (p: Point) => worldToScreenPt(this.camera, p);
    switch (el.kind) {
      case "line": {
        const { p1, p2 } = lineEndpointsOf(el);
        return near(at(p1)) || near(at(p2));
      }
      case "progress":
        return near(at(progressHandlePos(el)));
      case "slider":
        return near(at(sliderKnobPos(el)), 14);
      case "stars":
        return near(at(starsHandlePos(el)), 12);
      case "tooltip":
        return near(at(tooltipArrowHandlePos(el)), 12);
      case "annotation":
        return near(at(annotationArrowTip(el)));
      case "table": {
        if (near(at(tableAddColPos(el))) || near(at(tableAddRowPos(el)))) return true;
        const rows = tableRowsOf(el);
        const rCount = rows.length;
        const cCount = rows[0]?.length ?? 2;
        for (let ci = 0; ci < cCount; ci++) {
          const cr = tableCellRect(el, 0, ci);
          const sc = at({ x: cr.x + cr.w / 2, y: cr.y });
          if (Math.abs(screen.x - sc.x) <= 12 && Math.abs(screen.y - (sc.y - 10)) <= 8) return true;
        }
        for (let ri = 0; ri < rCount; ri++) {
          const rr = tableCellRect(el, ri, 0);
          const sc = at({ x: rr.x, y: rr.y + rr.h / 2 });
          if (Math.abs(screen.x - (sc.x - 10)) <= 8 && Math.abs(screen.y - sc.y) <= 12) return true;
        }
        return false;
      }
      default:
        return false;
    }
  }

  /** The cursor to display, taking the user's pointer-cursor preference into account. */
  get cursor(): string {
    const base = this.baseCursor;
    if (!getStore(pointerCursor)) return base === "pointer" ? "default" : base;
    if (base !== "pointer" && this.wireControlHandle()) {
      // Keep movement, panning, zooming and drawing cursors as they are.
      if (
        !this.spaceHeld &&
        !this.zHeld &&
        (base === "default" || base === "text" || base.endsWith("-resize"))
      )
        return "pointer";
    }
    if ((base === "default" || base === "text") && this.clickableCanvasControl()) return "pointer";
    return base;
  }

  private get baseCursor(): string {
    const i = this.interaction;
    if (this.mode === "drawing" && !this.spaceHeld && this.interaction.kind !== "pan")
      return DRAW_CURSORS[this.draw.tool];
    if (i.kind === "pan") return "grabbing";
    if (this.spaceHeld || this.tool === "hand") return "grab";
    if (this.zHeld) return "zoom-in";
    if (i.kind === "resize") return handleCursor(i.handle);
    if (
      i.kind === "idle" &&
      this.tool === "select" &&
      this.pointerScreen &&
      (this.hoverMindAdd || this.mindToggleAt(this.toWorld(this.pointerScreen)))
    )
      return "pointer";
    if (
      i.kind === "idle" &&
      this.tool === "select" &&
      this.mode !== "drawing" &&
      (this.hoverNoteBadgeId || (this.pointerScreen && this.linkAt(this.pointerScreen)))
    )
      return "pointer";
    if (this.editingTabsEndAvailable() && this.hoverTabEnd) return "pointer";
    if (this.hoverHandle) return handleCursor(this.hoverHandle);
    if (
      CREATE_TOOLS.has(this.tool) ||
      this.tool === "connector" ||
      i.kind === "create" ||
      i.kind === "connect"
    )
      return this.tool === "text" ? "text" : "crosshair";
    if (this.hoverDot) return "pointer";
    if (i.kind === "idle" && this.hoverLabel) return "text";
    return "default";
  }

  // ---------------------------------------------------------------- camera
  setViewport(w: number, h: number) {
    if (w === this.viewport.w && h === this.viewport.h) return;
    this.viewport = { w, h };
    this.notify();
  }
  setCamera(c: Camera) {
    this.camera = c;
    this.notify();
  }
  private center(): Point {
    return { x: this.viewport.w / 2, y: this.viewport.h / 2 };
  }
  zoomIn() {
    this.setCamera(zoomAt(this.camera, nextZoomStep(this.camera.zoom, 1), this.center()));
  }
  zoomOut() {
    this.setCamera(zoomAt(this.camera, nextZoomStep(this.camera.zoom, -1), this.center()));
  }
  zoomTo(z: number, anchor: Point = this.center()) {
    this.setCamera(zoomAt(this.camera, z, anchor));
  }
  zoomToFit() {
    const b = this.scene.bounds();
    if (!b) return this.setCamera({ ...this.camera, zoom: 1 });
    this.setCamera(fitRect(b, this.viewport.w, this.viewport.h));
  }
  zoomToSelection() {
    const b = this.selectionBounds();
    if (!b) return this.zoomToFit();
    this.setCamera(fitRect(b, this.viewport.w, this.viewport.h, 80, 4));
  }

  handleWheel(e: WheelInput) {
    const scale = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? this.viewport.h : 1;
    const dx = e.deltaX * scale;
    const dy = e.deltaY * scale;
    if (e.ctrlKey || e.metaKey) {
      // pinch (ctrl+wheel in Chromium) or ⌘+scroll: zoom toward the cursor
      const d = Math.max(-50, Math.min(50, dy));
      this.zoomTo(this.camera.zoom * Math.exp(-d * 0.01), { x: e.x, y: e.y });
    } else if (e.shiftKey && dx === 0) {
      this.setCamera(panBy(this.camera, -dy, 0));
    } else {
      this.setCamera(panBy(this.camera, -dx, -dy));
    }
  }
  /** Safari/WKWebView pinch gestures. */
  gestureStart() {
    this.gestureZoom0 = this.camera.zoom;
  }
  gestureChange(scale: number, anchor: Point) {
    this.zoomTo(this.gestureZoom0 * scale, anchor);
  }

  private updateLiveStroke(i: Extract<Interaction, { kind: "draw" }>) {
    this.liveStroke = { ...makeStroke(i.pen, this.draw.colour, i.size, i.pts), id: "live" };
  }

  /** Removes every stroke the eraser passes over between a and b (whole strokes, spec §1.7). */
  private eraseAt(i: Extract<Interaction, { kind: "erase" }>, a: Point, b: Point) {
    const r = ERASER_RADIUS / this.camera.zoom;
    for (const el of this.scene.ordered()) {
      if (el.type !== "stroke" || el.locked) continue;
      if (!rectsIntersect(padRect(el, r + el.size), segBox(a, b))) continue;
      if (strokeHitBySweep(el, a, b, r)) {
        i.tx.remove(el.id);
        i.removed++;
      }
    }
  }

  // ---------------------------------------------------------------- modes & tools
  /** Mode to go back to when leaving drawing mode (drawing can start from wireframe mode). */
  private modeBeforeDrawing: BoardMode = "diagram";
  /** Live stroke being drawn (rendered on top), and eraser cursor position (screen). */
  liveStroke: StrokeElement | null = null;
  eraserAt: Point | null = null;

  setMode(m: BoardMode) {
    if (this.mode === m) return;
    this.cancelInteraction();
    this.stopEditing();
    if (m === "drawing" && this.mode !== "drawing") this.modeBeforeDrawing = this.mode;
    this.mode = m;
    this.tool = "select";
    this.panel = null;
    this.eraserAt = null;
    if (m === "drawing") this.scene.setSelection([]);
    this.notify();
  }
  /** Leaves drawing mode for the mode it was entered from. */
  exitDrawing() {
    this.setMode(this.modeBeforeDrawing === "drawing" ? "diagram" : this.modeBeforeDrawing);
  }
  /**
   * Tool panel shown in place of the toolbar (Shapes, Components, Frames, Icons, All tools), as in
   * Whimsical. It stays open while one of its items is armed, so the picked item stays highlighted.
   */
  panel: string | null = null;
  /** The panel to show: the one opened, while its own tool or one of its items is armed. */
  get openPanel(): string | null {
    const p = this.panel;
    return p &&
      (this.tool === p || (p === "devices" && this.tool === "device") || this.panelHas(p, this.tool))
      ? p
      : null;
  }
  private panelHas(panel: string, t: string): boolean {
    if (panel === "icons") return t.startsWith("icon:");
    return !!PANELS[panel]?.items.some((i) => i.tool === t);
  }
  /** Picking an item in the Components panel arms it and gives the toolbar back, so the placement preview is visible and the next canvas click places it. */
  armFromPanel(t: Tool) {
    this.setTool(t);
    if (this.panel === "components") {
      this.panel = null;
      this.notify();
    }
  }
  setTool(t: Tool) {
    this.stopEditing();
    if (t === "device") this.panel = "devices";
    else if (PANELS[t]) this.panel = t;
    else if (!(this.panel && this.panelHas(this.panel, t))) this.panel = null;
    if (t !== this.tool) this.previewSeed = null;
    this.tool = t;
    if (t !== "icons") this.iconTarget = null;
    this.dotsFor = null;
    this.hoverDot = null;
    this.notify();
  }
  setDraw(patch: Partial<DrawSettings>) {
    this.draw = { ...this.draw, ...patch };
    this.hoverId = null;
    this.dotsFor = null;
    this.notify();
  }

  // ---------------------------------------------------------------- hit testing
  /**
   * Topmost element under `world`. Connectors hit along their line; sections anywhere on them,
   * including their body and the "Section" title tab above their top-left corner (Whimsical).
   */
  hitTest(world: Point, opts: { soft?: boolean; skip?: ReadonlySet<ElementId> } = {}): BoardElement | null {
    const tol = 4 / this.camera.zoom;
    const order = this.scene.data.order;
    // An open menu is painted above later elements, so it also wins the hit test.
    for (let i = order.length - 1; i >= 0; i--) {
      const el = this.scene.data.elements[order[i]!]!;
      if (opts.skip?.has(el.id)) continue;
      if (el.type !== "wire" || el.kind !== "dropdown" || !dropdownShowsMenu(el)) continue;
      const vis = wireVisualRect(el);
      if (world.y >= el.y + el.h && rectContainsPoint(vis, world, tol)) return el;
    }
    let section: BoardElement | null = null;
    let sectionBody: BoardElement | null = null;
    const inside = (inner: BoardElement, outer: BoardElement) =>
      inner.x >= outer.x &&
      inner.y >= outer.y &&
      inner.x + inner.w <= outer.x + outer.w &&
      inner.y + inner.h <= outer.y + outer.h;
    const softContainer = (el: BoardElement) => {
      if (!section || inside(el, section)) section = el;
    };
    for (let i = order.length - 1; i >= 0; i--) {
      const el = this.scene.data.elements[order[i]!]!;
      if (opts.skip?.has(el.id)) continue;
      if (el.type === "mindnode" && el.hidden) continue;
      if (el.type === "stroke") {
        if (rectContainsPoint(el, world, tol) && distToStroke(el, world) <= tol + el.size / 2) return el;
        continue;
      }
      if (el.type === "connector") {
        if (
          rectContainsPoint(el, world, tol + 6 / this.camera.zoom) &&
          distToPolyline(world, flatten(el)) <= tol + 3 / this.camera.zoom
        )
          return el;
        // the label sits in a gap of the line: clicking its text still hits the connector
        if (el.text) {
          const m = pointAt(flatten(el), el.labelPos ?? 0.5);
          const { lw, lh } = connectorLabelHitSize(el);
          if (Math.abs(world.x - m.x) <= lw / 2 && Math.abs(world.y - m.y) <= lh / 2) return el;
        }
        continue;
      }
      if (el.type === "frame" && world.y < el.y && world.y >= el.y - FRAME_TITLE.height) {
        if (world.x >= el.x && world.x <= el.x + Math.min(el.w, 240)) return el;
        continue;
      }
      if (!rectContainsPoint(el, world, tol)) {
        // the section's title tab sits just above its top edge
        if (el.type === "section" && onSectionTab(el, world)) return el;
        // An open dropdown paints its menu below the control; clicking or dragging that menu
        // should keep the dropdown selected instead of hitting the empty canvas.
        if (el.type === "wire") {
          if (el.kind === "line") {
            const { p1, p2 } = lineEndpointsOf(el);
            if (distToSegment(world, p1, p2) <= Math.max(8 / this.camera.zoom, tol)) return el;
          }
          if (el.showLabel) {
            const lr = wireLabelRect(el);
            if (lr && rectContainsPoint(lr, world, tol)) return el;
          }
          if (el.kind === "dropdown") {
            const vis = wireVisualRect(el);
            if (rectContainsPoint(vis, world, tol)) return el;
          }
        }
        continue;
      }
      if (el.type === "wire" && el.kind === "line") {
        const { p1, p2 } = lineEndpointsOf(el);
        if (distToSegment(world, p1, p2) <= Math.max(8 / this.camera.zoom, tol)) return el;
        continue;
      }
      if (el.type === "wire" && el.kind === "cross") {
        const hitTol = Math.max(8 / this.camera.zoom, tol);
        const tl = { x: el.x, y: el.y };
        const br = { x: el.x + el.w, y: el.y + el.h };
        const tr = { x: el.x + el.w, y: el.y };
        const bl = { x: el.x, y: el.y + el.h };
        if (distToSegment(world, tl, br) <= hitTol || distToSegment(world, tr, bl) <= hitTol) return el;
        continue;
      }
      if (el.type === "frame") {
        const edge = 6 / this.camera.zoom;
        const onBorder =
          world.x - el.x < edge ||
          el.x + el.w - world.x < edge ||
          world.y - el.y < edge ||
          el.y + el.h - world.y < edge;
        if (onBorder) return el;
        softContainer(el);
        continue;
      }
      if (el.type === "section") {
        const edge = 6 / this.camera.zoom;
        const onTitle = world.y <= el.y + SECTION_TITLE.height && world.y >= el.y;
        const onBorder =
          world.x - el.x < edge || el.x + el.w - world.x < edge || el.y + el.h - world.y < edge;
        if (onTitle || onBorder) return el;
        // The body selects and drags the section, but only after direct hits on anything
        // underneath have been checked: containers created inside a section sit below it.
        softContainer(el);
        if (!sectionBody || inside(el, sectionBody)) sectionBody = el;
        continue;
      }
      return el;
    }
    const softHit = section as BoardElement | null;
    if (opts.soft) return softHit;
    if (softHit && softHit.type === "frame" && sectionBody && inside(softHit, sectionBody)) return null;
    // A locked section's body is a soft hit: dragging from it draws a marquee over its contents.
    // Its title and border still select it directly, so it can be unlocked.
    if ((sectionBody as BoardElement | null)?.locked) return null;
    return sectionBody;
  }

  /**
   * Where a quick add on `side` of `src` puts the new shape (Whimsical):
   * straight ahead, 96px away, while that slot is free; once a shape occupies it, the next free
   * tree-branch sibling slot (below the lowest sibling for left/right triggers, beside the column
   * for top/bottom triggers, alternating right then left).
   */
  quickAddPlan(src: BoardElement, side: Side): { x: number; y: number; branched: boolean; enter: Side } {
    const sticky = src.type === "sticky";
    const gap = sticky ? 24 : QUICK_ADD_GAP;
    const d = { top: [0, -1], bottom: [0, 1], left: [-1, 0], right: [1, 0] }[side] as [number, number];
    const opposite = { top: "bottom", bottom: "top", left: "right", right: "left" }[side] as Side;
    const w = src.w;
    const h = src.h;
    const x0 = src.x + d[0] * (src.w + gap);
    const y0 = src.y + d[1] * (src.h + gap);
    const others = this.scene
      .ordered()
      .filter(
        (e) =>
          e.id !== src.id &&
          e.type !== "connector" &&
          !isContainer(e) &&
          !(e.type === "mindnode" && e.hidden),
      );
    const hits = (x: number, y: number) =>
      others.some((o) => rectsIntersect(o, { x: x + 1, y: y + 1, w: w - 2, h: h - 2 }));
    if (!hits(x0, y0)) return { x: x0, y: y0, branched: false, enter: opposite };
    const sib = QUICK_ADD_SIBLING_GAP;
    if (d[0] !== 0) {
      // left/right trigger: stack downwards in the column of the shapes already on that side
      const column = others.filter((o) =>
        d[0] === 1
          ? o.x >= src.x + src.w - 1 && o.x < src.x + src.w + gap + w
          : o.x + o.w <= src.x + 1 && o.x + o.w > src.x - gap - w,
      );
      const blockers = column.filter((o) => o.y < y0 + h && o.y + o.h > y0);
      const ref = blockers.length ? blockers : column;
      const x = ref.length
        ? d[0] === 1
          ? Math.min(...ref.map((o) => o.x))
          : Math.max(...ref.map((o) => o.x + o.w)) - w
        : x0;
      let y = (ref.length ? Math.max(...ref.map((o) => o.y + o.h)) : y0 + h) + sib;
      for (let k = 0; k < 40 && hits(x, y); k++) {
        const hit = others.filter((o) => rectsIntersect(o, { x: x + 1, y: y + 1, w: w - 2, h: h - 2 }));
        y = Math.max(...hit.map((o) => o.y + o.h)) + sib;
      }
      return { x, y, branched: true, enter: opposite };
    }
    // top/bottom trigger: next free slot beside the column, right first then left, then further out
    for (let k = 1; k < 20; k++) {
      for (const dir of [1, -1]) {
        const x = x0 + dir * k * (w + sib);
        if (!hits(x, y0)) return { x, y: y0, branched: true, enter: d[1] === 1 ? "top" : "bottom" };
      }
    }
    return { x: x0, y: y0 + d[1] * (h + sib), branched: true, enter: opposite };
  }

  /**
   * Hovering a quick-add trigger (Whimsical): a gray preview arrow plus a ghost of the shape a click
   * would add, straight ahead or in the next free tree-branch slot.
   */
  quickAddPreview(): {
    connector: ConnectorElement;
    ghost: BoardElement | null;
    branched: boolean;
    target?: BoardElement;
  } | null {
    if (this.interaction.kind !== "idle" || !this.hoverDot || this.tool !== "select") return null;
    const host = this.triggerHost;
    const src = host ? this.scene.get(host) : undefined;
    if (!src || !isConnectable(src)) return null;
    const side = this.hoverDot;
    const dismissed = this.dismissedQuickPreview;
    if (
      dismissed &&
      dismissed.id === src.id &&
      dismissed.side === side &&
      dismissed.revision === this.scene.revision
    )
      return null;
    const target = findQuickAddTarget(src, side, this.scene.ordered());
    if (target) {
      const base = withDefaultStyle(quickAddConnector(src, target, side));
      const connector = {
        ...base,
        id: "__quick_preview",
        style: { ...base.style, stroke: "#a9b6c2" },
        ...connectorLayout(base, this.scene.data.elements),
      } as ConnectorElement;
      return { connector, ghost: null, branched: false, target };
    }
    const plan = this.quickAddPlan(src, side);
    const copy = cloneElements([src], 0, 0)[0]!;
    const ghost = {
      ...copy,
      id: "__quick_ghost",
      x: plan.x,
      y: plan.y,
      groupIds: [],
      ...(hasText(copy) ? { text: "" } : {}),
    } as BoardElement;
    const els: Record<ElementId, BoardElement> = { ...this.scene.data.elements, [ghost.id]: ghost };
    const base = makeConnector(
      { id: src.id, side, x: src.x, y: src.y },
      { id: ghost.id, side: plan.enter, x: plan.x, y: plan.y },
    );
    const connector = {
      ...base,
      id: "__quick_preview",
      style: { ...base.style, stroke: "#a9b6c2" },
      ...connectorLayout(base, els),
    } as ConnectorElement;
    return { connector, ghost, branched: plan.branched };
  }

  /** Connection previewed or dragged toward an existing element by a quick-add handle. */
  activeQuickConnection(): ConnectorElement | null {
    const i = this.interaction;
    const c =
      i.kind === "connect" && i.dot && i.id && i.suggested
        ? this.scene.get(i.id)
        : this.quickAddPreview()?.connector;
    if (!c || c.type !== "connector") return null;
    if (c.end.id === "__quick_ghost") return null;
    return c;
  }

  /**
   * Element whose connection / quick-add dots are drawn (Whimsical section 19):
   * dots appear ONLY on a single selected eligible element, never on hover.
   */
  get triggerHost(): ElementId | null {
    if (this.tool !== "select" || this.editingId || this.mode === "drawing") return null;
    const sel = this.selectedTriggerHost();
    return sel ? sel.id : null;
  }

  /** Whether `el` shows connection / quick-add dots when selected (Whimsical section 19). */
  private showsTriggers(el: BoardElement): boolean {
    return connectionDotSides(el, this.mode).length > 0;
  }

  /** The single selected element that shows quick-add triggers, if any. */
  private selectedTriggerHost(): BoardElement | null {
    if (this.scene.selection.size !== 1) return null;
    const only = this.scene.get([...this.scene.selection][0]!);
    if (!only || !this.showsTriggers(only)) return null;
    return only;
  }

  /** Quick-add trigger under the pointer (screen), if the triggers are showing. */
  dotAt(screen: Point): Side | null {
    const host = this.triggerHost;
    const el = host ? this.scene.get(host) : undefined;
    if (!el || isWireTabs(el)) return null;
    const sides = connectionDotSides(el, this.mode);
    if (sides.length === 0) return null;
    const pos = dotPositions(this.camera, el);
    // Whimsical keeps the trigger on a side that already has a connector, so a click can branch
    for (const side of sides) {
      const p = pos[side];
      // generous hit area (~20×24px) reaching ~12px outside the edge and a little inside it
      const dx = screen.x - p.x;
      const dy = screen.y - p.y;
      const horiz = side === "left" || side === "right";
      const outward = side === "right" || side === "bottom" ? 1 : -1;
      const along = horiz ? dy : dx;
      const across = (horiz ? dx : dy) * outward;
      if (Math.abs(along) <= 12 && across >= -8 && across <= 16) return side;
    }
    return null;
  }

  /** Which element should show quick-add triggers (only single selected eligible element). */
  private dotsTarget(_screen: Point, _world: Point): ElementId | null {
    return this.triggerHost;
  }

  /** Connector end handle under the pointer, when exactly one connector is selected. */
  private endpointAt(screen: Point): { id: ElementId; which: "start" | "end" } | null {
    if (this.scene.selection.size !== 1) return null;
    const c = this.scene.get([...this.scene.selection][0]!);
    if (!c || c.type !== "connector" || c.locked) return null;
    for (const which of ["end", "start"] as const) {
      const p = worldToScreenPt(this.camera, c[which]);
      if (Math.hypot(p.x - screen.x, p.y - screen.y) <= 8) return { id: c.id, which };
    }
    return null;
  }
  /** The edited tab group whose end handle is currently visible, if any. */
  private editedTabs(): { id: ElementId; tab: number } | null {
    if (!this.editingId || this.tool !== "select" || this.mode === "drawing") return null;
    if (this.scene.selection.size !== 1 || !this.scene.selection.has(this.editingId)) return null;
    const part = this.editPart;
    if (!part || typeof part !== "object" || !("tab" in part)) return null;
    const el = this.scene.get(this.editingId);
    if (!isWireTabs(el) || el.locked) return null;
    return { id: el.id, tab: part.tab };
  }

  private editingTabsEndAvailable(): boolean {
    const editing = this.editedTabs();
    if (!editing) return false;
    const el = this.scene.get(editing.id);
    return isWireTabs(el) && tabItemsOf(el).length < MAX_WIRE_TABS;
  }

  /** Hit-test the blue end handle; only available while editing an individual tab. */
  tabEndHandleAt(screen: Point): { id: ElementId; tab: number } | null {
    const editing = this.editedTabs();
    if (!editing) return null;
    const el = this.scene.get(editing.id);
    if (!isWireTabs(el) || tabItemsOf(el).length >= MAX_WIRE_TABS) return null;
    return tabEndHandleHit(el, worldRectToScreen(this.camera, el), screen) ? editing : null;
  }

  /** Adds one empty tab at the end of the group. */
  private clickTabEndHandle(id: ElementId) {
    this.addTabAndEdit(id);
  }

  /** Adding a tab and typing its label form a single undo step. */
  private addTabAndEdit(id: ElementId, afterIdx?: number) {
    this.stopEditing();
    const el = this.scene.get(id);
    if (!isWireTabs(el) || el.locked || this.scene.inTransaction) return;
    const patch = addTabPatch(el, afterIdx);
    if (!patch.tabItems) return;
    const index = afterIdx === undefined ? patch.tabItems.length - 1 : afterIdx + 1;
    this.startEditing(id, { tab: index });
    (this.editTx as Transaction | null)?.update(id, patch);
    this.hoverTabEnd = false;
    this.notify();
  }

  handleAt(screen: Point): Handle | null {
    if (this.scene.selection.size === 0) return null;
    // The label sits just above the top edge, inside the top resize handles' hit area.
    // The whole label stays the edit target, so those handles yield to it.
    const world = screenToWorld(this.camera, screen);
    const label = this.labelAt(world);
    // Only above the component: the top edge itself stays a resize handle.
    if (label && world.y < label.y && this.scene.selection.has(label.id)) return null;
    const sel = this.scene.selected();
    if (sel.some((e) => e.locked || e.type === "mindnode") || sel.every((e) => e.type === "connector"))
      return null;
    const b = this.selectionScreenBounds();
    if (!b) return null;
    if (sel.length === 1 && sel[0]!.type === "wire" && wireHasNoCornerHandles(sel[0]!)) return null;
    if (sel.length === 1 && sel[0]!.type === "note") {
      for (const h of ["w", "e"] as Handle[]) {
        const p = handlePoint(b, h);
        if (Math.abs(p.x - screen.x) <= HANDLE_HIT && Math.abs(p.y - screen.y) <= HANDLE_HIT) return h;
      }
      return null;
    }
    if (sel.length === 1 && sel[0]!.type === "wire" && wireResizeMode(sel[0]!) === "horizontal") {
      if (isWireTabs(sel[0]) && this.editedTabs()) return null;
      // Horizontal-only wireframe components resize width from left/right handles only (Whimsical).
      for (const h of ["w", "e"] as Handle[]) {
        const p = handlePoint(b, h);
        if (Math.abs(p.x - screen.x) <= HANDLE_HIT && Math.abs(p.y - screen.y) <= HANDLE_HIT) return h;
      }
      return null;
    }
    // triggers are checked before handles, so the middle of an edge starts a connector, not a resize
    const onTrigger = !!this.dotAt(screen);
    for (const h of HANDLES) {
      if (onTrigger && (h === "n" || h === "s" || h === "e" || h === "w")) continue;
      const p = handlePoint(b, h);
      if (Math.abs(p.x - screen.x) <= HANDLE_HIT && Math.abs(p.y - screen.y) <= HANDLE_HIT) return h;
    }
    return null;
  }

  // ---------------------------------------------------------------- pointer
  pointerDown(p: PointerInput) {
    if (this.interaction.kind !== "idle") return;
    this.lastPressMindToggle = false;
    const screen = { x: p.x, y: p.y };
    const world = screenToWorld(this.camera, screen);
    if (p.button === 1 || this.spaceHeld || this.tool === "hand") {
      this.interaction = { kind: "pan", last: screen };
      return this.notify();
    }
    if (p.button !== 0) return;
    if (this.zHeld) {
      const z = p.altKey ? nextZoomStep(this.camera.zoom, -1) : nextZoomStep(this.camera.zoom, 1);
      return this.zoomTo(z, screen);
    }
    // Capture the handle before ending the edit, which would hide it.
    const tabEnd = this.tabEndHandleAt(screen);
    if (tabEnd && !p.shiftKey) {
      this.interaction = {
        kind: "wire-tab-end",
        id: tabEnd.id,
        tab: tabEnd.tab,
        startScreen: screen,
        dragged: false,
      };
      return this.notify();
    }

    this.stopEditing();
    if (this.mode === "drawing" && this.draw.tool !== "lasso") {
      if (this.draw.tool === "eraser") {
        this.scene.setSelection([]);
        const tx = this.scene.begin("Erase");
        this.interaction = { kind: "erase", tx, last: world, removed: 0 };
        this.eraseAt(this.interaction, world, world);
      } else {
        const pen = this.draw.tool;
        this.scene.setSelection([]);
        this.interaction = {
          kind: "draw",
          pen,
          size: STROKE_WIDTHS[pen][this.draw.thick ? 1 : 0],
          pts: [{ x: world.x, y: world.y, p: 0.6 }],
          lastTime: p.time ?? 0,
          pressure: 0.6,
        };
        this.updateLiveStroke(this.interaction);
      }
      return this.notify();
    }
    if (CREATE_TOOLS.has(this.tool)) {
      const dragStart =
        this.tool === "wire:line"
          ? world
          : (() => {
              const pr = this.placementRect(this.tool, world, p);
              return { x: pr.x, y: pr.y };
            })();
      this.interaction = {
        kind: "create",
        startScreen: screen,
        start: world,
        dragStart,
        tx: null,
        id: null,
        tool: this.tool,
      };
      return this.notify();
    }
    if (this.tool === "connector") {
      const hit = this.hitTest(world);
      const from =
        hit && isConnectable(hit)
          ? { id: hit.id, side: null, x: world.x, y: world.y }
          : { id: null, side: null, x: this.snapValue(world.x), y: this.snapValue(world.y) };
      this.interaction = { kind: "connect", startScreen: screen, tx: null, id: null, from, dot: null };
      return this.notify();
    }
    // a click on the canvas while a tool panel is open with nothing armed closes it and acts as a normal click
    if (PANELS[this.tool]) this.setTool("select");
    if (this.tool !== "select") return;

    // the circle after a mind map label: a count on a folded branch, a ring on an open one (hover)
    const toggle = this.mindToggleAt(world);
    if (toggle) {
      this.lastPressMindToggle = true;
      this.hoverId = toggle;
      this.pointerScreen = screen;
      this.mindToggleCollapse(toggle);
      return this.notify();
    }

    // quick-add dots on a selected mind map node: click creates node, dragging out does nothing (SPEC §8)
    const mindAdd = this.mindAddAt(screen);
    if (mindAdd) {
      this.hoverMindAdd = null;
      this.pointerScreen = screen;
      this.interaction = {
        kind: "mind-add",
        id: mindAdd.id,
        addKind: mindAdd.kind,
        startScreen: screen,
      };
      return this.notify();
    }

    const singleSel = this.scene.selection.size === 1 ? this.scene.selected()[0] : undefined;
    if (singleSel?.type === "wire" && !singleSel.locked) {
      if (singleSel.kind === "line") {
        const { p1, p2 } = lineEndpointsOf(singleSel);
        const sp1 = worldToScreenPt(this.camera, p1);
        const sp2 = worldToScreenPt(this.camera, p2);
        if (Math.hypot(screen.x - sp1.x, screen.y - sp1.y) <= 10) {
          const tx = this.scene.begin("Adjust line");
          this.interaction = { kind: "wire-line-end", tx, id: singleSel.id, end: "p1" };
          return this.notify();
        }
        if (Math.hypot(screen.x - sp2.x, screen.y - sp2.y) <= 10) {
          const tx = this.scene.begin("Adjust line");
          this.interaction = { kind: "wire-line-end", tx, id: singleSel.id, end: "p2" };
          return this.notify();
        }
      } else if (singleSel.kind === "progress") {
        const hp = worldToScreenPt(this.camera, progressHandlePos(singleSel));
        if (Math.hypot(screen.x - hp.x, screen.y - hp.y) <= 10) {
          const tx = this.scene.begin("Adjust progress");
          this.interaction = { kind: "wire-slider", tx, id: singleSel.id };
          return this.notify();
        }
      } else if (singleSel.kind === "slider") {
        const kp = worldToScreenPt(this.camera, sliderKnobPos(singleSel));
        if (Math.hypot(screen.x - kp.x, screen.y - kp.y) <= 14) {
          const tx = this.scene.begin("Adjust slider");
          this.interaction = { kind: "wire-slider", tx, id: singleSel.id };
          return this.notify();
        }
      } else if (singleSel.kind === "stars") {
        const hp = worldToScreenPt(this.camera, starsHandlePos(singleSel));
        if (Math.hypot(screen.x - hp.x, screen.y - hp.y) <= 12) {
          const tx = this.scene.begin("Adjust rating");
          this.interaction = { kind: "wire-stars", tx, id: singleSel.id };
          return this.notify();
        }
      } else if (singleSel.kind === "tooltip") {
        const hp = worldToScreenPt(this.camera, tooltipArrowHandlePos(singleSel));
        if (Math.hypot(screen.x - hp.x, screen.y - hp.y) <= 12) {
          const tx = this.scene.begin("Move tooltip arrow");
          this.interaction = { kind: "wire-tooltip-arrow", tx, id: singleSel.id };
          return this.notify();
        }
      } else if (singleSel.kind === "annotation") {
        const tp = worldToScreenPt(this.camera, annotationArrowTip(singleSel));
        if (Math.hypot(screen.x - tp.x, screen.y - tp.y) <= 10) {
          const tx = this.scene.begin("Adjust annotation arrow");
          this.interaction = { kind: "wire-ann-arrow", tx, id: singleSel.id };
          return this.notify();
        }
      } else if (singleSel.kind === "table") {
        const addCol = worldToScreenPt(this.camera, tableAddColPos(singleSel));
        if (Math.hypot(screen.x - addCol.x, screen.y - addCol.y) <= 10) {
          this.scene.transact("Add column", (tx) => tx.update(singleSel.id, tableColsPatch(singleSel, 1)), [
            singleSel.id,
          ]);
          return this.notify();
        }
        const addRow = worldToScreenPt(this.camera, tableAddRowPos(singleSel));
        if (Math.hypot(screen.x - addRow.x, screen.y - addRow.y) <= 10) {
          this.scene.transact("Add row", (tx) => tx.update(singleSel.id, tableRowsPatch(singleSel, 1)), [
            singleSel.id,
          ]);
          return this.notify();
        }
        const rows = tableRowsOf(singleSel);
        const rCount = rows.length;
        const cCount = rows[0]?.length ?? 2;
        for (let ci = 0; ci < cCount; ci++) {
          const cr = tableCellRect(singleSel, 0, ci);
          const sc = worldToScreenPt(this.camera, { x: cr.x + cr.w / 2, y: cr.y });
          if (Math.abs(screen.x - sc.x) <= 12 && Math.abs(screen.y - (sc.y - 10)) <= 8) {
            this.tableTarget = { id: singleSel.id, kind: "col", col: ci };
            return this.notify();
          }
        }
        for (let ri = 0; ri < rCount; ri++) {
          const rr = tableCellRect(singleSel, ri, 0);
          const sc = worldToScreenPt(this.camera, { x: rr.x, y: rr.y + rr.h / 2 });
          if (Math.abs(screen.x - (sc.x - 10)) <= 8 && Math.abs(screen.y - sc.y) <= 12) {
            this.tableTarget = { id: singleSel.id, kind: "row", row: ri };
            return this.notify();
          }
        }
      }
    }

    const end = this.endpointAt(screen);
    if (end) {
      const tx = this.scene.begin("Move connector end");
      this.interaction = { kind: "endpoint", tx, ...end };
      return this.notify();
    }
    // Corner resize handles win over quick-add dots. On short components (links, sliders,
    // progress bars, lines) the side-dot hit area reaches the corners, and checking the dot
    // first turned a corner drag into a connector instead of a resize.
    const handle = this.handleAt(screen);
    if (handle) {
      const sel = this.scene.selected();
      const tx = this.scene.begin("Resize");
      const lineOrigins = new Map<ElementId, { p1: Point; p2: Point }>();
      for (const e of sel) {
        if (e.type === "wire" && e.kind === "line" && e.p1 && e.p2) {
          lineOrigins.set(e.id, { p1: { ...e.p1 }, p2: { ...e.p2 } });
        }
      }
      this.interaction = {
        kind: "resize",
        tx,
        handle,
        bounds0: this.selectionBounds()!,
        origins: new Map(
          sel.filter((e) => e.type !== "connector").map((e) => [e.id, { x: e.x, y: e.y, w: e.w, h: e.h }]),
        ),
        lineOrigins,
      };
      return this.notify();
    }

    const dot = this.dotAt(screen);
    if (dot && this.triggerHost) {
      const el = this.scene.get(this.triggerHost)!;
      this.dotsFor = el.id;
      this.interaction = {
        kind: "connect",
        startScreen: screen,
        tx: null,
        id: null,
        from: { id: el.id, side: dot, x: world.x, y: world.y },
        dot,
        suggested: findQuickAddTarget(el, dot, this.scene.ordered())?.id ?? null,
      };
      return this.notify();
    }

    const hit = this.hitTest(world);
    if (hit) {
      if (hit.type === "connector" && hit.text && !hit.locked && !p.shiftKey) {
        const m = pointAt(flatten(hit), hit.labelPos ?? 0.5);
        const { lw, lh } = connectorLabelHitSize(hit);
        if (Math.abs(world.x - m.x) <= lw / 2 && Math.abs(world.y - m.y) <= lh / 2) {
          if (!this.scene.selection.has(hit.id)) this.scene.setSelection([hit.id]);
          this.interaction = { kind: "connector-label", startScreen: screen, tx: null, id: hit.id };
          return this.notify();
        }
      }
      if (hit.type === "wire" && hit.kind === "slider" && !hit.locked) {
        const kp = worldToScreenPt(this.camera, sliderKnobPos(hit));
        if (Math.hypot(screen.x - kp.x, screen.y - kp.y) <= 14) {
          this.scene.setSelection([hit.id]);
          const tx = this.scene.begin("Adjust slider");
          this.interaction = { kind: "wire-slider", tx, id: hit.id };
          return this.notify();
        }
      }
      const wasAlreadySelected = this.scene.selection.size === 1 && this.scene.selection.has(hit.id);
      const mod = isModPressed(p, this.mac);
      const target = mod ? [hit.id] : groupMembers(this.scene, hit);
      const sel = new Set(this.scene.selection);
      if (p.shiftKey) {
        // SPEC §40: Shift-clicking a sibling mind map node selects the contiguous sibling range
        if (isMind(hit) && hit.parentId && !sel.has(hit.id)) {
          const d = this.scene.data;
          const parent = d.elements[hit.parentId];
          const side = isMind(parent) && !parent.parentId ? mindSideOf(hit) : undefined;
          const sibs = childrenOf(d.elements, d.order, hit.parentId, side);
          const hitIdx = sibs.findIndex((s) => s.id === hit.id);
          const selectedSibIndices = sibs
            .map((s, idx) => (sel.has(s.id) ? idx : -1))
            .filter((idx) => idx >= 0);
          if (hitIdx >= 0 && selectedSibIndices.length > 0) {
            const lo = Math.min(hitIdx, ...selectedSibIndices);
            const hi = Math.max(hitIdx, ...selectedSibIndices);
            for (let k = lo; k <= hi; k++) sel.add(sibs[k]!.id);
            this.scene.setSelection(sel);
            return this.notify();
          }
        }
        const allIn = target.every((id) => sel.has(id));
        for (const id of target) {
          if (allIn) sel.delete(id);
          else sel.add(id);
        }
        this.scene.setSelection(sel);
        if (allIn) return this.notify();
      } else if (!sel.has(hit.id)) {
        this.scene.setSelection(target);
      }
      const ids = this.scene
        .selected()
        .filter((e) => !e.locked)
        .map((e) => e.id);
      if (ids.length === 0) return this.notify();
      this.interaction = {
        kind: "move",
        startScreen: screen,
        start: world,
        tx: null,
        ids,
        origins: new Map(),
        bounds0: this.scene.bounds(ids)!,
        duplicate: p.altKey,
        wasSelected: wasAlreadySelected,
        clickWorld: world,
        pressedId: hit.id,
      };
      return this.notify();
    }

    const base = p.shiftKey ? new Set(this.scene.selection) : new Set<ElementId>();
    if (!p.shiftKey) this.scene.setSelection([]);
    // inside a section: a click selects it, a drag draws a marquee
    const soft = this.hitTest(world, { soft: true });
    this.interaction = {
      kind: "marquee",
      start: world,
      current: world,
      base,
      click: soft?.id ?? null,
      startScreen: screen,
    };
    this.notify();
  }

  /** Double-click: edit the element's text, or start a text block on empty canvas. */
  doubleClick(p: PointerInput) {
    if (this.tool !== "select" || this.scene.inTransaction) return;
    const world = screenToWorld(this.camera, { x: p.x, y: p.y });
    // Each press on a fold circle already toggles it; don't also create text or start editing.
    if (this.lastPressMindToggle) {
      this.lastPressMindToggle = false;
      return;
    }
    let hit = this.hitTest(world);
    if (hit && hit.type === "section") {
      const edge = 6 / this.camera.zoom;
      const onTitle = world.y <= hit.y + SECTION_TITLE.height;
      const onBorder =
        world.x - hit.x < edge || hit.x + hit.w - world.x < edge || hit.y + hit.h - world.y < edge;
      // Double-clicking the body of a section starts a text block there, as on empty canvas.
      if (!onTitle && !onBorder) hit = null;
    }
    if (hit && hit.type === "wire" && !hit.locked) {
      if (hit.showLabel) {
        const lr = wireLabelRect(hit);
        if (lr && rectContainsPoint(lr, world, 4)) return this.startEditing(hit.id, "label");
      }
      if (hit.kind === "tabs" || hit.kind === "tabs-mobile" || hit.kind === "tabs-vertical") {
        const items = tabItemsOf(hit);
        let idx = 0;
        for (let k = 0; k < items.length; k++) {
          if (rectContainsPoint(tabRectAt(hit, k), world, 2)) {
            idx = k;
            break;
          }
        }
        return this.startEditing(hit.id, { tab: idx });
      }
      if (hit.kind === "table") {
        const rows = tableRowsOf(hit);
        const rCount = rows.length;
        const cCount = rows[0]?.length ?? 2;
        const col = Math.max(0, Math.min(cCount - 1, Math.floor(((world.x - hit.x) / hit.w) * cCount)));
        const row = Math.max(0, Math.min(rCount - 1, Math.floor(((world.y - hit.y) / hit.h) * rCount)));
        this.tableTarget = { id: hit.id, kind: "cell", row, col };
        return this.startEditing(hit.id, { cell: { row, col } });
      }
      if (hit.kind === "dropdown") {
        return this.startEditing(hit.id, { dropdown: true });
      }
      if ((hit.kind === "slider" || hit.kind === "progress" || hit.kind === "stars") && hit.showLabel) {
        return this.startEditing(hit.id, "label");
      }
    }
    if (hit && hit.type === "note") {
      this.openNote(hit.id);
      return;
    }
    if (hit && hasText(hit) && !hit.locked) return this.startEditing(hit.id);
    if (!hit) {
      const el = makeText({
        x: this.snapValue(world.x),
        y: this.snapValue(world.y - 12),
        w: TEXT_DEFAULT_W,
        h: 24,
      });
      this.scene.transact("Add text", (tx) => tx.add(el), [el.id]);
      this.startEditing(el.id);
    }
  }

  pointerMove(p: PointerInput) {
    const screen = { x: p.x, y: p.y };
    const world = screenToWorld(this.camera, screen);
    const i = this.interaction;
    switch (i.kind) {
      case "idle": {
        this.pointerScreen = screen;
        this.lastPointer = p;
        this.hoverTabEnd = !!this.tabEndHandleAt(screen);
        const nextMindAdd = this.mindAddAt(screen);
        if (nextMindAdd?.id !== this.hoverMindAdd?.id || nextMindAdd?.kind !== this.hoverMindAdd?.kind) {
          this.hoverMindAdd = nextMindAdd;
          this.viewVersion++;
          this.notify();
        }
        const handle =
          this.tool === "select" && !this.editingTabsEndAvailable() ? this.handleAt(screen) : null;
        const nextNoteBadge =
          this.tool === "select" && this.mode !== "drawing" && !handle ? this.noteBadgeAt(screen) : null;
        if (nextNoteBadge !== this.hoverNoteBadgeId) {
          this.hoverNoteBadgeId = nextNoteBadge;
          this.viewVersion++;
          this.notify();
        }
        const inkTool = this.mode === "drawing" && this.draw.tool !== "lasso";
        const dotsFor = handle || inkTool ? null : this.dotsTarget(screen, world);
        if (dotsFor !== this.dotsFor) this.dotsFor = dotsFor;
        const hoverDot = dotsFor ? this.dotAt(screen) : null;
        // Fold circles take pointer presses before quick-add triggers and selection handles.
        let onMindToggle: ElementId | null = null;
        if (this.tool === "select" && !inkTool && (handle || hoverDot)) {
          onMindToggle = this.mindToggleAt(world);
          const previous = this.hoverId ? this.scene.get(this.hoverId) : undefined;
          if (
            !onMindToggle &&
            isMind(previous) &&
            !previous.hidden &&
            inMindTogglePath(
              previous,
              world,
              this.camera.zoom,
              mindLayoutOf(this.scene.data.elements, previous),
            ) &&
            childrenOf(this.scene.data.elements, this.scene.data.order, previous.id).length > 0
          )
            onMindToggle = previous.id;
        }
        if (
          this.dismissedQuickPreview &&
          (hoverDot !== this.dismissedQuickPreview.side || dotsFor !== this.dismissedQuickPreview.id)
        )
          this.dismissedQuickPreview = null;
        const hover =
          onMindToggle ??
          (this.tool === "select" && !inkTool && !handle && !hoverDot ? this.hoverAt(world) : null);
        const label = this.tool === "select" && !inkTool ? (this.labelAt(world)?.id ?? null) : null;
        if (label !== this.hoverLabel) this.hoverLabel = label;
        if (
          hover !== this.hoverId ||
          handle !== this.hoverHandle ||
          hoverDot !== this.hoverDot ||
          dotsFor !== this.dotsFor
        ) {
          this.hoverId = hover;
          this.hoverHandle = handle;
          this.hoverDot = hoverDot;
          this.notify();
        } else this.notify();
        return;
      }
      case "mind-add":
        if (Math.hypot(screen.x - i.startScreen.x, screen.y - i.startScreen.y) >= DRAG_THRESHOLD)
          i.dragged = true;
        return;
      case "draw": {
        const last = i.pts[i.pts.length - 1]!;
        const dist = Math.hypot(world.x - last.x, world.y - last.y) * this.camera.zoom;
        if (dist < 0.8) return;
        const pen = p.pressure && p.pressure !== 0.5 ? p.pressure : null;
        const dt = p.time && i.lastTime ? p.time - i.lastTime : 16;
        i.pressure = pen ?? speedPressure(dist, dt, i.pressure);
        i.lastTime = p.time ?? i.lastTime;
        i.pts.push({ x: world.x, y: world.y, p: i.pressure });
        this.updateLiveStroke(i);
        return this.notify();
      }
      case "erase":
        this.eraseAt(i, i.last, world);
        i.last = world;
        return this.notify();
      case "connect":
        return this.updateConnect(i, screen, world);
      case "endpoint":
        return this.updateEndpoint(i, world);
      case "pan":
        this.camera = panBy(this.camera, screen.x - i.last.x, screen.y - i.last.y);
        i.last = screen;
        return this.notify();
      case "marquee": {
        i.current = world;
        const r = rectFromPoints(i.start, world);
        const sel = new Set(i.base);
        for (const id of this.scene.data.order) {
          const el = this.scene.data.elements[id]!;
          if (el.locked || (el.type === "mindnode" && el.hidden)) continue;
          if (rectsIntersect(r, el) && !rectContainsRect(el, r))
            for (const m of groupMembers(this.scene, el)) sel.add(m);
        }
        this.scene.setSelection(sel);
        return this.notify();
      }
      case "move":
        return this.updateMove(i, screen, world, p);
      case "resize":
        return this.updateResize(i, world, p);
      case "create":
        return this.updateCreate(i, screen, world, p.shiftKey);
      case "connector-label": {
        const el = this.scene.get(i.id);
        if (el?.type === "connector") {
          if (!i.tx && Math.hypot(screen.x - i.startScreen.x, screen.y - i.startScreen.y) < 4) return;
          if (!i.tx) i.tx = this.scene.begin("Move label");
          const flat = flatten(el);
          let t = projectOntoPolyline(flat, world);
          t = Math.max(0.08, Math.min(0.92, t));
          if (Math.abs(t - 0.5) < 0.025) t = 0.5;
          i.tx.update(el.id, { labelPos: Math.round(t * 1000) / 1000 });
          this.notify();
        }
        return;
      }
      case "wire-slider": {
        const el = this.scene.get(i.id);
        if (el?.type === "wire") {
          let v: number;
          if (el.kind === "slider") {
            const r = WIRE_SLIDER_HEIGHTS[wireSizeOf(el)].knob;
            const span = Math.max(1, el.w - r * 2);
            v = Math.max(0, Math.min(1, (world.x - (el.x + r)) / span));
          } else {
            v = Math.max(0, Math.min(1, (world.x - el.x) / Math.max(1, el.w)));
          }
          i.tx.update(el.id, { value: Math.round(v * 100) / 100 });
          this.notify();
        }
        return;
      }
      case "wire-line-end": {
        const el = this.scene.get(i.id);
        if (el?.type === "wire" && el.kind === "line") {
          const { p1, p2 } = lineEndpointsOf(el);
          const fixed = i.end === "p1" ? p2 : p1;
          const moved = snapLinePoint(fixed, world, p.shiftKey);
          const a = i.end === "p1" ? moved : p1;
          const b = i.end === "p2" ? moved : p2;
          i.tx.update(el.id, linePatchFromPoints(a, b));
          this.notify();
        }
        return;
      }
      case "wire-tab-end":
        if (
          !i.dragged &&
          Math.hypot(screen.x - i.startScreen.x, screen.y - i.startScreen.y) > DRAG_THRESHOLD
        ) {
          i.dragged = true;
          if (this.editingId === i.id) this.clickTabEndHandle(i.id);
        }
        return;
      case "wire-ann-arrow": {
        const el = this.scene.get(i.id);
        if (el?.type === "wire" && el.kind === "annotation") {
          i.tx.update(el.id, { arrowTarget: { x: world.x - el.x, y: world.y - el.y } });
          this.notify();
        }
        return;
      }
      case "wire-stars": {
        const el = this.scene.get(i.id);
        if (el?.type === "wire" && el.kind === "stars") {
          i.tx.update(el.id, { rating: starsRatingFromX(el, world.x) });
          this.notify();
        }
        return;
      }
      case "wire-tooltip-arrow": {
        const el = this.scene.get(i.id);
        if (el?.type === "wire" && el.kind === "tooltip") {
          i.tx.update(el.id, {
            arrowOffset: Math.round(tooltipArrowOffsetFromPoint(el, world) * 1000) / 1000,
          });
          this.notify();
        }
        return;
      }
    }
  }

  pointerUp(p: PointerInput) {
    const i = this.interaction;
    this.interaction = { kind: "idle" };
    this.guides = [];
    const mindDrop = this.mindDropTarget;
    const mindGhost = this.mindDragGhost;
    this.targetId = null;
    this.mindDropTarget = null;
    this.mindDragGhost = null;
    this.dropContainerId = null;
    this.noteDropTargetId = null;
    let editAfter: ElementId | null = null;
    let openNoteAfter: ElementId | null = null;
    switch (i.kind) {
      case "draw": {
        this.liveStroke = null;
        const pts = i.pts.length === 1 ? i.pts : i.pts;
        const stroke = makeStroke(i.pen, this.draw.colour, i.size, pts);
        if (this.draw.detectShapes && i.pen === "marker") {
          const rec = recogniseShape(i.pts);
          if (rec) {
            const shape = makeShape(rec.kind, rec.rect);
            shape.style = { ...shape.style, fill: "#ffffff", stroke: this.draw.colour, strokeStyle: "solid" };
            this.scene.transact("Draw shape", (tx) => tx.add(shape));
            break;
          }
        }
        // highlighters go behind other strokes' ink but on top of shapes: added last is fine for markers;
        // a highlighter is inserted under existing marker strokes so it never covers writing
        this.scene.transact("Draw", (tx) => {
          if (i.pen === "highlighter") {
            const order = this.scene.data.order;
            let at = order.length;
            while (
              at > 0 &&
              this.scene.data.elements[order[at - 1]!]?.type === "stroke" &&
              (this.scene.data.elements[order[at - 1]!] as StrokeElement).pen === "marker"
            )
              at--;
            tx.add(stroke, at);
          } else tx.add(stroke);
        });
        break;
      }
      case "erase":
        if (i.removed > 0) i.tx.commit();
        else i.tx.cancel();
        break;
      case "mind-add":
        if (!i.dragged && Math.hypot(p.x - i.startScreen.x, p.y - i.startScreen.y) < DRAG_THRESHOLD) {
          if (i.addKind === "child") this.mindAddChild(i.id);
          else if (i.addKind === "child-left") this.mindAddChild(i.id, "left");
          else this.mindAddSibling(i.id, false);
        }
        break;
      case "marquee":
        if (i.click && Math.hypot(p.x - i.startScreen.x, p.y - i.startScreen.y) < DRAG_THRESHOLD)
          this.scene.setSelection([i.click]);
        break;
      case "move":
        if (i.tx && i.mindRoot) {
          // SPEC §15: move entire mind map on release
          const o0 = i.origins.get(i.mindRoot)!;
          const dx = (mindGhost?.x ?? o0.x) - o0.x;
          const dy = (mindGhost?.y ?? o0.y) - o0.y;
          if (dx !== 0 || dy !== 0) {
            for (const [id, o] of i.origins) {
              const a0 = i.mindAnchorOrigins?.get(id);
              if (a0) i.tx.update(id, { x: o.x + dx, y: o.y + dy, anchor: { x: a0.x + dx, y: a0.y + dy } });
              else i.tx.update(id, { x: o.x + dx, y: o.y + dy });
            }
          }
        } else if (i.tx && i.mindMultiBranches && i.mindMultiBranches.length > 0) {
          // SPEC §41: multi-select mind branch drag (attach all or detach into separate stacked roots)
          const primaryId = i.mindMultiPrimary ?? i.mindMultiBranches[0]!;
          const primary = this.scene.get(primaryId) as MindNodeElement;
          const world = screenToWorld(this.camera, { x: p.x, y: p.y });
          const branch = new Set(i.ids);
          const gx = mindGhost?.x ?? primary.x;
          const gy = mindGhost?.y ?? primary.y;
          const drop =
            mindDrop ??
            findMindDropTarget(
              this.scene.data.elements,
              this.scene.data.order,
              branch,
              { x: gx, y: gy, w: primary.w, h: primary.h },
              world,
            );
          const oldRoots = new Set<ElementId>();
          for (const bid of i.mindMultiBranches) {
            const b = this.scene.get(bid);
            if (isMind(b)) oldRoots.add(b.rootId);
          }
          if (drop) {
            const targetParent = this.scene.get(drop.parentId);
            const inheritedCol = isMind(targetParent) && targetParent.parentId ? targetParent.colour : null;
            const moving = new Set(i.mindMultiBranches);
            const slotSibs = childrenOf(
              this.scene.data.elements,
              this.scene.data.order,
              drop.parentId,
              isMind(targetParent) && !targetParent.parentId ? drop.side : undefined,
            ).filter((k) => !moving.has(k.id) && !branch.has(k.id));
            const slotPrev = drop.insertAt > 0 ? slotSibs[drop.insertAt - 1] : undefined;
            const slotNext = slotSibs[drop.insertAt];
            const slotIndices = indicesInGap(slotPrev?.index, slotNext?.index, i.mindMultiBranches.length);
            i.mindMultiBranches.forEach((bid, idx) => {
              const b = this.scene.get(bid);
              if (!isMind(b)) return;
              const sub = subtree(this.scene.data.elements, this.scene.data.order, bid);
              const col = inheritedCol ?? b.colour;
              i.tx!.update(bid, {
                parentId: drop.parentId,
                rootId: drop.rootId,
                index: slotIndices[idx] ?? drop.siblingIndex + idx * 0.01,
                side: drop.side,
                colour: col,
              });
              for (const subId of sub) {
                if (subId !== bid) {
                  i.tx!.update(subId, {
                    rootId: drop.rootId,
                    side: drop.side,
                    ...(inheritedCol ? { colour: col } : {}),
                  });
                }
              }
            });
            if (isMind(targetParent) && targetParent.collapsed) {
              i.tx.update(drop.parentId, { collapsed: false });
            }
            this.relayoutMind(i.tx, drop.rootId);
            for (const oldR of oldRoots) if (oldR !== drop.rootId) this.relayoutMind(i.tx, oldR);
          } else {
            // Detach each selected branch into its own stacked standalone root mind map
            const newRootIds: ElementId[] = [];
            let stackY = gy;
            for (const bid of i.mindMultiBranches) {
              const b = this.scene.get(bid);
              if (!isMind(b)) continue;
              const sub = subtree(this.scene.data.elements, this.scene.data.order, bid);
              i.tx.update(bid, {
                x: gx,
                y: stackY,
                parentId: null,
                rootId: bid,
                index: 0,
                anchor: null,
                font: rootFontKeepingEmphasis(b.font),
                side: "right",
              });
              for (const subId of sub) {
                if (subId !== bid) i.tx.update(subId, { rootId: bid, side: "right" });
              }
              newRootIds.push(bid);
              // Space the next detached map below this whole subtree, not just the root card.
              this.relayoutMind(i.tx, bid);
              const laid = subtree(this.scene.data.elements, this.scene.data.order, bid)
                .map((id) => this.scene.get(id))
                .filter((e): e is MindNodeElement => isMind(e) && !e.hidden);
              const bottom = Math.max(stackY, ...laid.map((e) => e.y + e.h));
              stackY = bottom + 28;
            }
            for (const oldR of oldRoots) this.relayoutMind(i.tx, oldR);
            for (const nr of newRootIds) this.relayoutMind(i.tx, nr);
            this.scene.setSelection(newRootIds);
          }
        } else if (i.tx && i.mindBranch) {
          const node = this.scene.get(i.mindBranch) as MindNodeElement;
          const world = screenToWorld(this.camera, { x: p.x, y: p.y });
          const branch = new Set(i.ids);
          const gx = mindGhost?.x ?? node.x;
          const gy = mindGhost?.y ?? node.y;
          const drop =
            mindDrop ??
            findMindDropTarget(
              this.scene.data.elements,
              this.scene.data.order,
              branch,
              { x: gx, y: gy, w: node.w, h: node.h },
              world,
            );
          const oldRootId = node.rootId;
          const oldParentId = node.parentId;
          if (drop) {
            const targetParent = this.scene.get(drop.parentId);
            // SPEC §11 vs §12: reordering under same root keeps top-level branch colour;
            // reparenting under a non-root branch inherits the new parent's colour across the subtree.
            const inheritCol =
              drop.parentId !== oldParentId && isMind(targetParent) && targetParent.parentId
                ? targetParent.colour
                : null;
            i.tx.update(node.id, {
              parentId: drop.parentId,
              rootId: drop.rootId,
              index: drop.siblingIndex,
              side: drop.side,
              ...(inheritCol ? { colour: inheritCol } : {}),
            });
            for (const subId of i.ids) {
              if (subId !== node.id) {
                i.tx.update(subId, {
                  ...(drop.rootId !== oldRootId ? { rootId: drop.rootId } : {}),
                  side: drop.side,
                  ...(inheritCol ? { colour: inheritCol } : {}),
                });
              }
            }
            if (isMind(targetParent) && targetParent.collapsed) {
              i.tx.update(drop.parentId, { collapsed: false });
            }
            this.relayoutMind(i.tx, drop.rootId);
            if (oldRootId !== drop.rootId) this.relayoutMind(i.tx, oldRootId);
          } else {
            // dropped far from any node: detach into its own standalone mind map at the dropped position
            i.tx.update(node.id, {
              x: gx,
              y: gy,
              parentId: null,
              rootId: node.id,
              index: 0,
              anchor: null,
              font: rootFontKeepingEmphasis(node.font),
              side: "right",
            });
            for (const subId of i.ids) {
              if (subId !== node.id) i.tx.update(subId, { rootId: node.id, side: "right" });
            }
            this.relayoutMind(i.tx, oldRootId);
            this.relayoutMind(i.tx, node.id);
          }
        }
        if (!i.tx && i.ids.length === 1 && i.clickWorld) {
          const el = this.scene.get(i.ids[0]!);
          if (el?.type === "mindnode" && !el.locked && i.wasSelected) {
            // SPEC §28: clicking an already-selected mind map node enters edit mode
            editAfter = el.id;
          } else if (el?.type === "wire" && !el.locked) {
            const cw = i.clickWorld;
            if (el.showLabel && cw.y < el.y && this.labelAt(cw)?.id === el.id) {
              // a second click on the label of the selected component edits the label (Whimsical);
              // clicking the label never toggles the component itself
              if (i.wasSelected) {
                editAfter = el.id;
                this.pendingEditPart = "label";
              }
            } else if (el.kind === "checkbox" && !isWireDisabled(el)) {
              const s = Math.round(el.font.size * 1.25);
              if (cw.x >= el.x - 4 && cw.x <= el.x + s + 6) {
                const st = wireStateOf(el);
                const next = st === "selected" ? "normal" : "selected";
                this.scene.transact("Toggle checkbox", (tx) =>
                  tx.update(el.id, { state: next, checked: next === "selected" }),
                );
              }
            } else if (el.kind === "radio" && !isWireDisabled(el)) {
              const s = Math.round(el.font.size * 1.25);
              if (cw.x >= el.x - 4 && cw.x <= el.x + s + 6) {
                const st = wireStateOf(el);
                const next = st === "selected" ? "normal" : "selected";
                this.scene.transact("Toggle radio", (tx) =>
                  tx.update(el.id, { state: next, checked: next === "selected" }),
                );
              }
            } else if (el.kind === "switch" && !isWireDisabled(el)) {
              const st = wireStateOf(el);
              const next = st === "on" ? "off" : "on";
              this.scene.transact("Toggle switch", (tx) =>
                tx.update(el.id, { state: next, checked: next === "on" }),
              );
            } else if (
              i.wasSelected &&
              (el.kind === "tabs" || el.kind === "tabs-mobile" || el.kind === "tabs-vertical")
            ) {
              const items = tabItemsOf(el);
              for (let k = 0; k < items.length; k++) {
                if (rectContainsPoint(tabRectAt(el, k), cw, 2)) {
                  editAfter = el.id;
                  this.pendingEditPart = { tab: k };
                  break;
                }
              }
            } else if (i.wasSelected && el.kind === "table") {
              const rows = tableRowsOf(el);
              const rCount = rows.length;
              const cCount = rows[0]?.length ?? 2;
              const col = Math.max(0, Math.min(cCount - 1, Math.floor(((cw.x - el.x) / el.w) * cCount)));
              const row = Math.max(0, Math.min(rCount - 1, Math.floor(((cw.y - el.y) / el.h) * rCount)));
              this.tableTarget = { id: el.id, kind: "cell", row, col };
            }
          }
        }
        if (i.tx) this.liftWireContentsIn(i.tx);
        {
          const noteId = i.tx ? this.draggedNote(i.ids) : null;
          const world = screenToWorld(this.camera, { x: p.x, y: p.y });
          const target = noteId ? this.noteAttachTargetAt(world, noteId) : null;
          if (i.tx && noteId && target) {
            const wasOpen = this.openNoteId === noteId;
            this.attachNoteInTx(i.tx, noteId, target.id);
            if (wasOpen) this.openNoteId = target.id;
            i.tx.commit([target.id]);
            break;
          }
        }
        i.tx?.commit();
        break;
      case "connector-label":
        i.tx?.commit([i.id]);
        break;
      case "wire-slider":
      case "wire-line-end":
      case "wire-ann-arrow":
      case "wire-stars":
      case "wire-tooltip-arrow":
        i.tx.commit([i.id]);
        break;
      case "wire-tab-end": {
        const moved = Math.hypot(p.x - i.startScreen.x, p.y - i.startScreen.y) > DRAG_THRESHOLD;
        if (this.editingId === i.id && !i.dragged) {
          i.dragged = moved;
          this.clickTabEndHandle(i.id);
        }
        break;
      }
      case "resize":
        this.liftWireContentsIn(i.tx);
        i.tx.commit();
        break;
      case "create": {
        let id = i.id;
        if (!i.tx) {
          // plain click: drop a default-size element; text starts where you clicked
          const placed = this.placementRect(i.tool, i.start, p);
          const el = this.dress(this.withPreviewSeed(makeForTool(i.tool, placed, this.icon)));
          id = el.id;
          this.scene.transact(
            labelFor(i.tool),
            (tx) => {
              if (isContainer(el)) tx.add(el, 0);
              else tx.add(el);
              this.liftWireContentsIn(tx);
            },
            [el.id],
          );
        } else {
          this.liftWireContentsIn(i.tx);
          i.tx.commit(i.id ? [i.id] : []);
        }
        // diagram shapes, stickies, text and mind maps go straight into typing, as in Whimsical
        // (wireframe rectangles and circles don't: they are layout boxes)
        const typeInto =
          i.tool === "text" ||
          i.tool === "sticky" ||
          i.tool === "mindmap" ||
          (isShapeTool(i.tool) && this.mode === "diagram") ||
          // wireframe Button, Checkbox and Text input start editing right away (not the Rectangle)
          i.tool === "wire:button" ||
          i.tool === "wire:checkbox" ||
          i.tool === "wire:input" ||
          i.tool === "wire:annotation" ||
          i.tool === "wire:tabs" ||
          i.tool === "wire:tabs-mobile" ||
          i.tool === "wire:tabs-vertical" ||
          i.tool === "wire:tooltip" ||
          i.tool === "wire:tag";
        if (id && typeInto) editAfter = id;
        if (id && i.tool === "note") openNoteAfter = id;
        this.tool = "select";
        this.panel = null;
        break;
      }
      case "connect": {
        if (!i.tx) {
          // click on a quick-add trigger: add a connected copy on that side and type into it
          if (i.dot && i.from.id) {
            const before = this.scene.get(i.from.id);
            const existing = before ? findQuickAddTarget(before, i.dot, this.scene.ordered()) : null;
            const added = this.quickAdd(i.from.id, i.dot);
            if (added && !existing && hasText(added) && added.type !== "sticky") editAfter = added.id;
          }
          break;
        }
        const world = screenToWorld(this.camera, { x: p.x, y: p.y });
        const c = this.scene.get(i.id!) as ConnectorElement | undefined;
        // A drag that ends on the quick-add target makes the same connection as a click on the handle:
        // nearby targets give a short arrow, which the loose-connector minimum length must not cancel,
        // and the source stays selected.
        const viaSuggested = !!i.dot && !!i.suggested && c?.end.id === i.suggested;
        const tooShort = !viaSuggested && c && Math.hypot(c.end.x - c.start.x, c.end.y - c.start.y) < 8;
        if (tooShort) i.tx.cancel();
        else {
          void world;
          i.tx.commit(viaSuggested && i.from.id ? [i.from.id] : i.id ? [i.id] : []);
          // dragged from a trigger onto empty canvas: the loose connector opens its label
          const c2 = i.id ? (this.scene.get(i.id) as ConnectorElement | undefined) : undefined;
          if (i.dot && c2 && !c2.end.id) editAfter = c2.id;
        }
        this.tool = "select";
        break;
      }
      case "endpoint":
        i.tx.commit([i.id]);
        break;
    }
    this.pointerMove({ ...p });
    if (editAfter) {
      const part = this.pendingEditPart;
      this.pendingEditPart = null;
      this.startEditing(editAfter, part ?? undefined);
    }
    if (openNoteAfter) {
      this.openNote(openNoteAfter);
    }
    this.notify();
  }

  /** Esc while moving/resizing/creating restores the previous state. */
  cancelInteraction(): boolean {
    const i = this.interaction;
    this.interaction = { kind: "idle" };
    this.guides = [];
    this.targetId = null;
    this.mindDropTarget = null;
    this.mindDragGhost = null;
    this.dropContainerId = null;
    this.noteDropTargetId = null;
    switch (i.kind) {
      case "move":
        i.tx?.cancel();
        break;
      case "resize":
        i.tx.cancel();
        break;
      case "draw":
        this.liveStroke = null;
        break;
      case "erase":
        i.tx.cancel();
        break;
      case "create":
      case "connect":
      case "connector-label":
        i.tx?.cancel();
        break;
      case "endpoint":
      case "wire-slider":
      case "wire-line-end":
      case "wire-ann-arrow":
      case "wire-stars":
      case "wire-tooltip-arrow":
        i.tx.cancel();
        break;
      case "marquee":
        this.scene.setSelection(i.base);
        break;
      case "wire-tab-end":
        return true;
      case "idle":
        return false;
    }
    this.notify();
    return true;
  }

  private snapValue(v: number): number {
    if (this.backtickHeld) return v;
    // wireframe mode snaps to whole pixels (its grid is hidden), spec §1.8
    return this.mode === "wireframe" ? Math.round(v) : snap(v, GRID);
  }

  /** Mode-specific styling for a new element: wireframe rectangles and circles are greyscale; annotations number themselves. */
  private dress(el: BoardElement): BoardElement {
    // right-click ▸ Save as default style (wireframe boxes keep their greyscale look)
    if (!(el.type === "shape" && this.mode === "wireframe")) el = withDefaultStyle(el);
    if (el.type === "shape" && this.mode === "wireframe")
      return {
        ...el,
        radius: 2,
        wireframe: true,
        style: { ...el.style, fill: "#ffffff", stroke: "#c4cfda", strokeWidth: 2 },
      };
    if (el.type === "wire" && el.kind === "annotation") {
      const n = this.scene.ordered().filter((e) => e.type === "wire" && e.kind === "annotation").length;
      return { ...el, annotationNumber: n + 1 };
    }
    return el;
  }

  private placementSpacingCache: SpacingCache = {};

  /** Snaps a candidate placement rect to visible elements (edges, centres, equal spacing) and returns guides. */
  private snapPlacementRect(r: Rect): { rect: Rect; guides: Guide[] } {
    if (this.backtickHeld) return { rect: r, guides: [] };
    const view = this.visibleWorld();
    const others = this.scene
      .ordered()
      .filter(
        (e) => e.type !== "connector" && !(e.type === "mindnode" && e.hidden) && rectsIntersect(view, e),
      );
    if (others.length === 0 || others.length >= 600) return { rect: r, guides: [] };
    const snap = snapToObjects(r, others, SNAP_DISTANCE / this.camera.zoom);
    let dx = snap.dx;
    let dy = snap.dy;
    let guides = snap.guides;
    const snapX = guides.some((g) => g.axis === "x");
    const snapY = guides.some((g) => g.axis === "y");
    const boxes = others.filter((e) => !isContainer(e)).map((e) => ({ x: e.x, y: e.y, w: e.w, h: e.h }));
    if (boxes.length >= 2) {
      const sp = snapSpacing(r, boxes, (SNAP_DISTANCE + 2) / this.camera.zoom, this.placementSpacingCache);
      if (sp.snappedX && (!snapX || Math.abs(sp.dx) < Math.abs(snap.dx) - 0.01)) {
        dx = sp.dx;
        guides = [...guides.filter((g) => g.axis !== "x"), ...sp.guides.filter((g) => g.axis === "y")];
      }
      if (sp.snappedY && (!snapY || Math.abs(sp.dy) < Math.abs(snap.dy) - 0.01)) {
        dy = sp.dy;
        guides = [
          ...guides.filter((g) => g.axis !== "y" || !!g.spacing),
          ...sp.guides.filter((g) => g.axis === "x"),
        ];
      }
    }
    return { rect: { ...r, x: r.x + dx, y: r.y + dy }, guides };
  }

  private placementRectWithGuides(tool: string, c: Point, p: PointerInput): { rect: Rect; guides: Guide[] } {
    if (tool === "wire:line") return this.snapPlacementRect(this.placeLine(c, p));
    const size = tool === "rect" && this.mode === "wireframe" ? { w: 240, h: 168 } : defaultSizeFor(tool);
    // Shapes, components, frames and icons hang from the pointer: the preview's top-left corner
    // sits at the cursor and the click places it there (Whimsical).
    const x = this.snapValue(c.x);
    const y = tool === "text" ? this.snapValue(c.y - 12) : this.snapValue(c.y);
    return this.snapPlacementRect({ x, y, ...size });
  }

  /** Where a click with `tool` at world point `c` puts the new element (also the cursor preview). */
  private placementRect(tool: string, c: Point, p: PointerInput): Rect {
    return this.placementRectWithGuides(tool, c, p).rect;
  }

  /** Pink alignment guides shown while a placement tool is armed and hovering over the canvas. */
  placementGuides(): Guide[] {
    const at = this.pointerScreen;
    if (!at || this.interaction.kind !== "idle" || this.mode === "drawing" || this.spaceHeld) return [];
    const t = this.tool;
    if (!CREATE_TOOLS.has(t)) return [];
    const p = this.lastPointer ?? {
      ...at,
      button: 0,
      shiftKey: false,
      altKey: false,
      metaKey: false,
      ctrlKey: false,
    };
    return this.placementRectWithGuides(t, this.toWorld(at), p).guides;
  }

  /** Pointer over the canvas while idle (screen), for the placement preview; null when it left. */
  pointerScreen: Point | null = null;
  private lastPointer: PointerInput | null = null;
  pointerLeave() {
    if (this.hoverNoteBadgeId) {
      this.hoverNoteBadgeId = null;
      this.viewVersion++;
    }
    this.hoverTabEnd = false;
    if (this.hoverMindAdd !== null) {
      this.hoverMindAdd = null;
      this.viewVersion++;
    }
    const hadLabel = this.hoverLabel !== null;
    this.hoverLabel = null;
    if (!this.pointerScreen) {
      if (hadLabel) this.notify();
      return;
    }
    this.pointerScreen = null;
    this.notify();
  }
  /** Guides and preview for one canvas draw, sharing the same placement calculation. */
  placementPreview(): { guides: Guide[]; ghost: BoardElement | null } {
    const at = this.pointerScreen;
    if (!at || this.interaction.kind !== "idle" || this.mode === "drawing" || this.spaceHeld)
      return { guides: [], ghost: null };
    const t = this.tool;
    if (!CREATE_TOOLS.has(t)) return { guides: [], ghost: null };
    const p = this.lastPointer ?? {
      ...at,
      button: 0,
      shiftKey: false,
      altKey: false,
      metaKey: false,
      ctrlKey: false,
    };
    const placement = this.placementRectWithGuides(t, this.toWorld(at), p);
    return { guides: placement.guides, ghost: this.placementGhost(placement.rect) };
  }

  /**
   * What a click would place with the armed tool, drawn translucent under the cursor until the
   * click (Whimsical previews shapes, components, frames and icons this way). Text, sections and
   * mind maps show only the cursor, as there.
   */
  placementGhost(precomputed?: Rect): BoardElement | null {
    const at = this.pointerScreen;
    if (!at || this.interaction.kind !== "idle" || this.mode === "drawing" || this.spaceHeld) return null;
    const t = this.tool;
    if (!CREATE_TOOLS.has(t) || t === "text" || t === "section") return null;
    const p = this.lastPointer ?? {
      ...at,
      button: 0,
      shiftKey: false,
      altKey: false,
      metaKey: false,
      ctrlKey: false,
    };
    if (t === "mindmap") {
      const s = nodeSize("Mind map", 0);
      const r = precomputed ?? this.placementRect(t, this.toWorld(at), p);
      return makeMindNode({ x: r.x, y: r.y + r.h / 2 - s.h / 2 }, { w: s.w, h: s.h, text: "Mind map" });
    }
    return this.dress(
      this.withPreviewSeed(
        makeForTool(t, precomputed ?? this.placementRect(t, this.toWorld(at), p), this.icon),
      ),
    );
  }

  /**
   * Text, lorem / Text, block get a random text seed when created. The placement preview is rebuilt
   * on every pointer move, so it keeps one seed per armed tool: the preview text stays put while the
   * mouse moves, and the click places exactly the text that was previewed.
   */
  private previewSeed: { tool: string; seed: number } | null = null;
  private withPreviewSeed<T extends BoardElement>(el: T): T {
    if (el.type !== "wire" || (el.kind !== "lorem" && el.kind !== "block")) return el;
    if (!this.previewSeed || this.previewSeed.tool !== this.tool)
      this.previewSeed = { tool: this.tool, seed: el.seed ?? nextLoremSeed() };
    return { ...el, seed: this.previewSeed.seed };
  }

  /** Innermost container (frame, section, or wireframe rectangle) enclosing `c`, preferring smallest area. */
  private lineContainerAt(c: Point): BoardElement | null {
    let best: BoardElement | null = null;
    let bestArea = Infinity;
    for (const el of this.scene.ordered()) {
      if (el.locked) continue;
      if (!isContainer(el) && !isWireRectangle(el)) continue;
      if (c.x >= el.x && c.x <= el.x + el.w && c.y >= el.y && c.y <= el.y + el.h) {
        const area = el.w * el.h;
        if (area <= bestArea) {
          best = el;
          bestArea = area;
        }
      }
    }
    return best;
  }

  /**
   * Click-placed line: inside a container, preview & click produce a horizontal line centered
   * in the container whose length follows 2 * |cursor.x - centerX| (Whimsical); ⇧ vertical;
   * ⌘ spans the full frame/section width.
   */
  private placeLine(c: Point, p: PointerInput): Rect {
    const vertical = p.shiftKey;
    const len = WIRE_SIZES.line.w;
    const t = WIRE_SIZES.line.h;
    const box = this.lineContainerAt(c);
    if (isModPressed(p, this.mac) && box && isContainer(box))
      return vertical
        ? { x: Math.round(c.x - t / 2), y: box.y, w: t, h: box.h }
        : { x: box.x, y: Math.round(c.y - t / 2), w: box.w, h: t };
    if (!vertical && box) {
      const cx = box.x + box.w / 2;
      const w = Math.min(box.w, Math.max(40, Math.round(Math.abs(c.x - cx) * 2)));
      return { x: Math.round(cx - w / 2), y: this.snapValue(c.y - t / 2), w, h: t };
    }
    return vertical
      ? { x: this.snapValue(c.x - t / 2), y: this.snapValue(c.y - len / 2), w: t, h: len }
      : { x: this.snapValue(c.x - len / 2), y: this.snapValue(c.y - t / 2), w: len, h: t };
  }

  private updateMove(
    i: Extract<Interaction, { kind: "move" }>,
    screen: Point,
    world: Point,
    p: PointerInput,
  ) {
    if (!i.tx) {
      if (Math.hypot(screen.x - i.startScreen.x, screen.y - i.startScreen.y) < DRAG_THRESHOLD) return;
      // a mind map root carries its whole map; another node carries its branch
      if (!i.duplicate) {
        const d = this.scene.data;
        const origIds = [...i.ids];
        const allMind = origIds.length > 0 && origIds.every((x) => isMind(d.elements[x]));
        const set = new Set(i.ids);
        for (const id of i.ids) {
          const el = d.elements[id];
          if (isMind(el)) for (const sub of subtree(d.elements, d.order, id)) set.add(sub);
        }
        i.ids = [...set];
        if (allMind) {
          // Deduplicate nested selections (skip any selected node whose ancestor is also selected)
          const origSet = new Set(origIds);
          const topBranches = origIds.filter((id) => {
            let cur = d.elements[id];
            while (isMind(cur) && cur.parentId) {
              if (origSet.has(cur.parentId)) return false;
              cur = d.elements[cur.parentId];
            }
            return true;
          });
          if (topBranches.length === 1) {
            const only = d.elements[topBranches[0]!] as MindNodeElement;
            if (only.parentId) i.mindBranch = only.id;
            else i.mindRoot = only.id;
          } else if (
            topBranches.length > 1 &&
            topBranches.every((id) => !!(d.elements[id] as MindNodeElement).parentId)
          ) {
            // Sort by sibling/vertical order so stacked detach preserves visual order
            topBranches.sort(
              (a, b) => d.elements[a]!.y - d.elements[b]!.y || d.elements[a]!.x - d.elements[b]!.x,
            );
            i.mindMultiBranches = topBranches;
            const pressed = i.pressedId;
            i.mindMultiPrimary =
              pressed && topBranches.includes(pressed)
                ? pressed
                : (topBranches.find((id) => {
                    // pressed a descendant of one of the selected branches
                    let cur = pressed ? d.elements[pressed] : undefined;
                    while (isMind(cur) && cur.parentId) {
                      if (cur.id === id) return true;
                      cur = d.elements[cur.parentId];
                    }
                    return false;
                  }) ?? topBranches[0]);
          }
        }
      }
      // a moving section carries what sits inside it
      if (!i.duplicate) {
        const set = new Set(i.ids);
        for (const id of i.ids) {
          const sec = this.scene.get(id);
          const wireRect = this.containersOn && isWireRectangle(sec);
          if (!isContainer(sec) && !wireRect) continue;
          const inside =
            wireRect && !isContainer(sec) ? wireContents(this.scene, sec!) : this.scene.ordered();
          for (const el of inside)
            if (!set.has(el.id) && !el.locked && el.type !== "connector" && rectContainsRect(sec!, el))
              set.add(el.id);
        }
        i.ids = [...set];
      }
      i.tx = this.scene.begin(i.duplicate ? "Duplicate" : "Move");
      if (i.duplicate) {
        const originals = i.ids.map((id) => this.scene.get(id)!);
        const clones = cloneElements(originals, 0, 0);
        for (const c of clones) i.tx.add(c);
        i.ids = clones.map((c) => c.id);
        this.scene.setSelection(i.ids);
      }
      i.connOrigins = new Map();
      i.mindAnchorOrigins = new Map();
      const movingSet = new Set(i.ids);
      for (const id of i.ids) {
        const e = this.scene.get(id)!;
        i.origins.set(id, { x: e.x, y: e.y });
        if (e.type === "connector") i.connOrigins.set(id, { start: { ...e.start }, end: { ...e.end } });
        if (isMind(e) && e.anchor && e.parentId && movingSet.has(e.parentId)) {
          i.mindAnchorOrigins.set(id, { ...e.anchor });
        }
      }
    }
    const rawDx = world.x - i.start.x;
    const rawDy = world.y - i.start.y;
    let dx = this.snapValue(i.bounds0.x + rawDx) - i.bounds0.x;
    let dy = this.snapValue(i.bounds0.y + rawDy) - i.bounds0.y;
    this.guides = [];
    if (i.mindRoot) {
      const o0 = i.origins.get(i.mindRoot)!;
      const gx = this.snapValue(o0.x + rawDx);
      const gy = this.snapValue(o0.y + rawDy);
      this.mindDragGhost = { id: i.mindRoot, x: gx, y: gy, isRoot: true };
      this.mindDropTarget = null;
      this.targetId = null;
      this.dropContainerId = null;
      this.noteDropTargetId = null;
      this.viewVersion++;
      this.notify();
      return;
    }
    if (i.mindMultiBranches && i.mindMultiBranches.length > 0) {
      const primaryId = i.mindMultiPrimary ?? i.mindMultiBranches[i.mindMultiBranches.length - 1]!;
      const primary = this.scene.get(primaryId) as MindNodeElement;
      const o0 = i.origins.get(primaryId)!;
      const gx = o0.x + rawDx;
      const gy = o0.y + rawDy;
      this.mindDragGhost = { id: primaryId, x: gx, y: gy, count: i.mindMultiBranches.length };
      const branch = new Set(i.ids);
      this.mindDropTarget = this.previewMindDrop(
        findMindDropTarget(
          this.scene.data.elements,
          this.scene.data.order,
          branch,
          { x: gx, y: gy, w: primary.w, h: primary.h },
          world,
        ),
        primary,
      );
      this.targetId = this.mindDropTarget?.parentId ?? null;
      this.dropContainerId = null;
      this.noteDropTargetId = null;
      this.viewVersion++;
      this.notify();
      return;
    }
    if (i.mindBranch) {
      const node = this.scene.get(i.mindBranch) as MindNodeElement;
      const o0 = i.origins.get(i.mindBranch)!;
      const gx = o0.x + rawDx;
      const gy = o0.y + rawDy;
      this.mindDragGhost = { id: i.mindBranch, x: gx, y: gy };
      const branch = new Set(i.ids);
      this.mindDropTarget = this.previewMindDrop(
        findMindDropTarget(
          this.scene.data.elements,
          this.scene.data.order,
          branch,
          { x: gx, y: gy, w: node.w, h: node.h },
          world,
        ),
        node,
      );
      this.targetId = this.mindDropTarget?.parentId ?? null;
      this.dropContainerId = null;
      this.noteDropTargetId = null;
      this.viewVersion++;
      this.notify();
      return;
    }
    // object snapping (⌘ = grid only, backtick = free)
    else if (!this.backtickHeld && !isModPressed(p, this.mac)) {
      const moving = new Set(i.ids);
      const view = this.visibleWorld();
      const others = this.scene
        .ordered()
        .filter((e) => !moving.has(e.id) && e.type !== "connector" && rectsIntersect(view, e));
      if (others.length < 600) {
        const cand = { x: i.bounds0.x + rawDx, y: i.bounds0.y + rawDy, w: i.bounds0.w, h: i.bounds0.h };
        const r = snapToObjects(cand, others, SNAP_DISTANCE / this.camera.zoom);
        const snapX = r.guides.some((g) => g.axis === "x");
        const snapY = r.guides.some((g) => g.axis === "y");
        if (snapX) dx = rawDx + r.dx;
        if (snapY) dy = rawDy + r.dy;
        this.guides = r.guides;
        // equal spacing (Figma-style): wins on an axis when it is the closer correction
        const boxes = others.filter((e) => !isContainer(e)).map((e) => ({ x: e.x, y: e.y, w: e.w, h: e.h }));
        if (boxes.length >= 2) {
          const sp = snapSpacing(cand, boxes, (SNAP_DISTANCE + 2) / this.camera.zoom);
          if (sp.snappedX && (!snapX || Math.abs(sp.dx) < Math.abs(r.dx) - 0.01)) {
            dx = rawDx + sp.dx;
            // horizontal spacing measurements are horizontal lines (axis "y")
            this.guides = [
              ...this.guides.filter((g) => g.axis !== "x"),
              ...sp.guides.filter((g) => g.axis === "y"),
            ];
          }
          if (sp.snappedY && (!snapY || Math.abs(sp.dy) < Math.abs(r.dy) - 0.01)) {
            dy = rawDy + sp.dy;
            this.guides = [
              ...this.guides.filter((g) => g.axis !== "y" || !!g.spacing),
              ...sp.guides.filter((g) => g.axis === "x"),
            ];
          }
        }
      }
    }
    for (const [id, o] of i.origins) {
      const el = this.scene.get(id);
      if (el?.type === "connector") {
        const o0 = i.connOrigins?.get(id);
        if (!o0) continue;
        const shift = (end: ConnectorElement["start"], e0: Point) =>
          end.id ? end : { ...end, x: e0.x + dx, y: e0.y + dy };
        i.tx.update(id, { start: shift(el.start, o0.start), end: shift(el.end, o0.end) });
      } else {
        const a0 = i.mindAnchorOrigins?.get(id);
        if (a0) i.tx.update(id, { x: o.x + dx, y: o.y + dy, anchor: { x: a0.x + dx, y: a0.y + dy } });
        else i.tx.update(id, { x: o.x + dx, y: o.y + dy });
      }
    }
    this.dropContainerId = this.containersOn ? this.receivingRectangle(i.ids) : null;
    // a lone standalone note dragged over an element: outline that element as the attach target
    const noteId = i.tx ? this.draggedNote(i.ids) : null;
    this.noteDropTargetId = noteId ? (this.noteAttachTargetAt(world, noteId)?.id ?? null) : null;
  }

  /** Element a dragged standalone note would attach to on release (blue outline). */
  noteDropTargetId: ElementId | null = null;

  /** The standalone note being dragged on its own (connectors selected with it don't count). */
  private draggedNote(ids: ElementId[]): ElementId | null {
    const els = ids.map((id) => this.scene.get(id)).filter((e): e is BoardElement => !!e);
    const notes = els.filter((e) => e.type === "note");
    if (notes.length !== 1 || els.some((e) => e.type !== "note" && e.type !== "connector")) return null;
    return notes[0]!.id;
  }

  /**
   * Element under `world` that a standalone note can attach to: anything except connectors and
   * other notes. Connectors are looked through; sections and frames only count on their title or
   * border, as when clicking them, so a note can still be moved around inside a section.
   */
  private noteAttachTargetAt(world: Point, noteId: ElementId): BoardElement | null {
    const skip = new Set<ElementId>([noteId]);
    for (let n = 0; n < 50; n++) {
      const hit = this.hitTest(world, { skip });
      if (!hit) return null;
      if (hit.type === "connector") {
        skip.add(hit.id);
        continue;
      }
      if (!canHoldNote(hit)) return null;
      // A section or frame only takes a note on its title or border, where a click selects it:
      // dropping a note on the empty body inside just moves the note there.
      if ((hit.type === "section" || hit.type === "frame") && !this.onContainerEdge(hit, world)) return null;
      return hit;
    }
    return null;
  }

  private onContainerEdge(el: BoardElement, world: Point): boolean {
    const edge = 6 / this.camera.zoom;
    const onBorder =
      world.x - el.x < edge ||
      el.x + el.w - world.x < edge ||
      world.y - el.y < edge ||
      el.y + el.h - world.y < edge;
    if (onBorder) return true;
    if (el.type === "section")
      return onSectionTab(el, world) || (world.y >= el.y && world.y <= el.y + SECTION_TITLE.height);
    if (el.type === "frame")
      return world.y < el.y && world.y >= el.y - FRAME_TITLE.height && world.x <= el.x + Math.min(el.w, 240);
    return false;
  }

  /**
   * Attaches `noteId` to `targetId` inside the open move transaction, so the drag and the attach
   * are one undo step. Connectors attached to the note follow it onto the target.
   */
  private attachNoteInTx(tx: Transaction, noteId: ElementId, targetId: ElementId) {
    const n = this.scene.get(noteId);
    const t = this.scene.get(targetId);
    if (!n || n.type !== "note" || !canHoldNote(t)) return;
    const incoming = n.markdown ?? "";
    const existing = t!.note && typeof t!.note.markdown === "string" ? t!.note.markdown : null;
    tx.update(targetId, {
      note:
        existing !== null
          ? { ...t!.note!, markdown: appendNoteMarkdown(existing, incoming) }
          : { markdown: incoming, pinned: false },
    });
    for (const cid of this.scene.connectorsOf(noteId)) {
      const c = this.scene.get(cid);
      if (c?.type !== "connector") continue;
      const move = (end: ConnectorElement["start"]) => {
        if (end.id !== noteId) return end;
        const other = c.start.id === noteId ? c.end : c.start;
        // a connector between the note and the target would loop onto itself: free that end
        return other.id === targetId ? { ...end, id: null, side: null } : { ...end, id: targetId };
      };
      tx.update(cid, { start: move(c.start), end: move(c.end) });
    }
    tx.remove(noteId);
  }

  /** "Detach note": turns the selected element's note into a standalone card next to it. */
  detachSelectedNote(): ElementId | null {
    if (!this.guard() || this.scene.selection.size !== 1) return null;
    this.flushNote?.();
    const id = [...this.scene.selection][0]!;
    const wasOpen = this.openNoteId === id;
    const newId = detachNote(this.scene, id);
    if (wasOpen && newId) {
      this.openNoteId = newId;
      this.viewVersion++;
    }
    this.notify();
    return newId;
  }

  /**
   * While dragging, the smallest rectangle that would take every dragged element
   * (all fully inside it) is outlined in blue, as in Whimsical.
   */
  dropContainerId: ElementId | null = null;
  private receivingRectangle(ids: ElementId[]): ElementId | null {
    const moving = new Set(ids);
    const dragged = ids
      .map((id) => this.scene.get(id))
      .filter((e): e is BoardElement => !!e && e.type !== "connector");
    if (!dragged.length) return null;
    let best: BoardElement | null = null;
    for (const r of this.scene.ordered()) {
      if (!isWireRectangle(r) || moving.has(r.id)) continue;
      if (!dragged.every((e) => rectContainsRect(r, e))) continue;
      if (!best || r.w * r.h < best.w * best.h) best = r;
    }
    return best?.id ?? null;
  }

  /** Sides of `id` that already have a connector attached (no dot is shown there). */
  usedSides(id: ElementId): Set<Side> {
    const el = this.scene.get(id);
    const out = new Set<Side>();
    if (!el) return out;
    for (const cid of this.scene.connectorsOf(id)) {
      const c = this.scene.get(cid) as ConnectorElement;
      const end = c.start.id === id ? c.start : c.end;
      out.add(end.side ?? nearestSide(el, end));
    }
    return out;
  }

  private visibleWorld(): Rect {
    const a = screenToWorld(this.camera, { x: 0, y: 0 });
    const b = screenToWorld(this.camera, { x: this.viewport.w, y: this.viewport.h });
    return rectFromPoints(a, b);
  }

  private updateResize(i: Extract<Interaction, { kind: "resize" }>, world: Point, p: PointerInput) {
    const nb = resizeBounds(i.bounds0, i.handle, world, {
      keepAspect: p.shiftKey,
      fromCenter: p.altKey,
      snap: (v) => this.snapValue(v),
    });
    const b0 = i.bounds0;
    const sx = b0.w > 0 ? nb.w / b0.w : 1;
    const sy = b0.h > 0 ? nb.h / b0.h : 1;
    for (const [id, o] of i.origins) {
      const r = {
        x: nb.x + (o.x - b0.x) * sx,
        y: nb.y + (o.y - b0.y) * sy,
        w: Math.max(MIN_SIZE, o.w * sx),
        h: Math.max(MIN_SIZE, o.h * sy),
      };
      const el = this.scene.get(id);
      if (el?.type === "note") {
        if (r.w < NOTE_MIN_W) {
          if (p.altKey && i.origins.size === 1) r.x = o.x + (o.w - NOTE_MIN_W) / 2;
          else if (i.handle.includes("w")) r.x = r.x + r.w - NOTE_MIN_W;
          r.w = NOTE_MIN_W;
        }
        if (i.origins.size === 1) r.y = o.y;
        r.h = o.h;
      }
      if (el?.type === "stroke") i.tx.update(id, { pts: scaleStroke(el.pts, o, r) });
      if (el?.type === "wire") {
        if (el.kind === "line") {
          const lo = i.lineOrigins.get(id);
          if (lo) {
            const lx = o.w > 0 ? r.w / o.w : 1;
            const ly = o.h > 0 ? r.h / o.h : 1;
            const np1 = { x: r.x + lo.p1.x * lx, y: r.y + lo.p1.y * ly };
            const np2 = { x: r.x + lo.p2.x * lx, y: r.y + lo.p2.y * ly };
            i.tx.update(id, linePatchFromPoints(np1, np2));
            continue;
          }
          // a line only changes length; its thickness stays put
          if (o.w >= o.h) Object.assign(r, { y: r.y + (r.h - o.h) / 2, h: o.h });
          else Object.assign(r, { x: r.x + (r.w - o.w) / 2, w: o.w });
        } else {
          const mode = wireResizeMode(el);
          const min = wireMinSize(el);
          const multi = i.origins.size > 1;
          if (mode === "none") {
            if (!multi) {
              r.x = o.x;
              r.y = o.y;
            }
            r.w = o.w;
            r.h = o.h;
          } else if (mode === "horizontal") {
            if (!multi) r.y = o.y;
            r.h = Math.max(o.h, min.h);
            if (r.w < min.w) {
              if (p.altKey && !multi) r.x = o.x + (o.w - min.w) / 2;
              else if (i.handle.includes("w")) r.x = r.x + r.w - min.w;
              r.w = min.w;
            }
          } else {
            if (r.w < min.w) {
              if (p.altKey && !multi) r.x = o.x + (o.w - min.w) / 2;
              else if (i.handle.includes("w")) r.x = r.x + r.w - min.w;
              r.w = min.w;
            }
            if (r.h < min.h) {
              if (p.altKey && !multi) r.y = o.y + (o.h - min.h) / 2;
              else if (i.handle.includes("n")) r.y = r.y + r.h - min.h;
              r.h = min.h;
            }
          }
        }
      }
      i.tx.update(id, r);
    }
  }

  private updateCreate(
    i: Extract<Interaction, { kind: "create" }>,
    screen: Point,
    world: Point,
    square: boolean,
  ) {
    if (!i.tx) {
      if (Math.hypot(screen.x - i.startScreen.x, screen.y - i.startScreen.y) < DRAG_THRESHOLD) return;
      i.tx = this.scene.begin(labelFor(i.tool));
      const el = this.dress(
        this.withPreviewSeed(makeForTool(i.tool, { x: i.dragStart.x, y: i.dragStart.y, w: 1, h: 1 })),
      );
      if (isContainer(el)) i.tx.add(el, 0);
      else i.tx.add(el);
      i.id = el.id;
    }
    const a =
      i.tool === "wire:line" ? { x: this.snapValue(i.start.x), y: this.snapValue(i.start.y) } : i.dragStart;
    const b = { x: this.snapValue(world.x), y: this.snapValue(world.y) };
    if (i.tool === "wire:line") {
      const snapped = snapLinePoint(a, b, square);
      i.tx.update(i.id!, linePatchFromPoints(a, snapped));
      return;
    }
    if (square) {
      const s = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
      b.x = a.x + Math.sign(b.x - a.x || 1) * s;
      b.y = a.y + Math.sign(b.y - a.y || 1) * s;
    }
    const r = rectFromPoints(a, b);
    const created = this.scene.get(i.id!);
    if (created?.type === "note") {
      const w = Math.max(NOTE_MIN_W, r.w);
      const x = b.x < a.x ? a.x - w : a.x;
      i.tx.update(i.id!, { x, y: a.y, w, h: NOTE_CARD_SIZE.h });
      return;
    }
    if (created?.type === "wire") {
      const mode = wireResizeMode(created);
      const min = wireMinSize(created);
      if (mode === "none") {
        const def = WIRE_SIZES[created.kind];
        i.tx.update(i.id!, { x: a.x, y: a.y, w: def.w, h: def.h });
        return;
      }
      if (mode === "horizontal") {
        const w = Math.max(min.w, r.w);
        const x = b.x < a.x ? a.x - w : a.x;
        i.tx.update(i.id!, { x, y: a.y, w, h: min.h });
        return;
      }
      const w = Math.max(min.w, r.w);
      const h = Math.max(min.h, r.h);
      const x = b.x < a.x ? a.x - w : a.x;
      const y = b.y < a.y ? a.y - h : a.y;
      i.tx.update(i.id!, { x, y, w, h });
      return;
    }
    i.tx.update(i.id!, { x: r.x, y: r.y, w: Math.max(MIN_SIZE, r.w), h: Math.max(MIN_SIZE, r.h) });
  }

  private dropTarget(world: Point, skip: ElementId | null): BoardElement | null {
    const hit = this.hitTest(world, { skip: skip ? new Set([skip]) : undefined });
    return hit && isConnectable(hit) ? hit : null;
  }

  private updateConnect(i: Extract<Interaction, { kind: "connect" }>, screen: Point, world: Point) {
    if (!i.tx) {
      if (Math.hypot(screen.x - i.startScreen.x, screen.y - i.startScreen.y) < DRAG_THRESHOLD) return;
      i.tx = this.scene.begin("Add connector");
      const c = withDefaultStyle(makeConnector({ ...i.from }, freeEnd(world.x, world.y)));
      i.tx.add(c);
      i.id = c.id;
    }
    // skip the connector being drawn: its own end sits under the pointer
    const target = this.dropTarget(world, i.id);
    const valid = target && target.id !== i.from.id ? target : null;
    const src = i.from.id ? this.scene.get(i.from.id) : undefined;
    const suggested = i.suggested ? this.scene.get(i.suggested) : undefined;
    if (src && suggested && i.dot) {
      const p = directionalRect(src, { ...world, w: 0, h: 0 }, i.dot);
      const t = directionalRect(src, suggested, i.dot);
      const span = i.dot === "top" || i.dot === "bottom" ? src.w : src.h;
      const inGap = p.x >= 0 && p.x <= t.x + 1 && p.y >= Math.min(0, t.y) && p.y <= Math.max(span, t.y + t.h);
      // Dragging toward the previewed target keeps that preview until release.
      // Dropping on another element still connects to the element the user chose.
      if (valid?.id === suggested.id || (!valid && (!target || target.id === src.id) && inGap)) {
        this.targetId = suggested.id;
        i.tx.update(i.id!, {
          end: { id: suggested.id, side: OPPOSITE_SIDE[i.dot], x: suggested.x, y: suggested.y },
        });
        return;
      }
    }
    this.targetId = valid?.id ?? null;
    i.tx.update(i.id!, {
      end: valid
        ? { id: valid.id, side: this.edgeSide(valid, world), x: world.x, y: world.y }
        : freeEnd(this.snapValue(world.x), this.snapValue(world.y)),
    });
  }

  /** Side to attach to: the nearest side when the pointer is near an edge, otherwise automatic. */
  private edgeSide(el: Rect, world: Point): Side | null {
    const m = Math.min(16 / this.camera.zoom, el.w / 4, el.h / 4);
    const near =
      world.x - el.x < m || el.x + el.w - world.x < m || world.y - el.y < m || el.y + el.h - world.y < m;
    return near ? nearestSide(el, world) : null;
  }

  private updateEndpoint(i: Extract<Interaction, { kind: "endpoint" }>, world: Point) {
    const c = this.scene.get(i.id) as ConnectorElement | undefined;
    if (!c) return;
    const other = i.which === "start" ? c.end : c.start;
    const target = this.dropTarget(world, i.id);
    const valid = target && target.id !== other.id ? target : null;
    this.targetId = valid?.id ?? null;
    i.tx.update(i.id, {
      [i.which]: valid
        ? { id: valid.id, side: this.edgeSide(valid, world), x: world.x, y: world.y }
        : freeEnd(this.snapValue(world.x), this.snapValue(world.y)),
    });
  }

  // ---------------------------------------------------------------- commands
  private guard(): boolean {
    return !this.scene.inTransaction;
  }

  addRect(r: Rect): RectElement | null {
    if (!this.guard()) return null;
    const el = makeRect(r);
    this.scene.transact("Add rectangle", (tx) => tx.add(el), [el.id]);
    return el;
  }

  /** Wireframe mode: elements fully inside a rectangle are painted above it (Whimsical auto grouping). */
  /** Rectangles carry their contents in wireframe and diagram modes (Whimsical), not while drawing. */
  get containersOn() {
    return this.mode !== "drawing";
  }

  liftWireContentsIn(tx: Transaction) {
    if (this.containersOn) liftWireContents(this.scene, tx);
  }

  deleteSelection() {
    if (!this.guard() || this.scene.selection.size === 0) return;
    const ids = this.expandMindDeletion(new Set(this.scene.selection));
    for (const id of [...ids]) for (const c of this.scene.connectorsOf(id)) ids.add(c);
    const roots = new Set<ElementId>();
    for (const id of ids) {
      const el = this.scene.get(id);
      if (isMind(el) && !ids.has(el.rootId)) roots.add(el.rootId);
    }
    const parentAfter = (() => {
      const only = this.selectedMind();
      return only?.parentId && !ids.has(only.parentId) ? only.parentId : null;
    })();
    this.scene.transact(
      "Delete",
      (tx) => {
        ids.forEach((id) => tx.remove(id));
        roots.forEach((r) => this.relayoutMind(tx, r));
      },
      parentAfter ? [parentAfter] : [],
    );
  }

  /** Selection bar ▸ Add icon: the next icon picked in the Icons panel goes inside the shape. */
  requestShapeIcon() {
    const el = this.scene.selected()[0];
    if (!el || el.type !== "shape") return;
    this.setTool("icons");
    this.iconTarget = el.id;
    this.notify();
  }

  /** Selection bar ▸ Rotate: turns the selected shapes 90° clockwise. */
  rotateSelection() {
    const shapes = this.scene.selected().filter((e) => e.type === "shape" && !e.locked);
    if (!shapes.length) return;
    this.scene.transact(
      "Rotate",
      (tx) => {
        for (const e of shapes) {
          const cx = e.x + e.w / 2;
          const cy = e.y + e.h / 2;
          tx.update(e.id, {
            x: cx - e.h / 2,
            y: cy - e.w / 2,
            w: e.h,
            h: e.w,
            rotation: (((e.rotation ?? 0) + 90) % 360) as BoardElement["rotation"],
          });
        }
      },
      shapes.map((e) => e.id),
    );
  }

  /** Selection bar ▸ switch shape. */
  setShapeKind(shape: ShapeKind) {
    const shapes = this.scene.selected().filter((e) => e.type === "shape" && !e.locked);
    if (!shapes.length) return;
    this.scene.transact(
      "Switch shape",
      (tx) => shapes.forEach((e) => tx.update(e.id, { shape })),
      shapes.map((e) => e.id),
    );
  }

  duplicate() {
    if (!this.guard() || this.scene.selection.size === 0) return;
    // SPEC §39: Ctrl+D on a mind map branch duplicates it (with subtree) directly below as a sibling
    if (this.scene.selection.size === 1) {
      const only = this.scene.selected()[0];
      if (isMind(only) && only.parentId && !only.locked) {
        const d = this.scene.data;
        const subIds = subtree(d.elements, d.order, only.id);
        const origs = subIds.map((id) => d.elements[id] as MindNodeElement);
        const clones = cloneElements(origs, 0, 0) as MindNodeElement[];
        const idMap = new Map<ElementId, ElementId>();
        origs.forEach((o, idx) => idMap.set(o.id, clones[idx]!.id));
        const newIdx = this.siblingIndex(only, false);
        const newTop = clones[0]!;
        newTop.parentId = only.parentId;
        newTop.rootId = only.rootId;
        newTop.index = newIdx;
        for (let k = 1; k < clones.length; k++) {
          const c = clones[k]!;
          c.rootId = only.rootId;
          if (c.parentId && idMap.has(c.parentId)) c.parentId = idMap.get(c.parentId)!;
        }
        this.scene.transact(
          "Duplicate",
          (tx) => {
            clones.forEach((c) => tx.add(c));
            this.relayoutMind(tx, only.rootId);
          },
          [newTop.id],
        );
        return;
      }
    }
    const clones = cloneElements(this.scene.selected(), DUPLICATE_OFFSET, DUPLICATE_OFFSET);
    this.scene.transact(
      "Duplicate",
      (tx) => {
        clones.forEach((c) => tx.add(c));
        this.liftWireContentsIn(tx);
      },
      clones.map((c) => c.id),
    );
  }

  /**
   * Quick add (⌥ + arrow, or a click on a connection dot): a copy of the element on that side,
   * joined by a connector. Sticky notes are added without a connector.
   */
  quickAdd(id: ElementId, side: Side): BoardElement | null {
    if (!this.guard()) return null;
    const src = this.scene.get(id);
    if (!src || !isConnectable(src)) return null;
    const sticky = src.type === "sticky";
    const target = findQuickAddTarget(src, side, this.scene.ordered());
    if (target) {
      const connector = withDefaultStyle(quickAddConnector(src, target, side));
      // Keep the source selected and leave the existing target's text untouched.
      this.scene.transact("Add connector", (tx) => tx.add(connector), [src.id]);
      this.dismissedQuickPreview = { id: src.id, side, revision: this.scene.revision };
      return target;
    }
    const plan = this.quickAddPlan(src, side);
    const x = plan.x;
    const y = plan.y;
    const copy = cloneElements([src], 0, 0)[0]!;
    const el = { ...copy, x, y, groupIds: [], ...(hasText(copy) ? { text: "" } : {}) } as BoardElement;
    const opposite = plan.enter;
    this.scene.transact(
      "Quick add",
      (tx) => {
        tx.add(el);
        if (!sticky)
          tx.add(
            withDefaultStyle(
              makeConnector(
                { id: src.id, side, x: src.x, y: src.y },
                { id: el.id, side: opposite, x: el.x, y: el.y },
              ),
            ),
          );
      },
      [el.id],
    );
    return el;
  }

  // ---------------------------------------------------------------- mind maps
  /** Re-runs the automatic layout of the map rooted at `rootId` inside `tx`. */
  relayoutMind(tx: Transaction, rootId: ElementId) {
    const d = this.scene.data;
    for (const [id, p] of changedOnly(d.elements, layoutMindMap(d.elements, d.order, rootId)))
      tx.update(id, p);
  }

  /**
   * Mind map node whose fold circle is under `world`: the count circle of a collapsed node, or the
   * ring an open node with children shows while hovered or selected (Whimsical, 06b reference).
   * `reveal` also finds an open ring when the pointer moves straight to where it appears.
   */
  mindToggleAt(world: Point, reveal = false): ElementId | null {
    const d = this.scene.data;
    const matches = (el: BoardElement | undefined): el is MindNodeElement => {
      if (!isMind(el) || el.hidden) return false;
      const layout = mindLayoutOf(d.elements, el);
      if (!inMindToggle(el, world, this.camera.zoom, layout)) return false;
      // The extra margin around a circle must not take clicks meant for a neighbouring label.
      const t = mindToggle(el, layout);
      if (Math.hypot(world.x - t.x, world.y - t.y) > t.r) {
        const label = this.mindLabelAt(world);
        if (label && label !== el.id) return false;
      }
      if (el.collapsed) return true;
      const active = reveal || this.hoverId === el.id || this.scene.selection.has(el.id);
      return active && childrenOf(d.elements, d.order, el.id).length > 0;
    };
    // When zoomed out, neighbouring targets can touch: keep the one the user is already on.
    const current = this.hoverId ? d.elements[this.hoverId] : undefined;
    if (matches(current)) return current.id;
    for (let i = d.order.length - 1; i >= 0; i--) {
      const el = d.elements[d.order[i]!];
      if (matches(el)) return el.id;
    }
    return null;
  }

  /** Mind map label whose actual bounds contain the pointer, ignoring the surrounding hit margin. */
  private mindLabelAt(world: Point): ElementId | null {
    const d = this.scene.data;
    for (let i = d.order.length - 1; i >= 0; i--) {
      const el = d.elements[d.order[i]!];
      if (isMind(el) && !el.hidden && rectContainsPoint(el, world)) return el.id;
    }
    return null;
  }

  /** Hover follows a mind map node across the gap to its fold circle. */
  private hoverAt(world: Point): ElementId | null {
    let hit = this.hitTest(world);
    // At low zoom, neighbouring labels' hit margins overlap; the label actually under the pointer wins.
    if (isMind(hit) && !rectContainsPoint(hit, world)) {
      const label = this.mindLabelAt(world);
      if (label) hit = this.scene.get(label) ?? hit;
    }
    // a section is a backdrop: its body never blocks the path to a mind map fold circle
    const under = hit?.type === "section" ? null : hit;
    const blocked = (id: ElementId): boolean =>
      !!under && under.id !== id && (!isMind(under) || rectContainsPoint(under, world));
    const activeToggle = this.mindToggleAt(world);
    if (activeToggle && !blocked(activeToggle)) return activeToggle;

    const previous = this.hoverId ? this.scene.get(this.hoverId) : undefined;
    if (
      isMind(previous) &&
      !previous.hidden &&
      !blocked(previous.id) &&
      !rectContainsPoint(previous, world) &&
      inMindTogglePath(previous, world, this.camera.zoom, mindLayoutOf(this.scene.data.elements, previous)) &&
      (previous.collapsed ||
        childrenOf(this.scene.data.elements, this.scene.data.order, previous.id).length > 0)
    ) {
      return previous.id;
    }

    const direct = this.mindToggleAt(world, true);
    if (direct && !blocked(direct)) return direct;
    return hit?.id ?? activeToggle ?? null;
  }

  /** Selected mind map node quick-add indicator (right child / bottom sibling) under screen point. */
  mindAddAt(screen: Point): { id: ElementId; kind: MindAddKind } | null {
    if (
      this.tool !== "select" ||
      this.mode === "drawing" ||
      this.interaction.kind !== "idle" ||
      this.scene.selection.size !== 1
    )
      return null;
    const el = this.scene.get([...this.scene.selection][0]!);
    if (!isMind(el) || el.hidden || el.locked) return null;
    const world = this.toWorld(screen);
    if (this.mindToggleAt(world)) return null;
    const hasKids = childrenOf(this.scene.data.elements, this.scene.data.order, el.id).length > 0;
    const layout = mindLayoutOf(this.scene.data.elements, el);
    for (const kind of ["child", "child-left", "sibling"] as const) {
      const pt = mindAddDotScreen(this.camera, el, kind, hasKids, layout);
      if (pt && Math.hypot(screen.x - pt.x, screen.y - pt.y) <= MIND_ADD_HIT_R) {
        // At low zoom the hit radius can cover a neighbouring label: the label wins.
        const label = this.mindLabelAt(world);
        if (label && label !== el.id) return null;
        return { id: el.id, kind };
      }
    }
    return null;
  }

  private selectedMind(): MindNodeElement | null {
    if (this.scene.selection.size !== 1) return null;
    const el = this.scene.get([...this.scene.selection][0]!);
    return isMind(el) ? el : null;
  }

  /** Adds a node under `parent` (after `after`, or last) and starts editing it. */
  private insertMind(
    parent: MindNodeElement,
    index: number,
    label: string,
    side?: MindSide,
  ): MindNodeElement | null {
    if (!this.guard()) return null;
    const resolvedSide: MindSide = side ?? (parent.parentId ? mindSideOf(parent) : "right");
    // Top-level branches each get the next colour in BRANCH_COLOURS; deeper nodes inherit parent colour
    const colour = !parent.parentId
      ? BRANCH_COLOURS[
          childrenOf(this.scene.data.elements, this.scene.data.order, parent.id).length %
            BRANCH_COLOURS.length
        ]!
      : parent.colour;
    const node = makeMindNode(
      { x: resolvedSide === "left" ? parent.x - 120 : parent.x + parent.w + 40, y: parent.y },
      { rootId: parent.rootId, parentId: parent.id, index, colour, side: resolvedSide },
    );
    this.scene.transact(
      label,
      (tx) => {
        if (parent.collapsed) tx.update(parent.id, { collapsed: false });
        tx.add(node);
        this.relayoutMind(tx, parent.rootId);
      },
      [node.id],
    );
    this.startEditing(node.id);
    return node;
  }

  private siblingIndex(node: MindNodeElement, above: boolean): number {
    const parentId = node.parentId!;
    const parent = this.scene.get(parentId);
    const side = isMind(parent) && !parent.parentId ? mindSideOf(node) : undefined;
    const sibs = childrenOf(this.scene.data.elements, this.scene.data.order, parentId, side);
    const i = sibs.findIndex((s) => s.id === node.id);
    const other = sibs[above ? i - 1 : i + 1];
    if (!other) return node.index + (above ? -1 : 1);
    return (node.index + other.index) / 2;
  }

  /** Tab: child of `id` (last). */
  mindAddChild(id: ElementId, side?: MindSide) {
    const node = this.scene.get(id);
    if (!isMind(node)) return;
    const resolvedSide: MindSide = side ?? (node.parentId ? mindSideOf(node) : "right");
    const kids = childrenOf(
      this.scene.data.elements,
      this.scene.data.order,
      id,
      !node.parentId ? resolvedSide : undefined,
    );
    this.insertMind(node, (kids[kids.length - 1]?.index ?? 0) + 1, "Add child", resolvedSide);
  }

  /** ↩ / ⌘↩: sibling below / above (on the root: a child). */
  mindAddSibling(id: ElementId, above = false) {
    const node = this.scene.get(id);
    if (!isMind(node)) return;
    if (!node.parentId) return this.mindAddChild(id);
    const parent = this.scene.get(node.parentId);
    if (!isMind(parent)) return;
    this.insertMind(parent, this.siblingIndex(node, above), "Add sibling", mindSideOf(node));
  }

  /** ⌥↩: a new node between `id` and its parent. */
  mindAddParent(id: ElementId) {
    const node = this.scene.get(id);
    if (!isMind(node) || !node.parentId || !this.guard()) return;
    const parent = this.scene.get(node.parentId) as MindNodeElement;
    const mid = makeMindNode(
      { x: node.x, y: node.y },
      {
        rootId: node.rootId,
        parentId: parent.id,
        index: node.index,
        colour: node.colour,
        side: mindSideOf(node),
      },
    );
    this.scene.transact(
      "Add parent",
      (tx) => {
        tx.add(mid);
        tx.update(node.id, { parentId: mid.id, index: 1 });
        this.relayoutMind(tx, node.rootId);
      },
      [mid.id],
    );
    this.startEditing(mid.id);
  }

  /** SPEC §35: set solid or dashed connector line style on selected mind branch(es) and their subtrees. */
  setMindLineStyle(lineStyle: "solid" | "dashed") {
    if (!this.guard()) return;
    const d = this.scene.data;
    const sel = this.scene.selected().filter((e): e is MindNodeElement => isMind(e) && !e.locked);
    if (!sel.length) return;
    const ids = new Set<ElementId>();
    for (const n of sel) for (const subId of subtree(d.elements, d.order, n.id)) ids.add(subId);
    this.scene.transact(lineStyle === "dashed" ? "Dashed branch" : "Solid branch", (tx) => {
      for (const id of ids) tx.update(id, { lineStyle });
    });
  }

  /** SPEC §36: set branch colour on selected mind node(s) and their entire subtrees. */
  setMindColour(colour: string) {
    if (!this.guard()) return;
    const d = this.scene.data;
    const sel = this.scene.selected().filter((e): e is MindNodeElement => isMind(e) && !e.locked);
    if (!sel.length) return;
    const ids = new Set<ElementId>();
    for (const n of sel) for (const subId of subtree(d.elements, d.order, n.id)) ids.add(subId);
    this.scene.transact("Branch colour", (tx) => {
      for (const id of ids) tx.update(id, { colour });
    });
  }

  /** SPEC §37: switch mind map layout between horizontal and vertical on the root node. */
  setMindLayout(layout: MindLayout) {
    if (!this.guard()) return;
    const sel = this.scene.selected().filter((e): e is MindNodeElement => isMind(e) && !e.locked);
    if (!sel.length) return;
    const roots = new Set(sel.map((n) => n.rootId));
    this.scene.transact(layout === "vertical" ? "Vertical layout" : "Horizontal layout", (tx) => {
      for (const rootId of roots) {
        tx.update(rootId, { layout });
        this.relayoutMind(tx, rootId);
      }
    });
  }

  /** SPEC §37: switch mind map connectors between curvy and angular on the root node. */
  setMindConnectorShape(connectorShape: MindConnectorShape) {
    if (!this.guard()) return;
    const sel = this.scene.selected().filter((e): e is MindNodeElement => isMind(e) && !e.locked);
    if (!sel.length) return;
    const roots = new Set(sel.map((n) => n.rootId));
    this.scene.transact(connectorShape === "angular" ? "Angular connectors" : "Curvy connectors", (tx) => {
      for (const rootId of roots) tx.update(rootId, { connectorShape });
    });
  }

  /** Preview stripe uses the colour the branch will actually have after the drop. */
  private previewMindDrop(drop: MindDropTarget | null, dragged: MindNodeElement): MindDropTarget | null {
    if (!drop) return null;
    const keepsOwnColour = drop.fromRoot || drop.parentId === dragged.parentId;
    return keepsOwnColour ? { ...drop, colour: dragged.colour } : drop;
  }

  /** Selects the parent of a mind map node (Shift+Tab), independent of arrow direction. */
  mindSelectParent(id: ElementId) {
    const node = this.scene.get(id);
    if (!isMind(node) || !node.parentId) return;
    this.scene.setSelection([node.parentId]);
    this.notify();
  }

  /** ⌘/: collapse or expand a node's children. */
  mindToggleCollapse(id: ElementId) {
    const node = this.scene.get(id);
    if (!isMind(node) || !this.guard()) return;
    if (childrenOf(this.scene.data.elements, this.scene.data.order, id).length === 0) return;
    this.scene.transact(node.collapsed ? "Expand" : "Collapse", (tx) => {
      tx.update(id, { collapsed: !node.collapsed });
      this.relayoutMind(tx, node.rootId);
    });
  }

  /** ⌃⌘]: becomes the last child of the sibling above. ⌃⌘[: becomes the sibling after its parent. */
  mindIndent(id: ElementId, dir: 1 | -1) {
    const node = this.scene.get(id);
    if (!isMind(node) || !node.parentId || !this.guard()) return;
    const els = this.scene.data.elements;
    const order = this.scene.data.order;
    if (dir === 1) {
      const parent = els[node.parentId];
      const side = isMind(parent) && !parent.parentId ? mindSideOf(node) : undefined;
      const sibs = childrenOf(els, order, node.parentId, side);
      const prev = sibs[sibs.findIndex((x) => x.id === id) - 1];
      if (!prev) return;
      const last = childrenOf(els, order, prev.id).pop();
      const inherit = !!prev.parentId;
      this.scene.transact("Indent", (tx) => {
        tx.update(id, {
          parentId: prev.id,
          index: (last?.index ?? 0) + 1,
          side: mindSideOf(prev),
          ...(inherit ? { colour: prev.colour } : {}),
        });
        for (const subId of subtree(els, order, id)) {
          if (subId === id) continue;
          tx.update(subId, { side: mindSideOf(prev), ...(inherit ? { colour: prev.colour } : {}) });
        }
        if (prev.collapsed) tx.update(prev.id, { collapsed: false });
        this.relayoutMind(tx, node.rootId);
      });
    } else {
      const parent = els[node.parentId] as MindNodeElement;
      if (!parent.parentId) return;
      this.scene.transact("Outdent", (tx) => {
        tx.update(id, { parentId: parent.parentId, index: this.siblingIndex(parent, false) });
        this.relayoutMind(tx, node.rootId);
      });
    }
  }

  /** Arrow keys on a selected node: ← parent, → first child, ↑/↓ siblings (or nearest node). */
  mindNavigate(id: ElementId, key: "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown") {
    const node = this.scene.get(id);
    if (!isMind(node)) return;
    const els = this.scene.data.elements;
    const order = this.scene.data.order;
    let next: ElementId | null;
    const isLeftNode = !!node.parentId && mindSideOf(node) === "left";
    if (key === "ArrowLeft") {
      if (!node.parentId) {
        if (node.collapsed) return this.mindToggleCollapse(id);
        next = childrenOf(els, order, id, "left")[0]?.id ?? null;
      } else if (isLeftNode) {
        if (node.collapsed) return this.mindToggleCollapse(id);
        next = childrenOf(els, order, id)[0]?.id ?? null;
      } else {
        next = node.parentId;
      }
    } else if (key === "ArrowRight") {
      if (isLeftNode) {
        next = node.parentId;
      } else {
        if (node.collapsed) return this.mindToggleCollapse(id);
        next = childrenOf(els, order, id, !node.parentId ? "right" : undefined)[0]?.id ?? null;
      }
    } else {
      // nearest visible node of the same map above / below, preferring the same column
      const dirY = key === "ArrowUp" ? -1 : 1;
      const cy = node.y + node.h / 2;
      let best: { id: ElementId; score: number } | null = null;
      for (const oid of order) {
        const o = els[oid];
        if (!isMind(o) || o.rootId !== node.rootId || o.hidden || o.id === id) continue;
        const dy = (o.y + o.h / 2 - cy) * dirY;
        if (dy <= 1) continue;
        const score = dy + Math.abs(o.x - node.x) * 3;
        if (!best || score < best.score) best = { id: oid, score };
      }
      next = best?.id ?? null;
    }
    if (next) this.scene.setSelection([next]);
  }

  /** Deleting nodes deletes their branches; the rest of the map re-lays out. */
  private expandMindDeletion(ids: Set<ElementId>): Set<ElementId> {
    const d = this.scene.data;
    for (const id of [...ids]) {
      const el = d.elements[id];
      if (isMind(el)) for (const sub of subtree(d.elements, d.order, id)) ids.add(sub);
    }
    return ids;
  }

  /** Regenerates placeholder content for selected Text, lorem or Text, block element. */
  regenerateLorem(id?: ElementId) {
    const targetId = id ?? (this.scene.selection.size === 1 ? [...this.scene.selection][0] : undefined);
    if (!targetId) return;
    const el = this.scene.get(targetId);
    if (!el || el.type !== "wire" || (el.kind !== "lorem" && el.kind !== "block") || el.locked) return;
    if (this.scene.inTransaction) return;
    this.scene.transact(
      "Regenerate placeholder",
      (tx) => tx.update(el.id, { seed: nextLoremSeed(el.seed) }),
      [el.id],
    );
    this.notify();
  }

  /** Converts a Text, lorem or Text, block component into a normal editable TextElement. */
  convertLoremToText(id?: ElementId) {
    const targetId = id ?? (this.scene.selection.size === 1 ? [...this.scene.selection][0] : undefined);
    if (!targetId) return;
    const el = this.scene.get(targetId);
    if (!el || el.type !== "wire" || (el.kind !== "lorem" && el.kind !== "block") || el.locked) return;
    const text = visibleLoremText(el);
    const font: TextStyle = { ...el.font };
    const col =
      el.style.stroke && el.style.stroke.toLowerCase() !== WF.line.toLowerCase()
        ? el.style.stroke
        : "#4d5d6c";
    const h = Math.max(el.h, textHeight(text, el.w, font));
    const textEl = makeText({ x: el.x, y: el.y, w: el.w, h }, { text });
    textEl.font = font;
    textEl.style = { ...textEl.style, stroke: col };
    // Keep the component's identity so groups, links, connectors and thumbnails stay attached.
    textEl.id = el.id;
    textEl.rotation = el.rotation;
    textEl.groupIds = [...el.groupIds];
    if (el.link !== undefined) textEl.link = el.link;
    if (el.thumb !== undefined) textEl.thumb = el.thumb;
    // The attached Markdown note belongs to the component's identity too.
    if (el.note !== undefined) textEl.note = { ...el.note };
    const idx = this.scene.data.order.indexOf(el.id);
    this.scene.transact(
      "Convert to text",
      (tx) => {
        tx.remove(el.id);
        tx.add(textEl, idx >= 0 ? idx : undefined);
      },
      [textEl.id],
    );
    this.notify();
  }

  // ---------------------------------------------------------------- text editing
  /** Starts editing the text of `id` in the HTML overlay (one undo step for the whole edit). */
  startEditing(id: ElementId, part?: WireEditPart) {
    this.flushNote?.();
    const el = this.scene.get(id);
    if (!el || !hasText(el) || el.locked || this.scene.inTransaction) return;
    if (el.type === "wire") {
      if (!wireCanEditText(el)) return;
      if (!part) {
        if (el.kind === "dropdown") part = { dropdown: true };
        else if (el.kind === "tabs" || el.kind === "tabs-mobile" || el.kind === "tabs-vertical") {
          part = { tab: activeTabOf(el) };
        } else if (el.kind === "table") {
          const t =
            this.tableTarget?.id === el.id && this.tableTarget.kind === "cell"
              ? this.tableTarget
              : { row: 0, col: 0 };
          this.tableTarget = { id: el.id, kind: "cell", row: t.row, col: t.col };
          part = { cell: { row: t.row, col: t.col } };
        } else if ((el.kind === "slider" || el.kind === "progress" || el.kind === "stars") && el.showLabel) {
          part = "label";
        } else {
          part = "text";
        }
      }
    }
    this.scene.setSelection([id]);
    this.editTx = this.scene.begin("Edit text");
    this.editingId = id;
    this.editPart = part ?? null;
    this.dotsFor = null;
    this.notify();
  }

  /** Live text update while typing; text blocks and shapes grow to fit. */
  setEditText(text: string) {
    const el = this.editingId ? this.scene.get(this.editingId) : undefined;
    if (!el || !this.editTx || !hasText(el)) return;
    if (el.type === "wire" && this.editPart === "label") {
      this.editTx.update(el.id, { label: text });
      return;
    }
    if (el.type === "wire" && this.editPart && typeof this.editPart === "object" && "tab" in this.editPart) {
      const idx = this.editPart.tab;
      const items = tabItemsOf(el).map((t) => ({ ...t }));
      if (idx >= 0 && idx < items.length) {
        items[idx] = { ...items[idx]!, label: text };
        this.editTx.update(el.id, { tabItems: items, text: items.map((t) => t.label).join(", ") });
      }
      return;
    }
    if (el.type === "wire" && this.editPart && typeof this.editPart === "object" && "cell" in this.editPart) {
      const { row, col } = this.editPart.cell;
      const rows = tableRowsOf(el).map((r) => r.map((c) => ({ ...c })));
      if (rows[row]?.[col]) {
        rows[row]![col] = { ...rows[row]![col]!, text };
        const patch: Record<string, unknown> = { tableRows: rows };
        const linesCount = Math.max(1, text.split("\n").length);
        const minRowH = linesCount * Math.ceil(el.font.size * LINE_HEIGHT) + 14;
        const curRowH = el.h / rows.length;
        if (minRowH > curRowH) patch.h = Math.ceil(minRowH * rows.length);
        this.editTx.update(el.id, patch);
      }
      return;
    }
    const patch: Record<string, unknown> = { text };
    if (el.type === "mindnode") {
      this.editTx.update(el.id, patch);
      this.relayoutMind(this.editTx, el.rootId);
      return;
    }
    if (el.type === "text") patch.h = Math.max(24, textHeight(text, el.w, el.font));
    if (el.type === "wire") {
      if (el.kind === "tooltip") {
        const b = tooltipBoundsForText(el, text);
        patch.w = b.w;
        patch.h = b.h;
      } else {
        const w = fitWidth(el, text);
        if (w !== null) patch.w = w;
      }
    }
    if (el.type === "shape") {
      const box = textBox(el.shape, el);
      const need = textHeight(text, box.w, el.font);
      if (need > box.h)
        patch.h = Math.ceil((el.h + (need - box.h) * (el.h / Math.max(1, box.h))) / GRID) * GRID;
    }
    this.editTx.update(el.id, patch);
  }

  /** Updates dropdown option rows during inline dropdown editing. */
  setDropdownOptions(options: string[]) {
    const el = this.editingId ? this.scene.get(this.editingId) : undefined;
    if (!el || el.type !== "wire" || el.kind !== "dropdown") return;
    const clean = options.length > 0 ? options : [""];
    const patch = { dropdownOptions: clean, text: clean[0] ?? "" };
    if (this.editTx) {
      this.editTx.update(el.id, patch);
    } else {
      this.scene.transact("Edit dropdown options", (tx) => tx.update(el.id, patch), [el.id]);
    }
    this.notify();
  }

  /**
   * Keys pressed in the text overlay. Mind map nodes: ↩ ends editing and adds a sibling,
   * Tab adds a child (⇧↩ is a line break). Tabs: ↩ adds a new tab and edits it.
   */
  private textFormatShortcut(e: KeyInput): boolean {
    const mod = this.mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
    if (!mod || e.shiftKey) return false;
    const selected = this.scene.selected();
    const el = this.editingId
      ? this.scene.get(this.editingId)
      : selected.length === 1
        ? selected[0]
        : undefined;
    if (!el || (el.type !== "shape" && el.type !== "connector" && el.type !== "mindnode") || el.locked)
      return false;
    const font = el.font ?? { size: 15, bold: false, align: "center" as const };
    if (!e.altKey && e.key.toLowerCase() === "b") {
      this.setFont({ bold: !font.bold });
      return true;
    }
    if (!e.altKey && e.key.toLowerCase() === "i" && el.type === "mindnode") {
      this.setFont({ italic: !font.italic });
      return true;
    }
    if (!e.altKey) return false;
    // Mind map text size follows the node level; layout would discard a manual size.
    if (el.type === "mindnode") return false;
    const down = e.key === "-" || e.code === "Minus";
    const up = e.key === "=" || e.key === "+" || e.code === "Equal";
    if (!down && !up) return false;
    const idx = TEXT_SIZES_ALL.reduce(
      (best, t, i) =>
        Math.abs(t.size - font.size) < Math.abs(TEXT_SIZES_ALL[best]!.size - font.size) ? i : best,
      0,
    );
    const next = Math.max(0, Math.min(TEXT_SIZES_ALL.length - 1, idx + (up ? 1 : -1)));
    this.setFont({ size: TEXT_SIZES_ALL[next]!.size });
    return true;
  }

  editKey(e: {
    key: string;
    code?: string;
    shiftKey: boolean;
    metaKey: boolean;
    ctrlKey: boolean;
    altKey: boolean;
  }): boolean {
    const el = this.editingId ? this.scene.get(this.editingId) : undefined;
    if (el && this.textFormatShortcut(e)) return true;
    if (
      el?.type === "wire" &&
      this.editPart &&
      typeof this.editPart === "object" &&
      "tab" in this.editPart &&
      e.key === "Enter" &&
      !e.shiftKey
    ) {
      const id = el.id;
      const curIdx = this.editPart.tab;
      this.addTabAndEdit(id, curIdx);
      return true;
    }
    if (!isMind(el)) return false;
    const mod = this.mac ? e.metaKey : e.ctrlKey;
    if (e.key === "Enter" && !e.shiftKey) {
      const id = el.id;
      this.stopEditing();
      if (!this.scene.get(id)) return true;
      if (e.altKey) this.mindAddParent(id);
      else this.mindAddSibling(id, mod);
      return true;
    }
    if (e.key === "Tab") {
      const id = el.id;
      this.stopEditing();
      if (this.scene.get(id)) {
        if (e.shiftKey) this.mindSelectParent(id);
        else this.mindAddChild(id);
      }
      return true;
    }
    return false;
  }

  /** Set by the UI: ⇧X on a mind map node (defaults to opening the Icons panel for it). */
  onIconRequest: (() => void) | null = null;

  /** Style new icons get; the Icons panel's colour / filled / outline toggles change it. */
  icon: { variant: IconVariant; colour: string } = {
    variant: ICON_DEFAULT.variant,
    colour: ICON_DEFAULT.colour,
  };
  /** Mind map node that receives the next icon picked in the Icons panel (⇧X). */
  iconTarget: ElementId | null = null;

  setIconVariant(variant: IconVariant) {
    this.icon = { ...this.icon, variant };
    this.notify();
  }
  /** X: open the Icons panel (or close it when it is open). */
  toggleIcons() {
    this.setTool(this.tool === "icons" ? "select" : "icons");
  }
  /** ⇧X on a selected mind map node: pick an icon for it. */
  requestMindIcon() {
    const n = this.scene.selected()[0];
    if (!n || n.type !== "mindnode") return;
    if (this.onIconRequest) return this.onIconRequest();
    this.setTool("icons");
    this.iconTarget = n.id;
    this.notify();
  }
  /** An icon chosen in the panel: attach it to the ⇧X node, or arm it to follow the cursor. */
  pickIcon(name: string) {
    const target = this.iconTarget ? this.scene.get(this.iconTarget) : undefined;
    if (target && target.type === "shape") {
      this.iconTarget = null;
      this.tool = "select";
      this.panel = null;
      this.scene.transact("Add icon", (tx) => tx.update(target.id, { icon: name }), [target.id]);
      this.scene.setSelection([target.id]);
      return this.notify();
    }
    if (target && target.type === "mindnode") {
      this.iconTarget = null;
      this.tool = "select";
      this.panel = null;
      this.scene.transact(
        "Add icon",
        (tx) => {
          tx.update(target.id, { icon: name });
          this.relayoutMind(tx, target.rootId);
        },
        [target.id],
      );
      return this.notify();
    }
    this.setTool("icon:" + name);
  }
  /** Sets or clears the icon on selected mind map nodes and re-lays out their maps. */
  setMindIcon(icon: string | null) {
    const nodes = this.scene
      .selected()
      .filter((e): e is MindNodeElement => e.type === "mindnode" && !e.locked);
    if (nodes.length === 0 || !this.guard()) return;
    const roots = new Set(nodes.map((n) => n.rootId));
    this.scene.transact(icon ? "Mind map icon" : "Remove icon", (tx) => {
      for (const n of nodes) tx.update(n.id, { icon: icon ?? undefined });
      for (const r of roots) this.relayoutMind(tx, r);
    });
  }
  /** Sets or clears the external link URL on selected elements. */
  setLink(url: string | null) {
    const els = this.scene.selected().filter((e) => !e.locked);
    if (els.length === 0 || !this.guard()) return;
    const trimmed = url?.trim();
    const clean = trimmed ? normaliseUrl(trimmed) : undefined;
    this.scene.transact(clean ? "Set link" : "Remove link", (tx) => {
      for (const e of els) tx.update(e.id, { link: clean });
    });
  }
  /** Deletes selected mind map branch(es) while reparenting their children to the branch's parent. */
  mindDeleteKeepChildren() {
    const nodes = this.scene
      .selected()
      .filter((e): e is MindNodeElement => e.type === "mindnode" && !e.locked && !!e.parentId);
    if (nodes.length === 0 || !this.guard()) return;
    const deleteIds = new Set(nodes.map((n) => n.id));
    const roots = new Set<ElementId>();
    this.scene.transact("Delete keeping connections", (tx) => {
      for (const n of nodes) {
        let newParent: ElementId | null = n.parentId;
        while (newParent && deleteIds.has(newParent)) {
          const p = this.scene.get(newParent);
          newParent = p?.type === "mindnode" ? p.parentId : null;
        }
        const kids = childrenOf(this.scene.data.elements, this.scene.data.order, n.id);
        const promoted = kids.filter((k) => !deleteIds.has(k.id));
        if (newParent && promoted.length) {
          const parentEl = this.scene.get(newParent);
          const side = isMind(parentEl) && !parentEl.parentId ? mindSideOf(n) : undefined;
          const sibs = childrenOf(this.scene.data.elements, this.scene.data.order, newParent, side).filter(
            (x) => !deleteIds.has(x.id),
          );
          const at = sibs.findIndex((x) => x.index > n.index);
          const prev = at === -1 ? sibs[sibs.length - 1] : at > 0 ? sibs[at - 1] : undefined;
          const next = at === -1 ? undefined : sibs[at];
          const indices = indicesInGap(prev?.index, next?.index, promoted.length);
          promoted.forEach((k, idx) => {
            tx.update(k.id, { parentId: newParent!, side: n.side, index: indices[idx]! });
          });
        }
        roots.add(n.rootId);
      }
      for (const id of deleteIds) for (const c of this.scene.connectorsOf(id)) tx.remove(c);
      for (const id of deleteIds) tx.remove(id);
      for (const r of roots) if (this.scene.get(r)) this.relayoutMind(tx, r);
    });
    this.scene.setSelection([]);
    this.notify();
  }
  /** Removes the icon from the selected mind map nodes. */
  clearMindIcon() {
    const nodes = this.scene.selected().filter((e) => e.type === "mindnode" && e.icon);
    if (!nodes.length) return;
    this.scene.transact("Remove icon", (tx) => {
      const roots = new Set<ElementId>();
      for (const n of nodes) {
        tx.update(n.id, { icon: null });
        if (n.type === "mindnode") roots.add(n.rootId);
      }
      for (const r of roots) this.relayoutMind(tx, r);
    });
    this.notify();
  }

  /** Text the overlay should start with instead of the element's text (typing on a selected node). */
  editSeed: string | null = null;

  /** Ends editing; empty text blocks are removed. */
  stopEditing() {
    if (!this.editTx || !this.editingId) return;
    const id = this.editingId;
    const el = this.scene.get(id);
    if (el?.type === "text" && !el.text.trim()) this.editTx.remove(id);
    let selectAfter: ElementId[] = [id];
    if (isMind(el) && !el.text.trim()) {
      const d = this.scene.data;
      const hasKids = childrenOf(d.elements, d.order, id).length > 0;
      if (!hasKids) {
        this.editTx.remove(id);
        if (el.parentId) {
          this.relayoutMind(this.editTx, el.rootId);
          selectAfter = [el.parentId];
        } else selectAfter = [];
      }
    }
    this.editTx.commit(this.scene.get(id) ? [id] : selectAfter);
    this.editTx = null;
    this.editingId = null;
    this.editPart = null;
    this.notify();
  }

  /** Where the overlay text field goes (screen px) and how it is styled. */
  editingLayout(): {
    box: Rect;
    font: TextStyle;
    valign: "top" | "middle" | "bottom";
    text: string;
    multiline: boolean;
    /** Text colour, so light text on a dark fill stays readable while editing. */
    colour: string;
    /** Faint hint shown while the text is empty ("Add text" in shapes and connector labels). */
    placeholder?: string;
    /** When editing a dropdown, holds its option rows for the multi-row editor. */
    dropdownOptions?: string[];
  } | null {
    const el = this.editingId ? this.scene.get(this.editingId) : undefined;
    if (!el || !hasText(el)) return null;
    const z = this.camera.zoom;
    let box: Rect;
    let font: TextStyle;
    let valign: "top" | "middle" | "bottom" = "top";
    let colour = "#293845";
    switch (el.type) {
      case "shape":
        box = textBox(el.shape, el);
        font = el.font;
        valign = el.font.valign ?? "middle";
        if (el.style.strokeStyle === "none" && isDark(el.style.fill)) colour = "#ffffff";
        else colour = "#293744";
        break;
      case "sticky":
        box = { x: el.x + 14, y: el.y + 14, w: el.w - 28, h: el.h - 28 };
        font = el.font;
        break;
      case "text":
        box = { x: el.x, y: el.y, w: el.w, h: Math.max(el.h, el.font.size * LINE_HEIGHT) };
        font = el.font;
        break;
      case "mindnode": {
        const pad =
          (el.parentId ? MIND_PAD.node.x : MIND_PAD.root.x) + (el.icon ? mindIconSpace(el.font) : 0);
        const right = el.parentId ? MIND_PAD.node.x : MIND_PAD.root.x;
        box = { x: el.x + pad, y: el.y, w: Math.max(40, el.w - pad - right + 1), h: el.h };
        font = el.font;
        valign = "middle";
        break;
      }
      case "section":
        box = { x: el.x + 7, y: el.y - 21, w: Math.max(120, el.w - 14), h: 22 };
        font = { size: SECTION_TITLE.size, bold: true, align: "left" };
        break;
      case "frame":
        box = {
          x: el.x + 2,
          y: el.y - FRAME_TITLE.height,
          w: Math.max(160, el.w - 4),
          h: FRAME_TITLE.height - 2,
        };
        font = { size: FRAME_TITLE.size, bold: true, align: "left" };
        valign = "middle";
        break;
      case "wire": {
        if (this.editPart === "label") {
          const lr = wireLabelRect(el) ?? { x: el.x, y: el.y - 24, w: Math.max(el.w, 120), h: 20 };
          box = lr;
          font =
            el.kind === "stars"
              ? { size: starsLabelFontSize(el), bold: true, align: "left" }
              : { size: 13, bold: true, align: "left" };
          valign = "middle";
          colour = el.kind === "stars" ? "#4d5d6c" : "#293845";
          const tl = worldToScreenPt(this.camera, { x: box.x, y: box.y });
          return {
            box: { x: tl.x, y: tl.y, w: box.w * z, h: box.h * z },
            font: { ...font, size: font.size * z },
            valign,
            text: el.label ?? "Label",
            colour,
            multiline: false,
            placeholder: "Label",
          };
        }
        if (
          this.editPart &&
          typeof this.editPart === "object" &&
          "dropdown" in this.editPart &&
          el.kind === "dropdown"
        ) {
          const tl = worldToScreenPt(this.camera, { x: el.x, y: el.y });
          return {
            box: { x: tl.x, y: tl.y, w: el.w * z, h: el.h * z },
            font: { ...el.font, size: el.font.size * z },
            valign: "middle",
            text: el.text,
            colour: "#293845",
            multiline: false,
            dropdownOptions: dropdownOptionsOf(el),
          };
        }
        if (this.editPart && typeof this.editPart === "object" && "tab" in this.editPart) {
          const items = tabItemsOf(el);
          const idx = Math.max(0, Math.min(items.length - 1, this.editPart.tab));
          const tr = tabRectAt(el, idx);
          box = { x: tr.x + 6, y: tr.y + 4, w: Math.max(24, tr.w - 12), h: Math.max(18, tr.h - 8) };
          font = { ...el.font, align: el.kind === "tabs-vertical" ? "left" : "center" };
          valign = "middle";
          colour = "#293845";
          const tl = worldToScreenPt(this.camera, { x: box.x, y: box.y });
          return {
            box: { x: tl.x, y: tl.y, w: box.w * z, h: box.h * z },
            font: { ...font, size: font.size * z },
            valign,
            text: items[idx]?.label ?? "",
            placeholder: "Tab",
            colour,
            multiline: false,
          };
        }
        if (
          this.editPart &&
          typeof this.editPart === "object" &&
          "cell" in this.editPart &&
          el.kind === "table"
        ) {
          const { row, col } = this.editPart.cell;
          const rows = tableRowsOf(el);
          const cell = rows[row]?.[col] ?? { text: "" };
          const cr = tableCellRect(el, row, col);
          box = { x: cr.x + 8, y: cr.y + 4, w: Math.max(24, cr.w - 16), h: Math.max(18, cr.h - 8) };
          font = { size: el.font.size, bold: !!cell.bold, align: cell.align ?? "left" };
          valign = "top";
          colour = "#293845";
          const tl = worldToScreenPt(this.camera, { x: box.x, y: box.y });
          return {
            box: { x: tl.x, y: tl.y, w: box.w * z, h: box.h * z },
            font: { ...font, size: font.size * z },
            valign,
            text: cell.text,
            colour,
            multiline: true,
          };
        }
        const t = wireTextBox(el);
        box = el.kind === "link" ? { ...t.box, w: Math.max(t.box.w, 120) } : t.box;
        font = el.font;
        valign = t.valign;
        colour = t.colour;
        break;
      }
      case "connector": {
        const c = pointAt(flatten(el), el.labelPos ?? 0.5);
        font = el.font ?? { size: 15, bold: false, align: "center" };
        const h = Math.max(22, font.size * LINE_HEIGHT);
        box = { x: c.x - 90, y: c.y - h / 2, w: 180, h };
        valign = "middle";
        if (el.labelColor) colour = el.labelColor;
        else if (el.style.strokeWidth >= 14 && el.labelBg !== "solid")
          colour = isDark(el.style.stroke) ? "#ffffff" : "#293744";
        break;
      }
    }
    const tl = worldToScreenPt(this.camera, { x: box.x, y: box.y });
    return {
      box: { x: tl.x, y: tl.y, w: box.w * z, h: box.h * z },
      font: { ...font, size: font.size * z },
      valign,
      text: el.text,
      colour,
      multiline:
        el.type !== "section" &&
        el.type !== "frame" &&
        !(el.type === "wire" && el.kind !== "textarea" && el.kind !== "annotation"),
      placeholder: el.type === "shape" || el.type === "connector" ? "Add text" : undefined,
    };
  }

  // ---------------------------------------------------------------- styling helpers
  setConnector(
    patch: Partial<
      Pick<
        ConnectorElement,
        | "routing"
        | "arrowStart"
        | "arrowEnd"
        | "arrowStartLast"
        | "arrowEndLast"
        | "jump"
        | "hopStyle"
        | "labelBg"
        | "labelColor"
        | "labelPos"
        | "font"
      >
    >,
  ) {
    const cs = this.scene.selected().filter((e): e is ConnectorElement => e.type === "connector");
    if (cs.length === 0) return;
    if (this.editTx) {
      cs.forEach((c) => this.editTx!.update(c.id, patch));
      this.notify();
      return;
    }
    if (!this.guard()) return;
    this.scene.transact("Connector style", (tx) => cs.forEach((c) => tx.update(c.id, patch)));
  }

  setShapeIcon(icon: string | null, iconVariant?: IconVariant) {
    if (!this.guard()) return;
    const shapes = this.scene.selected().filter((e) => e.type === "shape" && !e.locked);
    if (shapes.length === 0) return;
    this.scene.transact("Shape icon", (tx) =>
      shapes.forEach((e) =>
        tx.update(e.id, icon ? { icon, ...(iconVariant ? { iconVariant } : {}) } : { icon: null }),
      ),
    );
  }

  setFont(patch: Partial<TextStyle>) {
    const els = this.scene
      .selected()
      .filter(
        (e) =>
          e.type === "shape" ||
          e.type === "text" ||
          e.type === "sticky" ||
          e.type === "wire" ||
          e.type === "connector" ||
          e.type === "mindnode",
      )
      .filter((e) => !e.locked);
    if (els.length === 0) return;
    const apply = (tx: Transaction) => {
      const roots = new Set<ElementId>();
      els.forEach((e) => {
        const baseFont: TextStyle =
          e.type === "connector"
            ? (e.font ?? { size: 15, bold: false, align: "center" })
            : (e as { font: TextStyle }).font;
        const font = { ...baseFont, ...patch };
        const p: Record<string, unknown> = { font };
        if (e.type === "text") p.h = Math.max(24, textHeight(e.text, e.w, font));
        if (e.type === "wire") {
          const w = fitWidth(e, e.text, font);
          if (w !== null) p.w = w;
          if (e.kind === "button" || e.kind === "input" || e.kind === "dropdown")
            p.h = Math.max(e.h, Math.ceil(font.size * LINE_HEIGHT + 16));
        }
        if (e.type === "mindnode") roots.add(e.rootId);
        tx.update(e.id, p);
      });
      for (const r of roots) this.relayoutMind(tx, r);
    };
    if (this.editTx) {
      apply(this.editTx);
      this.notify();
      return;
    }
    if (!this.guard()) return;
    this.scene.transact("Text style", apply);
  }

  selectAll() {
    this.scene.setSelection(this.scene.data.order.filter((id) => !this.scene.data.elements[id]!.locked));
  }

  copy(): boolean {
    const selected = this.scene.selected();
    if (selected.length === 0) return false;
    // SPEC §38: copying mind map node(s) copies their entire subtrees
    const d = this.scene.data;
    const seen = new Set<ElementId>();
    const els: BoardElement[] = [];
    for (const e of selected) {
      if (isMind(e)) {
        for (const subId of subtree(d.elements, d.order, e.id)) {
          if (!seen.has(subId)) {
            seen.add(subId);
            const node = d.elements[subId];
            if (node) els.push(node);
          }
        }
      } else if (!seen.has(e.id)) {
        seen.add(e.id);
        els.push(e);
      }
    }
    clipboard = { elements: structuredClone(els) };
    this.pasteCount = 0;
    try {
      void navigator.clipboard
        ?.writeText(JSON.stringify({ type: CLIP_MARKER, elements: els }))
        .catch(() => {});
    } catch {
      /* system clipboard is best effort */
    }
    return true;
  }

  cut() {
    if (this.copy()) {
      this.deleteSelection();
      this.pasteCount = -1;
    }
  }

  paste(): boolean {
    if (!this.guard() || !clipboard || clipboard.elements.length === 0) return false;
    this.pasteCount++;
    const offset = DUPLICATE_OFFSET * this.pasteCount;
    // SPEC §38: pasting mind map subtree(s) either attaches into a selected mind node or creates standalone root(s)
    if (clipboard.elements.every((e): e is MindNodeElement => isMind(e))) {
      const origs = clipboard.elements;
      const origIds = new Set(origs.map((o) => o.id));
      const clones = cloneElements(origs, offset, offset) as MindNodeElement[];
      const idMap = new Map<ElementId, ElementId>();
      origs.forEach((o, idx) => idMap.set(o.id, clones[idx]!.id));
      const topClones: MindNodeElement[] = [];
      clones.forEach((c, idx) => {
        const origParent = origs[idx]!.parentId;
        if (origParent && origIds.has(origParent)) {
          c.parentId = idMap.get(origParent)!;
        } else {
          c.parentId = null;
          topClones.push(c);
        }
      });

      const target = this.selectedMind();
      if (target && !target.locked) {
        const targetSide: MindSide = target.parentId ? mindSideOf(target) : "right";
        const existingKids = childrenOf(
          this.scene.data.elements,
          this.scene.data.order,
          target.id,
          !target.parentId ? targetSide : undefined,
        );
        let nextIdx = (existingKids[existingKids.length - 1]?.index ?? 0) + 1;
        for (const top of topClones) {
          top.parentId = target.id;
          top.rootId = target.rootId;
          top.index = nextIdx++;
          top.side = targetSide;
        }
        for (const c of clones) {
          c.rootId = target.rootId;
          c.side = targetSide;
        }
        this.scene.transact(
          "Paste",
          (tx) => {
            if (target.collapsed) tx.update(target.id, { collapsed: false });
            clones.forEach((c) => tx.add(c));
            this.relayoutMind(tx, target.rootId);
          },
          topClones.map((c) => c.id),
        );
        return true;
      }

      // No mind node selected -> create standalone mind map(s) with each top copied node as a root
      const rootByClone = new Map<ElementId, ElementId>();
      const keptMapRoots = new Set<ElementId>();
      for (const top of topClones) {
        top.parentId = null;
        top.rootId = top.id;
        top.anchor = null;
        top.index = 0;
        top.font = rootFontKeepingEmphasis(top.font);
        top.side = "right";
        rootByClone.set(top.id, top.id);
        // A copied complete map keeps its left/above branches; a promoted branch becomes right-side.
        const origTop = origs[clones.indexOf(top)];
        if (origTop && !origTop.parentId) keptMapRoots.add(top.id);
      }
      const byCloneId = new Map(clones.map((c) => [c.id, c]));
      for (const c of clones) {
        let cur: MindNodeElement | undefined = c;
        let guard = 0;
        while (cur?.parentId && !rootByClone.has(cur.id) && guard++ < 200) {
          cur = byCloneId.get(cur.parentId);
        }
        const newRoot = (cur && rootByClone.get(cur.id)) ?? topClones[0]!.id;
        c.rootId = newRoot;
        if (!keptMapRoots.has(newRoot)) c.side = "right";
      }
      this.scene.transact(
        "Paste",
        (tx) => {
          clones.forEach((c) => tx.add(c));
          for (const top of topClones) this.relayoutMind(tx, top.id);
          // SPEC §38: the copy sits slightly below and to the right, but never on top of existing nodes.
          const pasted = new Set(clones.map((c) => c.id));
          const others = this.scene
            .ordered()
            .filter((e) => !pasted.has(e.id) && e.type !== "connector" && !("hidden" in e && e.hidden));
          const liveClones = () =>
            clones
              .map((c) => this.scene.get(c.id))
              .filter((c): c is MindNodeElement => c?.type === "mindnode");
          const hits = () =>
            liveClones().some((c) =>
              others.some((o) => c.x < o.x + o.w && c.x + c.w > o.x && c.y < o.y + o.h && c.y + c.h > o.y),
            );
          for (let guard = 0; hits() && guard < 40; guard++) {
            for (const live of liveClones()) {
              tx.update(live.id, {
                x: live.x + 24,
                y: live.y + 24,
                ...(live.anchor ? { anchor: { x: live.anchor.x + 24, y: live.anchor.y + 24 } } : {}),
              });
            }
          }
        },
        topClones.map((c) => c.id),
      );
      return true;
    }

    const clones = cloneElements(clipboard.elements, offset, offset);
    this.scene.transact(
      "Paste",
      (tx) => {
        clones.forEach((c) => tx.add(c));
        this.liftWireContentsIn(tx);
        // cloneElements moves nodes but not their connector anchors: relayout copied maps.
        const copiedRoots = new Set<ElementId>();
        for (const c of clones) if (c.type === "mindnode") copiedRoots.add(c.rootId);
        for (const r of copiedRoots) if (this.scene.get(r)?.type === "mindnode") this.relayoutMind(tx, r);
      },
      clones.map((c) => c.id),
    );
    return true;
  }

  /** Elements on the in-app clipboard (Paste as… falls back to their text). */
  copiedElements(): BoardElement[] {
    return clipboard?.elements ?? [];
  }

  undo() {
    this.cancelInteraction();
    this.scene.undo();
  }
  redo() {
    this.cancelInteraction();
    this.scene.redo();
  }

  nudge(dx: number, dy: number) {
    if (!this.guard()) return;
    const sel = this.scene.selected().filter((e) => !e.locked);
    if (sel.length === 0) return;
    // a nudged wireframe rectangle carries what sits inside it, like dragging it
    const ids = new Set(sel.map((e) => e.id));
    if (this.containersOn) for (const e of sel) for (const c of wireContents(this.scene, e)) ids.add(c.id);
    this.scene.transact("Nudge", (tx) => {
      for (const id of ids) {
        const e = this.scene.get(id)!;
        tx.update(id, { x: e.x + dx, y: e.y + dy });
      }
      this.liftWireContentsIn(tx);
    });
  }

  /** ] / [ / ⌘] / ⌘[ */
  reorder(kind: "front" | "back" | "forward" | "backward") {
    if (!this.guard() || this.scene.selection.size === 0) return;
    const sel = this.scene.selection;
    const order = [...this.scene.data.order];
    let next: ElementId[];
    if (kind === "front")
      next = [...order.filter((id) => !sel.has(id)), ...order.filter((id) => sel.has(id))];
    else if (kind === "back")
      next = [...order.filter((id) => sel.has(id)), ...order.filter((id) => !sel.has(id))];
    else {
      next = [...order];
      const step = kind === "forward" ? 1 : -1;
      const idxs = next.map((id, i) => (sel.has(id) ? i : -1)).filter((i) => i >= 0);
      if (step === 1) idxs.reverse();
      for (const i of idxs) {
        const j = i + step;
        if (j < 0 || j >= next.length || sel.has(next[j]!)) continue;
        [next[i], next[j]] = [next[j]!, next[i]!];
      }
    }
    this.scene.transact("Reorder", (tx) => {
      tx.setOrder(next);
      // a rectangle sent to the front still stays behind what sits inside it
      this.liftWireContentsIn(tx);
    });
  }

  group() {
    if (!this.guard() || this.scene.selection.size < 2) return;
    const g = newId("g");
    const sel = this.scene.selected();
    this.scene.transact("Group", (tx) =>
      sel.forEach((e) => tx.update(e.id, { groupIds: [...e.groupIds, g] })),
    );
  }

  ungroup() {
    if (!this.guard()) return;
    const sel = this.scene.selected().filter((e) => e.groupIds.length > 0);
    if (sel.length === 0) return;
    this.scene.transact("Ungroup", (tx) =>
      sel.forEach((e) => tx.update(e.id, { groupIds: e.groupIds.slice(0, -1) })),
    );
  }

  toggleLock() {
    if (!this.guard()) return;
    const sel = this.scene.selected();
    if (sel.length === 0) return;
    const lock = !sel.every((e) => e.locked);
    this.scene.transact(lock ? "Lock" : "Unlock", (tx) =>
      sel.forEach((e) => tx.update(e.id, { locked: lock })),
    );
  }

  updateSelected(label: string, patch: (e: BoardElement) => Partial<BoardElement>) {
    // Locked elements keep their properties, matching the keyboard shortcuts.
    const sel = this.scene.selected().filter((e) => !e.locked);
    if (sel.length === 0) return;
    if (this.editTx) {
      sel.forEach((e) => this.editTx!.update(e.id, patch(e)));
      this.notify();
      return;
    }
    if (!this.guard()) return;
    this.scene.transact(label, (tx) => sel.forEach((e) => tx.update(e.id, patch(e))));
  }

  /** Switches the selected frames to another device size (top-left stays put). */
  setDevice(device: DeviceKind) {
    if (!this.guard()) return;
    const frames = this.scene.selected().filter((e) => e.type === "frame");
    if (frames.length === 0) return;
    this.scene.transact("Frame size", (tx) =>
      frames.forEach((f) =>
        tx.update(f.id, {
          device,
          ...DEVICE_SIZES[device],
          text: f.text === DEVICE_LABELS[f.device] ? DEVICE_LABELS[device] : f.text,
        }),
      ),
    );
  }

  /** Esc: cancel gesture → back to selector → deselect → leave drawing/wireframe mode. */
  escape() {
    if (this.editingId) return this.stopEditing();
    if (this.cancelInteraction()) return;
    if (this.tool !== "select") return this.setTool("select");
    if (this.scene.selection.size > 0) return this.scene.setSelection([]);
    if (this.mode === "drawing") return this.exitDrawing();
    if (this.mode !== "diagram") this.setMode("diagram");
  }

  // ---------------------------------------------------------------- keyboard
  /** Returns true if the key was handled (caller should preventDefault). */
  keyDown(e: KeyInput): boolean {
    if (!this.editingId && this.textFormatShortcut(e)) return true;
    const mod = isModPressed(e, this.mac);
    // typing on a selected mind map node replaces its text
    const node = this.selectedMind();
    if (
      node &&
      !mod &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      e.key.length === 1 &&
      e.key !== " " &&
      // ⇧X adds an icon to the node instead of typing a capital X
      !(e.shiftKey && e.key.toLowerCase() === "x") &&
      !node.locked
    ) {
      this.startEditing(node.id);
      this.editSeed = e.key;
      this.setEditText(e.key);
      return true;
    }
    if (!mod && e.key === " ") {
      if (!this.spaceHeld) {
        this.spaceHeld = true;
        this.notify();
      }
      return true;
    }
    if (!mod && e.key === "`") {
      this.backtickHeld = true;
      return true;
    }
    if (!mod && !e.altKey && e.key.toLowerCase() === "z" && !e.shiftKey) {
      if (!this.zHeld) {
        this.zHeld = true;
        this.notify();
      }
      return true;
    }
    return this.keymap.handle(e, this.mode, this.mac) !== null;
  }

  keyUp(e: KeyInput) {
    if (e.key === " ") this.spaceHeld = false;
    if (e.key === "`") this.backtickHeld = false;
    if (e.key.toLowerCase() === "z") this.zHeld = false;
    this.notify();
  }

  /** Window lost focus: release held keys. */
  blur() {
    this.spaceHeld = this.backtickHeld = this.zHeld = false;
    this.notify();
  }

  private registerCoreBindings() {
    const has = () => this.scene.selection.size > 0;
    const shapeModes: BoardMode[] = ["diagram", "wireframe"];
    this.keymap.register(
      // history & clipboard
      { id: "undo", key: "z", mod: true, allowRepeat: true, run: () => this.undo(), label: "Undo" },
      {
        id: "redo",
        key: "z",
        mod: true,
        shift: true,
        allowRepeat: true,
        run: () => this.redo(),
        label: "Redo",
      },
      { id: "copy", key: "c", mod: true, run: () => this.copy(), label: "Copy" },
      { id: "cut", key: "x", mod: true, run: () => this.cut(), label: "Cut" },
      { id: "paste", key: "v", mod: true, run: () => this.paste(), label: "Paste" },
      { id: "duplicate", key: "d", mod: true, run: () => this.duplicate(), label: "Duplicate" },
      { id: "selectAll", key: "a", mod: true, run: () => this.selectAll(), label: "Select all" },
      { id: "delete", key: "Backspace", run: () => this.deleteSelection(), label: "Delete" },
      { id: "delete2", key: "Delete", run: () => this.deleteSelection(), label: "Delete" },
      {
        id: "deleteKeep",
        key: "Backspace",
        mod: true,
        when: has,
        run: () => {
          const minds = this.scene.selected().filter((e) => e.type === "mindnode");
          if (minds.length > 0 && minds.length === this.scene.selection.size) this.mindDeleteKeepChildren();
          else void deleteKeepingConnections(this);
        },
        label: "Delete keeping connections",
      },
      {
        id: "defaultStyle",
        key: "d",
        mod: true,
        shift: true,
        when: has,
        run: () => {
          if (saveAsDefaultStyle(this)) this.onUi?.("saved-default");
        },
        label: "Save as default style",
      },
      {
        id: "copyPng",
        key: "c",
        mod: true,
        shift: true,
        when: has,
        run: () => this.onUi?.("copy-png"),
        label: "Copy as PNG",
      },
      { id: "escape", key: "Escape", run: () => this.escape(), label: "Deselect / exit mode" },
      // arrangement
      { id: "group", key: "g", mod: true, run: () => this.group(), label: "Group" },
      { id: "ungroup", key: "g", mod: true, shift: true, run: () => this.ungroup(), label: "Ungroup" },
      { id: "front", key: "]", when: has, run: () => this.reorder("front"), label: "Bring to front" },
      { id: "back", key: "[", when: has, run: () => this.reorder("back"), label: "Send to back" },
      {
        id: "forward",
        key: "]",
        mod: true,
        when: has,
        run: () => this.reorder("forward"),
        label: "Bring forward",
      },
      {
        id: "backward",
        key: "[",
        mod: true,
        when: has,
        run: () => this.reorder("backward"),
        label: "Send backward",
      },
      { id: "lock", key: "l", mod: true, shift: true, run: () => this.toggleLock(), label: "Lock object" },
      // zoom (by character typed, AZERTY-safe)
      { id: "zoomIn", key: "=", allowRepeat: true, run: () => this.zoomIn(), label: "Zoom in" },
      { id: "zoomIn+", key: "+", allowRepeat: true, run: () => this.zoomIn(), label: "Zoom in" },
      { id: "zoomOut", key: "-", allowRepeat: true, run: () => this.zoomOut(), label: "Zoom out" },
      { id: "zoom100", key: "0", run: () => this.zoomTo(1), label: "Zoom to 100%" },
      { id: "zoomFit", key: "1", run: () => this.zoomToFit(), label: "Zoom to content" },
      { id: "zoomSel", key: "2", run: () => this.zoomToSelection(), label: "Zoom to selection" },
      // modes
      {
        id: "wireframe",
        key: "w",
        modes: ["diagram", "drawing"],
        run: () => this.setMode("wireframe"),
        label: "Wireframe mode",
      },
      {
        id: "drawing",
        key: "h",
        modes: shapeModes,
        run: () => this.setMode("drawing"),
        label: "Drawing mode",
      },
      {
        id: "exitMode",
        key: "q",
        modes: ["wireframe", "drawing"],
        run: () => (this.mode === "drawing" ? this.exitDrawing() : this.setMode("diagram")),
        label: "Exit mode",
      },
      // tools
      { id: "rect", key: "r", modes: shapeModes, run: () => this.setTool("rect"), label: "Rectangle" },
      ...DIAGRAM_SHAPE_KEYS.map(([key, kind]) => ({
        id: "shape-" + kind,
        key,
        modes: ["diagram"] as BoardMode[],
        run: () => this.setTool(kind),
        label: kind,
      })),
      {
        id: "circle-wf",
        key: "o",
        modes: ["wireframe"],
        run: () => this.setTool("wire:circle"),
        label: "Circle",
      },
      ...WIRE_KEYS.map(([key, tool, label]) => ({
        id: "wf-" + key,
        key,
        modes: ["wireframe"] as BoardMode[],
        run: () => this.setTool(tool),
        label,
      })),
      { id: "sticky", key: "n", modes: shapeModes, run: () => this.setTool("sticky"), label: "Sticky note" },
      // I is free in diagram and wireframe mode (N is the sticky note, M the mind map).
      { id: "note", key: "i", modes: shapeModes, run: () => this.setTool("note"), label: "Note", ours: true },
      { id: "icons", key: "x", modes: shapeModes, run: () => this.toggleIcons(), label: "Icons" },
      { id: "text", key: "t", modes: shapeModes, run: () => this.setTool("text"), label: "Text" },
      {
        id: "connector",
        key: "c",
        modes: shapeModes,
        run: () => this.setTool("connector"),
        label: "Connector",
      },
      {
        id: "connectorL",
        key: "l",
        modes: ["diagram"],
        run: () => this.setTool("connector"),
        label: "Connector",
      },
      { id: "section", key: ".", modes: shapeModes, run: () => this.setTool("section"), label: "Section" },
      {
        id: "allTools",
        key: "/",
        modes: shapeModes,
        run: () => this.setTool(this.tool === "all" ? "select" : "all"),
        label: "All tools",
      },
      {
        id: "editText",
        key: "Enter",
        when: () => this.scene.selection.size === 1,
        run: () => {
          const id = [...this.scene.selection][0]!;
          const el = this.scene.get(id);
          if (el?.type === "note") {
            this.openNote(id);
          } else if (el?.type === "wire" && (el.kind === "lorem" || el.kind === "block")) {
            this.regenerateLorem(id);
          } else {
            this.startEditing(id);
          }
        },
        label: "Edit text",
      },
      {
        id: "loremBold",
        key: "b",
        mod: true,
        when: () => {
          if (this.scene.selection.size !== 1) return false;
          const el = this.scene.selected()[0];
          return el?.type === "wire" && (el.kind === "lorem" || el.kind === "block") && !el.locked;
        },
        run: () => {
          const el = this.scene.selected()[0];
          if (el?.type === "wire") {
            this.updateSelected("Bold", () => ({ font: { ...el.font, bold: !el.font.bold } }));
          }
        },
        label: "Bold",
      },
      {
        id: "loremItalic",
        key: "i",
        mod: true,
        when: () => {
          if (this.scene.selection.size !== 1) return false;
          const el = this.scene.selected()[0];
          return el?.type === "wire" && (el.kind === "lorem" || el.kind === "block") && !el.locked;
        },
        run: () => {
          const el = this.scene.selected()[0];
          if (el?.type === "wire") {
            this.updateSelected("Italic", () => ({ font: { ...el.font, italic: !el.font.italic } }));
          }
        },
        label: "Italic",
      },
      // "S then H": hexagon from the shapes panel (H alone enters drawing mode)
      {
        id: "panelHexagon",
        key: "h",
        modes: ["diagram"],
        when: () => this.tool === "shapes" || this.tool === "all",
        run: () => this.setTool("hexagon"),
        label: "Hexagon",
      },
      {
        id: "shapes",
        key: "s",
        modes: ["diagram"],
        run: () => this.setTool(this.tool === "shapes" ? "select" : "shapes"),
        label: "Shapes",
      },
      {
        id: "components",
        key: "e",
        modes: ["wireframe"],
        run: () => this.setTool(this.tool === "components" ? "select" : "components"),
        label: "Components",
      },
      {
        id: "wf-seq-s",
        key: "s",
        modes: ["wireframe"],
        run: () => {
          this.wireSeqSAt = Date.now();
        },
        label: "Cross sequence",
      },
      {
        id: "wf-seq-sc",
        key: "c",
        modes: ["wireframe"],
        when: () => Date.now() - this.wireSeqSAt < 1200,
        run: () => {
          this.wireSeqSAt = 0;
          this.setTool("wire:cross");
        },
        label: "Cross",
      },
      // drawing mode keeps Whimsical's freehand keys
      {
        id: "marker",
        key: "h",
        modes: ["drawing"],
        run: () => this.setDraw({ tool: "marker" }),
        label: "Marker",
      },
      {
        id: "highlighter",
        key: "h",
        shift: true,
        modes: ["drawing"],
        run: () => this.setDraw({ tool: "highlighter" }),
        label: "Highlighter",
      },
      {
        id: "eraser",
        key: "e",
        modes: ["drawing"],
        run: () => this.setDraw({ tool: "eraser" }),
        label: "Eraser",
      },
      {
        id: "lasso",
        key: "s",
        modes: ["drawing"],
        run: () => this.setDraw({ tool: "lasso" }),
        label: "Selector",
      },
    );
    const nudge = (dx: number, dy: number) => (e: KeyInput) => {
      const m = e.shiftKey ? GRID : 1;
      this.nudge(dx * m, dy * m);
    };
    const quick = (side: Side) => () => {
      const id = [...this.scene.selection][0];
      if (id) this.quickAdd(id, side);
    };
    const single = () => {
      if (this.scene.selection.size !== 1) return false;
      const el = this.scene.get([...this.scene.selection][0]!)!;
      return this.showsTriggers(el);
    };
    this.keymap.register(
      { id: "quickL", key: "ArrowLeft", alt: true, when: single, run: quick("left"), label: "Quick add" },
      { id: "quickR", key: "ArrowRight", alt: true, when: single, run: quick("right"), label: "Quick add" },
      { id: "quickU", key: "ArrowUp", alt: true, when: single, run: quick("top"), label: "Quick add" },
      { id: "quickD", key: "ArrowDown", alt: true, when: single, run: quick("bottom"), label: "Quick add" },
    );
    const mind = () => this.selectedMind() !== null;
    const onMind = (f: (n: MindNodeElement) => void) => () => {
      const n = this.selectedMind();
      if (n) f(n);
    };
    this.keymap.register(
      { id: "mindmap", key: "m", modes: ["diagram"], run: () => this.setTool("mindmap"), label: "Mind map" },
      {
        id: "mindChild",
        key: "Tab",
        when: mind,
        run: onMind((n) => this.mindAddChild(n.id)),
        label: "Add child",
      },
      {
        id: "mindEditEnter",
        key: "Enter",
        when: mind,
        run: onMind((n) => this.startEditing(n.id)),
        label: "Edit node",
      },
      {
        id: "mindParentNav",
        key: "Tab",
        shift: true,
        when: mind,
        run: onMind((n) => this.mindSelectParent(n.id)),
        label: "Select parent node",
      },
      {
        id: "mindSiblingAbove",
        key: "Enter",
        mod: true,
        when: mind,
        run: onMind((n) => this.mindAddSibling(n.id, true)),
        label: "Add sibling above",
      },
      {
        id: "mindParent",
        key: "Enter",
        alt: true,
        when: mind,
        run: onMind((n) => this.mindAddParent(n.id)),
        label: "Add parent",
      },
      {
        id: "mindEdit",
        key: "F2",
        when: mind,
        run: onMind((n) => this.startEditing(n.id)),
        label: "Edit node",
      },
      {
        id: "mindCollapse",
        key: "/",
        mod: true,
        when: mind,
        run: onMind((n) => this.mindToggleCollapse(n.id)),
        label: "Collapse / expand",
      },
      {
        id: "mindOutdent",
        key: "[",
        mod: true,
        ctrl: true,
        when: mind,
        run: onMind((n) => this.mindIndent(n.id, -1)),
        label: "Decrease indent",
      },
      {
        id: "mindIndent",
        key: "]",
        mod: true,
        ctrl: true,
        when: mind,
        run: onMind((n) => this.mindIndent(n.id, 1)),
        label: "Increase indent",
      },
      {
        id: "mindIcon",
        key: "x",
        shift: true,
        when: mind,
        run: () => this.requestMindIcon(),
        label: "Add icon to node",
      },
    );
    for (const shift of [false, true]) {
      this.keymap.register(
        { id: "nudgeL", key: "ArrowLeft", shift, allowRepeat: true, when: has, run: nudge(-1, 0) },
        { id: "nudgeR", key: "ArrowRight", shift, allowRepeat: true, when: has, run: nudge(1, 0) },
        { id: "nudgeU", key: "ArrowUp", shift, allowRepeat: true, when: has, run: nudge(0, -1) },
        { id: "nudgeD", key: "ArrowDown", shift, allowRepeat: true, when: has, run: nudge(0, 1) },
      );
    }
    for (const k of ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"] as const)
      this.keymap.register({
        id: "mindNav" + k,
        key: k,
        allowRepeat: true,
        when: mind,
        run: onMind((n) => this.mindNavigate(n.id, k)),
        label: "Move between nodes",
      });
  }
}

/** Diagram-mode shape letters (spec §1.4). H is the drawing-mode key; hexagon is "S then H". */
/** Wireframe-mode letters (spec §1.8). C is the connector; E opens the components panel. */
export const WIRE_KEYS: [string, string, string][] = [
  ["a", "wire:annotation", "Annotation"],
  ["b", "wire:button", "Button"],
  ["l", "wire:line", "Line"],
  ["d", "wire:line", "Line"],
  ["g", "wire:image", "Image"],
  ["v", "wire:avatar", "Avatar"],
  ["p", "wire:input", "Text input"],
  ["f", "device", "Frame"],
];

export const DIAGRAM_SHAPE_KEYS: [string, ShapeKind][] = [
  ["u", "pill"],
  ["o", "oval"],
  ["d", "diamond"],
  ["a", "trapezoid"],
  ["g", "triangle"],
  ["y", "cylinder"],
  ["b", "bracket"],
  ["v", "star"],
  ["j", "cloud"],
];

export function handlePoint(b: Rect, h: Handle): Point {
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const x = h.includes("w") ? b.x : h.includes("e") ? b.x + b.w : cx;
  const y = h.startsWith("n") ? b.y : h.startsWith("s") ? b.y + b.h : cy;
  return { x, y };
}

function handleCursor(h: Handle): string {
  return h === "n" || h === "s"
    ? "ns-resize"
    : h === "e" || h === "w"
      ? "ew-resize"
      : h === "nw" || h === "se"
        ? "nwse-resize"
        : "nesw-resize";
}

/** New bounds for a resize gesture from handle `h` dragged to `p` (world). */
export function resizeBounds(
  b0: Rect,
  h: Handle,
  p: Point,
  opts: { keepAspect?: boolean; fromCenter?: boolean; snap?: (v: number) => number } = {},
): Rect {
  const sn = opts.snap ?? ((v: number) => v);
  let left = b0.x,
    top = b0.y,
    right = b0.x + b0.w,
    bottom = b0.y + b0.h;
  const cx = b0.x + b0.w / 2,
    cy = b0.y + b0.h / 2;
  if (h.includes("w")) left = sn(p.x);
  if (h.includes("e")) right = sn(p.x);
  if (h.startsWith("n")) top = sn(p.y);
  if (h.startsWith("s")) bottom = sn(p.y);
  if (opts.fromCenter) {
    if (h.includes("w")) right = 2 * cx - left;
    if (h.includes("e")) left = 2 * cx - right;
    if (h.startsWith("n")) bottom = 2 * cy - top;
    if (h.startsWith("s")) top = 2 * cy - bottom;
  }
  let w = Math.max(MIN_SIZE, Math.abs(right - left));
  let hh = Math.max(MIN_SIZE, Math.abs(bottom - top));
  let x = Math.min(left, right);
  let y = Math.min(top, bottom);
  if (opts.keepAspect && b0.w > 0 && b0.h > 0) {
    const ratio = b0.w / b0.h;
    const corner = h.length === 2;
    if (corner) {
      if (w / hh > ratio) hh = w / ratio;
      else w = hh * ratio;
    } else if (h === "e" || h === "w") hh = w / ratio;
    else w = hh * ratio;
    // anchor on the side opposite the dragged handle (or the centre)
    if (opts.fromCenter) {
      x = cx - w / 2;
      y = cy - hh / 2;
    } else {
      x = h.includes("w") ? b0.x + b0.w - w : h.includes("e") ? b0.x : cx - w / 2;
      y = h.startsWith("n") ? b0.y + b0.h - hh : h.startsWith("s") ? b0.y : cy - hh / 2;
    }
  }
  return { x, y, w, h: hh };
}

void connectorLayout;

const padRect = (r: Rect, p: number): Rect => ({ x: r.x - p, y: r.y - p, w: r.w + 2 * p, h: r.h + 2 * p });
function segBox(a: Point, b: Point): Rect {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x, b.x) - x, h: Math.max(a.y, b.y) - y };
}
