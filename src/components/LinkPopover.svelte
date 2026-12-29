<script lang="ts">
  import { cssZoomRatio, toCssPx, uiZoomTick } from "../lib/uiZoom";
  import { untrack } from "svelte";
  import { Link, X } from "@lucide/svelte";
  import type { Editor } from "../lib/canvas/editor";
  import { setLink } from "../lib/canvas/arrange";

  let { editor, onClose }: { editor: Editor; onClose: () => void } = $props();

  // a snapshot when the popover opens: it closes on any outside click
  const { current, left, top } = untrack(() => {
    const current = editor.scene.selected().find((e) => e.link)?.link ?? "";
    const b = editor.selectionScreenBounds();
    const { w, h } = editor.viewport;
    // the popover is 340px wide in CSS pixels, wider or narrower in viewport pixels under CSS zoom
    const popW = 340 * cssZoomRatio();
    const left = b ? Math.max(12, Math.min(w - popW - 12, b.x + b.w / 2 - popW / 2)) : 200;
    const top = b ? (b.y + b.h + 64 < h ? b.y + b.h + 14 : Math.max(60, b.y - 58)) : 120;
    return { current, left, top };
  });
  let value = $state(current);
  let input: HTMLInputElement | undefined = $state();
  $effect(() => {
    input?.focus();
    input?.select();
  });

  function save() {
    setLink(editor, value);
    onClose();
  }
</script>

<div class="scrim" role="presentation" onpointerdown={onClose}></div>
<div
  class="pop glass"
  role="dialog"
  aria-label="Link"
  style:left="{toCssPx(left, $uiZoomTick)}px"
  style:top="{toCssPx(top, $uiZoomTick)}px"
>
  <Link size={15} />
  <input
    bind:this={input}
    bind:value
    placeholder="Paste a link, e.g. whimsical.com"
    aria-label="Link address"
    onkeydown={(e) => {
      if (e.key === "Enter") save();
      else if (e.key === "Escape") onClose();
    }}
  />
  {#if current}
    <button
      class="rm"
      aria-label="Remove link"
      title="Remove link"
      onclick={() => {
        setLink(editor, null);
        onClose();
      }}
    >
      <X size={14} />
    </button>
  {/if}
  <button class="ok" onclick={save}>{current ? "Update" : "Add link"}</button>
</div>

<style>
  .scrim {
    position: absolute;
    inset: 0;
    z-index: 40;
  }
  .pop {
    position: absolute;
    z-index: 41;
    width: 340px;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 6px 6px 12px;
    border-radius: 12px;
    background: var(--glass-strong);
    color: rgba(41, 56, 69, 0.75);
  }
  input {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: none;
    background: transparent;
    font-size: 13px;
    color: #293845;
    user-select: text;
  }
  .rm {
    border: 0;
    background: transparent;
    width: 26px;
    height: 26px;
    border-radius: 7px;
    display: grid;
    place-items: center;
  }
  .rm:hover {
    background: var(--glass-hover);
  }
  .ok {
    border: 0;
    border-radius: 8px;
    padding: 6px 10px;
    font-size: 12.5px;
    font-weight: 600;
    background: #7c3aed;
    color: #fff;
  }
</style>
