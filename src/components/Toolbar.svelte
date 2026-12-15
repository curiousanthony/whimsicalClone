<script lang="ts">
  import {
    Workflow,
    PanelsTopLeft,
    Pencil,
    Shapes,
    Network,
    StickyNote,
    Spline,
    Type,
    Smile,
    Scan,
    Plus,
  } from "@lucide/svelte";

  const modes = [
    { id: "diagram", label: "Diagramming", icon: Workflow, key: "" },
    { id: "wireframe", label: "Wireframing", icon: PanelsTopLeft, key: "W" },
    { id: "drawing", label: "Drawing", icon: Pencil, key: "H" },
  ] as const;
  const tools = [
    { label: "Diagram shapes", icon: Shapes, key: "S" },
    { label: "Mind map", icon: Network, key: "M" },
    { label: "Sticky note", icon: StickyNote, key: "N" },
    { label: "Connector", icon: Spline, key: "C" },
    { label: "Text", icon: Type, key: "T" },
    { label: "Icon", icon: Smile, key: "X" },
    { label: "Section", icon: Scan, key: "." },
  ];
  let active = $state<string>("diagram");
</script>

<nav class="toolbar glass" aria-label="Tools">
  <div class="modes" role="radiogroup" aria-label="Toolbar mode">
    {#each modes as m (m.id)}
      <button
        class="tbtn"
        class:active={active === m.id}
        role="radio"
        aria-checked={active === m.id}
        aria-label={m.label}
        onclick={() => (active = m.id)}
      >
        <m.icon size={20} />
        <span class="tip">
          {m.label}{#if m.key}<kbd>{m.key}</kbd>{/if}
        </span>
      </button>
    {/each}
  </div>
  <div class="sep"></div>
  {#each tools as t (t.label)}
    <button class="tbtn" aria-label={t.label} disabled>
      <t.icon size={20} />
      <span class="tip">{t.label}<kbd>{t.key}</kbd></span>
    </button>
  {/each}
  <div class="sep"></div>
  <button class="tbtn" aria-label="All tools" disabled>
    <Plus size={20} /><span class="tip">All tools<kbd>/</kbd></span>
  </button>
</nav>

<style>
  .toolbar {
    position: absolute;
    left: 14px;
    top: 50%;
    transform: translateY(-50%);
    width: 52px;
    padding: 6px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    border-radius: 18px;
    z-index: 10;
  }
  .modes {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 3px;
    border-radius: 14px;
    background: rgba(41, 56, 69, 0.06);
  }
  .sep {
    width: 30px;
    height: 1px;
    background: currentColor;
    opacity: 0.15;
    margin: 3px 0;
  }
  .tbtn {
    position: relative;
    width: 40px;
    height: 40px;
    border: 0;
    border-radius: 12px;
    background: transparent;
    display: grid;
    place-items: center;
    color: var(--ink);
  }
  .tbtn:disabled {
    opacity: 0.85;
  }
  .tbtn:hover {
    background: var(--glass-hover);
  }
  .tbtn.active {
    background: var(--accent);
    color: #fff;
    box-shadow: 0 2px 8px rgba(123, 79, 224, 0.45);
  }
  .tip {
    display: none;
    position: absolute;
    left: 50px;
    top: 50%;
    transform: translateY(-50%);
    white-space: nowrap;
    background: #1f2b36;
    color: #fff;
    font-size: 12px;
    padding: 5px 8px;
    border-radius: 7px;
    pointer-events: none;
  }
  .tip kbd {
    margin-left: 6px;
    opacity: 0.7;
  }
  .tbtn:hover .tip {
    display: block;
  }
</style>
