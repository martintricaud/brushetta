<script lang="ts">
  import Canvas from './lib/components/Canvas.svelte'
  import Outline from './lib/components/Outline.svelte'
  import {
    createDocument,
    growTo,
    layersContainer,
    markDirty,
    verticesContainer,
    verticesView,
  } from './lib/document'
  import { Marks, marks, marksOf } from './lib/container'
  import { registerContainer, registerView } from './lib/instruments'
  import { addState, cancelAdd, chooseKind } from './lib/add'
  import { cancelDelete, confirmDelete, deleteState } from './lib/delete'
  import { attachCompositor } from './lib/composite'
  import { createInputStreams, toStore } from './lib/streams'
  import { TOOLS, attachSelectedTool, selectTool, selectedTool } from './lib/tools'
  import Controls from './lib/components/Controls.svelte'
  import ImagePicker from './lib/components/ImagePicker.svelte'
  import Box from './lib/components/Box.svelte'
  import Layers from './lib/components/Layers.svelte'
  import MarksOverlay from './lib/components/Marks.svelte'
  import Prompt from './lib/components/Prompt.svelte'

  let canvas = $state<HTMLCanvasElement>()

  const layers = createDocument((width, height) =>
    Object.assign(document.createElement('canvas'), { width, height }),
  )

  // Bound here: neither the widget nor the substrate names the other.
  $effect(() => registerContainer('layers', layersContainer(layers)))
  $effect(() => registerContainer('vertices', verticesContainer(layers)))
  $effect(() => {
    const shown = canvas
    if (shown === undefined) return
    return registerView(verticesView(layers, () => shown.getBoundingClientRect()))
  })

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

  // The margin the boxes start at, from the left edge or, negated, from the right one.
  const EDGE = 16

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
  <Box title="Tools" x={EDGE} y={EDGE}>
    <div class="tools" role="group" aria-label="Tool">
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
    </div>
    <section
      class="box"
      popover="manual"
      bind:this={options}
      ontoggle={(event) => (open = event.newState === 'open')}
    >
      <h2 class="box-title">{$tool.name} options</h2>
      <Controls controls={$tool.controls} />
    </section>
  </Box>
  <Box title="Image" x={-EDGE} y={EDGE}>
    <ImagePicker document={layers} />
  </Box>
  <Box title="Layers" x={-EDGE} y={EDGE + 90}>
    <Layers document={layers} container="layers" />
  </Box>
</main>
<MarksOverlay />
{#if $adding.phase === 'choosing'}
  <Prompt
    x={$adding.x}
    y={$adding.y}
    message="Add"
    options={[
      ...$adding.hit.kinds.map(({ id, label }) => ({ label, choose: () => chooseKind(id) })),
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
  .tools {
    display: flex;
    flex-direction: column;
    gap: 0.25em;
  }

  .tool {
    display: flex;
  }

  .tool button {
    margin: 0;
    border-radius: 0;
  }

  .tool button:first-child {
    flex: 1;
    border-radius: var(--radius) 0 0 var(--radius);
    text-align: left;
  }

  .tool button:last-child {
    margin-left: -1px;
    border-radius: 0 var(--radius) var(--radius) 0;
  }

  .tool:has([aria-pressed='true']) button:last-child {
    anchor-name: --options;
  }

  /* Opens beside the "…" pressed, on the side that has room. */
  section {
    position: absolute;
    position-anchor: --options;
    position-area: right span-bottom;
    position-try-fallbacks: flip-inline, flip-block;
    inset: auto;
    margin: 0 calc(var(--pad) + 0.25em);
    width: max-content;
  }
</style>
