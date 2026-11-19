<script lang="ts">
  import { marksOf } from '../container'
  import { documentChanges, selectLayer, setVisible } from '../document'
  import type { Document } from '../document'
  import { mapStore } from '../streams'

  let { document, container }: { document: Document; container: string } = $props()

  // A copy per change: the document is mutated in place, which a store cannot see.
  const list = $derived(
    mapStore(documentChanges(document), () => ({
      activeId: document.activeId,
      layers: document.layers.map(({ id, label, visible }) => ({ id: String(id), label, visible })),
    })),
  )
  const marked = $derived(marksOf(container))
</script>

<span data-container={container}>
  <label>
    Layer
    <select
      value={$list.activeId}
      onchange={(event) => selectLayer(document, Number(event.currentTarget.value))}
    >
      {#each $list.layers as layer (layer.id)}
        <option value={Number(layer.id)}>{layer.label}</option>
      {/each}
    </select>
  </label>
  {#each $list.layers as layer (layer.id)}
    <label
      data-element={layer.id}
      class:hovered={$marked.hovered === layer.id}
      class:pending={$marked.pending.includes(layer.id)}
    >
      <input
        type="checkbox"
        checked={layer.visible}
        onchange={(event) => setVisible(document, Number(layer.id), event.currentTarget.checked)}
      />
      {layer.label}
    </label>
  {/each}
</span>

<style>
  .hovered {
    outline: 1px dashed;
  }

  .pending {
    outline: 2px solid red;
  }
</style>
