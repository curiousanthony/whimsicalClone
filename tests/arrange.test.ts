import { describe, expect, it } from "vitest";
import { Editor } from "../src/lib/canvas/editor";
import { Scene } from "../src/lib/canvas/scene";
import { makeConnector, makeShape } from "../src/lib/canvas/elements";
import {
  align,
  distribute,
  normaliseUrl,
  pasteStyle,
  copyStyle,
  setLink,
  snapToGrid,
  tidyUp,
  wrapInSection,
  type UiRequest,
} from "../src/lib/canvas/arrange";
import { buildCommands, filterCommands, formatBinding } from "../src/lib/canvas/commands";
import type { BoardElement } from "../src/lib/canvas/types";

const key = (k: string, o: Partial<{ shiftKey: boolean; altKey: boolean; metaKey: boolean }> = {}) => ({
  key: k,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  ...o,
});

function setup(...els: BoardElement[]) {
  const e = new Editor(new Scene(), { mac: true });
  e.setViewport(1400, 900);
  e.scene.transact("seed", (tx) => {
    for (const el of els) tx.add(el);
  });
  return e;
}
const box = (x: number, y: number, w = 120, h = 60) => makeShape("rect", { x, y, w, h });
const get = (e: Editor, id: string) => e.scene.get(id)!;

describe("arrange (Phase 9)", () => {
  it("aligns left / centre / bottom to the selection's own bounds, in one undo step", () => {
    const a = box(100, 100),
      b = box(300, 220, 200, 80);
    const e = setup(a, b);
    e.scene.setSelection([a.id, b.id]);
    align(e, "left");
    expect(get(e, b.id).x).toBe(100);
    align(e, "center");
    expect(get(e, a.id).x + 60).toBe(get(e, b.id).x + 100);
    align(e, "bottom");
    expect(get(e, a.id).y + 60).toBe(300);
    e.undo();
    e.undo();
    e.undo();
    expect(get(e, b.id).x).toBe(300);
  });

  it("distributes horizontally with equal gaps, keeping the outer shapes", () => {
    const a = box(0, 0, 100),
      b = box(130, 0, 100),
      c = box(600, 0, 100);
    const e = setup(a, b, c);
    e.scene.setSelection([a.id, b.id, c.id]);
    distribute(e, "h");
    expect(get(e, a.id).x).toBe(0);
    expect(get(e, c.id).x).toBe(600);
    expect(get(e, b.id).x).toBe(300);
  });

  it("wraps the selection in a section with padding, behind it", () => {
    const a = box(100, 100),
      b = box(300, 200);
    const e = setup(a, b);
    e.scene.setSelection([a.id, b.id]);
    wrapInSection(e);
    const sec = e.scene.ordered().find((x) => x.type === "section")!;
    expect(sec).toBeTruthy();
    expect(sec.x).toBeLessThan(100);
    expect(sec.x + sec.w).toBeGreaterThan(420);
    expect(e.scene.data.order.indexOf(sec.id)).toBeLessThan(e.scene.data.order.indexOf(a.id));
  });

  it("snaps positions to the grid", () => {
    const a = box(103, 97);
    const e = setup(a);
    e.scene.setSelection([a.id]);
    snapToGrid(e);
    expect(get(e, a.id).x % 4).toBe(0);
    expect(get(e, a.id).y % 4).toBe(0);
  });

  it("copies and pastes style between shapes", () => {
    const a = box(0, 0),
      b = box(200, 0);
    a.style = { ...a.style, fill: "#ffd1dc", stroke: "#e11d48" };
    const e = setup(a, b);
    e.scene.setSelection([a.id]);
    copyStyle(e);
    e.scene.setSelection([b.id]);
    pasteStyle(e);
    expect(get(e, b.id).style.fill).toBe("#ffd1dc");
    expect(get(e, b.id).style.stroke).toBe("#e11d48");
  });

  it("links: adds https, mailto for emails, removes on empty", () => {
    expect(normaliseUrl("whimsical.com")).toBe("https://whimsical.com");
    expect(normaliseUrl("a@b.fr")).toBe("mailto:a@b.fr");
    expect(normaliseUrl("http://x.y")).toBe("http://x.y");
    const a = box(0, 0);
    const e = setup(a);
    e.scene.setSelection([a.id]);
    setLink(e, "whimsical.com");
    expect(get(e, a.id).link).toBe("https://whimsical.com");
    setLink(e, "");
    expect(get(e, a.id).link).toBeUndefined();
  });

  it("Layout tidies a flowchart into left-to-right columns by longest path", () => {
    const a = box(500, 400),
      b = box(40, 40),
      c = box(900, 100),
      d = box(200, 600);
    const end = (el: BoardElement) => ({ id: el.id, side: null, x: el.x, y: el.y });
    const e = setup(
      a,
      b,
      c,
      d,
      makeConnector(end(a), end(b)),
      makeConnector(end(b), end(c)),
      makeConnector(end(a), end(d)),
      makeConnector(end(d), end(c)),
    );
    expect(tidyUp(e)).toBe(4);
    const [A, B, C, D] = [a, b, c, d].map((x) => get(e, x.id));
    expect(B!.x).toBeGreaterThan(A!.x);
    expect(D!.x).toBe(B!.x);
    expect(C!.x).toBeGreaterThan(B!.x);
    expect(Math.abs(B!.y - D!.y)).toBeGreaterThanOrEqual(60);
    // nothing connected: nothing to do
    expect(tidyUp(setup(box(0, 0), box(300, 0)))).toBe(0);
  });

  it("keyboard: ⌥A aligns, ⌘K / ? / K / ⌘J ask the board UI", () => {
    const a = box(100, 100),
      b = box(300, 220);
    const e = setup(a, b);
    const asked: UiRequest[] = [];
    e.onUi = (r) => asked.push(r);
    e.scene.setSelection([a.id, b.id]);
    e.keyDown(key("a", { altKey: true }));
    expect(get(e, b.id).x).toBe(100);
    e.keyDown(key("k", { metaKey: true }));
    e.keyDown(key("?", { shiftKey: true }));
    e.keyDown(key("k"));
    e.keyDown(key("j", { metaKey: true }));
    expect(asked).toEqual(["commands", "shortcuts", "link", "search"]);
  });

  it("command list: every labelled shortcut once, formatted for Mac and PC, searchable", () => {
    expect(formatBinding({ key: "z", mod: true, shift: true }, true)).toBe("⇧⌘Z");
    expect(formatBinding({ key: "z", mod: true, shift: true }, false)).toBe("Ctrl+Shift+Z");
    const list = buildCommands(setup());
    const labels = list.map((c) => c.label);
    expect(new Set(labels).size).toBe(labels.length);
    for (const l of ["Undo", "Align left", "Wrap in section", "Command menu"]) expect(labels).toContain(l);
    expect(filterCommands(list, "align le")[0]!.label).toBe("Align left");
  });
});
