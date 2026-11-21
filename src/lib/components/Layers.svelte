<script lang="ts">
  import { domView } from 'oldowan'
  import { marksOf } from '../container'
  import { registerView } from '../instruments'
  import { documentChanges, selectLayer } from '../document'
  import type { Document } from '../document'
  import { mapStore } from '../streams'

  let { document, container }: { document: Document; container: string } = $props()

  // A copy per change: the document is mutated in place, which a store cannot see.
  const list = $derived(
    mapStore(documentChanges(document), () =>
      document.layers.map(({ id, label, kind }) => ({
        id: String(id),
        label,
        selected: document.selectedIds.includes(id),
        // Not yet addable or removable.
        element: kind === 'interface' ? undefined : String(id),
      })),
    ),
  )
  const marked = $derived(marksOf(container))

  let rows = $state<HTMLUListElement>()

  $effect(() => (rows === undefined ? undefined : registerView(domView(rows))))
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

<ul bind:this={rows} data-container={container} role="listbox" aria-label="Layers" aria-multiselectable="true">
  {#each $list as layer, index (layer.id)}
    {#if ghostAt === index}{@render ghost()}{/if}
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <li
      data-element={layer.element}
      role="option"
      aria-selected={layer.selected}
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
    padding: 0;
    min-width: 14em;
    min-height: 1.5em;
    list-style: none;
    user-select: none;
  }

  li {
    border-radius: var(--radius);
    padding: 0.1em var(--pad);
  }

  .ghost {
    outline: 1px dashed GrayText;
    outline-offset: -1px;
    color: GrayText;
  }
</style>
