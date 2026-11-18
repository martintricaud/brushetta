<script lang="ts">
  import type { Snippet } from 'svelte'

  let { element = $bindable(), overlay }: { element?: HTMLCanvasElement; overlay?: Snippet } =
    $props()
</script>

<div>
  <canvas bind:this={element}></canvas>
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
