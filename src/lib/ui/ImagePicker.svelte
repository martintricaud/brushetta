<script lang="ts">
  import { drawImage } from '../field/field'
  import type { Field } from '../field/field'

  interface Props {
    field: Field | undefined
  }

  let { field }: Props = $props()

  // currentTarget is gone after dispatch.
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
