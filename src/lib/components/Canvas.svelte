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
    border: 1px solid;
    position: relative;
    width: max-content;
    line-height: 0;
  }
</style>
