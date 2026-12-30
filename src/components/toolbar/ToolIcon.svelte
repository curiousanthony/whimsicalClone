<script lang="ts">
  import {
    Workflow,
    PanelsTopLeft,
    MousePointer2,
    Hand,
    Shapes,
    StickyNote,
    NotebookPen,
    GitFork,
    LayoutPanelTop,
    AppWindow,
    CornerUpRight,
    Type,
    Smile,
    Link,
    Pencil,
    GalleryVerticalEnd,
    LayoutPanelLeft,
    SquarePlus,
  } from "@lucide/svelte";
  import type { Component } from "svelte";
  import type { ToolIcon } from "../../lib/canvas/toolbar";

  let {
    icon,
    size = 20,
    strokeWidth = 1.75,
  }: { icon: ToolIcon; size?: number; strokeWidth?: number } = $props();
  const MAP: Record<ToolIcon, Component<{ size?: number; strokeWidth?: number }>> = {
    diagram: Workflow,
    wireframe: PanelsTopLeft,
    select: MousePointer2,
    hand: Hand,
    shapes: Shapes,
    sticky: StickyNote,
    note: NotebookPen,
    mindmap: GitFork,
    components: LayoutPanelTop,
    device: AppWindow,
    connector: CornerUpRight,
    text: Type,
    icons: Smile,
    link: Link,
    pencil: Pencil,
    section: GalleryVerticalEnd,
    layout: LayoutPanelLeft,
    plus: SquarePlus,
  };
  const C = $derived(MAP[icon]);
</script>

<C {size} strokeWidth={icon === "text" ? (1.5 * 24) / size : strokeWidth} />
