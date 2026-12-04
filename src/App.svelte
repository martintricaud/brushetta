<script lang="ts">
  import Canvas from './lib/components/Canvas.svelte'
  import Outline from './lib/components/Outline.svelte'
  import type { Snippet } from 'svelte'
  import {
    addBox,
    addInterfaceLayer,
    boxesPlaced,
    createDocument,
    documentChanges,
    growTo,
    interfaceLayers,
    layersContainer,
    layersWritten,
    loadImage,
    markDirty,
    moveBox,
    raiseBox,
    verticesContainer,
    verticesPlaced,
    verticesView,
  } from './lib/document'
  import {
    Marks,
    marks,
    marksOf,
    numbersPlaced,
    numbersWritten,
    placesView,
    vectorsPlaced,
  } from './lib/container'
  import { registerContainer, registerPlaced, registerView, registerWritten } from './lib/instruments'
  import { attachDisplace } from './lib/displace'
  import { addState, cancelAdd, chooseKind } from './lib/add'
  import { cancelDelete, confirmDelete, deleteState } from './lib/delete'
  import { attachCompositor } from './lib/composite'
  import { createInputStreams, mapStore, toStore } from './lib/streams'
  import { TOOLS, attachSelectedTool, optionsTool, selectTool, selectedTool } from './lib/tools'
  import Controls from './lib/components/Controls.svelte'
  import ImagePicker from './lib/components/ImagePicker.svelte'
  import Box from './lib/components/Box.svelte'
  import Layers from './lib/components/Layers.svelte'
  import MarksOverlay from './lib/components/Marks.svelte'
  import Palette from './lib/components/Palette.svelte'
  import Prompt from './lib/components/Prompt.svelte'
  import TypeBox from './lib/components/TypeBox.svelte'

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

  // A picture to act on from the start: Hokusai's Great Wave, in the public domain.
  $effect(() => {
    void fetch(`${import.meta.env.BASE_URL}great-wave.jpg`)
      .then((response) => response.blob())
      .then((picture) => loadImage(picture, layers))
      .catch((error: unknown) => console.error('the starting picture did not load', error))
  })

  // The margin the boxes start at, from the left edge or, negated, from the right one.
  const EDGE = 16

  const panels = addInterfaceLayer(layers)
  addBox(layers, panels.id, { title: 'Options', content: 'options', x: EDGE, y: EDGE })
  addBox(layers, panels.id, { title: 'Image', content: 'image', x: -EDGE, y: EDGE })
  addBox(layers, panels.id, { title: 'Layers', content: 'layers', x: -EDGE, y: EDGE + 90 })

  // A copy per change, in a fixed order: a box that is raised keeps its place in the DOM.
  const shown = mapStore(documentChanges(layers), () =>
    interfaceLayers(layers).map(({ id, boxes }) => ({
      id,
      boxes: boxes.map((box, order) => ({ ...box, order })).sort((a, b) => a.id - b.id),
    })),
  )

  const viewport = () => ({ width: window.innerWidth, height: window.innerHeight })

  const wholeWindow = () => ({ left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight })

  const titles = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[data-container="boxes"]')]

  const room = (boxId: number) => {
    const box = titles().find((title) => title.dataset.element === String(boxId))?.parentElement
    return box ? { size: { width: box.offsetWidth, height: box.offsetHeight }, viewport: viewport() } : undefined
  }

  $effect(() => registerPlaced('boxes', boxesPlaced(layers, room), true))
  $effect(() => registerPlaced('vertices', verticesPlaced(layers)))
  $effect(() => registerPlaced('numbers', numbersPlaced, true))
  $effect(() => registerWritten('numbers', numbersWritten))
  $effect(() => registerWritten('layers', layersWritten(layers)))
  const marked = (name: string) => () =>
    registerView(
      placesView(name, wholeWindow, () =>
        [...document.querySelectorAll<HTMLElement>(`[data-container="${name}"]`)].map((shown) => [
          shown.dataset.element ?? '',
          shown.getBoundingClientRect(),
        ]),
      ),
    )
  $effect(marked('numbers'))
  $effect(() => registerPlaced('vectors', vectorsPlaced, true))
  $effect(marked('vectors'))
  $effect(() =>
    registerView(
      placesView(
        'boxes',
        wholeWindow,
        () => titles().map((title) => [title.dataset.element ?? '', title.getBoundingClientRect()]),
      ),
    ),
  )
  // After the registrations: an instrument is bound to the targets that exist when it is picked up.
  $effect(() => attachDisplace(window))

  const contents: Record<string, Snippet> = { options, image, layers: layerList }

  const tool = toStore(selectedTool)
  const optioned = toStore(optionsTool)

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

{#snippet options()}
  <Controls controls={$optioned.controls} />
{/snippet}
{#snippet image()}
  <ImagePicker document={layers} />
{/snippet}
{#snippet layerList()}
  <Layers document={layers} container="layers" />
{/snippet}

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
  <div class="interface">
    {#each $shown as layer, rank (layer.id)}
      <div class="interface-layer" style:z-index={rank}>
        {#each layer.boxes as box (box.id)}
          {#if box.content !== 'options' || $optioned.controls.length > 0}
            <Box
              title={box.content === 'options' ? `${$optioned.name} options` : box.title}
              x={box.x}
              y={box.y}
              order={box.order}
              container="boxes"
              element={String(box.id)}
              onplace={(to, size) => moveBox(layers, box.id, to, size, viewport())}
              onraise={() => raiseBox(layers, box.id)}
            >
              {@render contents[box.content]?.()}
            </Box>
          {/if}
        {/each}
      </div>
    {/each}
  </div>
</main>
<MarksOverlay />
{#if $tool.name === 'Type'}<TypeBox />{/if}
<Palette entries={TOOLS.map(({ name }) => name)} current={$tool.name} onequip={selectTool} />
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
  /* Over the canvas, under the marks. Only the boxes take the pointer. */
  .interface,
  .interface-layer {
    position: fixed;
    inset: 0;
    pointer-events: none;
  }

  .interface {
    z-index: 1;
  }
</style>
