<script lang="ts">
  import { loadImageToCanvas } from '../canvas/buffer'

  interface Props {
    /** The canvas the chosen image is drawn onto; undefined until it is mounted. */
    canvas: HTMLCanvasElement | undefined
  }

  let { canvas }: Props = $props()

  /**
   * Draws the chosen file onto the canvas. `createImageBitmap` rejects on a file
   * it cannot decode, which the browser reports as an unhandled rejection unless
   * it is caught here; the console is the whole error surface for now, since no
   * error region is planned before the toolbar lands.
   */
  const pick = async (event: Event & { currentTarget: HTMLInputElement }) => {
    const file = event.currentTarget.files?.[0]
    if (file === undefined || canvas === undefined) return
    try {
      await loadImageToCanvas(file, canvas)
    } catch (error) {
      console.error('could not draw the chosen image', error)
    }
  }
</script>

<input type="file" accept="image/*" onchange={pick} />
