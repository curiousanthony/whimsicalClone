<script lang="ts">
  import { toCssPx, uiZoomTick } from "../lib/uiZoom";
  import type { Editor } from "../lib/canvas/editor";
  import { FONT_FAMILY, LINE_HEIGHT, wrapText } from "../lib/canvas/text";

  let { editor, version }: { editor: Editor; version: number } = $props();

  const layout = $derived((void version, editor.editingLayout()));
  const editingId = $derived((void version, editor.editingId));
  const editKeyStr = $derived(
    (void version, editingId ? editingId + ":" + JSON.stringify(editor.editPart) : null),
  );
  let field: HTMLTextAreaElement | undefined = $state();
  let value = $state("");
  let lastKey: string | null = null;
  let ddRows = $state<string[]>([]);
  let ddContainer: HTMLDivElement | undefined = $state();

  $effect(() => {
    if (editKeyStr !== lastKey) {
      lastKey = editKeyStr;
      if (editingId && layout) {
        if (layout.dropdownOptions) {
          ddRows = [...layout.dropdownOptions];
          queueMicrotask(() => {
            const first = ddContainer?.querySelector<HTMLInputElement>("input");
            first?.focus();
            first?.select();
          });
        } else {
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

  function updateDdRow(idx: number, val: string) {
    ddRows[idx] = val;
    editor.setDropdownOptions([...ddRows]);
  }

  function addDdRow() {
    ddRows = [...ddRows, ""];
    editor.setDropdownOptions([...ddRows]);
    queueMicrotask(() => {
      const inputs = ddContainer?.querySelectorAll<HTMLInputElement>("input");
      inputs?.[inputs.length - 1]?.focus();
    });
  }

  function removeDdRow(idx: number) {
    if (ddRows.length <= 1) {
      ddRows = [""];
    } else {
      ddRows = ddRows.filter((_, i) => i !== idx);
    }
    editor.setDropdownOptions([...ddRows]);
  }

  /** Focus moved into the selection toolbar (for example the icon picker search) keeps the edit active. */
  function focusStaysInToolbar(next: EventTarget | null) {
    return next instanceof Element && !!next.closest(".contextbar");
  }

  function onDdBlur(e: FocusEvent) {
    const next = e.relatedTarget as Node | null;
    if (next && ddContainer?.contains(next)) return;
    if (focusStaysInToolbar(e.relatedTarget)) return;
    editor.stopEditing();
  }

  function onTextBlur(e: FocusEvent) {
    if (focusStaysInToolbar(e.relatedTarget)) return;
    editor.stopEditing();
  }
</script>

{#if layout && layout.dropdownOptions}
  <div
    bind:this={ddContainer}
    class="dd-editor"
    data-testid="dropdown-editor"
    style:left="{layout.box.x}px"
    style:top="{layout.box.y}px"
    style:width="{Math.max(layout.box.w, 160)}px"
    style:font="{layout.font.italic ? 'italic ' : ''}{layout.font.bold ? 600 : 400}
    {layout.font.size}px/{LINE_HEIGHT}
    {FONT_FAMILY}"
    onfocusout={onDdBlur}
  >
    {#each ddRows as row, idx (idx)}
      <div class="dd-row" class:dd-first={idx === 0} style:min-height="{Math.max(30, layout.box.h)}px">
        <input
          class="dd-input"
          type="text"
          value={row}
          placeholder={idx === 0 ? "Select…" : "Option"}
          aria-label={idx === 0 ? "Selected option" : `Option ${idx}`}
          oninput={(e) => updateDdRow(idx, (e.currentTarget as HTMLInputElement).value)}
          onkeydown={(e) => {
            e.stopPropagation();
            if (e.key === "Escape") {
              e.preventDefault();
              editor.stopEditing();
            } else if (e.key === "Enter") {
              e.preventDefault();
              addDdRow();
            } else if (e.key === "Backspace" && row === "" && ddRows.length > 1) {
              e.preventDefault();
              removeDdRow(idx);
              queueMicrotask(() => {
                const inputs = ddContainer?.querySelectorAll<HTMLInputElement>("input");
                inputs?.[Math.max(0, idx - 1)]?.focus();
              });
            }
          }}
        />
        {#if idx > 0}
          <button
            class="dd-del"
            type="button"
            aria-label="Remove option"
            title="Remove option"
            onclick={() => removeDdRow(idx)}
          >
            ×
          </button>
        {/if}
      </div>
    {/each}
    <button class="dd-add-row" type="button" data-testid="dropdown-add-option" onclick={addDdRow}>
      Add option
    </button>
  </div>
{:else if layout}
  <textarea
    bind:this={field}
    class="text-edit"
    aria-label="Edit text"
    placeholder={layout.placeholder ?? ""}
    data-testid="text-editor"
    spellcheck="false"
    style:left="{toCssPx(layout.box.x, $uiZoomTick)}px"
    style:top="{toCssPx(
      layout.valign === 'bottom'
        ? layout.box.y +
            Math.max(
              0,
              layout.box.h -
                Math.max(1, wrapText(value, Math.max(4, layout.box.w), layout.font).length) *
                  layout.font.size *
                  LINE_HEIGHT,
            )
        : layout.valign === 'middle'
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
        layout.valign === 'bottom'
          ? Math.max(1, wrapText(value, Math.max(4, layout.box.w), layout.font).length) *
              layout.font.size *
              LINE_HEIGHT
          : layout.valign === 'middle'
            ? Math.max(1, value.split('\n').length) * layout.font.size * LINE_HEIGHT
            : layout.box.h,
      ),
      $uiZoomTick,
    )}px"
    style:font="{layout.font.italic ? 'italic ' : ''}{layout.font.bold ? 600 : 400} {toCssPx(
      layout.font.size,
      $uiZoomTick,
    )}px/{LINE_HEIGHT} {FONT_FAMILY}"
    style:text-align={layout.font.align}
    style:color={layout.colour}
    bind:value
    oninput={() => editor.setEditText(value)}
    {onkeydown}
    onblur={onTextBlur}></textarea>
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
  .dd-editor {
    position: absolute;
    z-index: 8;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .dd-row {
    display: flex;
    align-items: center;
    background: #ffffff;
    border: 1.5px solid #cbd5e1;
    border-radius: 4px;
    padding: 0 8px;
    box-shadow: 0 2px 6px rgba(15, 23, 42, 0.08);
  }
  .dd-row:focus-within {
    border-color: #2987d7;
  }
  .dd-row.dd-first {
    margin-bottom: 2px;
  }
  .dd-input {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: none;
    background: transparent;
    font: inherit;
    color: #293845;
    padding: 4px 0;
  }
  .dd-input::placeholder {
    color: #94a3b8;
  }
  .dd-del {
    border: 0;
    background: transparent;
    color: #94a3b8;
    cursor: pointer;
    font-size: 15px;
    line-height: 1;
    padding: 2px 4px;
    border-radius: 3px;
  }
  .dd-del:hover {
    color: #ef4444;
    background: rgba(239, 68, 68, 0.08);
  }
  .dd-add-row {
    border: 1.5px solid #2987d7;
    border-radius: 4px;
    background: #ffffff;
    color: #94a3b8;
    font: inherit;
    text-align: left;
    padding: 6px 10px;
    cursor: pointer;
    box-shadow: 0 2px 6px rgba(15, 23, 42, 0.08);
  }
  .dd-add-row:hover {
    color: #293845;
    background: #f8fafc;
  }
</style>
