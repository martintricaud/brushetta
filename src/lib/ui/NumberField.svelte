<script lang="ts">
  import type { NumberField } from './field'

  interface Props {
    /** The number input this component draws, and the parameter it writes back into. */
    field: NumberField
  }

  let { field }: Props = $props()

  /**
   * The number currently held, declared here so that `$value` reads it. Svelte's
   * `$` auto-subscription resolves against a top-level declaration only, which is
   * why the choice and number branches are two components rather than one
   * component branching inside its markup.
   */
  const value = $derived(field.value)
</script>

<!--
  The control sits in a bare `<label>`, an inline box in normal document flow, so
  it lines up beside the other controls in the top bar and wraps when the bar runs
  out of width, with no CSS.
-->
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
