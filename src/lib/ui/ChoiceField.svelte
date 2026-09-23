<script lang="ts">
  import type { ChoiceField } from './field'

  interface Props {
    /** The select this component draws, and the parameter it writes back into. */
    field: ChoiceField
  }

  let { field }: Props = $props()

  /**
   * The option currently held, declared here so that `$value` reads it. Svelte's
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
  <select value={$value} onchange={(event) => field.choose(event.currentTarget.value)}>
    {#each field.options as [option, text] (option)}
      <option value={option}>{text}</option>
    {/each}
  </select>
</label>
