import {
  defaultCamera,
  fitRect,
  nextZoomStep,
  panBy,
  screenToWorld,
  worldRectToScreen,
  zoomAt,
  type Camera,
} from "./camera";
import { rectContainsRect, rectContainsPoint, rectFromPoints, rectsIntersect, snap } from "./geometry";
import { newId } from "./ids";
import { Keymap, isModPressed, type BoardMode, type KeyInput } from "./keyboard";
import { Scene, type Transaction } from "./scene";
import { defaultStyle } from "./style";
import type { BoardElement, ElementId, Point, Rect, RectElement } from "./types";

export const GRID = 12;
export const DRAG_THRESHOLD = 3;
export const HANDLE_HIT = 7;
export const DUPLICATE_OFFSET = 24;
export const DEFAULT_RECT = { w: 160, h: 96 };
export const MIN_SIZE = 4;

/** Tools available in Phase 2; later phases register more ids. */
export type Tool = "select" | "hand" | "rect" | (string & {});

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
  | { kind: "marquee"; start: Point; current: Point; base: Set<ElementId> }
  | {
      kind: "move";
      startScreen: Point;
      start: Point;
      tx: Transaction | null;
      ids: ElementId[];
      origins: Map<ElementId, Point>;
      bounds0: Rect;
      duplicate: boolean;
    }
  | { kind: "resize"; tx: Transaction; handle: Handle; bounds0: Rect; origins: Map<ElementId, Rect> }
  | { kind: "create"; startScreen: Point; start: Point; tx: Transaction | null; id: ElementId | null };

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
  return els.map((e) => ({
    ...structuredClone(e),
    id: newId("e"),
    x: e.x + dx,
    y: e.y + dy,
    groupIds: e.groupIds.map((g) => {
      if (!groupMap.has(g)) groupMap.set(g, newId("g"));
      return groupMap.get(g)!;
    }),
  }));
}

export function makeRect(r: Rect, extra: Partial<RectElement> = {}): RectElement {
  return {
    id: newId("e"),
    type: "rect",
    x: r.x,
    y: r.y,
    w: r.w,
    h: r.h,
    rotation: 0,
    groupIds: [],
    locked: false,
    style: defaultStyle(),
    radius: 4,
    text: "",
    ...extra,
  };
}

/**
 * Framework-free board editor: camera, tools, modes, pointer gestures, keyboard shortcuts and commands.
 * UI components feed it input events and re-render when it notifies.
 */
export class Editor {
  readonly scene: Scene;
  camera: Camera = defaultCamera();
  mode: BoardMode = "diagram";
  tool: Tool = "select";
  viewport = { w: 800, h: 600 };
  /** Drawing-mode toolbar state (strokes arrive in Phase 7). */
  draw: DrawSettings = { tool: "marker", thick: false, colour: "#293845", detectShapes: false };
  hoverId: ElementId | null = null;
  hoverHandle: Handle | null = null;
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
  }

  // ---------------------------------------------------------------- subscriptions
  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private notify() {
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
  get cursor(): string {
    const i = this.interaction;
    if (i.kind === "pan") return "grabbing";
    if (this.spaceHeld || this.tool === "hand") return "grab";
    if (this.zHeld) return "zoom-in";
    if (i.kind === "resize") return handleCursor(i.handle);
    if (this.hoverHandle) return handleCursor(this.hoverHandle);
    if (this.tool === "rect" || i.kind === "create") return "crosshair";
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

  // ---------------------------------------------------------------- modes & tools
  setMode(m: BoardMode) {
    if (this.mode === m) return;
    this.cancelInteraction();
    this.mode = m;
    this.tool = "select";
    this.notify();
  }
  setTool(t: Tool) {
    this.tool = t;
    this.notify();
  }
  setDraw(patch: Partial<DrawSettings>) {
    this.draw = { ...this.draw, ...patch };
    this.notify();
  }

  // ---------------------------------------------------------------- hit testing
  hitTest(world: Point): BoardElement | null {
    const tol = 4 / this.camera.zoom;
    const order = this.scene.data.order;
    for (let i = order.length - 1; i >= 0; i--) {
      const el = this.scene.data.elements[order[i]!]!;
      if (rectContainsPoint(el, world, tol)) return el;
    }
    return null;
  }
  handleAt(screen: Point): Handle | null {
    if (this.scene.selection.size === 0) return null;
    if (this.scene.selected().some((e) => e.locked)) return null;
    const b = this.selectionScreenBounds();
    if (!b) return null;
    for (const h of HANDLES) {
      const p = handlePoint(b, h);
      if (Math.abs(p.x - screen.x) <= HANDLE_HIT && Math.abs(p.y - screen.y) <= HANDLE_HIT) return h;
    }
    return null;
  }

  // ---------------------------------------------------------------- pointer
  pointerDown(p: PointerInput) {
    if (this.interaction.kind !== "idle") return;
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
    if (this.tool === "rect") {
      this.interaction = { kind: "create", startScreen: screen, start: world, tx: null, id: null };
      return this.notify();
    }
    if (this.tool !== "select") return;

    const handle = this.handleAt(screen);
    if (handle) {
      const sel = this.scene.selected();
      const tx = this.scene.begin("Resize");
      this.interaction = {
        kind: "resize",
        tx,
        handle,
        bounds0: this.selectionBounds()!,
        origins: new Map(sel.map((e) => [e.id, { x: e.x, y: e.y, w: e.w, h: e.h }])),
      };
      return this.notify();
    }

    const hit = this.hitTest(world);
    if (hit) {
      const mod = isModPressed(p, this.mac);
      const target = mod ? [hit.id] : groupMembers(this.scene, hit);
      const sel = new Set(this.scene.selection);
      if (p.shiftKey) {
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
      };
      return this.notify();
    }

    const base = p.shiftKey ? new Set(this.scene.selection) : new Set<ElementId>();
    if (!p.shiftKey) this.scene.setSelection([]);
    this.interaction = { kind: "marquee", start: world, current: world, base };
    this.notify();
  }

  pointerMove(p: PointerInput) {
    const screen = { x: p.x, y: p.y };
    const world = screenToWorld(this.camera, screen);
    const i = this.interaction;
    switch (i.kind) {
      case "idle": {
        const handle = this.tool === "select" ? this.handleAt(screen) : null;
        const hover = this.tool === "select" && !handle ? (this.hitTest(world)?.id ?? null) : null;
        if (hover !== this.hoverId || handle !== this.hoverHandle) {
          this.hoverId = hover;
          this.hoverHandle = handle;
          this.notify();
        }
        return;
      }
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
          if (el.locked) continue;
          if (rectsIntersect(r, el) && !rectContainsRect(el, r))
            for (const m of groupMembers(this.scene, el)) sel.add(m);
        }
        this.scene.setSelection(sel);
        return this.notify();
      }
      case "move":
        return this.updateMove(i, screen, world);
      case "resize":
        return this.updateResize(i, world, p);
      case "create":
        return this.updateCreate(i, screen, world, p.shiftKey);
    }
  }

  pointerUp(p: PointerInput) {
    const i = this.interaction;
    this.interaction = { kind: "idle" };
    switch (i.kind) {
      case "move":
        i.tx?.commit();
        break;
      case "resize":
        i.tx.commit();
        break;
      case "create": {
        if (!i.tx) {
          // plain click: drop a default-size rectangle centred on the click
          const c = i.start;
          const x = this.snapValue(c.x - DEFAULT_RECT.w / 2);
          const y = this.snapValue(c.y - DEFAULT_RECT.h / 2);
          const el = makeRect({ x, y, ...DEFAULT_RECT });
          this.scene.transact("Add rectangle", (tx) => tx.add(el), [el.id]);
        } else i.tx.commit(i.id ? [i.id] : []);
        this.tool = "select";
        break;
      }
    }
    this.pointerMove({ ...p });
    this.notify();
  }

  /** Esc while moving/resizing/creating restores the previous state. */
  cancelInteraction(): boolean {
    const i = this.interaction;
    this.interaction = { kind: "idle" };
    switch (i.kind) {
      case "move":
        i.tx?.cancel();
        break;
      case "resize":
        i.tx.cancel();
        break;
      case "create":
        i.tx?.cancel();
        break;
      case "marquee":
        this.scene.setSelection(i.base);
        break;
      case "idle":
        return false;
    }
    this.notify();
    return true;
  }

  private snapValue(v: number): number {
    return this.backtickHeld ? v : snap(v, GRID);
  }

  private updateMove(i: Extract<Interaction, { kind: "move" }>, screen: Point, world: Point) {
    if (!i.tx) {
      if (Math.hypot(screen.x - i.startScreen.x, screen.y - i.startScreen.y) < DRAG_THRESHOLD) return;
      i.tx = this.scene.begin(i.duplicate ? "Duplicate" : "Move");
      if (i.duplicate) {
        const originals = i.ids.map((id) => this.scene.get(id)!);
        const clones = cloneElements(originals, 0, 0);
        for (const c of clones) i.tx.add(c);
        i.ids = clones.map((c) => c.id);
        this.scene.setSelection(i.ids);
      }
      for (const id of i.ids) {
        const e = this.scene.get(id)!;
        i.origins.set(id, { x: e.x, y: e.y });
      }
    }
    const dx = this.snapValue(i.bounds0.x + world.x - i.start.x) - i.bounds0.x;
    const dy = this.snapValue(i.bounds0.y + world.y - i.start.y) - i.bounds0.y;
    for (const [id, o] of i.origins) i.tx.update(id, { x: o.x + dx, y: o.y + dy });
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
      i.tx.update(id, {
        x: nb.x + (o.x - b0.x) * sx,
        y: nb.y + (o.y - b0.y) * sy,
        w: Math.max(MIN_SIZE, o.w * sx),
        h: Math.max(MIN_SIZE, o.h * sy),
      });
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
      i.tx = this.scene.begin("Add rectangle");
      const el = makeRect({ x: i.start.x, y: i.start.y, w: 1, h: 1 });
      i.tx.add(el);
      i.id = el.id;
    }
    const a = { x: this.snapValue(i.start.x), y: this.snapValue(i.start.y) };
    const b = { x: this.snapValue(world.x), y: this.snapValue(world.y) };
    if (square) {
      const s = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
      b.x = a.x + Math.sign(b.x - a.x || 1) * s;
      b.y = a.y + Math.sign(b.y - a.y || 1) * s;
    }
    const r = rectFromPoints(a, b);
    i.tx.update(i.id!, { x: r.x, y: r.y, w: Math.max(MIN_SIZE, r.w), h: Math.max(MIN_SIZE, r.h) });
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

  deleteSelection() {
    if (!this.guard() || this.scene.selection.size === 0) return;
    const ids = [...this.scene.selection];
    this.scene.transact("Delete", (tx) => ids.forEach((id) => tx.remove(id)), []);
  }

  duplicate() {
    if (!this.guard() || this.scene.selection.size === 0) return;
    const clones = cloneElements(this.scene.selected(), DUPLICATE_OFFSET, DUPLICATE_OFFSET);
    this.scene.transact(
      "Duplicate",
      (tx) => clones.forEach((c) => tx.add(c)),
      clones.map((c) => c.id),
    );
  }

  selectAll() {
    this.scene.setSelection(this.scene.data.order.filter((id) => !this.scene.data.elements[id]!.locked));
  }

  copy(): boolean {
    const els = this.scene.selected();
    if (els.length === 0) return false;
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
    const d = DUPLICATE_OFFSET * this.pasteCount;
    const clones = cloneElements(clipboard.elements, d, d);
    this.scene.transact(
      "Paste",
      (tx) => clones.forEach((c) => tx.add(c)),
      clones.map((c) => c.id),
    );
    return true;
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
    this.scene.transact("Nudge", (tx) => sel.forEach((e) => tx.update(e.id, { x: e.x + dx, y: e.y + dy })));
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
    this.scene.transact("Reorder", (tx) => tx.setOrder(next));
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
    if (!this.guard()) return;
    const sel = this.scene.selected();
    if (sel.length === 0) return;
    this.scene.transact(label, (tx) => sel.forEach((e) => tx.update(e.id, patch(e))));
  }

  /** Esc: cancel gesture → back to selector → deselect → leave drawing/wireframe mode. */
  escape() {
    if (this.cancelInteraction()) return;
    if (this.tool !== "select") return this.setTool("select");
    if (this.scene.selection.size > 0) return this.scene.setSelection([]);
    if (this.mode !== "diagram") this.setMode("diagram");
  }

  // ---------------------------------------------------------------- keyboard
  /** Returns true if the key was handled (caller should preventDefault). */
  keyDown(e: KeyInput): boolean {
    const mod = isModPressed(e, this.mac);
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
        run: () => this.setMode("diagram"),
        label: "Exit mode",
      },
      // tools
      { id: "rect", key: "r", modes: shapeModes, run: () => this.setTool("rect"), label: "Rectangle" },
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
    for (const shift of [false, true]) {
      this.keymap.register(
        { id: "nudgeL", key: "ArrowLeft", shift, allowRepeat: true, when: has, run: nudge(-1, 0) },
        { id: "nudgeR", key: "ArrowRight", shift, allowRepeat: true, when: has, run: nudge(1, 0) },
        { id: "nudgeU", key: "ArrowUp", shift, allowRepeat: true, when: has, run: nudge(0, -1) },
        { id: "nudgeD", key: "ArrowDown", shift, allowRepeat: true, when: has, run: nudge(0, 1) },
      );
    }
  }
}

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
