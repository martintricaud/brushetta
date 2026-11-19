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

<div class="box" style:left="{x}px" style:top="{y}px">
  {message}
  {#each options as { label, choose } (label)}
    <button type="button" onclick={choose}>{label}</button>
  {/each}
</div>

<style>
  /* At the pointer, above the movable boxes. */
  .box {
    position: fixed;
    z-index: 4;
  }

  button {
    margin-left: 0.25em;
  }
</style>
