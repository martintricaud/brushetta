<script lang="ts">
  import { drawImage } from '../field/field'
  import type { Field } from '../field/field'

  interface Props {
    /** The field the chosen image is drawn into; undefined until the canvas is mounted. */
    field: Field | undefined
  }

  let { field }: Props = $props()

  /**
   * Draws the chosen file onto the canvas. `createImageBitmap` rejects on a file
   * it cannot decode, which the browser reports as an unhandled rejection unless
   * it is caught here; the console is the whole error surface for now, since no
   * error region is planned before the toolbar lands.
   *
   * A successful load clears the input, so that choosing the same file again
   * fires `change` again: the sorting tool writes over the field's pixels, and
   * reloading the image is how the original pixels come back. The element is
   * captured before the first `await`, because the browser clears
   * `currentTarget` once the event has finished dispatching.
   */
  const pick = async (event: Event & { currentTarget: HTMLInputElement }) => {
    const input = event.currentTarget
    const file = input.files?.[0]
    if (file === undefined || field === undefined) return
    try {
      await drawImage(file, field)
      input.value = ''
    } catch (error) {
      console.error('could not draw the chosen image', error)
    }
  }
</script>

<input type="file" accept="image/*" onchange={pick} />
