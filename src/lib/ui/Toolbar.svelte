<script lang="ts">
  import type { Component } from 'svelte'
  import { toStore } from '../streams/adapter'
  import { selectedTool } from '../tools/selection'
  import SortilegePanel from '../tools/sortilege/Panel.svelte'
  import type { ToolId } from '../tools/types'

  /** What the toolbar needs to know about one tool to give it a button. */
  interface ToolEntry {
    /** The tool this button selects. */
    readonly id: ToolId
    /** The text on the button. */
    readonly label: string
    /** The tool's options, which the toolbar renders while this tool is selected. */
    readonly Panel: Component
  }

  /**
   * Every tool the toolbar offers, in the order it shows them. Sortilege is the
   * only one so far; a second tool is a second entry here and needs no change to
   * the markup below.
   */
  const TOOLS: readonly ToolEntry[] = [
    { id: 'sortilege', label: 'Sortilege', Panel: SortilegePanel },
  ]

  /**
   * The entry whose panel the toolbar shows, which is the one the tool selection
   * currently names. The selection is a stream, read here through the store
   * adapter, so selecting a tool elsewhere swaps the panel shown here.
   */
  const selected = toStore(selectedTool)
  const active = $derived(TOOLS.find((tool) => tool.id === $selected))
</script>

<!--
  The toolbar is a block element in normal document flow, which is why it spans
  the width of the page without any CSS. Each button selects its tool, and the
  selected tool's options follow the buttons, so the buttons and the options the
  user is working with occupy the same bar.
-->
<div>
  {#each TOOLS as tool (tool.id)}
    <button type="button" onclick={() => selectedTool.next(tool.id)}>
      {tool.label}
    </button>
  {/each}
  {#if active !== undefined}
    <active.Panel />
  {/if}
</div>
