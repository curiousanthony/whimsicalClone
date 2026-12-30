import { describe, expect, it } from "vitest";
import {
  CALLOUT_KINDS,
  CALLOUT_META,
  calloutKindFromMarker,
  calloutKindFromTag,
  calloutMarker,
  decodeCallouts,
  encodeCallouts,
  looksLikeMarkdown,
} from "../src/lib/canvas/noteMarkdown";
import { noteSearchText } from "../src/lib/canvas/notes";
import { Editor, makeRect } from "../src/lib/canvas/editor";
import { makeConnector } from "../src/lib/canvas/elements";

describe("callout Markdown mapping", () => {
  it("maps all 5 Whimsical callouts to distinct GFM alert tags and round-trips losslessly", () => {
    const tags = new Set(CALLOUT_KINDS.map((k) => CALLOUT_META[k].tag));
    expect(tags.size).toBe(5);
    for (const kind of CALLOUT_KINDS) {
      const tag = CALLOUT_META[kind].tag;
      const md = `> [!${tag}]\n> Body for ${kind}`;
      const encoded = encodeCallouts(md);
      expect(encoded).toContain(calloutMarker(kind));
      expect(calloutKindFromMarker(calloutMarker(kind))).toBe(kind);
      expect(decodeCallouts(encoded)).toBe(md);
    }
  });

  it("accepts legacy/Obsidian tags ([!INFO], [!QUESTION], [!ALARM]) and normalizes to GFM tags", () => {
    expect(calloutKindFromTag("INFO")).toBe("info");
    expect(calloutKindFromTag("QUESTION")).toBe("question");
    expect(calloutKindFromTag("ALARM")).toBe("alarm");
    expect(decodeCallouts(encodeCallouts("> [!INFO]\n> Details"))).toBe("> [!NOTE]\n> Details");
    expect(decodeCallouts(encodeCallouts("> [!QUESTION]\n> Why?"))).toBe("> [!IMPORTANT]\n> Why?");
    expect(decodeCallouts(encodeCallouts("> [!ALARM]\n> Deadline"))).toBe("> [!CAUTION]\n> Deadline");
  });

  it("preserves multi-paragraph callouts, callouts with lists, and inline text on the tag line", () => {
    const multi = "> [!WARNING]\n> First paragraph\n>\n> Second paragraph\n>\n> - bullet";
    expect(decodeCallouts(encodeCallouts(multi))).toBe(multi);

    const inline = "> [!TIP] Quick hint\n> More context";
    expect(decodeCallouts(encodeCallouts(inline))).toBe("> [!TIP]\n> Quick hint\n> More context");
  });

  it("leaves plain blockquotes untouched", () => {
    const q = "> Just a regular quote\n> second line";
    expect(encodeCallouts(q)).toBe(q);
    expect(decodeCallouts(q)).toBe(q);
  });

  it("strips all GFM and Whimsical callout tags from search text", () => {
    expect(noteSearchText("> [!NOTE]\n> Blue info")).toBe("Blue info");
    expect(noteSearchText("> [!IMPORTANT]\n> Open question")).toBe("Open question");
    expect(noteSearchText("> [!CAUTION]\n> Urgent alarm")).toBe("Urgent alarm");
  });
});

describe("Markdown paste detection", () => {
  it("recognizes Markdown blocks and inline syntax", () => {
    expect(looksLikeMarkdown("# Heading")).toBe(true);
    expect(looksLikeMarkdown("- item one\n- item two")).toBe(true);
    expect(looksLikeMarkdown("- [ ] task")).toBe(true);
    expect(looksLikeMarkdown("1. first")).toBe(true);
    expect(looksLikeMarkdown("> [!WARNING]\n> Careful")).toBe(true);
    expect(looksLikeMarkdown("See [Whimsical](https://whimsical.com)")).toBe(true);
    expect(looksLikeMarkdown("Some **bold** text")).toBe(true);
    expect(looksLikeMarkdown("Use `bun fmt`")).toBe(true);
  });

  it("does not misclassify plain prose as Markdown", () => {
    expect(looksLikeMarkdown("Just a regular sentence with no syntax.")).toBe(false);
    expect(looksLikeMarkdown("100% ready for launch")).toBe(false);
  });
});

describe("Editor note panel state", () => {
  it("opens and closes notes, refuses connectors, and closes if target is removed", async () => {
    const ed = new Editor();
    const shape = makeRect({ x: 0, y: 0, w: 120, h: 60 }, { text: "A" });
    const conn = makeConnector({ id: null, side: null, x: 0, y: 0 }, { id: null, side: null, x: 50, y: 0 });
    ed.scene.transact("add", (tx) => {
      tx.add(shape);
      tx.add(conn);
    });

    ed.openNote(conn.id);
    expect(ed.openNoteId).toBeNull();

    ed.openNote(shape.id);
    expect(ed.openNoteId).toBe(shape.id);

    ed.scene.transact("del", (tx) => tx.remove(shape.id));
    await Promise.resolve();
    expect(ed.openNoteId).toBeNull();

    ed.scene.undo();
    ed.openNote(shape.id);
    expect(ed.openNoteId).toBe(shape.id);
    ed.closeNote();
    expect(ed.openNoteId).toBeNull();
  });
});

describe("CodeRabbit review fixes", () => {
  it("leaves callout-like lines inside fenced code blocks untouched", () => {
    const md = ["```md", "> [!TIP] Keep this inline", "```"].join("\n");
    expect(decodeCallouts(encodeCallouts(md))).toBe(md);
  });
});

describe("fence tracking around Markdown containers", () => {
  it("still converts a callout after a fenced code block inside a list item", () => {
    const md = ["- ```", "  example", "  ```", "", "> [!TIP]", "> Body"].join("\n");
    const encoded = encodeCallouts(md);
    expect(encoded).toContain("WHIMSYCALLOUT_TIP");
    expect(decodeCallouts(encoded)).toBe(md);
  });

  it("does not treat an inline code span of backticks as a fence opener", () => {
    const md = ["```code```", "", "> [!TIP]", "> Body"].join("\n");
    expect(encodeCallouts(md)).toContain("WHIMSYCALLOUT_TIP");
  });

  it("still leaves callout-like lines inside a real fence untouched", () => {
    const md = ["```", "> [!TIP]", "```", "", "> [!NOTE]", "> After"].join("\n");
    const encoded = encodeCallouts(md);
    expect(encoded).toContain(["```", "> [!TIP]", "```"].join("\n"));
    expect(encoded).toContain("WHIMSYCALLOUT_INFO");
  });
});

it("keeps a top-level fence open across a code line that looks like a list fence", () => {
  const md = ["```", "- ```", "> [!TIP]", "```", "", "> [!NOTE]", "> After"].join("\n");
  const encoded = encodeCallouts(md);
  expect(encoded).toContain(["```", "- ```", "> [!TIP]", "```"].join("\n"));
  expect(encoded).toContain("WHIMSYCALLOUT_INFO");
});

it("pairs fences inside blockquotes and inside lists nested in blockquotes", () => {
  const quoted = ["> ```", "> > [!TIP]", "> ```", ">", "> [!NOTE]", "> After"].join("\n");
  const q = encodeCallouts(quoted);
  expect(q).toContain("> > [!TIP]");
  expect(q).toContain("WHIMSYCALLOUT_INFO");

  const quotedList = ["> - ```", ">   x", ">   ```", "", "> [!TIP]", "> Body"].join("\n");
  expect(encodeCallouts(quotedList)).toContain("WHIMSYCALLOUT_TIP");

  const listQuote = ["- > ```", "  > x", "  > ```", "", "> [!TIP]", "> Body"].join("\n");
  expect(encodeCallouts(listQuote)).toContain("WHIMSYCALLOUT_TIP");
});

it("ends an unclosed list fence when the list item ends", () => {
  const md = ["- ```", "  x", "", "> [!TIP]", "> Body"].join("\n");
  expect(encodeCallouts(md)).toContain("WHIMSYCALLOUT_TIP");
});
