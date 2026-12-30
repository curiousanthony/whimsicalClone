<script lang="ts">
  import { onDestroy } from "svelte";
  import {
    X,
    Heading1,
    Heading2,
    Bold,
    Italic,
    Link,
    List,
    ListOrdered,
    ListChecks,
    TextQuote,
    Plus,
    Copy,
    Code,
    Trash2,
    StickyNote,
    TriangleAlert,
    Info,
    CircleHelp,
    ThumbsUp,
    AlarmClock,
  } from "@lucide/svelte";
  import type { Editor } from "../lib/canvas/editor";
  import type { ElementId } from "../lib/canvas/types";
  import { deleteNote, noteMarkdownOf, setNoteMarkdown } from "../lib/canvas/notes";
  import { normalizeNoteMarkdown } from "../lib/canvas/noteMarkdown";
  import { createNoteEditor, type NoteBlockAction, type NoteEditorHandle } from "../lib/canvas/noteEditor";

  let {
    editor,
    version,
    onNotice,
  }: {
    editor: Editor;
    version: number;
    onNotice?: (msg: string) => void;
  } = $props();

  const COMMIT_DELAY_MS = 500;

  interface SlashItem {
    action: NoteBlockAction;
    label: string;
    hint: string;
    group: "Blocks" | "Callouts";
    callout?: "warning" | "info" | "question" | "tip" | "alarm";
  }

  const SLASH_ITEMS: SlashItem[] = [
    { action: "h1", label: "Heading 1", hint: "# ", group: "Blocks" },
    { action: "h2", label: "Heading 2", hint: "## ", group: "Blocks" },
    { action: "h3", label: "Heading 3", hint: "### ", group: "Blocks" },
    { action: "bullet", label: "Bulleted list", hint: "- ", group: "Blocks" },
    { action: "ordered", label: "Numbered list", hint: "1. ", group: "Blocks" },
    { action: "check", label: "Checklist", hint: "_ ", group: "Blocks" },
    { action: "quote", label: "Quote", hint: "> ", group: "Blocks" },
    { action: "warning", label: "Warning", hint: "[!WARNING]", group: "Callouts", callout: "warning" },
    { action: "info", label: "Info", hint: "[!NOTE]", group: "Callouts", callout: "info" },
    { action: "question", label: "Question", hint: "[!IMPORTANT]", group: "Callouts", callout: "question" },
    { action: "tip", label: "Tip", hint: "[!TIP]", group: "Callouts", callout: "tip" },
    { action: "alarm", label: "Alarm", hint: "[!CAUTION]", group: "Callouts", callout: "alarm" },
  ];

  let mountEl = $state<HTMLDivElement | null>(null);
  let sourceMode = $state(false);
  let sourceText = $state("");
  let copied = $state(false);
  let slashOpen = $state(false);
  let slashFromTyping = $state(false);
  let slashQuery = $state("");
  let slashPos = $state<{ top: number; left: number }>({ top: 100, left: 16 });
  let slashIndex = $state(0);

  let handle: NoteEditorHandle | null = null;
  let activeId: ElementId | null = null;
  let pendingMd: string | null = null;
  let commitTimer: ReturnType<typeof setTimeout> | null = null;
  let mountSeq = 0;

  const targetId = $derived((void version, editor.openNoteId));
  const targetEl = $derived(targetId ? ((void version, editor.scene.get(targetId)) ?? null) : null);
  const sceneMarkdown = $derived(targetEl ? (noteMarkdownOf(targetEl) ?? "") : "");

  const targetLabel = $derived.by(() => {
    if (!targetEl) return "Note";
    if (targetEl.type === "note") return "Standalone note";
    const text = "text" in targetEl && typeof targetEl.text === "string" ? targetEl.text.trim() : "";
    if (text) return text.split(/\r?\n/)[0]!.slice(0, 40);
    return targetEl.type.charAt(0).toUpperCase() + targetEl.type.slice(1);
  });

  const filteredSlash = $derived.by(() => {
    const q = slashQuery.trim().toLowerCase();
    if (!q) return SLASH_ITEMS;
    return SLASH_ITEMS.filter(
      (i) => i.label.toLowerCase().includes(q) || i.action.includes(q) || i.hint.toLowerCase().includes(q),
    );
  });

  function commitNow(id: ElementId | null = activeId) {
    if (commitTimer) {
      clearTimeout(commitTimer);
      commitTimer = null;
    }
    if (!id || pendingMd === null) return;
    if (editor.scene.inTransaction) {
      commitTimer = setTimeout(() => commitNow(id), 100);
      return;
    }
    const md = pendingMd;
    const el = editor.scene.get(id);
    if (!el || el.type === "connector") {
      pendingMd = null;
      return;
    }
    const current = normalizeNoteMarkdown(noteMarkdownOf(el) ?? "");
    if (current === normalizeNoteMarkdown(md)) {
      pendingMd = null;
      return;
    }
    setNoteMarkdown(editor.scene, id, md, "Edit note");
    pendingMd = null;
  }

  function scheduleCommit(md: string) {
    pendingMd = md;
    if (commitTimer) clearTimeout(commitTimer);
    commitTimer = setTimeout(() => commitNow(), COMMIT_DELAY_MS);
  }

  function focusCanvas() {
    const canvas = document.querySelector<HTMLElement>('[data-testid="board-canvas"]');
    if (canvas) {
      canvas.focus?.();
    } else if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }

  function closePanel() {
    slashOpen = false;
    commitNow();
    editor.closeNote();
    focusCanvas();
  }

  function openBlockMenu(e: MouseEvent) {
    const btn = e.currentTarget as HTMLElement;
    const panel = btn.closest(".note-panel") as HTMLElement | null;
    const r = btn.getBoundingClientRect();
    const pr = panel?.getBoundingClientRect() ?? new DOMRect(0, 0, 440, 800);
    slashFromTyping = false;
    slashQuery = "";
    slashIndex = 0;
    slashPos = {
      top: Math.max(52, r.bottom - pr.top + 4),
      left: Math.max(12, Math.min(pr.width - 280, r.right - pr.left - 268)),
    };
    slashOpen = !slashOpen;
  }

  function pickSlash(item: SlashItem) {
    const replace = slashFromTyping;
    slashOpen = false;
    slashQuery = "";
    slashFromTyping = false;
    handle?.runBlock(item.action, replace);
  }

  async function copyMarkdown() {
    const md = sourceMode ? sourceText : (handle?.getMarkdown() ?? pendingMd ?? sceneMarkdown);
    try {
      await navigator.clipboard.writeText(md);
      copied = true;
      onNotice?.("Markdown copied to the clipboard");
      setTimeout(() => (copied = false), 1500);
    } catch {
      onNotice?.("Couldn't copy Markdown");
    }
  }

  function toggleSource() {
    if (!sourceMode) {
      slashOpen = false;
      commitNow();
      sourceText = handle?.getMarkdown() ?? sceneMarkdown;
      sourceMode = true;
    } else {
      const md = normalizeNoteMarkdown(sourceText);
      sourceMode = false;
      handle?.setMarkdown(md);
      scheduleCommit(md);
      commitNow();
      setTimeout(() => handle?.focus(), 0);
    }
  }

  function handleDelete() {
    if (!activeId) return;
    if (commitTimer) {
      clearTimeout(commitTimer);
      commitTimer = null;
    }
    pendingMd = null;
    const id = activeId;
    editor.closeNote();
    deleteNote(editor.scene, id);
    focusCanvas();
  }

  function onPanelKeydown(e: KeyboardEvent) {
    if (slashOpen) {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        slashOpen = false;
        handle?.focus();
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        e.stopPropagation();
        slashIndex = filteredSlash.length ? (slashIndex + 1) % filteredSlash.length : 0;
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        e.stopPropagation();
        slashIndex = filteredSlash.length
          ? (slashIndex - 1 + filteredSlash.length) % filteredSlash.length
          : 0;
        return;
      }
      if (e.key === "Enter" && filteredSlash[slashIndex]) {
        e.preventDefault();
        e.stopPropagation();
        pickSlash(filteredSlash[slashIndex]!);
        return;
      }
    }
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      closePanel();
    }
  }

  // Mount or switch Milkdown editor when targetId or mountEl changes.
  $effect(() => {
    const id = targetId;
    const root = mountEl;
    if (!id || !root) return;

    if (activeId && activeId !== id) {
      commitNow(activeId);
    }
    activeId = id;
    sourceMode = false;
    slashOpen = false;

    const el = editor.scene.get(id);
    const initial = el ? (noteMarkdownOf(el) ?? "") : "";
    sourceText = initial;

    const seq = ++mountSeq;
    let localHandle: NoteEditorHandle | null = null;
    root.innerHTML = "";

    void createNoteEditor({
      root,
      initialMarkdown: initial,
      onChange(md) {
        sourceText = md;
        scheduleCommit(md);
      },
      onSlashChange(state) {
        if (state.open && state.rect) {
          const panel = root.closest(".note-panel") as HTMLElement | null;
          const pr = panel?.getBoundingClientRect() ?? new DOMRect(0, 0, 440, 800);
          slashOpen = true;
          slashFromTyping = true;
          slashQuery = state.query;
          slashIndex = 0;
          slashPos = {
            top: Math.min(pr.height - 220, Math.max(90, state.rect.bottom - pr.top + 6)),
            left: Math.max(12, Math.min(pr.width - 280, state.rect.left - pr.left)),
          };
        } else if (slashFromTyping) {
          slashOpen = false;
          slashFromTyping = false;
          slashQuery = "";
        }
      },
    }).then((h) => {
      if (seq !== mountSeq) {
        void h.destroy();
        return;
      }
      localHandle = h;
      handle = h;
      h.focus();
    });

    return () => {
      commitNow(id);
      if (handle === localHandle) handle = null;
      if (localHandle) void localHandle.destroy();
    };
  });

  // Sync external scene changes (e.g. scene undo/redo) into the open editor.
  $effect(() => {
    const md = sceneMarkdown;
    if (!handle || pendingMd !== null) return;
    const norm = normalizeNoteMarkdown(md);
    if (sourceMode) {
      if (normalizeNoteMarkdown(sourceText) !== norm) sourceText = md;
    } else {
      handle.setMarkdown(md);
    }
  });

  $effect(() => {
    const fn = () => commitNow();
    editor.flushNote = fn;
    return () => {
      if (editor.flushNote === fn) editor.flushNote = null;
    };
  });

  onDestroy(() => {
    commitNow();
    if (handle) void handle.destroy();
  });
</script>

<svelte:window
  onkeydown={(e) => {
    if (e.key === "Escape" && targetId && !slashOpen) {
      e.preventDefault();
      closePanel();
    }
  }}
/>

{#if targetId && targetEl}
  <aside
    class="note-panel"
    data-testid="note-panel"
    aria-label="Note panel"
    onkeydowncapture={onPanelKeydown}
    onfocusout={(e) => {
      const next = e.relatedTarget as Node | null;
      if (!next || !(e.currentTarget as HTMLElement).contains(next)) commitNow();
    }}
  >
    <header class="panel-head">
      <span class="panel-badge" aria-hidden="true"><StickyNote size={15} /></span>
      <span class="panel-title" title={targetLabel}>{targetLabel}</span>
      <button type="button" class="iconbtn" aria-label="Close note" title="Close (Esc)" onclick={closePanel}>
        <X size={16} />
      </button>
    </header>

    <div class="format" class:disabled={sourceMode} role="toolbar" aria-label="Note formatting">
      <button
        type="button"
        class="iconbtn"
        title="Heading 1 (# Space)"
        aria-label="Heading 1"
        disabled={sourceMode}
        onclick={() => handle?.runBlock("h1")}
      >
        <Heading1 size={16} />
      </button>
      <button
        type="button"
        class="iconbtn"
        title="Heading 2 (## Space)"
        aria-label="Heading 2"
        disabled={sourceMode}
        onclick={() => handle?.runBlock("h2")}
      >
        <Heading2 size={16} />
      </button>
      <span class="fsep" aria-hidden="true"></span>
      <button
        type="button"
        class="iconbtn"
        title="Bold (⌘B)"
        aria-label="Bold"
        disabled={sourceMode}
        onclick={() => handle?.toggleInline("bold")}
      >
        <Bold size={15} />
      </button>
      <button
        type="button"
        class="iconbtn"
        title="Italic (⌘I)"
        aria-label="Italic"
        disabled={sourceMode}
        onclick={() => handle?.toggleInline("italic")}
      >
        <Italic size={15} />
      </button>
      <button
        type="button"
        class="iconbtn"
        title="Link"
        aria-label="Link"
        disabled={sourceMode}
        onclick={() => handle?.toggleInline("link")}
      >
        <Link size={15} />
      </button>
      <span class="fsep" aria-hidden="true"></span>
      <button
        type="button"
        class="iconbtn"
        title="Bulleted list (- Space)"
        aria-label="Bulleted list"
        disabled={sourceMode}
        onclick={() => handle?.runBlock("bullet")}
      >
        <List size={16} />
      </button>
      <button
        type="button"
        class="iconbtn"
        title="Numbered list (1. Space)"
        aria-label="Numbered list"
        disabled={sourceMode}
        onclick={() => handle?.runBlock("ordered")}
      >
        <ListOrdered size={16} />
      </button>
      <button
        type="button"
        class="iconbtn"
        title="Checklist (_ Space)"
        aria-label="Checklist"
        disabled={sourceMode}
        onclick={() => handle?.runBlock("check")}
      >
        <ListChecks size={16} />
      </button>
      <button
        type="button"
        class="iconbtn"
        title="Quote (> Space)"
        aria-label="Quote"
        disabled={sourceMode}
        onclick={() => handle?.runBlock("quote")}
      >
        <TextQuote size={15} />
      </button>
      <button
        type="button"
        class="insert"
        title="Insert a block (/)"
        disabled={sourceMode}
        onclick={openBlockMenu}
      >
        <Plus size={14} />Block
      </button>
    </div>

    <div class="panel-scroll">
      <div
        class="milkdown-host"
        class:hidden={sourceMode}
        data-testid="note-editor"
        bind:this={mountEl}
      ></div>
      {#if sourceMode}
        <textarea
          class="markdown-source"
          data-testid="note-markdown-source"
          aria-label="Markdown source"
          spellcheck="false"
          bind:value={sourceText}
          oninput={() => scheduleCommit(sourceText)}></textarea>
      {/if}
    </div>

    {#if slashOpen && filteredSlash.length > 0}
      <div
        class="slash-menu"
        role="listbox"
        aria-label="Insert block"
        data-testid="note-slash-menu"
        style:top="{slashPos.top}px"
        style:left="{slashPos.left}px"
      >
        {#each filteredSlash as item, i (item.action)}
          {#if i === 0 || filteredSlash[i - 1]?.group !== item.group}
            <div class="slash-group">{item.group}</div>
          {/if}
          <button
            type="button"
            role="option"
            aria-selected={i === slashIndex}
            class="slash-item"
            class:active={i === slashIndex}
            onmousedown={(e) => {
              e.preventDefault();
              pickSlash(item);
            }}
          >
            <span class="slash-icon" data-callout={item.callout ?? ""}>
              {#if item.callout === "warning"}
                <TriangleAlert size={14} />
              {:else if item.callout === "info"}
                <Info size={14} />
              {:else if item.callout === "question"}
                <CircleHelp size={14} />
              {:else if item.callout === "tip"}
                <ThumbsUp size={14} />
              {:else if item.callout === "alarm"}
                <AlarmClock size={14} />
              {:else if item.action === "h1"}
                <Heading1 size={14} />
              {:else if item.action === "h2" || item.action === "h3"}
                <Heading2 size={14} />
              {:else if item.action === "bullet"}
                <List size={14} />
              {:else if item.action === "ordered"}
                <ListOrdered size={14} />
              {:else if item.action === "check"}
                <ListChecks size={14} />
              {:else}
                <TextQuote size={14} />
              {/if}
            </span>
            <span class="slash-label">{item.label}</span>
            <span class="slash-hint">{item.hint}</span>
          </button>
        {/each}
      </div>
    {/if}

    <div class="editor-help">
      <code>#</code> heading &nbsp; <code>-</code> bullet &nbsp; <code>_</code> checklist &nbsp;
      <code>&gt;</code> quote &nbsp; <code>/</code> blocks · <code>Tab</code> nest
    </div>

    <footer class="panel-foot">
      <button type="button" class="footbtn" onclick={copyMarkdown} title="Copy note as Markdown">
        <Copy size={14} />
        <span>{copied ? "Copied" : "Copy Markdown"}</span>
      </button>
      <button
        type="button"
        class="footbtn"
        aria-pressed={sourceMode}
        onclick={toggleSource}
        title="View and edit Markdown source"
      >
        <Code size={14} />
        <span>Markdown</span>
      </button>
      <span class="spacer"></span>
      <button
        type="button"
        class="iconbtn danger"
        title="Delete note"
        aria-label="Delete note"
        onclick={handleDelete}
      >
        <Trash2 size={15} />
      </button>
    </footer>
  </aside>
{/if}

<style>
  .note-panel {
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    width: 440px;
    max-width: min(440px, 100vw);
    background: #ffffff;
    border-left: 1px solid rgba(41, 56, 69, 0.11);
    box-shadow: -4px 0 18px rgba(24, 36, 48, 0.06);
    display: flex;
    flex-direction: column;
    z-index: 25;
    color: #293744;
    font-family:
      "Dinsical",
      -apple-system,
      BlinkMacSystemFont,
      sans-serif;
  }

  .panel-head {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 10px 8px 16px;
    min-height: 48px;
    flex: none;
  }

  .panel-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    border-radius: 6px;
    background: #f2ecfc;
    color: #7b4fe0;
    flex: none;
  }

  .panel-title {
    flex: 1;
    min-width: 0;
    font-size: 13.5px;
    font-weight: 600;
    color: #293744;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .iconbtn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 29px;
    height: 29px;
    border: none;
    background: transparent;
    border-radius: 6px;
    color: #4d5d6c;
    cursor: pointer;
    flex: none;
  }

  .iconbtn:hover {
    background: #f0f2f5;
    color: #293744;
  }

  .iconbtn.danger:hover {
    background: #fdecec;
    color: #c83333;
  }

  .format.disabled {
    opacity: 0.42;
    pointer-events: none;
  }

  .format {
    display: flex;
    align-items: center;
    gap: 1px;
    padding: 4px 12px;
    border-top: 1px solid #edf0f3;
    border-bottom: 1px solid #edf0f3;
    flex: none;
  }

  .fsep {
    width: 1px;
    height: 17px;
    background: #e3e8ed;
    margin: 0 4px;
  }

  .insert {
    margin-left: auto;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 27px;
    padding: 0 8px;
    border: none;
    background: transparent;
    border-radius: 6px;
    font-size: 12px;
    font-weight: 500;
    color: #4d5d6c;
    cursor: pointer;
  }

  .insert:hover {
    background: #f0f2f5;
    color: #293744;
  }

  .panel-scroll {
    flex: 1;
    min-height: 0;
    overflow: auto;
    padding: 20px 24px 28px;
    user-select: text;
    -webkit-user-select: text;
    cursor: text;
  }

  .milkdown-host.hidden {
    display: none;
  }

  .markdown-source {
    width: 100%;
    min-height: 360px;
    height: 100%;
    border: none;
    outline: none;
    resize: none;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 13px;
    line-height: 1.55;
    color: #293744;
    background: transparent;
  }

  .milkdown-host :global(.ProseMirror) {
    outline: none;
    white-space: pre-wrap;
    min-height: 280px;
    font-size: 14.5px;
    line-height: 1.55;
    color: #293744;
    overflow-wrap: anywhere;
  }

  .milkdown-host :global(h1) {
    font-size: 22px;
    font-weight: 700;
    line-height: 1.25;
    margin: 0 0 10px;
    color: #1f2b36;
  }

  .milkdown-host :global(h2) {
    font-size: 17.5px;
    font-weight: 700;
    line-height: 1.3;
    margin: 16px 0 8px;
    color: #1f2b36;
  }

  .milkdown-host :global(h3) {
    font-size: 15.5px;
    font-weight: 600;
    line-height: 1.35;
    margin: 14px 0 6px;
    color: #293744;
  }

  .milkdown-host :global(p) {
    margin: 0 0 8px;
  }

  .milkdown-host :global(strong) {
    font-weight: 600;
  }

  .milkdown-host :global(code) {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.88em;
    background: #eef1f4;
    padding: 1px 4px;
    border-radius: 4px;
  }

  .milkdown-host :global(a) {
    color: #247fca;
    text-decoration: underline;
    text-underline-offset: 2px;
    cursor: pointer;
  }

  .milkdown-host :global(ul),
  .milkdown-host :global(ol) {
    margin: 4px 0 10px;
    padding-left: 22px;
  }

  .milkdown-host :global(li) {
    margin: 2px 0;
  }

  .milkdown-host :global(li > p) {
    margin: 0;
  }

  /* Checklists */
  .milkdown-host :global(li[data-item-type="task"]) {
    list-style: none;
    position: relative;
    margin-left: -20px;
    padding-left: 24px;
  }

  .milkdown-host :global(li[data-item-type="task"]::before) {
    content: "";
    position: absolute;
    left: 1px;
    top: 4px;
    width: 15px;
    height: 15px;
    border: 1.4px solid #8a99a8;
    border-radius: 3px;
    background: #ffffff;
    box-sizing: border-box;
    cursor: pointer;
  }

  .milkdown-host :global(li[data-item-type="task"]:hover::before) {
    border-color: #2484d4;
  }

  .milkdown-host :global(li[data-item-type="task"][data-checked="true"]::before) {
    content: "✓";
    background: #2484d4;
    border-color: #2484d4;
    color: #ffffff;
    font-size: 11px;
    line-height: 12px;
    text-align: center;
    font-weight: 700;
  }

  .milkdown-host :global(li[data-item-type="task"][data-checked="true"] > p) {
    color: #8a96a1;
    text-decoration: line-through;
    text-decoration-color: #aab4bd;
  }

  /* Standard blockquote */
  .milkdown-host :global(blockquote:not([data-callout])) {
    margin: 8px 0 10px;
    padding: 4px 0 4px 14px;
    border-left: 3px solid #c3cdd7;
    color: #4d5d6c;
  }

  /* Whimsical's 5 callouts */
  .milkdown-host :global(blockquote[data-callout]) {
    position: relative;
    margin: 10px 0;
    padding: 10px 13px 10px 39px;
    border-left: none;
    border-radius: 7px;
    font-size: 14px;
    line-height: 1.5;
    color: #293744;
  }

  .milkdown-host :global(blockquote[data-callout] > :last-child) {
    margin-bottom: 0;
  }

  .milkdown-host :global(blockquote[data-callout]::before) {
    content: "";
    position: absolute;
    left: 11px;
    top: 11px;
    width: 19px;
    height: 19px;
    background-size: contain;
    background-repeat: no-repeat;
    user-select: none;
  }

  .milkdown-host :global(blockquote[data-callout="warning"]) {
    background: #fceec9;
  }
  .milkdown-host :global(blockquote[data-callout="warning"]::before) {
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23b47100' stroke-width='2.1' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z'/%3E%3Cpath d='M12 9v4'/%3E%3Cpath d='M12 17h.01'/%3E%3C/svg%3E");
  }

  .milkdown-host :global(blockquote[data-callout="info"]) {
    background: #cbe1f7;
  }
  .milkdown-host :global(blockquote[data-callout="info"]::before) {
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%231c6bb0' stroke-width='2.1' stroke-linecap='round' stroke-linejoin='round'%3E%3Ccircle cx='12' cy='12' r='10'/%3E%3Cpath d='M12 16v-4'/%3E%3Cpath d='M12 8h.01'/%3E%3C/svg%3E");
  }

  .milkdown-host :global(blockquote[data-callout="question"]) {
    background: #cbe1f7;
  }
  .milkdown-host :global(blockquote[data-callout="question"]::before) {
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%231c6bb0' stroke-width='2.1' stroke-linecap='round' stroke-linejoin='round'%3E%3Ccircle cx='12' cy='12' r='10'/%3E%3Cpath d='M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3'/%3E%3Cpath d='M12 17h.01'/%3E%3C/svg%3E");
  }

  .milkdown-host :global(blockquote[data-callout="tip"]) {
    background: #def4f0;
  }
  .milkdown-host :global(blockquote[data-callout="tip"]::before) {
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23137a63' stroke-width='2.1' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M7 10v12'/%3E%3Cpath d='M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z'/%3E%3C/svg%3E");
  }

  .milkdown-host :global(blockquote[data-callout="alarm"]) {
    background: #fdeadf;
  }
  .milkdown-host :global(blockquote[data-callout="alarm"]::before) {
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23c24d18' stroke-width='2.1' stroke-linecap='round' stroke-linejoin='round'%3E%3Ccircle cx='12' cy='13' r='8'/%3E%3Cpath d='M12 9v4l2 2'/%3E%3Cpath d='M5 3 2 6'/%3E%3Cpath d='m22 6-3-3'/%3E%3C/svg%3E");
  }

  /* Slash block menu */
  .slash-menu {
    position: absolute;
    width: 268px;
    max-height: 320px;
    overflow: auto;
    background: #ffffff;
    border: 1px solid rgba(41, 56, 69, 0.14);
    border-radius: 10px;
    box-shadow: 0 10px 28px rgba(24, 36, 48, 0.16);
    padding: 6px;
    z-index: 30;
  }

  .slash-group {
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: #7a8793;
    padding: 6px 8px 3px;
  }

  .slash-item {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    border: none;
    background: transparent;
    border-radius: 6px;
    font-size: 13px;
    color: #293744;
    cursor: pointer;
    text-align: left;
  }

  .slash-item:hover,
  .slash-item.active {
    background: #f0f2f5;
  }

  .slash-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    border-radius: 5px;
    background: #f3f5f8;
    color: #4d5d6c;
    flex: none;
  }

  .slash-icon[data-callout="warning"] {
    background: #fceec9;
    color: #b47100;
  }
  .slash-icon[data-callout="info"],
  .slash-icon[data-callout="question"] {
    background: #cbe1f7;
    color: #1c6bb0;
  }
  .slash-icon[data-callout="tip"] {
    background: #def4f0;
    color: #137a63;
  }
  .slash-icon[data-callout="alarm"] {
    background: #fdeadf;
    color: #c24d18;
  }

  .slash-label {
    flex: 1;
    font-weight: 500;
  }

  .slash-hint {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11px;
    color: #8a96a1;
  }

  .editor-help {
    border-top: 1px solid #f0f2f4;
    padding: 7px 16px;
    color: #7a8793;
    font-size: 11.5px;
    line-height: 1.5;
    flex: none;
  }

  .editor-help code {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11px;
    background: #f2f4f6;
    padding: 1px 3px;
    border-radius: 3px;
    color: #4d5d6c;
  }

  .panel-foot {
    border-top: 1px solid #edf0f3;
    padding: 8px 12px;
    display: flex;
    align-items: center;
    gap: 4px;
    flex: none;
  }

  .footbtn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 29px;
    padding: 0 8px;
    border: none;
    background: transparent;
    border-radius: 6px;
    font-size: 12px;
    font-weight: 500;
    color: #4d5d6c;
    cursor: pointer;
    white-space: nowrap;
  }

  .footbtn:hover {
    background: #f0f2f5;
    color: #293744;
  }

  .footbtn[aria-pressed="true"] {
    background: #eee8fc;
    color: #6840cc;
  }

  .spacer {
    flex: 1;
  }
</style>
