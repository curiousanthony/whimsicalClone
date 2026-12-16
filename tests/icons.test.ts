import { describe, expect, it } from "vitest";
import { Editor } from "../src/lib/canvas/editor";
import { Scene } from "../src/lib/canvas/scene";
import { ALL_ICON_NAMES, ICON_CATEGORIES, hasIcon, searchIcons } from "../src/lib/canvas/icons";
import { ICON_PATHS } from "../src/lib/canvas/icon-data";
import { parseBoard, sceneFromFile, serializeBoard } from "../src/lib/storage/format";
import type { IconElement } from "../src/lib/canvas/types";

const P = (x: number, y: number) => ({
  x,
  y,
  button: 0,
  shiftKey: false,
  altKey: false,
  metaKey: false,
  ctrlKey: false,
});
const key = (k: string, o: Partial<{ shiftKey: boolean }> = {}) => ({
  key: k,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  ...o,
});

describe("icons (Phase 8)", () => {
  it("bundles the whole Lucide set offline, and every category icon exists", () => {
    expect(ALL_ICON_NAMES.length).toBeGreaterThan(1500);
    for (const c of ICON_CATEGORIES) {
      expect(c.icons.length).toBeGreaterThan(10);
      for (const n of c.icons) expect(hasIcon(n), n).toBe(true);
    }
    for (const d of ICON_PATHS.cloud!) expect(d).toMatch(/^M/);
  });

  it("search puts the exact name first, then shorter matches", () => {
    expect(searchIcons("cloud")[0]).toBe("cloud");
    expect(searchIcons("arrow right")).toContain("arrow-right");
    expect(searchIcons("zzzz")).toEqual([]);
  });

  it("X opens the panel; a picked icon is placed centred on the click, selected, then back to Select", () => {
    const e = new Editor(new Scene(), { mac: true });
    e.setViewport(1200, 800);
    e.keyDown(key("x"));
    expect(e.tool).toBe("icons");
    e.pickIcon("cloud");
    expect(e.tool).toBe("icon:cloud");
    e.pointerDown(P(600, 400));
    e.pointerUp(P(600, 400));
    const el = e.scene.ordered().find((x) => x.type === "icon") as IconElement;
    expect(el).toMatchObject({ name: "cloud", variant: "colour", w: 48, h: 48 });
    expect(e.tool).toBe("select");
    expect([...e.scene.selection]).toEqual([el.id]);
    e.undo();
    expect(e.scene.ordered().some((x) => x.type === "icon")).toBe(false);
  });

  it("Esc drops an armed icon without placing it; the panel style applies to new icons", () => {
    const e = new Editor(new Scene(), { mac: true });
    e.setViewport(1200, 800);
    e.keyDown(key("x"));
    e.setIconVariant("outline");
    e.pickIcon("rocket");
    e.keyDown(key("Escape"));
    expect(e.tool).toBe("select");
    e.pointerDown(P(300, 300));
    e.pointerUp(P(300, 300));
    expect(e.scene.ordered()).toHaveLength(0);
    e.pickIcon("rocket");
    e.pointerDown(P(300, 300));
    e.pointerUp(P(300, 300));
    expect((e.scene.ordered()[0] as IconElement).variant).toBe("outline");
  });

  it("⇧X on a mind node attaches the icon, widens the node, and saving keeps it", () => {
    const e = new Editor(new Scene(), { mac: true });
    e.setViewport(1200, 800);
    e.keyDown(key("m"));
    e.pointerDown(P(200, 400));
    e.pointerUp(P(200, 400));
    e.setEditText("Plan");
    e.stopEditing();
    const id = [...e.scene.selection][0]!;
    const w0 = e.scene.get(id)!.w;
    expect(e.keyDown(key("X", { shiftKey: true }))).toBe(true);
    expect(e.editingId).toBeNull();
    expect(e.tool).toBe("icons");
    expect(e.iconTarget).toBe(id);
    e.pickIcon("rocket");
    const n = e.scene.get(id)!;
    expect(n.type === "mindnode" && n.icon).toBe("rocket");
    expect(n.w).toBeGreaterThan(w0);
    expect(e.tool).toBe("select");
    const text = serializeBoard({ id: "b", name: "m", createdAt: 0, modifiedAt: 0 }, e.scene.toJSON());
    const back = sceneFromFile(parseBoard(text));
    const m = Object.values(back.elements)[0]!;
    expect(m.type === "mindnode" && m.icon).toBe("rocket");
  });
});
