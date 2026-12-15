<script lang="ts">
  import { X } from "@lucide/svelte";
  import type { PanelDef } from "../../lib/canvas/toolbar";
  import Keys from "./Keys.svelte";
  import Tip from "./Tip.svelte";

  let { panel, onClose, onPick }: { panel: PanelDef; onClose: () => void; onPick: (tool: string) => void } =
    $props();
  let q = $state("");
  const items = $derived(panel.items.filter((i) => i.label.toLowerCase().includes(q.trim().toLowerCase())));
</script>

<section class="panel" aria-label={panel.search.replace("Search ", "")}>
  <header>
    <button class="close" aria-label="Unselect tool" onclick={onClose}>
      <X size={16} /><Tip label="Unselect tool" keys={["Esc"]} />
    </button>
  </header>
  <input
    class="search"
    placeholder={panel.search}
    bind:value={q}
    onkeydown={(e) => e.key === "Escape" && onClose()}
  />
  <ul>
    {#each items as it (it.id)}
      <li>
        <button class:soon={!it.tool} aria-disabled={!it.tool} onclick={() => it.tool && onPick(it.tool)}>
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
  li button:hover {
    background: rgba(255, 255, 255, 0.08);
  }
  li button.soon {
    color: rgba(255, 255, 255, 0.55);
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
