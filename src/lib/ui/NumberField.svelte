<script lang="ts">
  import type { NumberField } from './field'

  let { field }: { field: NumberField } = $props()

  const value = $derived(field.value)
</script>

<label>
  {field.label}
  <input
    type="number"
    min={field.min}
    max={field.max}
    step="any"
    value={$value}
    oninput={(event) => field.set(event.currentTarget.valueAsNumber)}
  />
</label>
