<script lang="ts">
  import { ArrowDownToLine, X, RotateCw, CircleAlert, CircleCheck } from "@lucide/svelte";
  import { progressLabel, type Updater } from "../lib/updater/updater";

  let {
    updater,
    version,
    where = "home",
  }: { updater: Updater; version: number; where?: "home" | "board" } = $props();

  const s = $derived((void version, updater.state));
  const visible = $derived((void version, updater.bannerVisible));
  const pct = $derived(progressLabel(s));
  const working = $derived(s.phase === "downloading" || s.phase === "installing" || s.phase === "restarting");

  // Manual checks also report "checking", "up to date" and failures in the same corner, briefly.
  let statusHidden = $state(false);
  const status = $derived(
    s.supported && s.manual && (s.phase === "checking" || s.phase === "upToDate" || s.phase === "error"),
  );
  $effect(() => {
    void s.phase;
    void s.manual;
    statusHidden = false;
    if (s.manual && (s.phase === "upToDate" || s.phase === "error")) {
      const t = setTimeout(() => (statusHidden = true), 4500);
      return () => clearTimeout(t);
    }
  });
</script>

{#if visible}
  <div
    class="update glass {where}"
    role="status"
    aria-live="polite"
    data-testid="update-banner"
    data-phase={s.phase}
  >
    <span class="icon" class:spin={working}>
      {#if working}<RotateCw size={15} />{:else}<ArrowDownToLine size={15} />{/if}
    </span>
    <div class="body">
      {#if s.phase === "available"}
        <div class="title">Update available <span class="ver">(v{s.version})</span></div>
        {#if s.error}<div class="err">{s.error}</div>{:else}<div class="sub">
            You're on v{s.currentVersion}
          </div>{/if}
      {:else if s.phase === "downloading"}
        <div class="title">Downloading update… <span class="ver">{pct}</span></div>
        <div
          class="bar"
          role="progressbar"
          aria-label="Download progress"
          aria-valuemin="0"
          aria-valuemax="100"
          aria-valuenow={s.progress === null ? undefined : Math.floor(s.progress * 100)}
        >
          <span
            style="width: {s.progress === null ? 30 : Math.floor(s.progress * 100)}%"
            class:unknown={s.progress === null}
          ></span>
        </div>
      {:else if s.phase === "installing"}
        <div class="title">Installing update…</div>
      {:else}
        <div class="title">Restarting…</div>
      {/if}
    </div>
    {#if s.phase === "available"}
      <button class="go" onclick={() => updater.installAndRestart()}>
        {s.error ? "Try again" : "Update & restart"}
      </button>
      <button class="close" aria-label="Dismiss update" title="Later" onclick={() => updater.dismiss()}>
        <X size={14} />
      </button>
    {/if}
  </div>
{:else if status && !statusHidden}
  <div
    class="update glass {where} status"
    role="status"
    aria-live="polite"
    data-testid="update-status"
    data-phase={s.phase}
  >
    <span class="icon" class:bad={s.phase === "error"} class:spin={s.phase === "checking"}>
      {#if s.phase === "error"}<CircleAlert size={15} />{:else if s.phase === "upToDate"}<CircleCheck
          size={15}
        />{:else}<RotateCw size={15} />{/if}
    </span>
    <div class="body">
      {#if s.phase === "checking"}
        <div class="title">Checking for updates…</div>
      {:else if s.phase === "upToDate"}
        <div class="title">You're up to date</div>
        <div class="sub">Version {s.currentVersion} is the latest</div>
      {:else}
        <div class="title">Couldn't check for updates</div>
        <div class="err">{s.error}</div>
      {/if}
    </div>
    {#if s.phase !== "checking"}
      <button class="close" aria-label="Dismiss" onclick={() => (statusHidden = true)}>
        <X size={14} />
      </button>
    {/if}
  </div>
{/if}

<style>
  .update {
    position: fixed;
    top: 14px;
    right: 16px;
    z-index: 90;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 9px 10px 9px 12px;
    border-radius: 14px;
    background: var(--glass-strong);
    max-width: 420px;
    animation: drop 180ms ease-out;
  }
  .update.board {
    top: calc(var(--titlebar-h) + 10px);
  }
  @keyframes drop {
    from {
      opacity: 0;
      transform: translateY(-6px);
    }
    to {
      opacity: 1;
      transform: none;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .update {
      animation: none;
    }
  }
  .icon {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border-radius: 9px;
    color: var(--accent);
    background: var(--accent-soft);
    flex: none;
  }
  .icon.spin :global(svg) {
    animation: spin 1.1s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
  .body {
    min-width: 150px;
  }
  .title {
    font-size: 13px;
    font-weight: 600;
    white-space: nowrap;
  }
  .ver {
    color: var(--muted);
    font-weight: 500;
  }
  .sub {
    font-size: 11.5px;
    color: var(--muted);
  }
  .err {
    font-size: 11.5px;
    color: var(--danger);
    max-width: 230px;
  }
  .bar {
    margin-top: 6px;
    height: 5px;
    border-radius: 3px;
    background: rgba(41, 56, 69, 0.1);
    overflow: hidden;
    width: 190px;
  }
  .bar span {
    display: block;
    height: 100%;
    border-radius: 3px;
    background: var(--accent);
    transition: width 160ms linear;
  }
  .icon.bad {
    color: var(--danger);
    background: rgba(214, 69, 69, 0.1);
  }
  .go {
    border: 0;
    border-radius: 9px;
    padding: 6px 11px;
    font-size: 12.5px;
    font-weight: 600;
    color: #fff;
    background: var(--accent);
    white-space: nowrap;
  }
  .go:hover {
    filter: brightness(1.06);
  }
  .close {
    border: 0;
    background: transparent;
    border-radius: 7px;
    padding: 4px;
    display: grid;
    color: var(--muted);
  }
  .close:hover {
    background: var(--glass-hover);
  }
</style>
