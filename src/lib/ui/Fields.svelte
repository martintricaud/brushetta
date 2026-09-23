<script lang="ts">
  import ChoiceField from './ChoiceField.svelte'
  import NumberField from './NumberField.svelte'
  import type { Field } from './field'

  let { fields }: { fields: readonly Field[] } = $props()
</script>

<!-- Not one component: `$` subscribes only at top level. -->
{#each fields as field (field.label)}
  {#if field.kind === 'choice'}
    <ChoiceField {field} />
  {:else}
    <NumberField {field} />
  {/if}
{/each}
