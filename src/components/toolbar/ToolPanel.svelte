<script lang="ts">
  import { X } from "@lucide/svelte";
  import type { PanelDef } from "../../lib/canvas/toolbar";
  import ComponentIcon from "./ComponentIcon.svelte";
  import FrameIcon from "./FrameIcon.svelte";
  import Keys from "./Keys.svelte";
  import Tip from "./Tip.svelte";
  import { digitOf } from "../../lib/canvas/digits";

  let {
    panel,
    armed = null,
    onClose,
    onPick,
  }: {
    panel: PanelDef;
    /** Tool currently armed from this panel (highlighted, follows the cursor on the canvas). */
    armed?: string | null;
    onClose: () => void;
    onPick: (tool: string) => void;
  } = $props();
  let q = $state("");
  let hi = $state(0);
  let input: HTMLInputElement | undefined = $state();
  let list: HTMLElement | undefined = $state();
  const items = $derived(panel.items.filter((i) => i.label.toLowerCase().includes(q.trim().toLowerCase())));

  // Opening the panel puts the cursor in its search, as in Whimsical
  $effect(() => {
    void panel.id;
    input?.focus();
  });
  $effect(() => {
    void q;
    hi = 0;
  });
  $effect(() => {
    void hi;
    list?.querySelector<HTMLElement>('[data-hi="true"]')?.scrollIntoView({ block: "nearest" });
  });
  function pick(tool: string | undefined) {
    if (!tool) return;
    onPick(tool);
    // keep typing in the search after a click on an item
    input?.focus();
  }
  function key(e: KeyboardEvent) {
    const n = items.length;
    if (e.key === "Escape") {
      e.preventDefault();
      if (q) q = "";
      else onClose();
    } else if (e.key === "ArrowDown" && n) {
      e.preventDefault();
      hi = Math.min(n - 1, hi + 1);
    } else if (e.key === "ArrowUp" && n) {
      e.preventDefault();
      hi = Math.max(0, hi - 1);
    } else if (!q && digitOf(e) !== null && /^[1-9]$/.test(String(digitOf(e)))) {
      // key chips (frames 1–7, shapes…) arm that item straight away; the physical top-row key
      // counts too, so French AZERTY's unshifted & é " ' ( - è work like 1–7
      const d = String(digitOf(e));
      const it = items.find((x) => x.keys?.includes(d));
      if (it?.tool) {
        e.preventDefault();
        e.stopPropagation();
        onPick(it.tool);
        input?.blur();
      }
    } else if (e.key === "Enter" && n) {
      e.preventDefault();
      const it = items[Math.min(hi, n - 1)];
      if (it?.tool) {
        onPick(it.tool);
        // Enter arms the item: move focus to the canvas so it follows the cursor right away
        input?.blur();
      }
    }
  }
</script>

<section class="panel" aria-label={panel.search.replace("Search ", "")}>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <!-- The whole header row closes the panel, not just the × (Whimsical); the × button keeps keyboard access. -->
  <header
    data-clickable
    onclick={(e) => {
      if (!(e.target as HTMLElement).closest("button")) onClose();
    }}
  >
    <button class="close" aria-label="Unselect tool" onclick={onClose}>
      <X size={16} /><Tip label="Unselect tool" keys={["Esc"]} />
    </button>
  </header>
  <input
    class="search"
    placeholder={panel.search}
    aria-label={panel.search}
    bind:this={input}
    bind:value={q}
    onkeydown={key}
  />
  <ul bind:this={list}>
    {#each items as it, i (it.id)}
      <li>
        <button
          class:with-icon={panel.id === "devices" || panel.id === "components"}
          class:soon={!it.tool}
          class:hi={i === hi && !!q.trim()}
          class:armed={!!it.tool && it.tool === armed}
          data-hi={i === hi}
          aria-disabled={!it.tool}
          aria-pressed={!!it.tool && it.tool === armed}
          onpointerenter={() => (hi = i)}
          onclick={() => pick(it.tool)}
        >
          {#if panel.id === "devices"}
            <FrameIcon kind={it.id} />
          {:else if panel.id === "components"}
            <ComponentIcon kind={it.id} />
          {/if}
          <span class="label">
            {it.label}{#if it.phase}<em>Phase {it.phase}</em>{/if}
          </span>
          <Keys keys={it.keys} />
        </button>
      </li>
    {:else}
      <li class="empty">{panel.items.length ? "No match" : "Arrives in a later phase"}</li>
    {/each}
  </ul>
</section>

<style>
  .panel {
    width: 230px;
    max-height: calc(100vh - 120px);
    display: flex;
    flex-direction: column;
    border-radius: 10px;
    background: #2b3440;
    color: #fff;
    overflow: hidden;
    box-shadow: 0 8px 24px rgba(24, 36, 48, 0.25);
  }
  header {
    background: #3a4552;
    padding: 4px 6px;
    cursor: pointer;
  }
  header:hover {
    background: #44505e;
  }
  header:hover .close {
    background: rgba(255, 255, 255, 0.1);
  }
  .close {
    position: relative;
    width: 26px;
    height: 24px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    display: grid;
    place-items: center;
  }
  .close:hover {
    background: rgba(255, 255, 255, 0.1);
  }
  .search {
    border: 0;
    outline: none;
    background: #1c232b;
    color: #fff;
    padding: 12px;
    font-size: 14px;
    user-select: text;
  }
  .search::placeholder {
    color: rgba(255, 255, 255, 0.45);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 6px 0;
    overflow: auto;
  }
  li button {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    border: 0;
    background: transparent;
    padding: 7px 12px;
    font-size: 14px;
    font-weight: 500;
    text-align: left;
  }
  li button:hover,
  li button.hi {
    background: rgba(255, 255, 255, 0.08);
  }
  li button.armed {
    background: #7c3aed;
  }
  li button.soon {
    color: rgba(255, 255, 255, 0.55);
  }
  li button.with-icon {
    gap: 10px;
  }
  .with-icon .label {
    flex: 1;
    min-width: 0;
  }
  em {
    font-style: normal;
    font-size: 11px;
    opacity: 0.6;
    margin-left: 6px;
  }
  .empty {
    padding: 10px 12px;
    color: rgba(255, 255, 255, 0.55);
    font-size: 13px;
  }
</style>
