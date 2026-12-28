<script lang="ts">
  import { RefreshCw, CircleCheck, CircleAlert } from "@lucide/svelte";
  import type { Updater } from "../lib/updater/updater";

  let { updater, version }: { updater: Updater; version: number } = $props();
  const s = $derived((void version, updater.state));

  const label = $derived.by(() => {
    switch (s.phase) {
      case "checking":
        return "Checking for updates…";
      case "upToDate":
        return s.manual ? "You're up to date" : "Check for updates";
      case "available":
        return "Update available";
      case "downloading":
      case "installing":
      case "restarting":
        return "Updating…";
      case "error":
        return "Check failed · retry";
      default:
        return "Check for updates";
    }
  });

  function click() {
    // also brings the banner back if it was dismissed
    void updater.check(true);
  }
</script>

{#if s.supported}
  <div class="version" data-testid="version-pill" data-phase={s.phase}>
    <button
      class="check"
      class:bad={s.phase === "error"}
      class:new={s.phase === "available"}
      onclick={click}
      disabled={s.phase === "checking" || s.phase === "downloading"}
      title={s.phase === "error" ? (s.error ?? "") : "Check for updates"}
    >
      {#if s.phase === "upToDate" && s.manual}
        <CircleCheck size={13} />
      {:else if s.phase === "error"}
        <CircleAlert size={13} />
      {:else}
        <RefreshCw size={13} class={s.phase === "checking" ? "spin" : ""} />
      {/if}
      <span>{label}</span>
    </button>
    <span class="v" title="Current version">v{s.currentVersion}</span>
  </div>
{/if}

<style>
  .version {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    padding: 6px 0 0;
    margin-top: 4px;
    border-top: 1px solid rgba(41, 56, 69, 0.08);
    font-size: 12px;
    color: var(--muted);
  }
  .v {
    padding: 2px 4px;
    font-variant-numeric: tabular-nums;
  }
  .check {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    border: 0;
    background: transparent;
    color: var(--muted);
    font-size: 12px;
    padding: 3px 6px;
    border-radius: 7px;
    min-width: 0;
  }
  .check span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .check:hover {
    background: var(--glass-hover);
    color: var(--ink);
  }
  .check.new {
    color: var(--accent);
    font-weight: 600;
  }
  .check.bad {
    color: var(--danger);
  }
  .check :global(.spin) {
    animation: spin 1s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
</style>
