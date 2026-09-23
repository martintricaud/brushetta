<script lang="ts">
  import Outline from '../mask/Outline.svelte'
  import type { MaskShape } from '../mask/mask'
  import type { PointerPosition } from '../streams/input'

  interface Props {
    /**
     * The canvas element, bound out to the app once it is mounted. Everything
     * that touches pixels — the image picker and the sorting effect — works
     * from this reference.
     */
    element?: HTMLCanvasElement
    /** Centre of the mask outline, in canvas pixels. */
    position: PointerPosition
    /** Radius of a circular mask, or half-width of a square one, in canvas pixels. */
    scale: number
    /** Which of the two shapes the outline draws. */
    shape: MaskShape
    /** True while the tool is working on the pixels under the mask. */
    engaged: boolean
    /** True while the pointer is over the canvas. */
    hovering: boolean
  }

  /**
   * The five outline values are passed straight through to `Outline`. They come
   * from the app, which reads them off the tool's parameters, so neither the
   * canvas nor the outline depends on a tool.
   */
  let { element = $bindable(), position, scale, shape, engaged, hovering }: Props = $props()
</script>

<!--
  The canvas carries no CSS: its intrinsic size is its bitmap size, so a pointer
  event's offsetX/offsetY are bitmap pixel coordinates, which is what the mask
  and the pixel buffer index with.

  The container exists for the overlay, which is drawn over the canvas rather
  than onto it; see `Outline.svelte` for why.
-->
<div>
  <canvas bind:this={element}></canvas>
  <Outline {position} {scale} {shape} {engaged} {hovering} />
</div>

<style>
  /*
    The mask outline must sit exactly over the canvas while the canvas keeps its
    own sizing untouched: `offsetX`/`offsetY` are canvas pixel coordinates only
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
