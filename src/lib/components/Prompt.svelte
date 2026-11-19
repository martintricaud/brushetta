<script lang="ts">
  let {
    x,
    y,
    message,
    options,
  }: {
    x: number
    y: number
    message: string
    options: readonly { label: string; choose: () => void }[]
  } = $props()
</script>

<div style:left="{x}px" style:top="{y}px">
  {message}
  {#each options as { label, choose } (label)}
    <button type="button" onclick={choose}>{label}</button>
  {/each}
</div>

<style>
  /* Opens at the pointer, above everything, where the instrument was applied. */
  div {
    position: fixed;
    z-index: 2;
    border: 1px solid;
    padding: 0.5em;
    background: Canvas;
  }
</style>
