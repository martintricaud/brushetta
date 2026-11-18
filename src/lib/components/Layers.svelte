<script lang="ts">
  import {
    addRasterLayer,
    addVectorLayer,
    documentChanges,
    selectLayer,
    setVisible,
  } from '../document'
  import type { Document } from '../document'
  import { mapStore } from '../streams'

  let { document }: { document: Document } = $props()

  // A copy per change: the document is mutated in place, which a store cannot see.
  const list = $derived(
    mapStore(documentChanges(document), () => ({
      activeId: document.activeId,
      layers: document.layers.map(({ id, label, visible }) => ({ id, label, visible })),
    })),
  )
</script>

<label>
  Layer
  <select
    value={$list.activeId}
    onchange={(event) => selectLayer(document, Number(event.currentTarget.value))}
  >
    {#each $list.layers as layer (layer.id)}
      <option value={layer.id}>{layer.label}</option>
    {/each}
  </select>
</label>
{#each $list.layers as layer (layer.id)}
  <label>
    <input
      type="checkbox"
      checked={layer.visible}
      onchange={(event) => setVisible(document, layer.id, event.currentTarget.checked)}
    />
    {layer.label}
  </label>
{/each}
<button type="button" onclick={() => addRasterLayer(document)}>Add raster</button>
<button type="button" onclick={() => addVectorLayer(document)}>Add vector</button>
