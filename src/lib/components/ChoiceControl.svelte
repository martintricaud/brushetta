<script lang="ts">
  import type { ChoiceControl } from '../control'

  let { control }: { control: ChoiceControl } = $props()

  const value = $derived(control.value)
</script>

<label>
  {control.label}
  <select value={$value} onchange={(event) => control.choose(event.currentTarget.value)}>
    {#each control.options as [option, text] (option)}
      <option value={option}>{text}</option>
    {/each}
  </select>
</label>
