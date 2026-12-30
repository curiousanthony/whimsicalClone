/**
 * Milkdown editor setup for the Markdown notes side panel (#49).
 *
 * Extends Milkdown's CommonMark + GFM presets with:
 * - Whimsical's five callouts (warning, info, question, tip, alarm) stored as GFM `> [!TAG]` alerts
 * - Whimsical's `_ ` shortcut for checklists (in addition to `- [ ] `)
 * - Clickable checklist checkboxes
 * - Markdown & rich-text paste (including callouts and pasting a URL onto selected text)
 * - Programmatic commands for the formatting bar and `/` block menu
 */
import {
  Editor as MilkdownEditor,
  defaultValueCtx,
  editorViewCtx,
  parserCtx,
  remarkStringifyOptionsCtx,
  rootCtx,
  serializerCtx,
} from "@milkdown/kit/core";
import {
  blockquoteSchema,
  bulletListSchema,
  commonmark,
  emphasisSchema,
  headingSchema,
  linkSchema,
  listItemSchema,
  orderedListSchema,
  paragraphSchema,
  strongSchema,
} from "@milkdown/kit/preset/commonmark";
import { gfm } from "@milkdown/kit/preset/gfm";
import { clipboard } from "@milkdown/kit/plugin/clipboard";
import { history } from "@milkdown/kit/plugin/history";
import { $inputRule, $prose } from "@milkdown/kit/utils";
import { InputRule } from "@milkdown/kit/prose/inputrules";
import { Plugin, PluginKey, TextSelection } from "@milkdown/kit/prose/state";
import { Slice, type Node as ProseNode } from "@milkdown/kit/prose/model";
import { toggleMark, setBlockType, wrapIn } from "@milkdown/kit/prose/commands";
import { liftListItem, sinkListItem } from "@milkdown/kit/prose/schema-list";
import { keymap } from "@milkdown/kit/prose/keymap";
import type { EditorView } from "@milkdown/kit/prose/view";
import {
  calloutKindFromMarker,
  calloutMarker,
  decodeCallouts,
  encodeCallouts,
  looksLikeMarkdown,
  normalizeNoteMarkdown,
  type CalloutKind,
} from "./noteMarkdown";

export type NoteBlockAction =
  | "h1"
  | "h2"
  | "h3"
  | "bullet"
  | "ordered"
  | "check"
  | "quote"
  | "warning"
  | "info"
  | "question"
  | "tip"
  | "alarm";

export interface NoteEditorHandle {
  getMarkdown(): string;
  setMarkdown(md: string): void;
  focus(): void;
  runBlock(action: NoteBlockAction, replaceSlash?: boolean): void;
  toggleInline(kind: "bold" | "italic" | "link"): void;
  destroy(): Promise<void>;
}

/**
 * Extends Milkdown's blockquote node with an optional `callout` attribute so callouts render as
 * coloured Whimsical boxes while serializing cleanly to GFM `> [!TAG]` alerts.
 */
const calloutBlockquoteSchema = blockquoteSchema.extendSchema((prev) => (ctx) => {
  const base = prev(ctx);
  return {
    ...base,
    attrs: {
      ...base.attrs,
      callout: { default: null, validate: "string|null" },
    },
    parseDOM: [
      {
        tag: "blockquote[data-callout]",
        getAttrs: (dom) => {
          if (!(dom instanceof HTMLElement)) return false;
          return { callout: dom.dataset.callout || null };
        },
      },
      ...(base.parseDOM ?? []),
    ],
    toDOM: (node) => {
      const callout = node.attrs.callout as string | null;
      if (!callout) return base.toDOM ? base.toDOM(node) : ["blockquote", 0];
      return ["blockquote", { "data-callout": callout, class: "whimsy-callout" }, 0];
    },
    parseMarkdown: {
      match: ({ type }) => type === "blockquote",
      runner: (state, node, type) => {
        const children = Array.isArray(node.children) ? node.children : [];
        const first = children[0];
        let kind: CalloutKind | null = null;
        if (
          first &&
          first.type === "paragraph" &&
          Array.isArray(first.children) &&
          first.children.length === 1 &&
          first.children[0]?.type === "text" &&
          typeof first.children[0]?.value === "string"
        ) {
          kind = calloutKindFromMarker(first.children[0].value);
        }
        if (kind) {
          const rest = children.slice(1);
          state.openNode(type, { callout: kind });
          if (rest.length > 0) {
            state.next(rest);
          } else {
            state.openNode(paragraphSchema.type(ctx)).closeNode();
          }
          state.closeNode();
          return;
        }
        state.openNode(type, { callout: null }).next(children).closeNode();
      },
    },
    toMarkdown: {
      match: (node) => node.type.name === "blockquote",
      runner: (state, node) => {
        const kind = node.attrs.callout as CalloutKind | null;
        state.openNode("blockquote");
        if (kind) {
          state.openNode("paragraph").addNode("text", undefined, calloutMarker(kind)).closeNode();
        }
        state.next(node.content);
        state.closeNode();
      },
    },
  };
});

/** Whimsical's `_ ` shortcut at the start of a line turns the line into a checklist item. */
const underscoreChecklistRule = $inputRule((ctx) => {
  return new InputRule(/^_\s$/, (state, _match, start, end) => {
    const bulletType = bulletListSchema.type(ctx);
    const itemType = listItemSchema.type(ctx);
    const paraType = paragraphSchema.type(ctx);
    const $start = state.doc.resolve(start);
    if ($start.parent.type !== paraType) return null;
    const restOffset = Math.min($start.parent.content.size, Math.max(0, end - $start.start()));
    const rest = $start.parent.content.cut(restOffset);
    const item = itemType.create(
      { checked: false, label: "•", listType: "bullet", spread: false },
      paraType.create(null, rest),
    );
    const list = bulletType.create({ spread: false }, item);
    const tr = state.tr.replaceRangeWith($start.before(), $start.after(), list);
    tr.setSelection(TextSelection.near(tr.doc.resolve($start.before() + 3)));
    return tr;
  });
});

/**
 * Copying a selection that spans blocks serializes it with the schema serializer, which writes the
 * internal callout marker paragraph. Decode it so text/plain carries the GFM `> [!TAG]` alert,
 * matching what getMarkdown() stores. Mirrors Milkdown 7.28.1's clipboardTextSerializer otherwise.
 */
const calloutClipboardText = $prose((ctx) => {
  return new Plugin({
    key: new PluginKey("whimsy-callout-clipboard-text"),
    props: {
      clipboardTextSerializer: (slice) => {
        const serializer = ctx.get(serializerCtx);
        // Same rule as Milkdown 7.28.1: only a single unmarked text node counts as pure text.
        const isPureText = (content: unknown): boolean => {
          if (!content) return false;
          if (Array.isArray(content)) {
            if (content.length > 1) return false;
            return isPureText(content[0]);
          }
          const node = content as { type?: string; content?: unknown; marks?: unknown[] };
          if (node.content) return isPureText(node.content);
          return node.type === "text" && (!Array.isArray(node.marks) || node.marks.length === 0);
        };
        if (isPureText(slice.content.toJSON()))
          return slice.content.textBetween(0, slice.content.size, "\n\n");
        const isInlineFragment = Boolean(slice.content.firstChild?.isInline);
        const isOpenTextblock =
          slice.openStart > 0 &&
          slice.openEnd > 0 &&
          slice.content.childCount === 1 &&
          Boolean(slice.content.firstChild?.isTextblock);
        const paragraph = slice.content.firstChild?.type.schema.nodes.paragraph;
        const content =
          isInlineFragment && paragraph ? paragraph.create(undefined, slice.content) : slice.content;
        const top = slice.content.firstChild?.type.schema.topNodeType ?? paragraph;
        const doc = top?.createAndFill(undefined, content);
        if (!doc) return "";
        const value = decodeCallouts(serializer(doc));
        return isInlineFragment || isOpenTextblock ? value.replace(/\n$/, "") : value;
      },
    },
  });
});

function createInteractionPlugin(
  getCtx: () => { parse: (md: string) => ProseNode | null } | null,
  onDocChange: () => void,
  onSlashChange?: (state: { open: boolean; query: string; rect: DOMRect | null }) => void,
) {
  const key = new PluginKey("whimsy-note-interactions");
  return $prose((ctx) => {
    return new Plugin({
      key,
      props: {
        handleDOMEvents: {
          mousedown(view, event) {
            const target = event.target as HTMLElement | null;
            const li = target?.closest?.('li[data-item-type="task"]') as HTMLElement | null;
            if (!li) return false;
            const rect = li.getBoundingClientRect();
            // Click in the checkbox gutter (left 24px of the task item) toggles checked.
            if (event.clientX - rect.left > 24 || event.clientY - rect.top > 28) return false;
            event.preventDefault();
            const pos = view.posAtDOM(li, 0);
            const $pos = view.state.doc.resolve(pos);
            for (let d = $pos.depth; d >= 0; d--) {
              const node = $pos.node(d);
              if (node.type.name === "list_item" && node.attrs.checked != null) {
                const nodePos = $pos.before(d);
                const tr = view.state.tr.setNodeMarkup(nodePos, undefined, {
                  ...node.attrs,
                  checked: !node.attrs.checked,
                });
                view.dispatch(tr);
                return true;
              }
            }
            return false;
          },
          click(_view, event) {
            const target = event.target as HTMLElement | null;
            const anchor = target?.closest?.("a[href]") as HTMLAnchorElement | null;
            if (!anchor) return false;
            const href = anchor.getAttribute("href");
            if (href && /^https?:\/\//i.test(href)) {
              event.preventDefault();
              window.open(href, "_blank", "noopener,noreferrer");
              return true;
            }
            return false;
          },
        },
        handlePaste(view, event) {
          const dt = event.clipboardData;
          if (!dt) return false;
          const plain = dt.getData("text/plain");
          const html = dt.getData("text/html");

          // Pasting a URL onto selected text turns it into a link.
          if (plain && /^https?:\/\/\S+$/i.test(plain.trim()) && !view.state.selection.empty) {
            const mark = linkSchema.type(ctx).create({ href: plain.trim() });
            const { from, to } = view.state.selection;
            view.dispatch(view.state.tr.addMark(from, to, mark));
            return true;
          }

          // Plain-text Markdown paste (including callouts): parse through Milkdown's Markdown parser.
          if (plain && !html && looksLikeMarkdown(plain)) {
            const helper = getCtx();
            if (helper) {
              const parsed = helper.parse(encodeCallouts(plain));
              if (parsed) {
                const slice = new Slice(parsed.content, 0, 0);
                view.dispatch(view.state.tr.replaceSelection(slice).scrollIntoView());
                return true;
              }
            }
          }
          return false;
        },
      },
      view() {
        return {
          update(view, prevState) {
            if (!view.state.doc.eq(prevState.doc)) {
              onDocChange();
            }
            if (!onSlashChange) return;
            const slash = detectSlash(view);
            onSlashChange(slash);
          },
        };
      },
    });
  });
}

function detectSlash(view: EditorView): { open: boolean; query: string; rect: DOMRect | null } {
  const { state } = view;
  const { selection } = state;
  if (!selection.empty) return { open: false, query: "", rect: null };
  const $from = selection.$from;
  if ($from.parent.type.name !== "paragraph") return { open: false, query: "", rect: null };
  const before = $from.parent.textBetween(0, $from.parentOffset, "\n", "\0");
  const m = /^\/([a-z0-9 ]*)$/i.exec(before);
  if (!m) return { open: false, query: "", rect: null };
  try {
    const coords = view.coordsAtPos(selection.from);
    const rect = new DOMRect(coords.left, coords.top, 1, Math.max(18, coords.bottom - coords.top));
    return { open: true, query: m[1] ?? "", rect };
  } catch {
    return { open: false, query: "", rect: null };
  }
}

export async function createNoteEditor(opts: {
  root: HTMLElement;
  initialMarkdown: string;
  onChange: (markdown: string) => void;
  onSlashChange?: (state: { open: boolean; query: string; rect: DOMRect | null }) => void;
}): Promise<NoteEditorHandle> {
  let suppressing = false;
  let lastEmitted = normalizeNoteMarkdown(opts.initialMarkdown);
  let editorRef: MilkdownEditor | null = null;

  const listTabKeymap = $prose((ctx) =>
    keymap({
      Tab: sinkListItem(listItemSchema.type(ctx)),
      "Shift-Tab": liftListItem(listItemSchema.type(ctx)),
    }),
  );

  const interaction = createInteractionPlugin(
    () => {
      if (!editorRef) return null;
      return {
        parse: (md: string) => editorRef!.action((c) => c.get(parserCtx)(md)),
      };
    },
    () => {
      if (suppressing || !editorRef) return;
      const decoded = getMarkdown();
      if (decoded === lastEmitted) return;
      lastEmitted = decoded;
      opts.onChange(decoded);
    },
    opts.onSlashChange,
  );

  const editor = await MilkdownEditor.make()
    .config((ctx) => {
      ctx.set(rootCtx, opts.root);
      ctx.set(defaultValueCtx, encodeCallouts(opts.initialMarkdown));
      ctx.update(remarkStringifyOptionsCtx, (prev) => ({ ...prev, bullet: "-" as const }));
    })
    .use(commonmark)
    .use(gfm)
    .use(calloutBlockquoteSchema)
    .use(underscoreChecklistRule)
    .use(listTabKeymap)
    .use(interaction)
    // Before `clipboard`: ProseMirror uses the first clipboardTextSerializer it finds.
    .use(calloutClipboardText)
    .use(clipboard)
    .use(history)
    .create();

  editorRef = editor;

  function getMarkdown(): string {
    return editor.action((ctx) => {
      const view = ctx.get(editorViewCtx);
      const serializer = ctx.get(serializerCtx);
      return normalizeNoteMarkdown(decodeCallouts(serializer(view.state.doc)));
    });
  }

  function setMarkdown(md: string) {
    const norm = normalizeNoteMarkdown(md);
    if (norm === lastEmitted) return;
    lastEmitted = norm;
    suppressing = true;
    try {
      editor.action((ctx) => {
        const view = ctx.get(editorViewCtx);
        const parser = ctx.get(parserCtx);
        const doc = parser(encodeCallouts(md));
        if (!doc) return;
        const tr = view.state.tr.replaceWith(0, view.state.doc.content.size, doc.content);
        tr.setMeta("addToHistory", false);
        view.dispatch(tr);
      });
    } finally {
      suppressing = false;
    }
  }

  function focus() {
    editor.action((ctx) => {
      ctx.get(editorViewCtx).focus();
    });
  }

  function runBlock(action: NoteBlockAction, replaceSlash = false) {
    editor.action((ctx) => {
      const view = ctx.get(editorViewCtx);
      if (replaceSlash) {
        const $from = view.state.selection.$from;
        if ($from.parent.type.name === "paragraph") {
          const text = $from.parent.textBetween(0, $from.parentOffset, "\n", "\0");
          if (/^\/[a-z0-9 ]*$/i.test(text)) {
            view.dispatch(view.state.tr.delete($from.start(), $from.pos));
          }
        }
      }
      const { state, dispatch } = view;
      const heading = headingSchema.type(ctx);
      const bullet = bulletListSchema.type(ctx);
      const ordered = orderedListSchema.type(ctx);
      const item = listItemSchema.type(ctx);
      const para = paragraphSchema.type(ctx);
      const bq = blockquoteSchema.type(ctx);

      if (action === "h1" || action === "h2" || action === "h3") {
        const level = Number(action[1]);
        setBlockType(heading, { level })(state, dispatch);
      } else if (action === "bullet") {
        wrapIn(bullet, { spread: false })(state, dispatch);
      } else if (action === "ordered") {
        wrapIn(ordered, { spread: false })(state, dispatch);
      } else if (action === "check") {
        const $from = state.selection.$from;
        const parent = $from.parent;
        const text = parent.isTextblock
          ? parent.type.spec.code
            ? parent.textContent
              ? state.schema.text(parent.textContent)
              : undefined
            : parent.content
          : undefined;
        const li = item.create(
          { checked: false, label: "•", listType: "bullet", spread: false },
          para.create(null, text),
        );
        const ul = bullet.create({ spread: false }, li);
        const tr = state.tr.replaceRangeWith($from.before(), $from.after(), ul);
        tr.setSelection(TextSelection.near(tr.doc.resolve($from.before() + 3)));
        dispatch(tr);
      } else if (action === "quote") {
        wrapIn(bq, { callout: null })(state, dispatch);
      } else {
        // One of the 5 callout kinds
        const $from = state.selection.$from;
        // If already inside a blockquote/callout, update its callout attr
        for (let d = $from.depth; d >= 0; d--) {
          if ($from.node(d).type === bq) {
            dispatch(state.tr.setNodeMarkup($from.before(d), undefined, { callout: action }));
            view.focus();
            return;
          }
        }
        if (!wrapIn(bq, { callout: action })(state, dispatch)) {
          const node = bq.create({ callout: action }, para.create());
          const tr = state.tr.replaceSelectionWith(node);
          tr.setSelection(TextSelection.near(tr.doc.resolve(Math.max(1, tr.selection.from - 1))));
          dispatch(tr);
        }
      }
      view.focus();
    });
  }

  function toggleInline(kind: "bold" | "italic" | "link") {
    editor.action((ctx) => {
      const view = ctx.get(editorViewCtx);
      const { state, dispatch } = view;
      if (kind === "bold") {
        toggleMark(strongSchema.type(ctx))(state, dispatch);
      } else if (kind === "italic") {
        toggleMark(emphasisSchema.type(ctx))(state, dispatch);
      } else if (kind === "link") {
        const href = window.prompt("Link URL", "https://");
        if (href && href.trim()) {
          toggleMark(linkSchema.type(ctx), { href: href.trim() })(state, dispatch);
        }
      }
      view.focus();
    });
  }

  return {
    getMarkdown,
    setMarkdown,
    focus,
    runBlock,
    toggleInline,
    async destroy() {
      await editor.destroy();
    },
  };
}
