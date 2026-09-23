<script lang="ts">
  import type { Vec2 } from '@thi.ng/vectors/vec2'
  import { outlineGeometry } from './mask'
  import type { MaskShape } from './mask'

  interface Props {
    position: Vec2
    scale: number
    shape: MaskShape
    engaged: boolean
    hovering: boolean
  }

  let { position, scale, shape, engaged, hovering }: Props = $props()

  const STROKES = [
    { colour: 'white', strokeWidth: 3 },
    { colour: 'black', strokeWidth: 1 },
  ]

  const visible = $derived(hovering || engaged)
  const geometry = $derived(outlineGeometry(shape, position, scale))
</script>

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
  /* An auto-sized absolute svg takes its intrinsic 300x150 rather than the inset. */
  svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }
</style>
