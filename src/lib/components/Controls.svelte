<script lang="ts">
  import ChoiceControl from './ChoiceControl.svelte'
  import NumberControl from './NumberControl.svelte'
  import RasterControl from './RasterControl.svelte'
  import FileControl from './FileControl.svelte'
  import FieldControl from './FieldControl.svelte'
  import type { Control } from '../control'

  let { controls }: { controls: readonly Control[] } = $props()
</script>

<!-- Not one component: `$` subscribes only at top level. -->
<div class="controls">
  {#each controls as control (control.label)}
    {#if control.kind === 'choice'}
      <ChoiceControl {control} />
    {:else if control.kind === 'number'}
      <NumberControl {control} />
    {:else if control.kind === 'raster'}
      <RasterControl {control} />
    {:else if control.kind === 'field'}
      <FieldControl {control} />
    {:else}
      <FileControl {control} />
    {/if}
  {/each}
</div>
