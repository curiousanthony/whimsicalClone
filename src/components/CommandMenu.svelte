<script lang="ts">
  import { untrack } from "svelte";
  import { pointerCursor, togglePointerCursor } from "../lib/pointerCursor";
  import type { Editor } from "../lib/canvas/editor";
  import { buildCommands, filterCommands, type Command } from "../lib/canvas/commands";

  let {
    editor,
    onClose,
    onCheckUpdates,
    onNotice,
  }: { editor: Editor; onClose: () => void; onCheckUpdates?: () => void; onNotice?: (msg: string) => void } =
    $props();

  const all = untrack(() => {
    const list = buildCommands(editor);
    if (onCheckUpdates)
      list.push({
        id: "check-updates",
        label: "Check for updates",
        group: "Board",
        keys: "",
        ours: true,
        enabled: () => true,
        run: () => onCheckUpdates?.(),
      });
    list.push({
      id: "pointer-cursor",
      label: "Turn off pointer cursor on interactive elements",
      group: "Board",
      keys: "",
      ours: true,
      enabled: () => true,
      run: () =>
        void togglePointerCursor().catch(() =>
          onNotice?.("Couldn't save the pointer cursor setting. Try again."),
        ),
    });
    return list;
  });
  let q = $state("");
  let hi = $state(0);
  let input: HTMLInputElement | undefined = $state();
  let list: HTMLElement | undefined = $state();

  const shown = $derived(
    filterCommands(
      all.map((c) =>
        c.id === "pointer-cursor"
          ? {
              ...c,
              label: $pointerCursor
                ? "Turn off pointer cursor on interactive elements"
                : "Turn on pointer cursor on interactive elements",
            }
          : c,
      ),
      q,
    ),
  );
  $effect(() => {
    void q;
    hi = shown.findIndex((c) => c.enabled());
    if (hi < 0) hi = 0;
  });
  $effect(() => input?.focus());
  $effect(() => {
    void hi;
    list?.querySelector<HTMLElement>('[data-hi="true"]')?.scrollIntoView({ block: "nearest" });
  });

  function run(c: Command) {
    if (!c.enabled()) return;
    onClose();
    // after the menu is gone, so the action sees the board focused
    queueMicrotask(() => c.run());
  }
  function step(d: number) {
    const n = shown.length;
    for (let i = 1; i <= n; i++) {
      const j = (hi + d * i + n * 4) % n;
      if (shown[j]!.enabled()) return void (hi = j);
    }
  }
  function key(e: KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      step(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      step(-1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const c = shown[hi];
      if (c) run(c);
    }
  }
</script>

<div class="scrim" role="presentation" onpointerdown={onClose}></div>
<div class="menu glass" role="dialog" aria-label="Command menu">
  <input
    bind:this={input}
    bind:value={q}
    onkeydown={key}
    placeholder="Type a command or search…"
    aria-label="Search commands"
    role="combobox"
    aria-expanded="true"
    aria-controls="cmd-list"
  />
  <ul id="cmd-list" role="listbox" bind:this={list}>
    {#each shown as c, i (c.id)}
      {#if i === 0 || shown[i - 1]!.group !== c.group}
        <li class="group" role="presentation">{c.group}</li>
      {/if}
      <li
        role="option"
        aria-selected={i === hi}
        aria-disabled={!c.enabled()}
        class:hi={i === hi}
        class:off={!c.enabled()}
        data-hi={i === hi}
        onpointermove={() => c.enabled() && (hi = i)}
        onclick={() => run(c)}
        onkeydown={() => {}}
      >
        <span>{c.label}</span>
        {#if c.keys}<kbd>{c.keys}</kbd>{/if}
      </li>
    {:else}
      <li class="empty">No command matches “{q}”</li>
    {/each}
  </ul>
</div>

<style>
  .scrim {
    position: absolute;
    inset: 0;
    z-index: 40;
  }
  .menu {
    position: absolute;
    top: 96px;
    left: 50%;
    transform: translateX(-50%);
    width: 520px;
    max-height: min(460px, calc(100vh - 140px));
    display: flex;
    flex-direction: column;
    border-radius: 14px;
    overflow: hidden;
    z-index: 41;
    background: var(--glass-strong);
  }
  input {
    border: 0;
    outline: none;
    background: transparent;
    font-size: 15px;
    padding: 15px 18px;
    border-bottom: 1px solid rgba(41, 56, 69, 0.1);
    color: var(--ink, #293845);
    user-select: text;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 6px;
    overflow: auto;
  }
  li[role="option"] {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 7px 12px;
    border-radius: 8px;
    font-size: 13.5px;
    cursor: default;
  }
  li.hi {
    background: rgba(124, 58, 237, 0.12);
  }
  li.off {
    opacity: 0.4;
  }
  .group {
    padding: 10px 12px 4px;
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: rgba(41, 56, 69, 0.55);
  }
  kbd {
    font-family: inherit;
    font-size: 11.5px;
    padding: 2px 6px;
    border-radius: 5px;
    background: rgba(41, 56, 69, 0.08);
    color: rgba(41, 56, 69, 0.75);
  }
  .empty {
    padding: 14px 12px;
    color: rgba(41, 56, 69, 0.55);
    font-size: 13px;
  }
</style>
