<script lang="ts">
  import Canvas from './lib/components/Canvas.svelte'
  import Outline from './lib/components/Outline.svelte'
  import { createDocument } from './lib/document'
  import { attachCompositor } from './lib/composite'
  import { createInputStreams, toStore } from './lib/streams'
  import { TOOLS, attachSelectedTool, selectTool, selectedTool } from './lib/tools'
  import Controls from './lib/components/Controls.svelte'
  import ImagePicker from './lib/components/ImagePicker.svelte'
  import Layers from './lib/components/Layers.svelte'

  let canvas = $state<HTMLCanvasElement>()

  const layers = createDocument((width, height) =>
    Object.assign(document.createElement('canvas'), { width, height }),
  )

  const tool = toStore(selectedTool)

  // Read here, not in Outline, so the mask stays independent of any tool.
  const position = $derived(toStore($tool.params.position))
  const scale = $derived(toStore($tool.params.scale))
  const shape = $derived(toStore($tool.params.shape))
  const engaged = $derived(toStore($tool.params.engaged))
  const hovering = $derived(toStore($tool.params.hovering))

  $effect(() => {
    if (canvas === undefined) return
    const deselect = attachSelectedTool(selectedTool, createInputStreams(canvas), layers)
    const hide = attachCompositor(canvas, layers)
    return () => {
      hide()
      deselect()
    }
  })
</script>

<main>
  <header>
    <ImagePicker document={layers} />
    <Layers document={layers} />
    <label>
      Tool
      <select value={$tool.name} onchange={(event) => selectTool(event.currentTarget.value)}>
        {#each TOOLS as { name } (name)}
          <option>{name}</option>
        {/each}
      </select>
    </label>
    <Controls controls={$tool.controls} />
  </header>
  <Canvas bind:element={canvas}>
    {#snippet overlay()}
      <Outline
        position={$position}
        scale={$scale}
        shape={$shape}
        engaged={$engaged}
        hovering={$hovering}
      />
    {/snippet}
  </Canvas>
</main>
