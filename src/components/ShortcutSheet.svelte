<script lang="ts">
  import { X } from "@lucide/svelte";
  import type { Editor } from "../lib/canvas/editor";
  import { untrack } from "svelte";
  import { buildCommands, type Command } from "../lib/canvas/commands";

  let { editor, onClose }: { editor: Editor; onClose: () => void } = $props();

  const groups = untrack(() => {
    const m: Record<string, Command[]> = {};
    for (const c of buildCommands(editor)) if (c.keys) (m[c.group] ??= []).push(c);
    const order = ["Tools", "Edit", "Arrange", "Align", "View", "Mind map", "Drawing", "Board"];
    return order.filter((g) => m[g]).map((g) => [g, m[g]!] as const);
  });
  let close: HTMLButtonElement | undefined = $state();
  $effect(() => close?.focus());
</script>

<svelte:window onkeydown={(e) => e.key === "Escape" && onClose()} />
<div class="scrim" role="presentation" onpointerdown={onClose}></div>
<div class="sheet glass" role="dialog" aria-label="Keyboard shortcuts">
  <header>
    <h2>Keyboard shortcuts</h2>
    <button bind:this={close} class="x" aria-label="Close" onclick={onClose}><X size={16} /></button>
  </header>
  <div class="cols">
    {#each groups as [g, cs] (g)}
      <section>
        <h3>{g}</h3>
        {#each cs as c (c.id)}
          <div class="row">
            <span>
              {c.label}{#if c.ours}<em
                  title="Whimsical has no documented shortcut for this; ours follows common design tools"
                >
                  ours
                </em>{/if}
            </span>
            <kbd>{c.keys}</kbd>
          </div>
        {/each}
      </section>
    {/each}
  </div>
  <p class="foot">
    Letter shortcuts follow the character you type, so they work the same on AZERTY. Cards mode is not in this
    app.
  </p>
</div>

<style>
  .scrim {
    position: absolute;
    inset: 0;
    z-index: 40;
    background: rgba(24, 36, 48, 0.12);
  }
  .sheet {
    position: absolute;
    top: 64px;
    left: 50%;
    transform: translateX(-50%);
    width: min(940px, calc(100vw - 48px));
    max-height: calc(100vh - 100px);
    overflow: auto;
    border-radius: 16px;
    padding: 18px 22px 14px;
    z-index: 41;
    background: var(--glass-strong);
  }
  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  h2 {
    margin: 0;
    font-size: 16px;
  }
  .x {
    border: 0;
    background: transparent;
    width: 28px;
    height: 28px;
    border-radius: 8px;
    display: grid;
    place-items: center;
  }
  .x:hover {
    background: var(--glass-hover);
  }
  .cols {
    columns: 3 260px;
    column-gap: 28px;
    margin-top: 10px;
  }
  section {
    break-inside: avoid;
    margin-bottom: 14px;
  }
  h3 {
    margin: 6px 0 6px;
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: rgba(41, 56, 69, 0.55);
  }
  .row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    font-size: 13px;
    padding: 3px 0;
  }
  em {
    font-style: normal;
    font-size: 10px;
    font-weight: 600;
    margin-left: 6px;
    padding: 1px 5px;
    border-radius: 4px;
    background: rgba(124, 58, 237, 0.12);
    color: #6d28d9;
  }
  kbd {
    font-family: inherit;
    font-size: 11.5px;
    padding: 2px 6px;
    border-radius: 5px;
    background: rgba(41, 56, 69, 0.08);
    white-space: nowrap;
  }
  .foot {
    margin: 4px 0 0;
    font-size: 12px;
    color: rgba(41, 56, 69, 0.6);
  }
</style>
