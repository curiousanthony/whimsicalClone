<script lang="ts">
  import { ChevronLeft, ChevronDown, CloudOff } from "@lucide/svelte";
  import whimsyIcon from "../assets/whimsy-icon.png";
  import { onMount } from "svelte";

  let {
    title,
    status = "",
    offline = false,
    onHome,
    onRename,
    onInfo,
    onSaveAs,
    onExport,
  }: {
    title: string;
    status?: string;
    offline?: boolean;
    onHome: () => void;
    onRename?: (name: string) => void;
    onInfo?: () => void;
    onSaveAs?: () => void;
    onExport?: () => void;
  } = $props();

  let menu = $state(false);
  let editing = $state(false);
  let value = $state("");

  function startRename() {
    menu = false;
    value = title;
    editing = true;
  }
  function commit() {
    if (editing && value.trim() && value.trim() !== title) onRename?.(value.trim());
    editing = false;
  }
  onMount(() => {
    const close = () => (menu = false);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  });
</script>

<!-- The whole bar is a native drag region; buttons inside stay clickable. -->
<header class="titlebar" data-tauri-drag-region>
  <button class="tb-btn" onclick={onHome} aria-label="Back to home"><ChevronLeft size={16} /> Home</button>
  <img class="file-icon" src={whimsyIcon} alt="" draggable="false" data-tauri-drag-region />
  {#if editing}
    <!-- svelte-ignore a11y_autofocus -->
    <input
      class="title-input"
      aria-label="Board name"
      autofocus
      bind:value
      onkeydown={(e) => {
        if (e.key === "Enter") commit();
        if (e.key === "Escape") editing = false;
        e.stopPropagation();
      }}
      onblur={commit}
    />
  {:else}
    <div class="title-wrap">
      <button
        class="title"
        aria-label="Board menu"
        ondblclick={startRename}
        onclick={(e) => {
          e.stopPropagation();
          menu = !menu;
        }}
      >
        {title}
        <ChevronDown size={13} />
      </button>
      {#if menu}
        <div
          class="menu glass"
          role="menu"
          tabindex="-1"
          onclick={(e) => e.stopPropagation()}
          onkeydown={() => {}}
        >
          <button role="menuitem" onclick={startRename}>Rename</button>
          <button
            role="menuitem"
            onclick={() => {
              menu = false;
              onInfo?.();
            }}
          >
            Board info
          </button>
          <button
            role="menuitem"
            onclick={() => {
              menu = false;
              onSaveAs?.();
            }}
          >
            Save as…
          </button>
          <button
            role="menuitem"
            onclick={() => {
              menu = false;
              onExport?.();
            }}
          >
            Export…
          </button>
          <div class="sep"></div>
          <button
            role="menuitem"
            onclick={() => {
              menu = false;
              onHome();
            }}
          >
            Back to home
          </button>
        </div>
      {/if}
    </div>
  {/if}
  <span class="spacer" data-tauri-drag-region></span>
  {#if status}<span class="status" class:offline role="status" data-tauri-drag-region>
      {#if offline}<CloudOff size={13} />{/if}{status}
    </span>{/if}
</header>

<style>
  .titlebar {
    position: absolute;
    inset: 0 0 auto 0;
    height: var(--titlebar-h);
    display: flex;
    align-items: center;
    gap: 10px;
    /* leave room for the macOS traffic lights */
    padding: 0 14px 0 84px;
    background: rgba(240, 244, 247, 0.55);
    -webkit-backdrop-filter: blur(18px) saturate(1.5);
    backdrop-filter: blur(18px) saturate(1.5);
    border-bottom: 1px solid rgba(41, 56, 69, 0.08);
    z-index: 20;
  }
  .tb-btn {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    border: 0;
    background: rgba(41, 56, 69, 0.06);
    border-radius: 9px;
    padding: 4px 10px 4px 6px;
    font-size: 13px;
  }
  .tb-btn:hover {
    background: rgba(41, 56, 69, 0.12);
  }
  /* Whimsy Liquid Glass app icon (includes its own transparent margin). */
  .file-icon {
    width: 28px;
    height: 28px;
    margin: -3px;
    display: block;
    user-select: none;
  }
  .title-wrap {
    position: relative;
  }
  .title {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    border: 0;
    background: transparent;
    font-weight: 600;
    padding: 4px 6px;
    border-radius: 8px;
  }
  .title:hover {
    background: rgba(41, 56, 69, 0.07);
  }
  .title-input {
    font-weight: 600;
    border: 1px solid var(--accent);
    border-radius: 7px;
    padding: 3px 6px;
    outline: none;
    user-select: text;
  }
  .menu {
    position: absolute;
    top: 34px;
    left: 0;
    width: 180px;
    padding: 6px;
    border-radius: 12px;
    background: var(--glass-strong);
    display: flex;
    flex-direction: column;
    z-index: 40;
  }
  .menu button {
    border: 0;
    background: transparent;
    text-align: left;
    padding: 6px 9px;
    border-radius: 7px;
    font-size: 13px;
  }
  .menu button:hover {
    background: var(--glass-hover);
  }
  .sep {
    height: 1px;
    background: rgba(41, 56, 69, 0.1);
    margin: 4px 0;
  }
  .spacer {
    flex: 1;
    align-self: stretch;
  }
  .status {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: var(--muted);
    font-size: 12.5px;
  }
  .status.offline {
    color: var(--danger);
    font-weight: 600;
  }
</style>
