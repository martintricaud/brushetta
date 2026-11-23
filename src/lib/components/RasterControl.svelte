<script lang="ts">
  import type { RasterControl } from '../control'
  import { context2d } from '../surface'

  let { control }: { control: RasterControl } = $props()

  const value = $derived(control.value)

  let canvas = $state<HTMLCanvasElement>()

  $effect(() => {
    if (canvas === undefined) return
    const context = context2d(canvas)
    const image = context.createImageData(control.side, control.side)
    for (const position of $value) image.data[position * 4 + 3] = 255
    context.putImageData(image, 0, 0)
    // The covered pixels take the text colour.
    context.globalCompositeOperation = 'source-in'
    context.fillStyle = getComputedStyle(canvas).color
    context.fillRect(0, 0, control.side, control.side)
  })
</script>

<div>
  {control.label}
  <canvas bind:this={canvas} class="picture" width={control.side} height={control.side}></canvas>
</div>

<style>
  /* Its text and its canvas become two cells. */
  div {
    display: contents;
  }
</style>
