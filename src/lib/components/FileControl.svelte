<script lang="ts">
  import type { FileControl } from '../control'

  let { control }: { control: FileControl } = $props()

  const pick = (event: Event & { currentTarget: HTMLInputElement }): void => {
    const picked = event.currentTarget.files?.[0]
    if (picked !== undefined) control.load(picked)
  }
</script>

<label>
  {control.label}
  <input type="file" accept="image/*" onchange={pick} />
</label>
