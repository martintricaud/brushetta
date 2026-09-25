<script lang="ts">
  import Canvas from './lib/components/Canvas.svelte'
  import Outline from './lib/components/Outline.svelte'
  import { createSurface } from './lib/surface'
  import { createInputStreams, toStore } from './lib/streams'
  import { applyWiring } from './lib/wiring'
  import { attachRule } from './lib/apply'
  import { tool } from './lib/tool'
  import Controls from './lib/components/Controls.svelte'
  import ImagePicker from './lib/components/ImagePicker.svelte'

  let canvas = $state<HTMLCanvasElement>()

  let surface = $derived(canvas === undefined ? undefined : createSurface(canvas))

  // Read here, not in Outline, so the mask stays independent of any tool.
  const position = toStore(tool.params.position)
  const scale = toStore(tool.params.scale)
  const shape = toStore(tool.params.shape)
  const engaged = toStore(tool.params.engaged)
  const hovering = toStore(tool.params.hovering)

  $effect(() => {
    if (canvas === undefined || surface === undefined) return
    const inputs = createInputStreams(canvas)
    const unwire = applyWiring(inputs, tool.params, tool.wiring)
    const detach = attachRule(surface, tool.params)
    return () => {
      detach()
      unwire()
    }
  })
</script>

<main>
  <header>
    <ImagePicker {surface} />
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
