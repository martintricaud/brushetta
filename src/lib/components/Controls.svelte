<script lang="ts">
  import ChoiceControl from './ChoiceControl.svelte'
  import NumberControl from './NumberControl.svelte'
  import type { Control } from '../control'

  let { controls }: { controls: readonly Control[] } = $props()
</script>

<!-- Not one component: `$` subscribes only at top level. -->
{#each controls as control (control.label)}
  {#if control.kind === 'choice'}
    <ChoiceControl {control} />
  {:else}
    <NumberControl {control} />
  {/if}
{/each}
