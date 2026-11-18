<script lang="ts">
  import { loadImage } from '../document'
  import type { Document } from '../document'

  let { document }: { document: Document } = $props()

  // currentTarget is gone after dispatch.
  const pick = async (event: Event & { currentTarget: HTMLInputElement }) => {
    const input = event.currentTarget
    const file = input.files?.[0]
    if (file === undefined) return
    try {
      await loadImage(file, document)
      input.value = ''
    } catch (error) {
      console.error('could not draw the chosen image', error)
    }
  }
</script>

<input type="file" accept="image/*" onchange={pick} />
