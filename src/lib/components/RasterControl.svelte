<script lang="ts">
  import type { Snippet } from 'svelte'
  import { graduations } from '../control'
  import type { RasterControl } from '../control'
  import { context2d } from '../surface'

  let {
    control,
    note,
    over,
  }: {
    control: Pick<RasterControl, 'label' | 'side' | 'value' | 'reach'>
    note?: string
    // Drawn over the picture, from its corner.
    over?: Snippet<[number, number]>
  } = $props()

  const value = $derived(control.value)
  const reach = $derived(control.reach)
  const ticks = $derived(graduations($reach))

  let canvas = $state<HTMLCanvasElement>()

  // The room of the graduations, and the border of the picture.
  const BESIDE = 30
  const BELOW = 16
  const EDGE = 1

  const left = $derived(ticks.length > 0 ? BESIDE : 0)
  const bottom = $derived(control.side + 2 * EDGE)

  $effect(() => {
    if (canvas === undefined) return
    const context = context2d(canvas)
    const image = context.createImageData(control.side, control.side)
    const levels = $value
    for (let at = 0; at < levels.length; at++) image.data[at * 4 + 3] = levels[at]
    context.putImageData(image, 0, 0)
    // A level is an opacity of the text colour.
    context.globalCompositeOperation = 'source-in'
    context.fillStyle = getComputedStyle(canvas).color
    context.fillRect(0, 0, control.side, control.side)
  })
</script>

<div>
  <span>{control.label}{#if note}<br />{note}{/if}</span>
  <figure style:padding-left="{left}px" style:padding-bottom="{ticks.length > 0 ? BELOW : 0}px">
    <canvas bind:this={canvas} class="picture" width={control.side} height={control.side}></canvas>
    <svg class="graduation" aria-hidden="true">
      {#each ticks as { at, label } (label)}
        {@const along = EDGE + at * control.side}
        <line x1={left + along} x2={left + along} y1={bottom} y2={bottom + 4} />
        <text x={left + along} y={bottom + 13} text-anchor="middle">{label}</text>
        <line x1={left - 4} x2={left} y1={along} y2={along} />
        <text x={left - 6} y={along} text-anchor="end" dominant-baseline="middle">{label}</text>
      {/each}
      {@render over?.(left + EDGE, EDGE)}
    </svg>
  </figure>
</div>

<style>
  /* Its text and its picture become two cells. */
  div {
    display: contents;
  }

  figure {
    position: relative;
    margin: 0;
    width: max-content;
    line-height: 0;
  }

  svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
    pointer-events: none;
  }
</style>
