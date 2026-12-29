<script lang="ts">
  import { toCssPx, uiZoomTick } from "../lib/uiZoom";
  import type { Editor } from "../lib/canvas/editor";
  import { FONT_FAMILY, LINE_HEIGHT } from "../lib/canvas/text";

  let { editor, version }: { editor: Editor; version: number } = $props();

  const layout = $derived((void version, editor.editingLayout()));
  const editingId = $derived((void version, editor.editingId));
  let field: HTMLTextAreaElement | undefined = $state();
  let value = $state("");
  let lastId: string | null = null;

  $effect(() => {
    if (editingId !== lastId) {
      lastId = editingId;
      if (editingId && layout) {
        const seed = editor.editSeed;
        editor.editSeed = null;
        value = seed ?? layout.text;
        queueMicrotask(() => {
          field?.focus();
          if (seed === null) field?.select();
          else field?.setSelectionRange(value.length, value.length);
        });
      }
    }
  });

  function onkeydown(e: KeyboardEvent) {
    e.stopPropagation();
    if (editor.editKey(e)) {
      e.preventDefault();
      return;
    }
    if (e.key === "Escape" || (e.key === "Enter" && (e.metaKey || e.ctrlKey))) {
      e.preventDefault();
      editor.stopEditing();
    } else if (e.key === "Enter" && layout && !layout.multiline) {
      e.preventDefault();
      editor.stopEditing();
    } else if (e.key === "Tab") {
      e.preventDefault();
    }
  }
</script>

{#if layout}
  <textarea
    bind:this={field}
    class="text-edit"
    aria-label="Edit text"
    placeholder={layout.placeholder ?? ""}
    data-testid="text-editor"
    spellcheck="false"
    style:left="{toCssPx(layout.box.x, $uiZoomTick)}px"
    style:top="{toCssPx(
      layout.valign === 'middle'
        ? layout.box.y +
            Math.max(
              0,
              (layout.box.h - Math.max(1, value.split('\n').length) * layout.font.size * LINE_HEIGHT) / 2,
            )
        : layout.box.y,
      $uiZoomTick,
    )}px"
    style:width="{toCssPx(Math.max(layout.box.w, 20), $uiZoomTick)}px"
    style:height="{toCssPx(
      Math.max(
        layout.font.size * LINE_HEIGHT,
        layout.valign === 'middle'
          ? Math.max(1, value.split('\n').length) * layout.font.size * LINE_HEIGHT
          : layout.box.h,
      ),
      $uiZoomTick,
    )}px"
    style:font="{layout.font.bold ? 600 : 400} {toCssPx(
      layout.font.size,
      $uiZoomTick,
    )}px/{LINE_HEIGHT} {FONT_FAMILY}"
    style:text-align={layout.font.align}
    style:color={layout.colour}
    bind:value
    oninput={() => editor.setEditText(value)}
    {onkeydown}
    onblur={() => editor.stopEditing()}></textarea>
{/if}

<style>
  .text-edit {
    position: absolute;
    z-index: 5;
    margin: 0;
    padding: 0;
    border: 0;
    outline: none;
    resize: none;
    overflow: hidden;
    background: transparent;
    color: #293845;
    caret-color: #7b4fe0;
    white-space: pre-wrap;
  }
  .text-edit::placeholder {
    color: rgba(41, 55, 68, 0.32);
    overflow-wrap: break-word;
  }
</style>
