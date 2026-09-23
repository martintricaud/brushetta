<script lang="ts">
  import type { Snippet } from 'svelte'

  interface Props {
    /**
     * The canvas element, bound out to the app once it is mounted. Everything
     * that touches pixels — the image picker and the sorting effect — works
     * from this reference.
     */
    element?: HTMLCanvasElement
    /**
     * What is drawn over the canvas. The container below is the positioning
     * context an overlay resolves `inset: 0` against, and rendering the overlay
     * here rather than naming it keeps the field independent of whatever draws
     * on top of it.
     */
    overlay?: Snippet
  }

  let { element = $bindable(), overlay }: Props = $props()
</script>

<!--
  The canvas carries no CSS: its intrinsic size is its bitmap size, so a pointer
  event's offsetX/offsetY are bitmap pixel coordinates, which is what the mask
  and the pixel buffer index with.

  The container exists for the overlay, which is drawn over the canvas rather
  than onto it, because the sorting effect reads the canvas' pixels back and
  writes them again, so anything drawn there would be sorted with the image.
-->
<div>
  <canvas bind:this={element}></canvas>
  {@render overlay?.()}
</div>

<style>
  /*
    An overlay must sit exactly over the canvas while the canvas keeps its own
    sizing untouched: `offsetX`/`offsetY` are canvas pixel coordinates only
    while one canvas pixel is one CSS pixel, so no rule may give the canvas a
    width, a height or a transform. Default document flow cannot put one element
    over another, so this container carries the three rules the stacking needs
    and the canvas carries none: `position: relative` makes it the box the
    overlay resolves `inset: 0` against, `width: max-content` makes that box the
    canvas' own width rather than the width of the page, and `line-height: 0`
    makes its height the canvas' own height. The last one is needed because a
    canvas is an inline-level element, so without it the container's line box
    reserves descender space and ends up four pixels taller than the canvas,
    which would let the overlay draw just past the canvas' bottom edge.
  */
  div {
    position: relative;
    width: max-content;
    line-height: 0;
  }
</style>
