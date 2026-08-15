<script lang="ts">
  import type { Component } from 'svelte'
  import { selectedTool } from '../tools/selection'
  import SortilegePanel from '../tools/sortilege/Panel.svelte'
  import type { ToolId } from '../tools/types'

  /** What the toolbar needs to know about one tool to give it a button. */
  interface ToolEntry {
    /** The tool this button selects. */
    readonly id: ToolId
    /** The text on the button. */
    readonly label: string
    /** The id of this tool's popover, which the button aims its `popovertarget` at. */
    readonly panelId: string
    /** The tool's configuration panel, which renders the popover element itself. */
    readonly Panel: Component<{ id: string }>
  }

  /**
   * Every tool the toolbar offers, in the order it shows them. Sortilege is the
   * only one so far; a second tool is a second entry here and needs no change to
   * the markup below.
   */
  const TOOLS: readonly ToolEntry[] = [
    { id: 'sortilege', label: 'Sortilege', panelId: 'sortilege-panel', Panel: SortilegePanel },
  ]
</script>

<!--
  The toolbar is a block element in normal document flow, which is why it spans
  the width of the page without any CSS. Each button both selects its tool and
  toggles that tool's popover: `popovertarget` is what the browser acts on, and
  the click handler is what the tool state hears.
-->
<div>
  {#each TOOLS as tool (tool.id)}
    <button type="button" popovertarget={tool.panelId} onclick={() => selectedTool.next(tool.id)}>
      {tool.label}
    </button>
    <tool.Panel id={tool.panelId} />
  {/each}
</div>
