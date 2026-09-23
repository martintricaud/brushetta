<script lang="ts">
  import Canvas from './lib/field/Canvas.svelte'
  import Outline from './lib/mask/Outline.svelte'
  import { createField } from './lib/field/field'
  import { toStore } from './lib/streams/adapter'
  import { createInputStreams } from './lib/streams/input'
  import { selectedTool, wireWhileSelected } from './lib/tools/selection'
  import { attachSortilegeEffect } from './lib/tools/sortilege/effect'
  import { sortilegeParams } from './lib/tools/sortilege/params'
  import { defaultSortilegeWiring } from './lib/tools/wiring'
  import ImagePicker from './lib/ui/ImagePicker.svelte'
  import Toolbar from './lib/ui/Toolbar.svelte'

  /** Set by `Canvas` once its canvas is in the document. */
  let canvas = $state<HTMLCanvasElement>()

  /**
   * The pixels every tool works on, owned here because the image picker fills
   * them and the sorting effect rewrites them, and both must see one buffer.
   * The canvas reference changes once, when `Canvas` mounts, so one field is
   * built for the life of the page.
   */
  let field = $derived(canvas === undefined ? undefined : createField(canvas))

  /**
   * The five values the mask outline is drawn from, read here as Svelte stores
   * and handed to `Canvas`, which forwards them to the outline. Reading them
   * here is what keeps the field and the mask independent of any tool, and the
   * outline follows every change to them however it was made: the pointer, the
   * wheel or the panel's own fields.
   */
  const position = toStore(sortilegeParams.position)
  const scale = toStore(sortilegeParams.scale)
  const shape = toStore(sortilegeParams.shape)
  const engaged = toStore(sortilegeParams.engaged)
  const hovering = toStore(sortilegeParams.hovering)

  /**
   * Connects the tool to the canvas once the canvas is mounted. The app owns the
   * input bundle, because the streams read pointer coordinates relative to one
   * element and every tool works on that same canvas. The wiring stays applied
   * while sortilege is the selected tool, the effect sorts on the frame clock,
   * and sortilege is selected here at startup so that the tool is live on load;
   * the toolbar rewrites the selection from then on.
   *
   * The disposer detaches what this app attached. It leaves the input streams
   * and their DOM listeners in place: they are created with `closeOut: "never"`
   * so that a wiring swap cannot close them, and the app holds them for as long
   * as the page lives.
   */
  $effect(() => {
    if (canvas === undefined || field === undefined) return
    const inputs = createInputStreams(canvas)
    const unwire = wireWhileSelected('sortilege', inputs, sortilegeParams, defaultSortilegeWiring)
    const detach = attachSortilegeEffect(field)
    selectedTool.next('sortilege')
    return () => {
      selectedTool.next(null)
      detach()
      unwire()
    }
  })
</script>

<main>
  <!-- The top bar, holding the file picker, the tool buttons and the selected tool's options. -->
  <header>
    <ImagePicker {field} />
    <Toolbar />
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
