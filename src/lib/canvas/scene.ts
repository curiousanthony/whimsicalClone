import type { BoardElement, ConnectorElement, ElementId, SceneData } from "./types";
import { connectorLayout } from "./connectors";
import { normalizeScene } from "./elements";
import { unionRects } from "./geometry";
import type { Rect } from "./types";

export interface Change {
  id: ElementId;
  before: BoardElement | null;
  after: BoardElement | null;
}

export interface HistoryEntry {
  label: string;
  changes: Change[];
  orderBefore: ElementId[] | null;
  orderAfter: ElementId[] | null;
  selectionBefore: ElementId[];
  selectionAfter: ElementId[];
}

/** Patch for any element type (checked loosely: callers know the element's type). */
export type ElementPatch = Partial<Omit<ConnectorElement, "id" | "type">> & Record<string, unknown>;

const HISTORY_LIMIT = 500;

/**
 * Records the "before" state of everything it touches, applying edits to the scene immediately.
 * `commit` turns the recorded diff into one undo step; `cancel` restores the before state.
 */
export class Transaction {
  private befores = new Map<ElementId, BoardElement | null>();
  private orderBefore: ElementId[] | null = null;
  private readonly selectionBefore: ElementId[];
  private done = false;

  constructor(
    private readonly scene: Scene,
    readonly label: string,
  ) {
    this.selectionBefore = [...scene.selection];
  }

  private touch(id: ElementId) {
    if (!this.befores.has(id)) this.befores.set(id, this.scene.data.elements[id] ?? null);
  }

  private touchOrder() {
    if (!this.orderBefore) this.orderBefore = [...this.scene.data.order];
  }

  add(el: BoardElement, index?: number): void {
    this.assertOpen();
    if (this.scene.data.elements[el.id]) throw new Error(`Element ${el.id} already exists`);
    this.touch(el.id);
    this.touchOrder();
    this.scene.data.elements[el.id] = el;
    const order = this.scene.data.order;
    if (index === undefined || index >= order.length) order.push(el.id);
    else order.splice(Math.max(0, index), 0, el.id);
    this.scene.connCache = null;
    if (el.type === "connector") this.relayoutConnector(el.id);
    this.scene.markDirty();
  }

  update(id: ElementId, patch: ElementPatch): void {
    this.assertOpen();
    const cur = this.scene.data.elements[id];
    if (!cur) return;
    this.touch(id);
    const next = { ...cur, ...patch } as BoardElement;
    this.scene.data.elements[id] = next;
    if (next.type === "connector") {
      if ("start" in patch || "end" in patch || "routing" in patch) this.relayoutConnector(id);
    } else if (cur.x !== next.x || cur.y !== next.y || cur.w !== next.w || cur.h !== next.h) {
      for (const cid of this.scene.connectorsOf(id)) this.relayoutConnector(cid);
    }
    this.scene.markDirty();
  }

  /** Re-routes a connector after one of its ends or attached elements changed. */
  relayoutConnector(id: ElementId): void {
    const c = this.scene.data.elements[id];
    if (!c || c.type !== "connector") return;
    this.touch(id);
    this.scene.data.elements[id] = { ...c, ...connectorLayout(c, this.scene.data.elements) };
  }

  remove(id: ElementId): void {
    this.assertOpen();
    if (!this.scene.data.elements[id]) return;
    this.touch(id);
    this.touchOrder();
    delete this.scene.data.elements[id];
    this.scene.connCache = null;
    const i = this.scene.data.order.indexOf(id);
    if (i >= 0) this.scene.data.order.splice(i, 1);
    this.scene.selection.delete(id);
    this.scene.markDirty();
  }

  setOrder(order: ElementId[]): void {
    this.assertOpen();
    this.touchOrder();
    this.scene.data.order = [...order];
    this.scene.markDirty();
  }

  get isOpen(): boolean {
    return !this.done;
  }

  commit(selectionAfter?: ElementId[]): HistoryEntry | null {
    this.assertOpen();
    this.done = true;
    if (selectionAfter) this.scene.setSelection(selectionAfter);
    const changes: Change[] = [];
    for (const [id, before] of this.befores) {
      const after = this.scene.data.elements[id] ?? null;
      if (before === after) continue;
      if (before && after && JSON.stringify(before) === JSON.stringify(after)) continue;
      changes.push({ id, before, after });
    }
    const orderAfter = this.orderBefore ? [...this.scene.data.order] : null;
    const orderChanged = !!this.orderBefore && this.orderBefore.join("\u0000") !== orderAfter!.join("\u0000");
    this.scene.endTransaction(this);
    if (changes.length === 0 && !orderChanged) return null;
    const entry: HistoryEntry = {
      label: this.label,
      changes,
      orderBefore: orderChanged ? this.orderBefore : null,
      orderAfter: orderChanged ? orderAfter : null,
      selectionBefore: this.selectionBefore,
      selectionAfter: [...this.scene.selection],
    };
    this.scene.pushHistory(entry);
    return entry;
  }

  cancel(): void {
    this.assertOpen();
    this.done = true;
    for (const [id, before] of this.befores) {
      if (before) this.scene.data.elements[id] = before;
      else delete this.scene.data.elements[id];
    }
    if (this.orderBefore) this.scene.data.order = this.orderBefore;
    this.scene.connCache = null;
    this.scene.setSelection(this.selectionBefore);
    this.scene.endTransaction(this);
    this.scene.markDirty();
  }

  private assertOpen() {
    if (this.done) throw new Error("Transaction already finished");
  }
}

type Listener = () => void;

/** The board's elements, paint order, selection and undo/redo history. Framework-free. */
export class Scene {
  data: SceneData;
  selection = new Set<ElementId>();
  /** Increments on every content change (used for autosave and thumbnails). */
  revision = 0;
  /** @internal ids of connectors, rebuilt lazily after the element set changes */
  connCache: ElementId[] | null = null;
  private undoStack: HistoryEntry[] = [];
  private redoStack: HistoryEntry[] = [];
  private listeners = new Set<Listener>();
  private openTx: Transaction | null = null;
  private notifyQueued = false;

  constructor(data?: SceneData) {
    this.data = data ? normalizeScene(structuredClone(data)) : { elements: {}, order: [] };
    // drop dangling ids defensively
    this.data.order = this.data.order.filter((id) => this.data.elements[id]);
    for (const id of Object.keys(this.data.elements))
      if (!this.data.order.includes(id)) this.data.order.push(id);
  }

  // ---- reads
  get(id: ElementId): BoardElement | undefined {
    return this.data.elements[id];
  }
  /** Connectors attached to element `id`. */
  connectorsOf(id: ElementId): ElementId[] {
    const out: ElementId[] = [];
    this.connCache ??= this.data.order.filter((cid) => this.data.elements[cid]?.type === "connector");
    for (const cid of this.connCache) {
      const c = this.data.elements[cid];
      if (c?.type === "connector" && (c.start.id === id || c.end.id === id)) out.push(cid);
    }
    return out;
  }
  get size(): number {
    return this.data.order.length;
  }
  /** Elements back to front. */
  ordered(): BoardElement[] {
    return this.data.order.map((id) => this.data.elements[id]!);
  }
  selected(): BoardElement[] {
    return this.data.order.filter((id) => this.selection.has(id)).map((id) => this.data.elements[id]!);
  }
  bounds(ids?: Iterable<ElementId>): Rect | null {
    const list = ids
      ? [...ids].map((id) => this.data.elements[id]).filter((e): e is BoardElement => !!e)
      : this.ordered();
    return unionRects(list);
  }
  toJSON(): SceneData {
    return structuredClone({ elements: this.data.elements, order: this.data.order });
  }

  // ---- writes
  begin(label: string): Transaction {
    if (this.openTx?.isOpen) throw new Error(`Transaction "${this.openTx.label}" still open`);
    this.openTx = new Transaction(this, label);
    return this.openTx;
  }

  /** Run `fn` in a transaction and commit it as one undo step. */
  transact(label: string, fn: (tx: Transaction) => void, selectionAfter?: ElementId[]): HistoryEntry | null {
    const tx = this.begin(label);
    try {
      fn(tx);
    } catch (e) {
      tx.cancel();
      throw e;
    }
    return tx.commit(selectionAfter);
  }

  get inTransaction(): boolean {
    return !!this.openTx?.isOpen;
  }

  setSelection(ids: Iterable<ElementId>): void {
    const next = new Set([...ids].filter((id) => this.data.elements[id]));
    if (next.size === this.selection.size && [...next].every((id) => this.selection.has(id))) return;
    this.selection = next;
    this.notify();
  }

  // ---- history
  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }
  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }
  get historySize(): number {
    return this.undoStack.length;
  }

  undo(): boolean {
    if (this.inTransaction) return false;
    const e = this.undoStack.pop();
    if (!e) return false;
    this.apply(e, "before");
    this.redoStack.push(e);
    return true;
  }

  redo(): boolean {
    if (this.inTransaction) return false;
    const e = this.redoStack.pop();
    if (!e) return false;
    this.apply(e, "after");
    this.undoStack.push(e);
    return true;
  }

  clearHistory(): void {
    this.undoStack = [];
    this.redoStack = [];
  }

  private apply(e: HistoryEntry, side: "before" | "after") {
    for (const c of e.changes) {
      const el = c[side];
      if (el) this.data.elements[c.id] = el;
      else delete this.data.elements[c.id];
    }
    this.connCache = null;
    const order = side === "before" ? e.orderBefore : e.orderAfter;
    if (order) this.data.order = [...order];
    this.selection = new Set(
      (side === "before" ? e.selectionBefore : e.selectionAfter).filter((id) => this.data.elements[id]),
    );
    this.markDirty();
  }

  /** @internal */
  pushHistory(e: HistoryEntry) {
    this.undoStack.push(e);
    if (this.undoStack.length > HISTORY_LIMIT) this.undoStack.shift();
    this.redoStack = [];
  }
  /** @internal */
  endTransaction(tx: Transaction) {
    if (this.openTx === tx) this.openTx = null;
    this.notify();
  }
  /** @internal */
  markDirty() {
    this.revision++;
    this.notify();
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private notify() {
    if (this.notifyQueued) return;
    this.notifyQueued = true;
    queueMicrotask(() => {
      this.notifyQueued = false;
      for (const l of this.listeners) l();
    });
  }
}
