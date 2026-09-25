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
  /* No rule may size or transform the canvas, or offsetX/offsetY stop being canvas pixels. */
  div {
    position: relative;
    width: max-content;
    line-height: 0;
  }
</style>
