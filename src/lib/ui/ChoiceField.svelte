<script lang="ts">
  import type { ChoiceField } from './field'

  let { field }: { field: ChoiceField } = $props()

  const value = $derived(field.value)
</script>

<label>
  {field.label}
  <select value={$value} onchange={(event) => field.choose(event.currentTarget.value)}>
    {#each field.options as [option, text] (option)}
      <option value={option}>{text}</option>
    {/each}
  </select>
</label>
