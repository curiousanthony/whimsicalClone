<script lang="ts">
  import { Copy, BringToFront, SendToBack, Group, Ungroup, Lock, LockOpen, Trash2, X } from "@lucide/svelte";
  import type { Editor } from "../lib/canvas/editor";
  import { PALETTE, applyStyleKind, styleKindOf, type ShapeStyleKind } from "../lib/canvas/style";
  import { STICKY_COLOURS } from "../lib/canvas/elements";
  import { TEXT_SIZES } from "../lib/canvas/text";
  import type {
    Arrowhead,
    ConnectorElement,
    DeviceKind,
    FrameElement,
    IconElement,
    IconVariant,
    Routing,
    TextStyle,
    WireElement,
  } from "../lib/canvas/types";
  import { DEVICE_LABELS, wireHasLabel } from "../lib/canvas/wireframe";

  let { editor, version }: { editor: Editor; version: number } = $props();

  let paletteOpen = $state(false);

  const info = $derived.by(() => {
    void version;
    const sel = editor.scene.selected();
    const b = editor.selectionScreenBounds();
    if (!b || sel.length === 0 || editor.isTransforming || editor.interactionKind === "marquee") return null;
    const first = sel[0]!;
    const colour = PALETTE.find((p) => p.stroke === first.style.stroke) ?? PALETTE[0]!;
    const kind: ShapeStyleKind = styleKindOf(first.style);
    const grouped = sel.some((e) => e.groupIds.length > 0);
    const locked = sel.every((e) => e.locked);
    // above the selection; below it when there is no room; kept on screen for very tall selections
    // Mind map nodes carry their bar clear of the map, as in Whimsical (below the selected node),
    const mindOnly = sel.every((e) => e.type === "mindnode");
    // ...placed under the whole map (or above it when there is no room below).
    const map = mindOnly ? (editor.mindMapScreenBounds() ?? b) : b;
    // clear of the whole map, so the bar never covers sibling branches: below it, or above it
    const top = mindOnly
      ? map.y + map.h + 28 <= editor.viewport.h - 64
        ? map.y + map.h + 28
        : Math.max(56, map.y - 64)
      : b.y - 70 >= 56
        ? b.y - 70
        : Math.min(b.y + b.h + 28, editor.viewport.h - 64);
    const left = Math.max(80, Math.min(editor.viewport.w - 460, b.x + b.w / 2 - 200));
    const types = new Set(sel.map((e) => e.type));
    const only = types.size === 1 ? first.type : null;
    const conn = only === "connector" ? (first as ConnectorElement) : null;
    const fontEl = sel.find(
      (e) =>
        e.type === "shape" ||
        e.type === "text" ||
        e.type === "sticky" ||
        (e.type === "wire" && wireHasLabel(e.kind) && e.kind !== "annotation"),
    ) as { font: TextStyle } | undefined;
    const wire = only === "wire" && sel.length === 1 ? (first as WireElement) : null;
    const frame = only === "frame" ? (first as FrameElement) : null;
    const icon = only === "icon" ? (first as IconElement) : null;
    const mindIcon = only === "mindnode" && sel.some((e) => e.type === "mindnode" && !!e.icon);
    if (editor.editingId) return null;
    return {
      colour,
      kind,
      grouped,
      locked,
      count: sel.length,
      top,
      left,
      shapes: only === "shape",
      sticky: only === "sticky",
      conn,
      wire,
      frame,
      icon,
      mindIcon,
      size: fontEl?.font.size ?? null,
      fill: first.style.fill,
    };
  });

  function setColour(c: (typeof PALETTE)[number]) {
    const kind = info?.kind ?? "border";
    editor.updateSelected("Colour", () => ({ style: styleFor(c, kind) }));
    paletteOpen = false;
  }
  function setKind(kind: ShapeStyleKind) {
    const c = info?.colour ?? PALETTE[0]!;
    editor.updateSelected("Style", () => ({ style: styleFor(c, kind) }));
  }
  function setSticky(fill: string) {
    editor.updateSelected("Colour", (e) => ({ style: { ...e.style, fill } }));
    paletteOpen = false;
  }
  function setRouting(routing: Routing) {
    editor.setConnector({ routing });
  }
  function toggleArrow(which: "arrowStart" | "arrowEnd", cur: Arrowhead) {
    editor.setConnector({ [which]: cur === "none" ? "arrow" : "none" });
  }
  function toggleDashed() {
    editor.updateSelected("Line style", (e) => ({
      style: { ...e.style, strokeStyle: e.style.strokeStyle === "dashed" ? "solid" : "dashed" },
    }));
  }
  function setLineColour(stroke: string) {
    editor.updateSelected("Colour", (e) => ({ style: { ...e.style, stroke } }));
    paletteOpen = false;
  }
  function setIconColour(stroke: string) {
    editor.updateSelected("Colour", (e) => ({ style: { ...e.style, stroke } }));
    paletteOpen = false;
  }
  const ICON_VARIANTS: [IconVariant, string][] = [
    ["colour", "Colour"],
    ["filled", "Filled"],
    ["outline", "Outline"],
  ];
  const TOGGLES: Partial<Record<WireElement["kind"], string>> = {
    button: "Filled",
    checkbox: "Checked",
    radio: "Selected",
    switch: "On",
  };
  function styleFor(c: (typeof PALETTE)[number], kind: ShapeStyleKind) {
    const s = applyStyleKind(c, kind);
    if (kind === "fill" && c.name === "White") s.fill = "#ffffff";
    return s;
  }
</script>

{#if info}
  <div
    class="contextbar glass"
    style:top="{info.top}px"
    style:left="{info.left}px"
    role="toolbar"
    aria-label="Selection"
  >
    {#if info.shapes}
      <div class="pal-wrap">
        <button class="cbtn" aria-label="Colour" onclick={() => (paletteOpen = !paletteOpen)}>
          <span
            class="swatch"
            style:background={info.kind === "fill" ? info.colour.stroke : info.colour.fill}
            style:border-color={info.colour.stroke}
          ></span>
        </button>
        {#if paletteOpen}
          <div class="palette glass" role="listbox" aria-label="Colours">
            {#each PALETTE as c (c.name)}
              <button
                class="pcell"
                class:on={c === info.colour}
                title={c.name}
                aria-label={c.name}
                onclick={() => setColour(c)}
                style:background={c.fill}
                style:border-color={c.stroke}
              ></button>
            {/each}
          </div>
        {/if}
      </div>
      <div class="seg" role="radiogroup" aria-label="Shape style">
        {#each [["fill", "Fill"], ["border", "Outline"], ["dashed", "Dash"], ["transparent", "Transparent"]] as [k, label] (k)}
          <button
            class="cbtn sm"
            class:active={info.kind === k}
            role="radio"
            aria-checked={info.kind === k}
            aria-label={label}
            title={label}
            onclick={() => setKind(k as ShapeStyleKind)}
          >
            <span class="kind {k}"></span>
          </button>
        {/each}
      </div>
      <span class="csep"></span>
    {:else if info.sticky}
      <div class="pal-wrap">
        <button class="cbtn" aria-label="Colour" onclick={() => (paletteOpen = !paletteOpen)}>
          <span class="swatch" style:background={info.fill} style:border-color="rgba(41,56,69,.25)"></span>
        </button>
        {#if paletteOpen}
          <div class="palette glass sticky" role="listbox" aria-label="Colours">
            {#each STICKY_COLOURS as c (c.name)}
              <button
                class="pcell"
                class:on={c.fill === info.fill}
                title={c.name}
                aria-label={c.name}
                onclick={() => setSticky(c.fill)}
                style:background={c.fill}
                style:border-color="rgba(41,56,69,.2)"
              ></button>
            {/each}
          </div>
        {/if}
      </div>
      <span class="csep"></span>
    {:else if info.frame}
      {@const frame = info.frame}
      <div class="seg" role="radiogroup" aria-label="Device">
        {#each ["plain", "window", "iphone", "android", "tablet", "watch", "iphone-duo"] as const as d (d)}
          <button
            class="cbtn sm txt wide"
            class:active={frame.device === d}
            role="radio"
            aria-checked={frame.device === d}
            onclick={() => editor.setDevice(d as DeviceKind)}
          >
            {DEVICE_LABELS[d]}
          </button>
        {/each}
      </div>
      <span class="csep"></span>
    {:else if info.wire && TOGGLES[info.wire.kind]}
      {@const wire = info.wire}
      <button
        class="cbtn sm txt wide"
        class:active={wire.checked}
        aria-pressed={wire.checked}
        onclick={() => editor.updateSelected("Component state", () => ({ checked: !wire.checked }))}
      >
        {TOGGLES[wire.kind]}
      </button>
      <span class="csep"></span>
    {:else if info.icon}
      {@const icon = info.icon}
      <div class="pal-wrap">
        <button class="cbtn" aria-label="Icon colour" onclick={() => (paletteOpen = !paletteOpen)}>
          <span class="swatch" style:background={icon.style.stroke}></span>
        </button>
        {#if paletteOpen}
          <div class="palette glass" role="listbox" aria-label="Colours">
            {#each PALETTE as c (c.name)}
              <button
                class="pcell"
                class:on={c.stroke === icon.style.stroke}
                title={c.name}
                aria-label={c.name}
                onclick={() => setIconColour(c.stroke)}
                style:background={c.stroke}
                style:border-color={c.stroke}
              ></button>
            {/each}
          </div>
        {/if}
      </div>
      <div class="seg" role="radiogroup" aria-label="Icon style">
        {#each ICON_VARIANTS as [v, label] (v)}
          <button
            class="cbtn sm"
            class:active={icon.variant === v}
            role="radio"
            aria-checked={icon.variant === v}
            aria-label="{label} icon"
            title={label}
            onclick={() => editor.updateSelected("Icon style", () => ({ variant: v }))}
          >
            <svg
              viewBox="0 0 16 16"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
            >
              <rect
                x="3"
                y="3"
                width="10"
                height="10"
                rx="2"
                fill={v === "outline" ? "none" : "currentColor"}
                fill-opacity={v === "colour" ? 0.3 : 1}
              />
            </svg>
          </button>
        {/each}
      </div>
      <span class="csep"></span>
    {:else if info.mindIcon}
      <button class="cbtn txt" aria-label="Remove icon" onclick={() => editor.clearMindIcon()}>
        Remove icon
      </button>
      <span class="csep"></span>
    {:else if info.conn}
      {@const conn = info.conn}
      <div class="pal-wrap">
        <button class="cbtn" aria-label="Line colour" onclick={() => (paletteOpen = !paletteOpen)}>
          <span class="swatch line" style:background={conn.style.stroke}></span>
        </button>
        {#if paletteOpen}
          <div class="palette glass" role="listbox" aria-label="Colours">
            {#each PALETTE as c (c.name)}
              <button
                class="pcell"
                class:on={c.stroke === conn.style.stroke}
                title={c.name}
                aria-label={c.name}
                onclick={() => setLineColour(c.stroke)}
                style:background={c.stroke}
                style:border-color={c.stroke}
              ></button>
            {/each}
          </div>
        {/if}
      </div>
      <div class="seg" role="radiogroup" aria-label="Line type">
        {#each [["elbow", "Elbow"], ["straight", "Straight"], ["curved", "Curved"]] as [k, label] (k)}
          <button
            class="cbtn sm"
            class:active={conn.routing === k}
            role="radio"
            aria-checked={conn.routing === k}
            aria-label={label}
            title={label}
            onclick={() => setRouting(k as Routing)}
          >
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
              {#if k === "elbow"}<path d="M3 13V8h10V3" />{:else if k === "straight"}<path
                  d="M3 13 13 3"
                />{:else}<path d="M3 13C3 6 13 10 13 3" />{/if}
            </svg>
          </button>
        {/each}
      </div>
      <button
        class="cbtn sm"
        class:active={conn.arrowStart !== "none"}
        aria-label="Start arrow"
        title="Start arrow"
        onclick={() => toggleArrow("arrowStart", conn.arrowStart)}
      >
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
          <path d="M14 8H3M7 4 3 8l4 4" />
        </svg>
      </button>
      <button
        class="cbtn sm"
        class:active={conn.arrowEnd !== "none"}
        aria-label="End arrow"
        title="End arrow"
        onclick={() => toggleArrow("arrowEnd", conn.arrowEnd)}
      >
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
          <path d="M2 8h11M9 4l4 4-4 4" />
        </svg>
      </button>
      <button
        class="cbtn sm"
        class:active={conn.style.strokeStyle === "dashed"}
        aria-label="Dashed line"
        title="Dashed line"
        onclick={toggleDashed}
      >
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
          <path d="M2 8h3M7 8h3M12 8h2" />
        </svg>
      </button>
      <span class="csep"></span>
    {/if}
    {#if info.size !== null}
      <div class="seg" role="radiogroup" aria-label="Text size">
        {#each TEXT_SIZES as t (t.label)}
          <button
            class="cbtn sm txt"
            class:active={info.size === t.size}
            role="radio"
            aria-checked={info.size === t.size}
            aria-label="Text size {t.label}"
            title="Text size {t.label}"
            onclick={() => editor.setFont({ size: t.size })}
          >
            {t.label}
          </button>
        {/each}
      </div>
      <span class="csep"></span>
    {/if}
    <button class="cbtn" aria-label="Duplicate" title="Duplicate  ⌘D" onclick={() => editor.duplicate()}>
      <Copy size={17} />
    </button>
    <button
      class="cbtn"
      aria-label="Bring to front"
      title="Bring to front  ]"
      onclick={() => editor.reorder("front")}
    >
      <BringToFront size={17} />
    </button>
    <button
      class="cbtn"
      aria-label="Send to back"
      title="Send to back  ["
      onclick={() => editor.reorder("back")}
    >
      <SendToBack size={17} />
    </button>
    {#if info.grouped}
      <button class="cbtn" aria-label="Ungroup" title="Ungroup  ⌘⇧G" onclick={() => editor.ungroup()}>
        <Ungroup size={17} />
      </button>
    {:else if info.count > 1}
      <button class="cbtn" aria-label="Group" title="Group  ⌘G" onclick={() => editor.group()}>
        <Group size={17} />
      </button>
    {/if}
    <button
      class="cbtn"
      aria-label={info.locked ? "Unlock" : "Lock"}
      title="Lock  ⌘⇧L"
      onclick={() => editor.toggleLock()}
    >
      {#if info.locked}<Lock size={17} />{:else}<LockOpen size={17} />{/if}
    </button>
    <button class="cbtn" aria-label="Delete" title="Delete  ⌫" onclick={() => editor.deleteSelection()}>
      <Trash2 size={17} />
    </button>
    <span class="csep"></span>
    <button
      class="cbtn"
      aria-label="Deselect"
      title="Deselect  Esc"
      onclick={() => editor.scene.setSelection([])}
    >
      <X size={17} />
    </button>
  </div>
{/if}

<style>
  .contextbar {
    position: absolute;
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 5px;
    border-radius: 14px;
    z-index: 12;
    color: var(--ink);
  }
  .cbtn {
    min-width: 32px;
    height: 32px;
    padding: 0 7px;
    border: 0;
    border-radius: 9px;
    background: transparent;
    display: grid;
    place-items: center;
  }
  .cbtn.sm {
    min-width: 28px;
    padding: 0 5px;
  }
  .cbtn:hover {
    background: var(--glass-hover);
  }
  .cbtn.active {
    background: var(--accent);
    color: #fff;
  }
  .csep {
    width: 1px;
    height: 20px;
    background: currentColor;
    opacity: 0.15;
    margin: 0 3px;
  }
  .swatch {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    border: 2px solid;
  }
  .seg {
    display: flex;
    gap: 2px;
  }
  .kind {
    width: 14px;
    height: 14px;
    border-radius: 3px;
    border: 1.5px solid currentColor;
  }
  .kind.fill {
    background: currentColor;
  }
  .kind.dashed {
    border-style: dashed;
  }
  .kind.transparent {
    border-style: dotted;
    opacity: 0.7;
  }
  .pal-wrap {
    position: relative;
  }
  .palette {
    position: absolute;
    top: 42px;
    left: -5px;
    display: grid;
    grid-template-columns: repeat(5, 26px);
    gap: 6px;
    padding: 10px;
    border-radius: 14px;
    background: var(--glass-strong);
  }
  .pcell {
    width: 26px;
    height: 26px;
    border-radius: 50%;
    border: 2px solid;
    padding: 0;
  }
  .pcell.on {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
  .cbtn svg {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.6;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .cbtn.txt {
    font-size: 11px;
    font-weight: 600;
    min-width: 26px;
  }
  .swatch.line {
    height: 4px;
    border-radius: 2px;
    border: 0;
  }
  .cbtn.wide {
    padding: 0 9px;
  }
  .palette.sticky {
    grid-template-columns: repeat(7, 1fr);
  }
</style>
