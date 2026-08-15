<script lang="ts">
  interface Props {
    /**
     * The canvas element, bound out to the app once it is mounted. Everything
     * that touches pixels (the image picker, and from Checkpoint 4 the sorting
     * effect) works from this reference.
     */
    element?: HTMLCanvasElement
  }

  let { element = $bindable() }: Props = $props()
</script>

<!--
  The canvas carries no CSS: its intrinsic size is its bitmap size, so a pointer
  event's offsetX/offsetY are bitmap pixel coordinates, which is what the mask
  and the pixel buffer index with.
-->
<canvas bind:this={element}></canvas>
