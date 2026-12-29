import {
  DEFAULT_RECENT_ICONS,
  WHIMSICAL_ICON_CATEGORIES,
  hasIcon,
  searchIcons,
} from "../src/lib/canvas/icons";
import { WHIMSICAL_COLORS } from "../src/lib/canvas/style";
import { WIRE_BUTTON_SIZE_ORDER, WIRE_BUTTON_SIZES } from "../src/lib/canvas/wireframe";
import { describe, expect, it } from "vitest";
import { Editor } from "../src/lib/canvas/editor";
import { textWidth } from "../src/lib/canvas/text";
import { Scene } from "../src/lib/canvas/scene";
import {
  DEFAULT_MOBILE_TAB_ICONS,
  WIRE_SIZES,
  activeTabOf,
  addTabPatch,
  avatarShapeOf,
  buttonIconPatch,
  avatarSizePatch,
  buttonSizePatch,
  buttonVariant,
  fitWidth,
  isWireDisabled,
  makeWire,
  removeTabPatch,
  tabIconAt,
  tabNamesOf,
  tableColsPatch,
  tableRowsPatch,
  wireSizeOf,
  wireVisualRect,
  wireStateOf,
} from "../src/lib/canvas/wireframe";
import { parseBoard, sceneFromFile, serializeBoard } from "../src/lib/storage/format";
import type { WireElement } from "../src/lib/canvas/types";

describe("wireframe component props (Whimsical parity)", () => {
  it("resolves legacy WireElements without new optional fields cleanly", () => {
    const legacyBtn = makeWire("button", { x: 0, y: 0, w: 88, h: 40 });
    delete legacyBtn.variant;
    delete legacyBtn.size;
    delete legacyBtn.disabled;
    delete legacyBtn.state;
    expect(buttonVariant(legacyBtn)).toBe("solid");
    // Button style is only `variant`. A leftover `checked` flag no longer changes the style.
    expect(buttonVariant({ ...legacyBtn, checked: false })).toBe("solid");
    expect(buttonVariant({ ...legacyBtn, variant: "outline" })).toBe("outline");
    expect(wireSizeOf(legacyBtn)).toBe("m");
    expect(wireStateOf(legacyBtn)).toBe("normal");
    expect(isWireDisabled(legacyBtn)).toBe(false);

    const legacyTabs = makeWire("tabs", { x: 0, y: 0, w: 336, h: 40 });
    delete legacyTabs.activeTab;
    expect(activeTabOf(legacyTabs)).toBe(0);

    const legacyAvatar = makeWire("avatar", { x: 0, y: 0, w: 48, h: 48 });
    expect(avatarShapeOf(legacyAvatar)).toBe("circle");
  });

  it("button supports Solid / Outline / Text variants, S / M / L sizes, icons, and Disabled state", () => {
    const btn = makeWire("button", { x: 10, y: 20, w: 88, h: 40 });
    expect(buttonVariant(btn)).toBe("solid");
    const outline: WireElement = { ...btn, variant: "outline", checked: false };
    expect(buttonVariant(outline)).toBe("outline");
    const ghost: WireElement = { ...btn, variant: "text", checked: false };
    expect(buttonVariant(ghost)).toBe("text");

    const sm = { ...btn, ...buttonSizePatch(btn, "s") };
    expect(sm.h).toBe(32);
    expect(sm.font.size).toBe(13);
    const lg = { ...btn, ...buttonSizePatch(btn, "l") };
    expect(lg.h).toBe(48);
    expect(lg.font.size).toBe(16);

    const dis: WireElement = { ...btn, disabled: true, state: "disabled" };
    expect(isWireDisabled(dis)).toBe(true);
    expect(wireStateOf(dis)).toBe("disabled");

    const withIcon: WireElement = { ...btn, icon: "arrow-right", iconSide: "right" };
    const grown = fitWidth(withIcon, "Continue to checkout");
    expect(grown).not.toBeNull();
    expect(grown!).toBeGreaterThan(btn.w);
  });

  it("tabs-mobile has Whimsical defaults, active tab switching, and add/remove tab bounds (2..6)", () => {
    const mt = makeWire("tabs-mobile", { x: 0, y: 0, ...WIRE_SIZES["tabs-mobile"] });
    expect(mt.w).toBe(392);
    expect(mt.h).toBe(56);
    expect(tabNamesOf(mt)).toEqual(["Home", "Search", "Alerts", "Profile"]);
    expect(mt.showIcons).toBe(true);
    expect(mt.tabIcons).toEqual([...DEFAULT_MOBILE_TAB_ICONS.slice(0, 4)]);
    expect(activeTabOf(mt)).toBe(0);

    // add tabs up to 6
    let cur = mt;
    cur = { ...cur, ...addTabPatch(cur) };
    expect(tabNamesOf(cur)).toHaveLength(5);
    expect(tabIconAt(cur, 4)).toBe("heart");
    cur = { ...cur, ...addTabPatch(cur) };
    expect(tabNamesOf(cur)).toHaveLength(6);
    expect(addTabPatch(cur)).toEqual({});

    // activeTab clamps when removing tabs down to 2
    cur = { ...cur, activeTab: 5 };
    expect(activeTabOf(cur)).toBe(5);
    cur = { ...cur, ...removeTabPatch(cur) };
    expect(tabNamesOf(cur)).toHaveLength(5);
    expect(cur.activeTab).toBe(4);
    for (let i = 0; i < 4; i++) cur = { ...cur, ...removeTabPatch(cur) };
    expect(tabNamesOf(cur)).toHaveLength(2);
    expect(removeTabPatch(cur)).toEqual({});
  });

  it("tabs-vertical grows/shrinks height when adding/removing tabs", () => {
    const vt = makeWire("tabs-vertical", { x: 0, y: 0, ...WIRE_SIZES["tabs-vertical"] });
    expect(tabNamesOf(vt)).toHaveLength(4);
    const added = { ...vt, ...addTabPatch(vt) };
    expect(tabNamesOf(added)).toHaveLength(5);
    expect(added.h).toBeGreaterThan(vt.h);
    const removed = { ...added, ...removeTabPatch(added) };
    expect(tabNamesOf(removed)).toHaveLength(4);
    expect(removed.h).toBeLessThan(added.h);
  });

  it("avatar size and table cols/rows patches behave cleanly", () => {
    expect(avatarSizePatch("s")).toEqual({ size: "s", w: 32, h: 32 });
    expect(avatarSizePatch("l")).toEqual({ size: "l", w: 64, h: 64 });

    const tbl = makeWire("table", { x: 0, y: 0, ...WIRE_SIZES.table });
    const moreCols = { ...tbl, ...tableColsPatch(tbl, 1) };
    expect(moreCols.text).toBe("Name, Role, Status, Col 4");
    const fewerCols = { ...moreCols, ...tableColsPatch(moreCols, -1) };
    expect(fewerCols.text).toBe("Name, Role, Status");

    const moreRows = { ...tbl, ...tableRowsPatch(tbl, 1) };
    expect(moreRows.h).toBeGreaterThan(tbl.h);
    const fewerRows = { ...moreRows, ...tableRowsPatch(moreRows, -1) };
    expect(fewerRows.h).toBeLessThan(moreRows.h);
  });

  it("persists all new wireframe props through save/load and supports undo/redo", () => {
    const btn = makeWire("button", { x: 100, y: 100, w: 88, h: 40 });
    const mt = makeWire("tabs-mobile", { x: 100, y: 200, ...WIRE_SIZES["tabs-mobile"] });
    const inp = makeWire("input", { x: 100, y: 300, ...WIRE_SIZES.input });
    const dd = makeWire("dropdown", { x: 100, y: 360, ...WIRE_SIZES.dropdown });
    const e = new Editor(
      new Scene({
        elements: { [btn.id]: btn, [mt.id]: mt, [inp.id]: inp, [dd.id]: dd },
        order: [btn.id, mt.id, inp.id, dd.id],
      }),
      { mac: true },
    );
    e.setViewport(1280, 800);

    e.scene.setSelection([btn.id]);
    e.updateSelected("Disabled", () => ({
      disabled: true,
      state: "disabled",
      variant: "outline",
      checked: false,
      icon: "arrow-right",
      iconSide: "right",
      size: "l",
    }));
    expect(isWireDisabled(e.scene.get(btn.id) as WireElement)).toBe(true);
    // undo restores enabled solid button
    e.undo();
    expect(isWireDisabled(e.scene.get(btn.id) as WireElement)).toBe(false);
    expect(buttonVariant(e.scene.get(btn.id) as WireElement)).toBe("solid");
    // redo re-applies
    e.redo();
    expect(isWireDisabled(e.scene.get(btn.id) as WireElement)).toBe(true);

    e.scene.setSelection([mt.id]);
    e.updateSelected("Active tab", () => ({ activeTab: 2, showIcons: true }));
    e.scene.setSelection([inp.id]);
    e.updateSelected("State", () => ({ state: "error", icon: "mail" }));
    e.scene.setSelection([dd.id]);
    e.updateSelected("Open", () => ({ open: true }));

    const file = serializeBoard({ id: "b1", name: "Props", createdAt: 0, modifiedAt: 0 }, e.scene.toJSON());
    const restored = sceneFromFile(parseBoard(file));
    const rBtn = restored.elements[btn.id] as WireElement;
    const rMt = restored.elements[mt.id] as WireElement;
    const rInp = restored.elements[inp.id] as WireElement;
    const rDd = restored.elements[dd.id] as WireElement;

    expect(rBtn.disabled).toBe(true);
    expect(rBtn.variant).toBe("outline");
    expect(rBtn.icon).toBe("arrow-right");
    expect(rBtn.iconSide).toBe("right");
    expect(rBtn.size).toBe("l");
    expect(rMt.kind).toBe("tabs-mobile");
    expect(rMt.activeTab).toBe(2);
    expect(rMt.tabIcons).toEqual(["house", "search", "bell", "user"]);
    expect(rInp.state).toBe("error");
    expect(rInp.icon).toBe("mail");
    expect(rDd.open).toBe(true);
  });

  it("falls back to the medium preset when a saved size is unknown", () => {
    const btn = makeWire("button", { x: 0, y: 0, w: 88, h: 40 });
    expect(wireSizeOf({ ...btn, size: "mega" as WireElement["size"] })).toBe("m");
    expect(avatarShapeOf({ ...btn, avatarShape: "hex" as WireElement["avatarShape"] })).toBe("circle");
  });

  it("keeps the highlighted tab when adding a tab after an out-of-range activeTab", () => {
    const tabs = makeWire("tabs", { x: 0, y: 0, w: 336, h: 40 }, { text: "One, Two, Three", activeTab: 8 });
    expect(activeTabOf(tabs)).toBe(2);
    const patch = addTabPatch(tabs);
    const next = { ...tabs, ...patch };
    expect(tabNamesOf(next)).toHaveLength(4);
    expect(activeTabOf(next)).toBe(2);
  });

  it("grows a long button label enough for a newly added icon", () => {
    const btn = makeWire("button", { x: 0, y: 0, w: 150, h: 40 }, { text: "Continue to checkout" });
    const patch = buttonIconPatch(btn, "arrow-right");
    expect(patch.icon).toBe("arrow-right");
    const needed = Math.ceil(textWidth(btn.text || " ", btn.font)) + 52;
    expect(patch.w).toBeGreaterThanOrEqual(needed);
    const wide = { ...btn, w: 400 };
    expect(buttonIconPatch(wide, "arrow-right").w).toBe(400);
    expect(buttonIconPatch(btn, undefined)).toEqual({ icon: undefined });
  });

  it("includes an open dropdown menu in the painted bounds", () => {
    const dd = makeWire("dropdown", { x: 10, y: 20, w: 200, h: 40 });
    expect(wireVisualRect(dd).h).toBe(40);
    const open = { ...dd, open: true };
    // 4 px gap + 3 default options × 30 px + 8 px menu padding
    expect(wireVisualRect(open)).toEqual({ x: 10, y: 20, w: 200, h: 40 + 4 + 3 * 30 + 8 });
    expect(wireVisualRect({ ...open, disabled: true }).h).toBe(40);
  });
});

describe("Whimsical button sizes, colours, and full icon picker data", () => {
  it("supports all six Whimsical button sizes XS..XXL with strictly increasing proportions", () => {
    expect(WIRE_BUTTON_SIZE_ORDER).toEqual(["xs", "s", "m", "l", "xl", "xxl"]);
    for (let i = 1; i < WIRE_BUTTON_SIZE_ORDER.length; i++) {
      const prev = WIRE_BUTTON_SIZES[WIRE_BUTTON_SIZE_ORDER[i - 1]!];
      const curr = WIRE_BUTTON_SIZES[WIRE_BUTTON_SIZE_ORDER[i]!];
      expect(curr.h).toBeGreaterThan(prev.h);
      expect(curr.minW).toBeGreaterThan(prev.minW);
      expect(curr.font).toBeGreaterThan(prev.font);
      expect(curr.icon).toBeGreaterThan(prev.icon);
    }
    const b = makeWire("button", { x: 0, y: 0, w: 88, h: 40 });
    expect(buttonSizePatch(b, "xs").h).toBe(24);
    expect(buttonSizePatch(b, "xxl").h).toBe(68);
  });

  it("exposes Whimsical's 15 named swatches", () => {
    expect(WHIMSICAL_COLORS).toHaveLength(15);
    expect(WHIMSICAL_COLORS[0]).toEqual({ name: "White", hex: "#FFFFFF" });
    expect(WHIMSICAL_COLORS[3]).toEqual({ name: "Slate", hex: "#4D5D6C" });
    expect(WHIMSICAL_COLORS[14]).toEqual({ name: "Yellow", hex: "#F0C54F" });
  });

  it("maps all 37 Whimsical icon categories and searches by name and Lucide tags", () => {
    expect(WHIMSICAL_ICON_CATEGORIES).toHaveLength(37);
    for (const cat of WHIMSICAL_ICON_CATEGORIES) {
      expect(cat.icons.length).toBeGreaterThan(0);
    }
    expect(DEFAULT_RECENT_ICONS).toHaveLength(6);
    for (const name of DEFAULT_RECENT_ICONS) {
      expect(hasIcon(name)).toBe(true);
    }
    // Name search
    expect(searchIcons("star")).toContain("star");
    // Lucide tag search ("love" matches heart icons via tags)
    expect(searchIcons("emotion")).toContain("heart");
    // No match returns empty
    expect(searchIcons("zzzznonexistenticon12345")).toEqual([]);
  });
});
