<script lang="ts">
  import type { Snippet } from 'svelte'

  let {
    element = $bindable(),
    container,
    overlay,
  }: { element?: HTMLCanvasElement; container: string; overlay?: Snippet } = $props()
</script>

<div>
  <canvas bind:this={element} data-container={container}></canvas>
  {@render overlay?.()}
</div>

<style>
  /* No rule may size, border or transform the canvas: offsetX/offsetY must stay canvas pixels. */
  div {
    position: fixed;
    inset: 0;
    overflow: hidden;
    line-height: 0;
  }
</style>
