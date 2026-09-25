<script lang="ts">
  import type { Vec2 } from '@thi.ng/vectors/vec2'
  import { outline } from '../render'
  import type { Shape } from '../shape'

  let {
    position,
    scale,
    shape,
    engaged,
    hovering,
  }: {
    position: Vec2
    scale: number
    shape: Shape
    engaged: boolean
    hovering: boolean
  } = $props()

  const STROKES = [
    { colour: 'white', strokeWidth: 3 },
    { colour: 'black', strokeWidth: 1 },
  ]

  const visible = $derived(hovering || engaged)
  const elements = $derived(outline(shape, position, scale))
</script>

{#if visible}
  <svg>
    {#each STROKES as { colour, strokeWidth } (colour)}
      {#each elements as element}
        <svelte:element
          this={element.tag}
          {...{ ...element.attrs, fill: 'none', stroke: colour, 'stroke-width': strokeWidth }}
        />
      {/each}
    {/each}
  </svg>
{/if}

<style>
  /* An auto-sized absolute svg takes its intrinsic 300x150 rather than the inset. */
  svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }
</style>
