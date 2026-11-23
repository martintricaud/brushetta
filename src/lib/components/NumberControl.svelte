<script lang="ts">
  import { enrolNumber } from '../container'
  import type { NumberControl } from '../control'

  let { control }: { control: NumberControl } = $props()

  const value = $derived(control.value)

  // The parameter keeps every digit.
  const shown = (held: number): string => String(Number(held.toPrecision(4)))

  $effect(() => enrolNumber(control.label, control))
</script>

<!-- One target in two cells: Displace drags it, Type writes to it. -->
<label>
  <span data-container="numbers" data-element={control.label}>{control.label}</span>
  <output data-container="numbers" data-element={control.label}>{shown($value)}</output>
</label>
