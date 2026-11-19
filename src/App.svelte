<script lang="ts">
  import Canvas from './lib/components/Canvas.svelte'
  import Outline from './lib/components/Outline.svelte'
  import {
    createDocument,
    growTo,
    layersContainer,
    markDirty,
    verticesContainer,
  } from './lib/document'
  import { Marks, marks, marksOf, registerContainer } from './lib/container'
  import { addState, cancelAdd, chooseKind } from './lib/add'
  import { cancelDelete, confirmDelete, deleteState } from './lib/delete'
  import { attachCompositor } from './lib/composite'
  import { createInputStreams, toStore } from './lib/streams'
  import { TOOLS, attachSelectedTool, selectTool, selectedTool } from './lib/tools'
  import Controls from './lib/components/Controls.svelte'
  import ImagePicker from './lib/components/ImagePicker.svelte'
  import Layers from './lib/components/Layers.svelte'
  import Prompt from './lib/components/Prompt.svelte'

  let canvas = $state<HTMLCanvasElement>()

  const layers = createDocument((width, height) =>
    Object.assign(document.createElement('canvas'), { width, height }),
  )

  // Bound here: neither the widget nor the substrate names the other.
  $effect(() => registerContainer('layers', layersContainer(layers)))
  $effect(() => registerContainer('vertices', verticesContainer(layers)))

  // The canvas draws the marks, so a change of marks is a change of pixels.
  $effect(() => {
    const watching = marksOf('vertices').subscribe(() =>
      markDirty(layers, { x: 0, y: 0, width: layers.width, height: layers.height }),
    )
    return () => void watching.unsubscribe()
  })

  const adding = toStore(addState)
  const deleting = toStore(deleteState)

  // The drawing is the page.
  $effect(() => {
    const fit = (): void => growTo(layers, window.innerWidth, window.innerHeight)
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  })

  const tool = toStore(selectedTool)

  let options = $state<HTMLElement>()
  let open = $state(false)

  const toggleOptions = (name: string): void => {
    if ($tool.name === name) return void options?.togglePopover()
    selectTool(name)
    options?.showPopover()
  }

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
    const hide = attachCompositor(canvas, layers, () => {
      const current = marks.deref()!
      return current.container === 'vertices' ? current : Marks.none
    })
    return () => {
      hide()
      deselect()
    }
  })
</script>

<main>
  <header>
    <ImagePicker document={layers} />
    <Layers document={layers} container="layers" />
    <span class="tools" role="group" aria-label="Tool">
      {#each TOOLS as { name } (name)}
        <span class="tool">
          <button type="button" aria-pressed={$tool.name === name} onclick={() => selectTool(name)}>
            {name}
          </button>
          <button
            type="button"
            aria-label="{name} options"
            aria-expanded={open && $tool.name === name}
            onclick={() => toggleOptions(name)}>…</button
          >
        </span>
      {/each}
    </span>
    <section
      popover="manual"
      bind:this={options}
      ontoggle={(event) => (open = event.newState === 'open')}
    >
      <h2>{$tool.name} options</h2>
      <Controls controls={$tool.controls} />
    </section>
  </header>
  <Canvas bind:element={canvas} container="vertices">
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
{#if $adding.phase === 'choosing'}
  <Prompt
    x={$adding.x}
    y={$adding.y}
    message="Add"
    options={[
      ...$adding.kinds.map(({ id, label }) => ({ label, choose: () => chooseKind(id) })),
      { label: 'Cancel', choose: cancelAdd },
    ]}
  />
{/if}
{#if $deleting.phase === 'confirming'}
  <Prompt
    x={$deleting.x}
    y={$deleting.y}
    message="Delete {$deleting.ids.length} item(s)?"
    options={[
      { label: 'Confirm', choose: confirmDelete },
      { label: 'Cancel', choose: cancelDelete },
    ]}
  />
{/if}

<style>
  header {
    display: flex;
    align-items: flex-start;
    gap: 0.5em;
    position: fixed;
    top: 0;
    left: 0;
    z-index: 1;
    padding: 0.5em;
    background: Canvas;
  }

  .tools {
    display: inline-flex;
    gap: 0.5em;
  }

  .tool {
    display: inline-flex;
  }

  .tool button {
    margin: 0;
    border-radius: 0;
  }

  .tool button:first-child {
    border-radius: 3px 0 0 3px;
  }

  .tool button:last-child {
    margin-left: -1px;
    border-radius: 0 3px 3px 0;
  }

  .tool:has([aria-pressed='true']) button:last-child {
    anchor-name: --options;
  }

  button[aria-pressed='true'] {
    background: Highlight;
    color: HighlightText;
  }

  /* Not a fieldset: its legend sits across the border. */
  section {
    position: absolute;
    position-anchor: --options;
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
