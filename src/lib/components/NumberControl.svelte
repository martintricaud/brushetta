<script lang="ts">
  import type { NumberControl } from '../control'

  let { control }: { control: NumberControl } = $props()

  const value = $derived(control.value)
</script>

<label>
  {control.label}
  <input
    type="number"
    min={control.min}
    max={control.max}
    step="any"
    value={$value}
    oninput={(event) => control.set(event.currentTarget.valueAsNumber)}
  />
</label>
