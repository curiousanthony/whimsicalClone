<script lang="ts">
  import { X, Shapes } from "@lucide/svelte";
  import type { Editor, DrawSettings } from "../../lib/canvas/editor";
  import { DRAW_TOOLS, DRAW_COLOURS } from "../../lib/canvas/toolbar";
  import Tip from "./Tip.svelte";

  let { editor, version }: { editor: Editor; version: number } = $props();
  const d = $derived((void version, editor.draw));
  let coloursOpen = $state(false);
</script>

<nav class="dtoolbar" aria-label="Drawing tools">
  <button class="close" aria-label="Exit drawing mode" onclick={() => editor.setMode("diagram")}>
    <X size={16} /><Tip label="Exit drawing" keys={["Esc"]} />
  </button>
  <div class="pens">
    {#each DRAW_TOOLS as t (t.id)}
      <button
        class="pen {t.id}"
        class:active={d.tool === t.id}
        aria-label={t.label}
        aria-pressed={d.tool === t.id}
        onclick={() => editor.setDraw({ tool: t.id as DrawSettings["tool"] })}
      >
        <span
          class="art"
          style:--ink={t.id === "eraser" ? "#e8a0ad" : t.id === "highlighter" ? "#c9b25a" : d.colour}
        ></span>
        <Tip label={t.label} keys={[...t.keys]} />
      </button>
    {/each}
  </div>
  <div class="sep"></div>
  <button
    class="sq"
    class:on={d.detectShapes}
    aria-label="Detect shapes"
    aria-pressed={d.detectShapes}
    onclick={() => editor.setDraw({ detectShapes: !d.detectShapes })}
  >
    <Shapes size={16} /><Tip label="Detect shapes" note="Phase 7" />
  </button>
  <div class="widths" role="radiogroup" aria-label="Stroke width">
    <button
      class="sq"
      class:on={!d.thick}
      role="radio"
      aria-checked={!d.thick}
      aria-label="Thin"
      onclick={() => editor.setDraw({ thick: false })}
    >
      <span class="w thin"></span><Tip label="Thin" />
    </button>
    <button
      class="sq"
      class:on={d.thick}
      role="radio"
      aria-checked={d.thick}
      aria-label="Thick"
      onclick={() => editor.setDraw({ thick: true })}
    >
      <span class="w thick"></span><Tip label="Thick" />
    </button>
  </div>
  <button class="sq grid" aria-label="Colours" onclick={() => (coloursOpen = !coloursOpen)}>
    {#each DRAW_COLOURS.slice(0, 12) as c (c)}<i style:background={c}></i>{/each}
  </button>
  <button
    class="current"
    aria-label="Current colour"
    style:background={d.colour}
    onclick={() => (coloursOpen = !coloursOpen)}
  ></button>
  {#if coloursOpen}
    <div class="colours" role="listbox" aria-label="Stroke colours">
      {#each DRAW_COLOURS as c (c)}
        <button
          aria-label={c}
          class:on={c === d.colour}
          style:background={c}
          onclick={() => {
            editor.setDraw({ colour: c });
            coloursOpen = false;
          }}
        ></button>
      {/each}
    </div>
  {/if}
</nav>

<style>
  .dtoolbar {
    position: absolute;
    left: 12px;
    top: calc(var(--titlebar-h) + 12px);
    width: 48px;
    padding: 0 0 8px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    border-radius: 10px;
    background: #2b3440;
    color: #e8edf2;
    box-shadow: 0 8px 24px rgba(24, 36, 48, 0.22);
    z-index: 10;
  }
  .close {
    position: relative;
    width: 100%;
    height: 30px;
    border: 0;
    border-radius: 10px 10px 0 0;
    background: #3a4552;
    display: grid;
    place-items: center;
  }
  .pens {
    display: flex;
    flex-direction: column;
    gap: 4px;
    width: 100%;
  }
  .pen {
    position: relative;
    height: 46px;
    border: 0;
    background: transparent;
    padding: 0;
  }
  /* illustrated pens: a body plus a coloured tip; the active one slides out to the right */
  .art {
    position: absolute;
    left: 4px;
    top: 14px;
    width: 38px;
    height: 16px;
    border-radius: 3px 0 0 3px;
    background: linear-gradient(#f4f6f8, #cfd6dd);
    transition: transform 160ms ease;
    opacity: 0.55;
  }
  .art::after {
    content: "";
    position: absolute;
    right: -8px;
    top: 3px;
    border-left: 9px solid var(--ink);
    border-top: 5px solid transparent;
    border-bottom: 5px solid transparent;
  }
  .highlighter .art {
    background: linear-gradient(#8d8f78, #6d6f5a);
  }
  .eraser .art {
    background: linear-gradient(#f2b8c3, #d98c9a);
    border-radius: 4px;
  }
  .eraser .art::after,
  .lasso .art::after {
    display: none;
  }
  .lasso .art {
    left: 12px;
    top: 9px;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    background: transparent;
    border: 2px dashed #9aa6b2;
  }
  .pen.active .art {
    transform: translateX(14px);
    opacity: 1;
  }
  .sep {
    width: 30px;
    height: 1px;
    background: rgba(255, 255, 255, 0.14);
  }
  .sq {
    position: relative;
    width: 30px;
    height: 30px;
    border: 0;
    border-radius: 7px;
    background: #1c232b;
    display: grid;
    place-items: center;
    padding: 0;
  }
  .sq.on {
    background: #7c3aed;
  }
  .widths {
    display: flex;
    flex-direction: column;
    gap: 0;
  }
  .widths .sq:first-child {
    border-radius: 7px 7px 0 0;
  }
  .widths .sq:last-child {
    border-radius: 0 0 7px 7px;
  }
  .w {
    width: 14px;
    background: #fff;
    border-radius: 2px;
    transform: rotate(-45deg);
  }
  .w.thin {
    height: 2px;
  }
  .w.thick {
    height: 6px;
  }
  .grid {
    grid-template-columns: repeat(4, 4px);
    gap: 2px;
    align-content: center;
    justify-content: center;
    background: transparent;
  }
  .grid i {
    width: 4px;
    height: 4px;
    border-radius: 50%;
  }
  .current {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    border: 2px solid #fff;
    padding: 0;
  }
  .colours {
    position: absolute;
    left: 56px;
    bottom: 0;
    display: grid;
    grid-template-columns: repeat(4, 24px);
    gap: 8px;
    padding: 10px;
    background: #2b3440;
    border-radius: 10px;
  }
  .colours button {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    border: 2px solid rgba(255, 255, 255, 0.25);
    padding: 0;
  }
  .colours button.on {
    border-color: #fff;
  }
</style>
