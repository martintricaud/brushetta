<script lang="ts">
  import { drawImage } from '../surface/surface'
  import type { Surface } from '../surface/surface'

  let { surface }: { surface: Surface | undefined } = $props()

  // currentTarget is gone after dispatch.
  const pick = async (event: Event & { currentTarget: HTMLInputElement }) => {
    const input = event.currentTarget
    const file = input.files?.[0]
    if (file === undefined || surface === undefined) return
    try {
      await drawImage(file, surface)
      input.value = ''
    } catch (error) {
      console.error('could not draw the chosen image', error)
    }
  }
</script>

<input type="file" accept="image/*" onchange={pick} />
