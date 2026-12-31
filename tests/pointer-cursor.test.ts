import { afterEach, describe, expect, it, vi } from "vitest";
import { Editor } from "../src/lib/canvas/editor";
import { Scene } from "../src/lib/canvas/scene";
import { makeSection } from "../src/lib/canvas/elements";
import { makeWire, tooltipArrowHandlePos } from "../src/lib/canvas/wireframe";
import type { WireElement, WireKind } from "../src/lib/canvas/types";

const P = (x: number, y: number, metaKey = false) => ({
  x,
  y,
  button: 0,
  shiftKey: false,
  altKey: false,
  metaKey,
  ctrlKey: false,
});

function setup(kind: WireKind) {
  const e = new Editor(new Scene(), { mac: true });
  e.setViewport(1400, 900);
  e.setCamera({ zoom: 1, ox: 0, oy: 0 });
  e.setMode("wireframe");
  e.setTool("select");
  const el = makeWire(kind, { x: 300, y: 300, w: 160, h: 60 });
  e.scene.transact("Add", (tx) => tx.add(el));
  return { e, el };
}

function click(e: Editor, x: number, y: number, meta = false) {
  e.pointerDown(P(x, y, meta));
  e.pointerUp(P(x, y, meta));
}

describe("pointer cursor on canvas controls", () => {
  it("follows the current camera after wheel panning", () => {
    const { e } = setup("switch");
    e.pointerMove(P(380, 330));
    expect(e.cursor).toBe("pointer");
    e.handleWheel({
      x: 380,
      y: 330,
      deltaX: 500,
      deltaY: 0,
      deltaMode: 0,
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
    });
    expect(e.cursor).toBe("default");
    e.handleWheel({
      x: 380,
      y: 330,
      deltaX: -500,
      deltaY: 0,
      deltaMode: 0,
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
    });
    expect(e.cursor).toBe("pointer");
  });

  it.each(["checkbox", "radio", "switch"] as const)("matches click selection for a grouped %s", (kind) => {
    const { e, el } = setup(kind);
    const other = makeSection({ x: 700, y: 300, w: 200, h: 150 });
    e.scene.transact("Add", (tx) => tx.add(other));
    e.scene.transact("Group", (tx) => {
      tx.update(el.id, { groupIds: ["g"] });
      tx.update(other.id, { groupIds: ["g"] });
    });
    const x = el.x + 9;
    const y = el.y + el.h / 2;
    e.pointerMove(P(x, y));
    expect(e.cursor).toBe("default");
    click(e, x, y);
    expect(e.scene.selection.size).toBe(2);
    expect((e.scene.get(el.id) as WireElement).checked).toBe(el.checked);

    e.scene.setSelection([el.id]);
    expect(e.cursor).toBe("pointer");
    e.scene.setSelection([el.id, other.id]);
    expect(e.cursor).toBe("default");

    e.scene.setSelection([]);
    e.pointerMove(P(x, y, true));
    expect(e.cursor).toBe("pointer");
    click(e, x, y, true);
    expect((e.scene.get(el.id) as WireElement).state).not.toBe(el.state);
  });

  it("matches click selection when Shift is held", () => {
    const { e, el } = setup("checkbox");
    const other = makeSection({ x: 700, y: 300, w: 200, h: 150 });
    e.scene.transact("Group", (tx) => {
      tx.add(other);
      tx.update(el.id, { groupIds: ["g"] });
      tx.update(other.id, { groupIds: ["g"] });
    });
    const x = el.x + 9;
    const y = el.y + el.h / 2;
    const shifted = { ...P(x, y, true), shiftKey: true };

    e.pointerMove(shifted);
    expect(e.cursor).toBe("pointer");
    e.pointerDown(shifted);
    e.pointerUp(shifted);
    expect((e.scene.get(el.id) as WireElement).checked).toBe(true);

    // Shift-clicking the selected checkbox deselects it without toggling.
    e.pointerMove(shifted);
    expect(e.cursor).toBe("default");
    e.pointerDown(shifted);
    e.pointerUp(shifted);
    expect(e.scene.selection.size).toBe(0);
    expect((e.scene.get(el.id) as WireElement).checked).toBe(true);

    e.scene.setSelection([other.id]);
    e.pointerMove(shifted);
    expect(e.cursor).toBe("default");
    e.pointerDown(shifted);
    e.pointerUp(shifted);
    expect(e.scene.selection.size).toBe(2);
    expect((e.scene.get(el.id) as WireElement).checked).toBe(true);
  });

  it("matches the tooltip arrow handle's hit area", () => {
    const { e, el } = setup("tooltip");
    e.scene.setSelection([el.id]);
    const h = tooltipArrowHandlePos(el);
    e.pointerMove(P(h.x, h.y + 11));
    expect(e.cursor).toBe("pointer");
    e.pointerDown(P(h.x, h.y + 11));
    expect(e.interactionKind).toBe("wire-tooltip-arrow");
  });
});

describe("native pointer cursor preference", () => {
  let cleanup: (() => void) | undefined;
  afterEach(() => {
    cleanup?.();
    cleanup = undefined;
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("queues toggles and ignores responses older than native menu changes", async () => {
    vi.resetModules();
    let state = { enabled: true, revision: 0 };
    let fail = false;
    const delayed: (() => void)[] = [];
    const win = new EventTarget() as EventTarget & Record<string, unknown>;
    const emit = () => win.dispatchEvent(new CustomEvent("whimsy-pointer-cursor", { detail: { ...state } }));
    const flip = () => {
      state = { enabled: !state.enabled, revision: state.revision + 1 };
    };
    win.__TAURI_INTERNALS__ = {
      invoke: async (cmd: string, args?: { enabled?: boolean }) => {
        if (cmd === "pointer_cursor_get") return { ...state };
        if (fail) throw new Error("save failed");
        if (cmd === "pointer_cursor_toggle") flip();
        else if (cmd === "pointer_cursor_set")
          state = { enabled: !!args?.enabled, revision: state.revision + 1 };
        else throw new Error(cmd);
        const response = { ...state };
        await new Promise<void>((resolve) => delayed.push(resolve));
        return response;
      },
    };
    vi.stubGlobal("window", win);
    vi.stubGlobal("document", { documentElement: { dataset: {} as Record<string, string> } });
    const m = await import("../src/lib/pointerCursor");
    const { get } = await import("svelte/store");
    cleanup = m.installPointerCursor();
    await vi.waitFor(() => expect(document.documentElement.dataset.pointerCursor).toBe("on"));

    const first = m.togglePointerCursor();
    const second = m.togglePointerCursor();
    await vi.waitFor(() => expect(delayed.length).toBe(1));
    expect(state.enabled).toBe(false);
    delayed.shift()!();
    await first;
    expect(get(m.pointerCursor)).toBe(false);

    await vi.waitFor(() => expect(delayed.length).toBe(1));
    expect(state.enabled).toBe(true);
    flip();
    emit();
    expect(get(m.pointerCursor)).toBe(false);
    delayed.shift()!();
    await second;
    expect(get(m.pointerCursor)).toBe(false);
    expect(document.documentElement.dataset.pointerCursor).toBe("off");

    fail = true;
    await expect(m.togglePointerCursor()).rejects.toThrow("save failed");
    fail = false;
    const third = m.togglePointerCursor();
    await vi.waitFor(() => expect(delayed.length).toBe(1));
    delayed.shift()!();
    await third;
    expect(get(m.pointerCursor)).toBe(true);
  });
});
