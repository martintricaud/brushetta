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
  {control.label}
  <canvas bind:this={canvas} class="picture" width={control.side} height={control.side}></canvas>
</div>

<style>
  /* Its text and its canvas become two cells. */
  div {
    display: contents;
  }
</style>
