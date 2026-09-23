<script lang="ts">
  import ChoiceField from './ChoiceField.svelte'
  import NumberField from './NumberField.svelte'
  import type { Field } from './field'

  interface Props {
    /** The controls to draw, in the order they appear in the bar. */
    fields: readonly Field[]
  }

  let { fields }: Props = $props()
</script>

<!--
  The panel wraps its controls in no element of its own. A wrapper would be a
  block box, which would put the controls on a line below the file picker; the
  requirement is that the picker and the controls share one bar.

  The branch on the field's kind sits here rather than inside one component,
  because each kind's component declares its store at the top level of its script
  and Svelte's `$` auto-subscription resolves against nothing else.
-->
{#each fields as field (field.label)}
  {#if field.kind === 'choice'}
    <ChoiceField {field} />
  {:else}
    <NumberField {field} />
  {/if}
{/each}
