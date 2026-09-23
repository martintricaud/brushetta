<script lang="ts">
  import type { PointerPosition } from '../streams/input'
  import { outlineGeometry } from './mask'
  import type { MaskShape } from './mask'

  interface Props {
    /** Centre of the mask, in canvas pixels. */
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
   * The five values arrive as props rather than from a parameter bundle, so the
   * outline draws whatever its parent hands it and this component depends on no
   * tool.
   */
  let { position, scale, shape, engaged, hovering }: Props = $props()

  /**
   * The two strokes the outline is drawn with, backdrop first: a wide white
   * stroke under a narrow black one leaves a white halo on either side of the
   * black line, so the outline stays legible over image content of any colour
   * without a blend mode.
   */
  const STROKES = [
    { colour: 'white', strokeWidth: 3 },
    { colour: 'black', strokeWidth: 1 },
  ]

  /**
   * The outline shows while the pointer is over the canvas, and while the tool
   * is engaged. The second condition matters because the canvas captures the
   * pointer on `pointerdown`, so a drag that leaves the canvas keeps sorting,
   * and the outline must not vanish mid-stroke.
   */
  const visible = $derived(hovering || engaged)
  const geometry = $derived(outlineGeometry(shape, position, scale))
</script>

<!--
  The outline is stacked over the canvas rather than drawn onto it, because the
  field owns the canvas' pixels and the canvas only shows them: anything drawn
  straight onto the canvas is absent from the field's buffer, and the next blit
  of a rectangle covering it paints it away.

  The SVG carries no `viewBox` and no `width`/`height` attributes: its box comes
  from the rules below, which stretch it over the canvas, and with no `viewBox`
  one SVG user unit is one CSS pixel, which is one canvas pixel. The geometry
  therefore goes in as the canvas pixel coordinates it already holds. SVG clips
  to its own bounds, so an outline hanging off the edge is cut there, which is
  where `gatherMask` clips the pixels it gathers.
-->
{#if visible}
  <svg>
    {#each STROKES as { colour, strokeWidth } (colour)}
      {#if geometry.shape === 'circle'}
        <circle
          cx={geometry.cx}
          cy={geometry.cy}
          r={geometry.r}
          fill="none"
          stroke={colour}
          stroke-width={strokeWidth}
        />
      {:else}
        <rect
          x={geometry.x}
          y={geometry.y}
          width={geometry.size}
          height={geometry.size}
          fill="none"
          stroke={colour}
          stroke-width={strokeWidth}
        />
      {/if}
    {/each}
  </svg>
{/if}

<style>
  /*
    The outline must sit exactly over the canvas while the canvas keeps its own
    sizing untouched, and default document flow cannot put one element over
    another. The container in `Canvas.svelte` supplies the positioning
    context this box resolves against, so `inset: 0` covers the canvas and
    nothing else.

    `width` and `height` are set explicitly because `inset: 0` does not stretch
    this box on its own. An `svg` is a replaced element, and an absolutely
    positioned replaced element whose width and height are `auto` takes its
    intrinsic size and ignores the `right` and `bottom` offsets, which for an
    `svg` with no `width`/`height` attributes is 300 by 150 pixels. Without these
    two rules the overlay covers only a 300 by 150 corner of the canvas and cuts
    the outline off at that boundary.

    `pointer-events: none` keeps the overlay out of the way of the input
    streams: the canvas beneath must receive every pointer event, because the
    tool is driven from them.
  */
  svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }
</style>
