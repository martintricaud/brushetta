<script lang="ts">
  import CanvasView from './lib/canvas/CanvasView.svelte'
  import ImagePicker from './lib/ui/ImagePicker.svelte'

  /** Set by `CanvasView` once its canvas is in the document. */
  let canvas = $state<HTMLCanvasElement>()
</script>

<main>
  <header>
    <ImagePicker {canvas} />
  </header>
  <CanvasView bind:element={canvas} />
</main>

<!-- The bottom bar region. Checkpoint 5 mounts the toolbar here. -->
<footer></footer>
