import { describe, expect, it } from "vitest";
import { Keymap, matches, type Binding, type KeyInput } from "../src/lib/canvas/keyboard";

const ev = (key: string, o: Partial<KeyInput> = {}): KeyInput => ({
  key,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  ...o,
});
const b = (key: string, o: Partial<Binding> = {}): Binding => ({ id: key, key, run: () => {}, ...o });

describe("keyboard layer (AZERTY: match the character typed)", () => {
  it("matches non-letter characters whatever Shift/⌥ was needed to type them", () => {
    // AZERTY: "0" is Shift+à, "-" is the 6 key, "]" is ⌥⇧)
    expect(matches(b("0"), ev("0", { shiftKey: true, code: "Digit0" }), "diagram", true)).toBe(true);
    expect(matches(b("-"), ev("-", { code: "Digit6" }), "diagram", true)).toBe(true);
    expect(matches(b("]"), ev("]", { altKey: true, shiftKey: true, code: "Minus" }), "diagram", true)).toBe(
      true,
    );
    // the key in the US "-" position types ")" on AZERTY: must NOT zoom out
    expect(matches(b("-"), ev(")", { code: "Minus" }), "diagram", true)).toBe(false);
  });

  it("matches letters by letter, with Shift significant", () => {
    // AZERTY "a" key sits on US "q": the letter typed wins
    expect(matches(b("a"), ev("a", { code: "KeyQ" }), "diagram", true)).toBe(true);
    expect(matches(b("q"), ev("a", { code: "KeyQ" }), "diagram", true)).toBe(false);
    expect(matches(b("z", { mod: true }), ev("z", { metaKey: true }), "diagram", true)).toBe(true);
    expect(matches(b("z", { mod: true }), ev("Z", { metaKey: true, shiftKey: true }), "diagram", true)).toBe(
      false,
    );
    expect(
      matches(
        b("z", { mod: true, shift: true }),
        ev("Z", { metaKey: true, shiftKey: true }),
        "diagram",
        true,
      ),
    ).toBe(true);
  });

  it("treats mod as ⌘ on Mac and Ctrl elsewhere", () => {
    expect(matches(b("d", { mod: true }), ev("d", { metaKey: true }), "diagram", true)).toBe(true);
    expect(matches(b("d", { mod: true }), ev("d", { ctrlKey: true }), "diagram", true)).toBe(false);
    expect(matches(b("d", { mod: true }), ev("d", { ctrlKey: true }), "diagram", false)).toBe(true);
  });

  it("is mode-aware and later registrations win", () => {
    const km = new Keymap();
    const hits: string[] = [];
    km.register(
      { id: "hex", key: "h", modes: ["diagram"], run: () => hits.push("enter-drawing") },
      { id: "marker", key: "h", modes: ["drawing"], run: () => hits.push("marker") },
    );
    km.handle(ev("h"), "diagram", true);
    km.handle(ev("h"), "drawing", true);
    expect(km.handle(ev("h"), "wireframe", true)).toBeNull();
    expect(hits).toEqual(["enter-drawing", "marker"]);
  });

  it("ignores auto-repeat unless allowed", () => {
    expect(matches(b("w"), ev("w", { repeat: true }), "diagram", true)).toBe(false);
    expect(matches(b("=", { allowRepeat: true }), ev("=", { repeat: true }), "diagram", true)).toBe(true);
  });
});
