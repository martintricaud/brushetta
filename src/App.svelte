<script lang="ts">
  import CanvasView from './lib/canvas/CanvasView.svelte'
  import { createInputStreams } from './lib/streams/input'
  import { selectedTool, wireWhileSelected } from './lib/tools/selection'
  import { attachSortilegeEffect } from './lib/tools/sortilege/effect'
  import { sortilegeParams } from './lib/tools/sortilege/params'
  import { defaultSortilegeWiring } from './lib/tools/wiring'
  import ImagePicker from './lib/ui/ImagePicker.svelte'

  /** Set by `CanvasView` once its canvas is in the document. */
  let canvas = $state<HTMLCanvasElement>()

  /**
   * Connects the tool to the canvas once the canvas is mounted. The app owns the
   * input bundle, because the streams read pointer coordinates relative to one
   * element and every tool works on that same canvas. The wiring stays applied
   * while sortilege is the selected tool, the effect sorts on the frame clock,
   * and sortilege is selected here at startup, since the toolbar that will
   * select it lands in Checkpoint 5.
   *
   * The disposer detaches what this app attached. It leaves the input streams
   * and their DOM listeners in place: they are created with `closeOut: "never"`
   * so that a wiring swap cannot close them, and the app holds them for as long
   * as the page lives.
   */
  $effect(() => {
    if (canvas === undefined) return
    const inputs = createInputStreams(canvas)
    const unwire = wireWhileSelected('sortilege', inputs, sortilegeParams, defaultSortilegeWiring)
    const detach = attachSortilegeEffect(canvas)
    selectedTool.next('sortilege')
    return () => {
      selectedTool.next(null)
      detach()
      unwire()
    }
  })
</script>

<main>
  <header>
    <ImagePicker {canvas} />
  </header>
  <CanvasView bind:element={canvas} />
</main>

<!-- The bottom bar region. Checkpoint 5 mounts the toolbar here. -->
<footer></footer>
