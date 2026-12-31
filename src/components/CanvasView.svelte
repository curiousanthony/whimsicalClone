<script lang="ts">
  import { onMount } from "svelte";

  import type { Editor } from "../lib/canvas/editor";
  import { renderScene, type RenderStats } from "../lib/canvas/renderer";
  import { openLink } from "../lib/platform";
  import { pointerCursor } from "../lib/pointerCursor";

  let {
    editor,
    version,
    onContextMenu,
    onNotice,
  }: {
    editor: Editor;
    version: number;
    onContextMenu?: (x: number, y: number) => void;
    onNotice?: (msg: string) => void;
  } = $props();

  let canvas: HTMLCanvasElement;
  let host: HTMLDivElement;
  let frame = 0;
  let eraserAt = $state<{ x: number; y: number } | null>(null);
  const cursor = $derived((void version, void $pointerCursor, editor.cursor));
  let lastStats: RenderStats = { drawn: 0, culled: 0 };

  function draw() {
    frame = 0;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const { w, h } = editor.viewport;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const t0 = performance.now();
    const placement = editor.placementPreview();
    lastStats = renderScene(ctx, {
      elements: editor.scene.data.elements,
      order: editor.scene.data.order,
      camera: editor.camera,
      width: w,
      height: h,
      dpr,
      selection: editor.scene.selection,
      hoverId: editor.hoverId,
      hoverLabel: editor.hoverLabel,
      marquee: editor.marqueeRect,
      showHandles: !editor.isTransforming || editor.interactionKind === "resize",
      sizeLabel:
        editor.interactionKind === "resize" && editor.selectionBounds()
          ? Math.round(editor.selectionBounds()!.w) + " x " + Math.round(editor.selectionBounds()!.h)
          : null,
      editingId: editor.editingId,
      editingPart:
        editor.editPart && typeof editor.editPart === "object" && "dropdown" in editor.editPart
          ? "text"
          : editor.editPart,
      tableTarget: editor.tableTarget,
      guides: editor.guides.length ? editor.guides : placement.guides,
      targetId: editor.targetId,
      dropContainerId: editor.dropContainerId,
      noteDropTargetId: editor.noteDropTargetId,
      dotsFor: editor.isTransforming || editor.interactionKind === "marquee" ? null : editor.triggerHost,
      hoverDot: editor.hoverDot,
      hoverTabEnd: editor.hoverTabEnd,
      hoverMindAdd: editor.hoverMindAdd,
      mindDropTarget: editor.mindDropTarget,
      mindDragGhost: editor.mindDragGhost,
      fadedMindBranchIds: editor.fadedMindBranchIds,
      hoverNoteBadgeId: editor.hoverNoteBadgeId,
      openNoteId: editor.openNoteId,
      usedSides: editor.triggerHost ? editor.usedSides(editor.triggerHost) : undefined,
      // wireframe mode hides the dot grid (and snaps to whole pixels), spec §1.8
      showGrid: editor.mode !== "wireframe",
      liveStroke: editor.liveStroke,
      ghost: placement.ghost,
      quickPreview: editor.quickAddPreview(),
      eraser:
        editor.mode === "drawing" && editor.draw.tool === "eraser" && eraserAt ? { ...eraserAt, r: 8 } : null,
    });
    canvas.dataset.drawn = String(lastStats.drawn);
    canvas.dataset.frameMs = (performance.now() - t0).toFixed(2);
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(draw);
  }

  $effect(() => {
    void version;
    schedule();
  });

  function local(e: PointerEvent | WheelEvent | MouseEvent) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function pointer(e: PointerEvent | MouseEvent) {
    return {
      pressure: "pressure" in e && e.pointerType === "pen" ? e.pressure : undefined,
      time: e.timeStamp,
      ...local(e),
      button: e.button,
      shiftKey: e.shiftKey,
      altKey: e.altKey,
      metaKey: e.metaKey,
      ctrlKey: e.ctrlKey,
    };
  }

  onMount(() => {
    const r0 = host.getBoundingClientRect();
    editor.setViewport(r0.width, r0.height);
    const ro = new ResizeObserver(() => {
      const r = host.getBoundingClientRect();
      editor.setViewport(r.width, r.height);
      draw();
    });
    ro.observe(host);

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      editor.handleWheel({
        ...local(e),
        deltaX: e.deltaX,
        deltaY: e.deltaY,
        deltaMode: e.deltaMode,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        shiftKey: e.shiftKey,
      });
    };
    // Safari / WKWebView trackpad pinch
    type GestureEv = Event & { scale: number; clientX: number; clientY: number };
    const onGestureStart = (e: Event) => {
      e.preventDefault();
      editor.gestureStart();
    };
    const onGestureChange = (e: Event) => {
      e.preventDefault();
      const g = e as GestureEv;
      const r = canvas.getBoundingClientRect();
      editor.gestureChange(g.scale, { x: g.clientX - r.left, y: g.clientY - r.top });
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    canvas.addEventListener("gesturestart", onGestureStart);
    canvas.addEventListener("gesturechange", onGestureChange);
    // At low zoom the text field has a minimum width and can cover the tab end handle.
    const isTextField = (e: Event) =>
      e.target instanceof HTMLTextAreaElement && e.target.classList.contains("text-edit");
    const onHandleDown = (e: PointerEvent) => {
      if (e.button !== 0 || !isTextField(e)) return;
      const q = pointer(e);
      if (!editor.tabEndHandleAt(q)) return;
      e.preventDefault();
      e.stopPropagation();
      canvas.setPointerCapture(e.pointerId);
      editor.pointerDown(q);
    };
    const onHandleMove = (e: PointerEvent) => {
      if (!isTextField(e) || editor.interactionKind !== "idle") return;
      const q = pointer(e);
      if (editor.tabEndHandleAt(q) || editor.hoverTabEnd) {
        editor.pointerMove(q);
        (e.target as HTMLElement).style.setProperty(
          "cursor",
          editor.hoverTabEnd ? ($pointerCursor ? "pointer" : "default") : "",
          editor.hoverTabEnd ? "important" : "",
        );
      }
    };
    const onHandleMouseDown = (e: MouseEvent) => {
      if (e.button === 0 && isTextField(e) && editor.interactionKind === "wire-tab-end") e.preventDefault();
    };
    window.addEventListener("pointerdown", onHandleDown, true);
    window.addEventListener("pointermove", onHandleMove, true);
    window.addEventListener("mousedown", onHandleMouseDown, true);
    return () => {
      window.removeEventListener("pointerdown", onHandleDown, true);
      window.removeEventListener("pointermove", onHandleMove, true);
      window.removeEventListener("mousedown", onHandleMouseDown, true);
      ro.disconnect();
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("gesturestart", onGestureStart);
      canvas.removeEventListener("gesturechange", onGestureChange);
      if (frame) cancelAnimationFrame(frame);
    };
  });
</script>

<div class="host" bind:this={host} style:cursor>
  <canvas
    bind:this={canvas}
    aria-label="Board canvas"
    data-testid="board-canvas"
    onpointerdown={(e) => {
      if (e.button === 2) return;
      const q = pointer(e);
      // Note badges are painted above link badges, so when the two overlap the note badge wins.
      const noteBadgeId =
        e.button === 0 &&
        !editor.spaceHeld &&
        !editor.zHeld &&
        editor.tool === "select" &&
        editor.mode !== "drawing" &&
        !editor.handleAt(q)
          ? editor.noteBadgeAt(q)
          : null;
      if (noteBadgeId) {
        editor.scene.setSelection([noteBadgeId]);
        editor.openNote(noteBadgeId);
        return;
      }
      const link = editor.tool === "select" && editor.mode !== "drawing" ? editor.linkAt(q) : null;
      if (link) {
        openLink(link).catch((err) => onNotice?.(String(err)));
        return;
      }
      canvas.setPointerCapture(e.pointerId);
      editor.pointerDown(q);
    }}
    onmousedown={(e) => {
      // Keep the tab editor open until the pointer is released over its end handle.
      if (e.button === 0 && editor.interactionKind === "wire-tab-end") e.preventDefault();
    }}
    onpointermove={(e) => {
      const q = pointer(e);
      if (editor.mode === "drawing" && editor.draw.tool === "eraser") eraserAt = { x: q.x, y: q.y };
      editor.pointerMove(q);
    }}
    onpointerup={(e) => {
      if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
      editor.pointerUp(pointer(e));
    }}
    onpointercancel={() => editor.cancelInteraction()}
    ondblclick={(e) => editor.doubleClick(pointer(e))}
    onpointerleave={() => {
      eraserAt = null;
      editor.pointerLeave();
      if (editor.interactionKind === "idle" && (editor.dotsFor || editor.hoverId)) {
        // a selected shape keeps its quick-add triggers even when the pointer leaves the canvas
        editor.dotsFor = editor.scene.selection.size === 1 ? editor.dotsFor : null;
        editor.hoverDot = null;
        editor.hoverId = null;
        editor.setCamera(editor.camera);
      }
    }}
    oncontextmenu={(e) => {
      e.preventDefault();
      if (editor.mode === "drawing" || editor.editingId) return;
      // right-click selects what is under the cursor (keeping a multi-selection it is part of)
      const q = pointer(e);
      const hit = editor.hitTest(editor.toWorld(q));
      if (hit && !editor.scene.selection.has(hit.id)) editor.scene.setSelection([hit.id]);
      else if (!hit) editor.scene.setSelection([]);
      onContextMenu?.(e.clientX, e.clientY);
    }}
  ></canvas>
</div>

<style>
  .host {
    position: absolute;
    inset: 0;
    overflow: hidden;
  }
  canvas {
    display: block;
    width: 100%;
    height: 100%;
    touch-action: none;
  }
</style>
