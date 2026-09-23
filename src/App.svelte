<script lang="ts">
  import Canvas from './lib/field/Canvas.svelte'
  import Outline from './lib/mask/Outline.svelte'
  import { createField } from './lib/field/field'
  import { createInputStreams } from './lib/dataflow/streams'
  import { toStore } from './lib/dataflow/store'
  import { applyWiring } from './lib/dataflow/wiring'
  import { attachRule } from './lib/rules/apply'
  import { tool } from './lib/tool'
  import Fields from './lib/ui/Fields.svelte'
  import ImagePicker from './lib/ui/ImagePicker.svelte'

  /** Set by `Canvas` once its canvas is in the document. */
  let canvas = $state<HTMLCanvasElement>()

  /**
   * The pixels every tool works on, owned here because the image picker fills
   * them and the sorting rule rewrites them, and both must see one buffer. The
   * canvas reference changes once, when `Canvas` mounts, so one field is built
   * for the life of the page.
   */
  let field = $derived(canvas === undefined ? undefined : createField(canvas))

  /**
   * The five values the mask outline is drawn from, read here as Svelte stores
   * and handed to `Canvas`, which forwards them to the outline. Reading them
   * here is what keeps the field and the mask independent of any tool, and the
   * outline follows every change to them however it was made: the pointer, the
   * wheel or the panel's own fields.
   */
  const position = toStore(tool.params.position)
  const scale = toStore(tool.params.scale)
  const shape = toStore(tool.params.shape)
  const engaged = toStore(tool.params.engaged)
  const hovering = toStore(tool.params.hovering)

  /**
   * Connects the tool to the canvas once the canvas is mounted. The app owns the
   * input bundle, because the streams read pointer coordinates relative to one
   * element and every tool works on that same canvas. The tool's wiring binds
   * those inputs to its parameters and the rule sorts on the frame clock.
   *
   * The disposer detaches what this app attached. It leaves the input streams
   * and their DOM listeners in place: they are created with `KEEP_OPEN` so that
   * a wiring swap cannot close them, and the app holds them for as long as the
   * page lives.
   */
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
  <!-- The top bar, holding the file picker and the tool's options. -->
  <header>
    <ImagePicker {field} />
    <Fields fields={tool.fields} />
  </header>
  <!--
    The app composes the canvas with the outline, because it is the only place
    that may read a tool's parameters. The field knows nothing of the mask and
    the mask knows nothing of the tool.
  -->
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
