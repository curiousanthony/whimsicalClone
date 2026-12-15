<script lang="ts">
  import HomeScreen from "./components/HomeScreen.svelte";
  import BoardView from "./components/BoardView.svelte";

  let screen = $state<"home" | "board">("home");
</script>

{#if screen === "home"}
  <HomeScreen onNewBoard={() => (screen = "board")} />
{:else}
  <BoardView onHome={() => (screen = "home")} />
{/if}
