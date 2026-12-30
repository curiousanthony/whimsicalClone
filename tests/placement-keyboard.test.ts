import { describe, expect, it } from "vitest";
import { Editor } from "../src/lib/canvas/editor";
import { Scene } from "../src/lib/canvas/scene";
import { digitOf } from "../src/lib/canvas/digits";
import { matches, type Binding } from "../src/lib/canvas/keyboard";

const P = (x: number, y: number) => ({
  x,
  y,
  button: 0,
  shiftKey: false,
  altKey: false,
  metaKey: false,
  ctrlKey: false,
});
function setup(mode: "diagram" | "wireframe" = "diagram") {
  const e = new Editor(new Scene(), { mac: true });
  e.setViewport(1400, 900);
  e.setCamera({ zoom: 1, ox: 0, oy: 0 });
  e.setMode(mode);
  return e;
}
function click(e: Editor, x: number, y: number) {
  e.pointerMove(P(x, y));
  e.pointerDown(P(x, y));
  e.pointerUp(P(x, y));
}

describe("placement hangs from the cursor's top-left (Whimsical)", () => {
  it.each([
    ["diagram", "rect"],
    ["diagram", "sticky"],
    ["wireframe", "rect"],
    ["wireframe", "wire:button"],
    ["wireframe", "wire:input"],
    ["wireframe", "wire:lorem"],
    ["wireframe", "frame:window"],
    ["diagram", "frame:iphone"],
    ["diagram", "icon:cloud"],
  ] as const)("%s %s: preview and placed element start at the cursor", (mode, tool) => {
    const e = setup(mode);
    e.setTool(tool);
    e.pointerMove(P(mode === "diagram" ? 504 : 503, mode === "diagram" ? 408 : 407));
    const g = e.placementGhost()!;
    expect(g).not.toBeNull();
    expect({ x: g.x, y: g.y }).toEqual({
      x: mode === "diagram" ? 504 : 503,
      y: mode === "diagram" ? 408 : 407,
    });
    const at = mode === "diagram" ? 504 : 503;
    const atY = mode === "diagram" ? 408 : 407;
    click(e, at, atY);
    const el = e.scene.ordered()[0]!;
    expect({ x: el.x, y: el.y }).toEqual({ x: at, y: atY });
  });
});

describe("digit shortcuts on French AZERTY and other layouts", () => {
  it("reads the digit from the typed character or the physical top-row key", () => {
    expect(digitOf({ key: "2" })).toBe(2);
    expect(digitOf({ key: "é", code: "Digit2" })).toBe(2);
    expect(digitOf({ key: "&", code: "Digit1" })).toBe(1);
    expect(digitOf({ key: "è", code: "Digit7" })).toBe(7);
    expect(digitOf({ key: "à", code: "Digit0" })).toBe(0);
    expect(digitOf({ key: "3", code: "Numpad3" })).toBe(3);
    expect(digitOf({ key: "é" })).toBe(2);
    expect(digitOf({ key: "-", code: "Digit6" })).toBe(6);
    expect(digitOf({ key: "é", code: "Digit2", altKey: true })).toBeNull();
    expect(digitOf({ key: "a", code: "KeyA" })).toBeNull();
  });

  const zoom = (k: string): Binding => ({ id: k, key: k, run: () => {} });
  const ev = (key: string, code?: string) => ({
    key,
    code,
    metaKey: false,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
  });
  it("zoom 0 / 1 / 2 also answer the unshifted AZERTY top row", () => {
    expect(matches(zoom("1"), ev("&", "Digit1"), "diagram", true)).toBe(true);
    expect(matches(zoom("2"), ev("é", "Digit2"), "diagram", true)).toBe(true);
    expect(matches(zoom("0"), ev("à", "Digit0"), "diagram", true)).toBe(true);
    expect(matches(zoom("1"), ev("1", "Digit1"), "diagram", true)).toBe(true);
    expect(matches(zoom("2"), ev("é", "Digit3"), "diagram", true)).toBe(false);
    // "-" keeps matching the character typed: the AZERTY 6 key, not the US minus position
    expect(matches(zoom("-"), ev(")", "Minus"), "diagram", true)).toBe(false);
  });

  it("zoom to content with the unshifted AZERTY & key", () => {
    const e = setup();
    e.scene.transact("x", () => {});
    const before = { ...e.camera };
    e.addRect?.({ x: 3000, y: 3000, w: 100, h: 100 });
    e.keyDown({ ...ev("&", "Digit1") });
    expect(e.camera).not.toEqual(before);
  });
});
