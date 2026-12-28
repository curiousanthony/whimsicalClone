<script lang="ts">
  import type { Editor } from "../lib/canvas/editor";
  import { MODE_BUTTONS, TOOL_GROUPS, PANELS, panelOwning, type ToolDef } from "../lib/canvas/toolbar";
  import { tidyUp } from "../lib/canvas/arrange";
  import ToolIcon from "./toolbar/ToolIcon.svelte";
  import Tip from "./toolbar/Tip.svelte";
  import ToolPanel from "./toolbar/ToolPanel.svelte";
  import IconPanel from "./toolbar/IconPanel.svelte";
  import DrawingToolbar from "./toolbar/DrawingToolbar.svelte";

  let { editor, version, onNotice }: { editor: Editor; version: number; onNotice?: (msg: string) => void } =
    $props();

  const mode = $derived((void version, editor.mode));
  const tool = $derived((void version, editor.tool));
  /** The open tool panel replaces the toolbar, as in Whimsical; Esc or its X brings the toolbar back. */
  const openPanel = $derived((void version, editor.openPanel));
  const iconVariant = $derived((void version, editor.icon.variant));
  const iconAttaching = $derived((void version, editor.iconTarget !== null));
  const panel = $derived(openPanel ? PANELS[openPanel] : undefined);

  function pick(t: ToolDef) {
    if (t.phase) return;
    // one-shot actions rather than armed tools
    if (t.id === "link") return editor.onUi?.("link");
    if (t.id === "layout") {
      if (tidyUp(editor) === 0) onNotice?.("Connect a few shapes with arrows to tidy them up");
      return;
    }
    if (t.enterMode) return editor.setMode(t.enterMode);
    editor.setTool(tool === t.id && t.id !== "select" ? "select" : t.id);
  }
  /** A shape armed from a panel keeps the Shapes / Components button highlighted. */
  function isActive(t: ToolDef): boolean {
    if (tool === t.id) return true;
    const owner = panelOwning(tool);
    return (
      owner !== null &&
      t.panel === owner &&
      TOOL_GROUPS[mode === "drawing" ? "diagram" : mode].flat().includes(t)
    );
  }
  function pickFromPanel(id: string) {
    if (id.startsWith("mode:")) return editor.setMode(id.slice(5) as "wireframe" | "drawing");
    if (panel?.id === "components") editor.armFromPanel(id);
    else editor.setTool(id);
  }
</script>

{#if mode === "drawing"}
  <DrawingToolbar {editor} {version} />
{:else}
  <div class="dock">
    {#if panel?.id === "icons"}
      <IconPanel
        variant={iconVariant}
        attaching={iconAttaching}
        armed={tool.startsWith("icon:") ? tool.slice(5) : null}
        onClose={() => editor.setTool("select")}
        onPick={(name) => editor.pickIcon(name)}
        onVariant={(v) => editor.setIconVariant(v)}
      />
    {:else if panel}
      <ToolPanel {panel} armed={tool} onClose={() => editor.setTool("select")} onPick={pickFromPanel} />
    {:else}
      <nav class="toolbar" aria-label="Tools" data-mode={mode}>
        <div class="modes" role="radiogroup" aria-label="Board mode">
          {#each MODE_BUTTONS as m (m.id)}
            <button
              class="tbtn mode"
              class:active={mode === m.id}
              role="radio"
              aria-checked={mode === m.id}
              aria-label={m.label}
              onclick={() => editor.setMode(m.id)}
            >
              <ToolIcon icon={m.icon} />
              <Tip label={m.label} keys={m.keys} />
            </button>
          {/each}
        </div>
        {#each TOOL_GROUPS[mode] as group, gi (gi)}
          <div class="sep"></div>
          {#each group as t (t.id)}
            <button
              class="tbtn"
              class:active={isActive(t)}
              class:soon={!!t.phase}
              aria-label={t.label}
              aria-pressed={isActive(t)}
              aria-disabled={!!t.phase}
              onclick={() => pick(t)}
            >
              <ToolIcon icon={t.icon} />
              <Tip label={t.label} keys={t.keys} note={t.phase ? `Phase ${t.phase}` : undefined} />
            </button>
          {/each}
        {/each}
      </nav>
    {/if}
  </div>
{/if}

<style>
  .dock {
    position: absolute;
    left: 12px;
    top: calc(var(--titlebar-h) + 12px);
    display: flex;
    align-items: flex-start;
    gap: 8px;
    z-index: 10;
  }
  .toolbar {
    width: 40px;
    padding: 0 0 4px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    border-radius: 10px;
    background: #2b3440;
    color: #e8edf2;
    box-shadow:
      0 8px 24px rgba(24, 36, 48, 0.22),
      0 1px 2px rgba(24, 36, 48, 0.2);
  }
  .modes {
    width: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    padding: 4px 0;
    border-radius: 10px 10px 0 0;
    background: #3a4552;
  }
  .sep {
    width: 26px;
    height: 1px;
    background: rgba(255, 255, 255, 0.14);
    margin: 4px 0;
  }
  .tbtn {
    position: relative;
    width: 32px;
    height: 32px;
    border: 0;
    border-radius: 7px;
    background: transparent;
    display: grid;
    place-items: center;
    color: inherit;
    padding: 0;
  }
  .tbtn:first-of-type:not(.mode) {
    margin-top: 0;
  }
  .tbtn:hover {
    background: rgba(255, 255, 255, 0.1);
  }
  .tbtn.mode {
    color: #aeb8c3;
  }
  .tbtn.mode.active {
    background: #0b0f14;
    color: #c4b5fd;
  }
  .tbtn.active:not(.mode) {
    background: #7c3aed;
    color: #fff;
  }
  .tbtn.soon {
    color: #8995a2;
  }
</style>
