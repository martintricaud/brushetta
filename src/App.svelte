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

  let options = $state<HTMLElement>()

  // Open at start, so the options are seen once.
  $effect(() => options?.showPopover())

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
    <span role="group" aria-label="Tool">
      {#each TOOLS as { name } (name)}
        <button type="button" aria-pressed={$tool.name === name} onclick={() => selectTool(name)}>
          {name}
        </button>
        {#if $tool.name === name}
          <button type="button" popovertarget="tool-options" aria-label="{name} options">…</button>
        {/if}
      {/each}
    </span>
    <section id="tool-options" popover="manual" bind:this={options}>
      <h2>{$tool.name} options</h2>
      <Controls controls={$tool.controls} />
    </section>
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

<style>
  /* A default button shows no pressed state. */
  button[aria-pressed='true'] {
    outline: 2px solid;
    outline-offset: -2px;
    anchor-name: --tool;
  }

  /* Not a fieldset: its legend sits across the border. */
  section {
    position: absolute;
    position-anchor: --tool;
    position-area: bottom span-right;
    position-try-fallbacks: flip-inline;
    inset: auto;
    margin: 0.25em 0 0;
    width: max-content;
    border: 1px solid;
    padding: 0.5em;
    background: Canvas;
  }

  h2 {
    margin: 0 0 0.5em;
    font-size: 1em;
  }
</style>
