export interface BarTipSpec {
  label: string;
  keys?: readonly string[];
  /** Set true for tooltips inside an open popover (e.g. arrowhead picker) so they aren't suppressed by bar popover state. */
  inPopover?: boolean;
}

export type BarTipInput = string | BarTipSpec | null | undefined;

interface ActiveTip {
  label: string;
  keys: readonly string[];
  rect: DOMRect;
  node: HTMLElement;
  inPopover: boolean;
}

const COLD_DELAY_MS = 450;
const WARM_WINDOW_MS = 350;

class TooltipState {
  current = $state<ActiveTip | null>(null);
  suppressed = $state(false);
  private timer: ReturnType<typeof setTimeout> | null = null;
  private lastHiddenAt = 0;
  private activeNode: HTMLElement | null = null;

  private clearTimer() {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  setSuppressed(v: boolean) {
    this.suppressed = v;
    if (v && this.current && !this.current.inPopover) {
      this.clearTimer();
      this.current = null;
      this.activeNode = null;
    }
  }

  private pending: BarTipSpec | null = null;

  enter(node: HTMLElement, spec: BarTipSpec) {
    if (this.suppressed && !spec.inPopover) return;
    this.clearTimer();
    this.activeNode = node;
    this.pending = spec;
    const warm = this.current !== null || performance.now() - this.lastHiddenAt < WARM_WINDOW_MS;
    const show = () => {
      if (this.activeNode !== node) return;
      const latest = this.pending ?? spec;
      if (this.suppressed && !latest.inPopover) return;
      this.pending = null;
      this.current = {
        label: latest.label,
        keys: latest.keys ?? [],
        rect: node.getBoundingClientRect(),
        node,
        inPopover: !!latest.inPopover,
      };
    };
    if (warm) show();
    else this.timer = setTimeout(show, COLD_DELAY_MS);
  }

  update(node: HTMLElement, spec: BarTipSpec | null) {
    if (this.activeNode !== node) return;
    if (!spec) {
      this.leave(node);
      return;
    }
    if (!this.current) this.pending = spec;
    if (this.current && this.current.node === node) {
      this.current = {
        label: spec.label,
        keys: spec.keys ?? [],
        rect: node.getBoundingClientRect(),
        node,
        inPopover: !!spec.inPopover,
      };
    }
  }

  leave(node: HTMLElement, immediate = false) {
    if (this.activeNode !== node) return;
    this.clearTimer();
    this.activeNode = null;
    if (this.current) {
      this.current = null;
      this.lastHiddenAt = immediate ? 0 : performance.now();
    }
  }

  hideAll() {
    this.clearTimer();
    this.activeNode = null;
    this.current = null;
    this.lastHiddenAt = 0;
  }
}

export const barTooltipState = new TooltipState();

function normalize(input: BarTipInput): BarTipSpec | null {
  if (!input) return null;
  if (typeof input === "string") return { label: input };
  if (!input.label) return null;
  return input;
}

/** Svelte action that attaches a Whimsical-style dark hover tooltip to any selection-bar control. */
export function barTip(node: HTMLElement, initial: BarTipInput) {
  let spec = normalize(initial);

  const onEnter = () => {
    if (spec) barTooltipState.enter(node, spec);
  };
  const onLeave = () => barTooltipState.leave(node, false);
  const onDown = () => barTooltipState.leave(node, true);

  node.addEventListener("pointerenter", onEnter);
  node.addEventListener("pointerleave", onLeave);
  node.addEventListener("pointerdown", onDown);
  node.addEventListener("focusin", onEnter);
  node.addEventListener("focusout", onLeave);

  return {
    update(next: BarTipInput) {
      spec = normalize(next);
      barTooltipState.update(node, spec);
    },
    destroy() {
      barTooltipState.leave(node, true);
      node.removeEventListener("pointerenter", onEnter);
      node.removeEventListener("pointerleave", onLeave);
      node.removeEventListener("pointerdown", onDown);
      node.removeEventListener("focusin", onEnter);
      node.removeEventListener("focusout", onLeave);
    },
  };
}
