<script lang="ts">
  import { marksOf } from '../container'
  import { documentChanges, selectLayer } from '../document'
  import type { Document } from '../document'
  import { mapStore } from '../streams'

  let { document, container }: { document: Document; container: string } = $props()

  // A copy per change: the document is mutated in place, which a store cannot see.
  const list = $derived(
    mapStore(documentChanges(document), () =>
      document.layers.map(({ id, label }) => ({
        id: String(id),
        label,
        selected: document.selectedIds.includes(id),
      })),
    ),
  )
  const marked = $derived(marksOf(container))
  const ghostAt = $derived($marked.insertion?.index)

  const pick = (event: MouseEvent, id: string): void =>
    selectLayer(
      document,
      Number(id),
      event.shiftKey ? 'range' : event.metaKey || event.ctrlKey ? 'toggle' : 'replace',
    )
</script>

{#snippet ghost()}
  <li class="ghost" aria-hidden="true">New layer</li>
{/snippet}

<ul data-container={container} role="listbox" aria-label="Layers" aria-multiselectable="true">
  {#each $list as layer, index (layer.id)}
    {#if ghostAt === index}{@render ghost()}{/if}
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <li
      data-element={layer.id}
      role="option"
      aria-selected={layer.selected}
      class:hovered={$marked.hovered === layer.id}
      class:pending={$marked.pending.includes(layer.id)}
      onclick={(event) => pick(event, layer.id)}
    >
      {layer.label}
    </li>
  {/each}
  {#if ghostAt !== undefined && ghostAt >= $list.length}{@render ghost()}{/if}
</ul>

<style>
  ul {
    margin: 0;
    border: 1px solid GrayText;
    padding: 0.25em;
    min-width: 8em;
    min-height: 1.5em;
    list-style: none;
    user-select: none;
  }

  li {
    padding: 0.1em 0.5em;
  }

  li[aria-selected='true'] {
    background: Highlight;
    color: HighlightText;
  }

  .ghost {
    outline: 1px dashed GrayText;
    outline-offset: -1px;
    color: GrayText;
  }

  .hovered {
    outline: 1px dashed;
  }

  .pending {
    outline: 2px solid red;
  }
</style>
