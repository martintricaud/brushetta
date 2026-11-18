<script lang="ts">
  import Canvas from './lib/components/Canvas.svelte'
  import Outline from './lib/components/Outline.svelte'
  import { createDocument } from './lib/document'
  import { attachCompositor } from './lib/composite'
  import { createInputStreams, toStore } from './lib/streams'
  import { applyWiring } from './lib/wiring'
  import { attachRule } from './lib/apply'
  import { tool } from './lib/tool'
  import Controls from './lib/components/Controls.svelte'
  import ImagePicker from './lib/components/ImagePicker.svelte'
  import Layers from './lib/components/Layers.svelte'

  let canvas = $state<HTMLCanvasElement>()

  const layers = createDocument((width, height) =>
    Object.assign(document.createElement('canvas'), { width, height }),
  )

  // Read here, not in Outline, so the mask stays independent of any tool.
  const position = toStore(tool.params.position)
  const scale = toStore(tool.params.scale)
  const shape = toStore(tool.params.shape)
  const engaged = toStore(tool.params.engaged)
  const hovering = toStore(tool.params.hovering)

  $effect(() => {
    if (canvas === undefined) return
    const inputs = createInputStreams(canvas)
    const unwire = applyWiring(inputs, tool.params, tool.wiring)
    // Attached before the compositor, so a frame shows the pixels it sorted.
    const detach = attachRule(layers, tool.params)
    const hide = attachCompositor(canvas, layers)
    return () => {
      hide()
      detach()
      unwire()
    }
  })
</script>

<main>
  <header>
    <ImagePicker document={layers} />
    <Layers document={layers} />
    <Controls controls={tool.controls} />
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
