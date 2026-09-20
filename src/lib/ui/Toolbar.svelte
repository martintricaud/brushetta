<script lang="ts">
  import type { Component } from 'svelte'
  import { toStore } from '../streams/adapter'
  import { selectedTool } from '../tools/selection'
  import SortilegePanel from '../tools/sortilege/Panel.svelte'
  import type { ToolId } from '../tools/types'

  /** What the toolbar needs to know about one tool in order to show its options. */
  interface ToolEntry {
    /** The tool these options belong to. */
    readonly id: ToolId
    /** The tool's options, which the toolbar renders while this tool is selected. */
    readonly Panel: Component
  }

  /**
   * Every tool the toolbar knows. Sortilege is the only one so far; a second tool
   * is a second entry here and needs no change to the markup below.
   *
   * The toolbar shows no tool picker, because with one tool there is nothing to
   * pick: `App.svelte` selects sortilege at startup and the selection never
   * changes. A picker belongs here once a second tool exists.
   */
  const TOOLS: readonly ToolEntry[] = [{ id: 'sortilege', Panel: SortilegePanel }]

  /**
   * The entry whose options the toolbar shows, which is the one the tool
   * selection currently names. The selection is a stream, read here through the
   * store adapter, so selecting a tool elsewhere swaps the options shown here.
   */
  const selected = toStore(selectedTool)
  const active = $derived(TOOLS.find((tool) => tool.id === $selected))
</script>

<!--
  The toolbar wraps its contents in no element of its own. A wrapper would be a
  block box, which would put the options on a line below the file picker; the
  requirement is that the picker and the options share one bar. Each control is
  an inline box, so they flow beside the picker and wrap when the bar runs out of
  width, with no CSS.
-->
{#if active !== undefined}
  <active.Panel />
{/if}
