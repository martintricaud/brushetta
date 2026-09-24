<script lang="ts">
  import Canvas from './lib/field/Canvas.svelte'
  import Outline from './lib/mask/Outline.svelte'
  import { createField } from './lib/field/field'
  import { createInputStreams } from './lib/dataflow/streams'
  import { toStore } from './lib/dataflow/store'
  import { applyWiring } from './lib/dataflow/wiring'
  import { attachRule } from './lib/rules/apply'
  import { tool } from './lib/tool'
  import Controls from './lib/ui/Controls.svelte'
  import ImagePicker from './lib/ui/ImagePicker.svelte'

  let canvas = $state<HTMLCanvasElement>()

  let field = $derived(canvas === undefined ? undefined : createField(canvas))

  // Read here, not in Outline, so the mask stays independent of any tool.
  const position = toStore(tool.params.position)
  const scale = toStore(tool.params.scale)
  const shape = toStore(tool.params.shape)
  const engaged = toStore(tool.params.engaged)
  const hovering = toStore(tool.params.hovering)

  $effect(() => {
    if (canvas === undefined || field === undefined) return
    const inputs = createInputStreams(canvas)
    const unwire = applyWiring(inputs, tool.params, tool.wiring)
    const detach = attachRule(field, tool.params)
    return () => {
      detach()
      unwire()
    }
  })
</script>

<main>
  <header>
    <ImagePicker {field} />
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
