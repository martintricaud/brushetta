import { converse, correspondence, meets, nearest, pointRegion, rectRegion } from 'oldowan'
import { describe, expect, it, vi } from 'vitest'
import {
  activeLayer,
  activeRaster,
  addBox,
  addInterfaceLayer,
  boxOf,
  boxesPlaced,
  verticesPlaced,
  interfaceLayers,
  moveBox,
  raiseBox,
  addRasterLayer,
  addVectorLayer,
  activeVector,
  createDocument,
  growTo,
  layersContainer,
  removeLayers,
  documentChanges,
  loadImage,
  markDirty,
  selectLayer,
  verticesContainer,
  verticesView,
} from './document'
import type { Document, RasterLayer } from './document'
import { Region } from './surface'

/** Holds its size and the bitmaps drawn on it; a layer's pixels are not under test here. */
const stubCanvas = (width: number, height: number) => {
  const drawn: ImageBitmap[] = []
  const element = { width, height } as HTMLCanvasElement
  const image = (): ImageData => ({
    colorSpace: 'srgb',
    data: new Uint8ClampedArray(element.width * element.height * 4),
    width: element.width,
    height: element.height,
  })
  const context = {
    createImageData: image,
    getImageData: image,
    putImageData: () => {},
    drawImage: (bitmap: ImageBitmap) => drawn.push(bitmap),
  }
  return Object.assign(element, { getContext: () => context, drawn }) as HTMLCanvasElement & {
    drawn: ImageBitmap[]
  }
}

const drawnOn = (layer: RasterLayer): ImageBitmap[] =>
  (layer.surface.canvas as ReturnType<typeof stubCanvas>).drawn

const first = (document: Document): RasterLayer => document.layers[0] as RasterLayer

const emissions = (document: Document): number[] => {
  const seen: number[] = []
  documentChanges(document).subscribe({ next: (revision) => seen.push(revision) })
  return seen
}

/** The file names the size of the bitmap it decodes to. */
const imageFile = (width: number, height: number): Blob => ({ width, height }) as unknown as Blob

vi.stubGlobal('createImageBitmap', async (file: Blob) => ({ ...file, close: () => {} }))

describe('createDocument', () => {
  it('holds one raster layer, which is active and visible', () => {
    const document = createDocument(stubCanvas)

    expect(document.layers.length).toBe(1)
    expect(activeLayer(document)).toBe(document.layers[0])
    expect(activeRaster(document)).toBe(document.layers[0])
    expect(document.layers[0]).toMatchObject({ kind: 'raster', label: 'Raster 1', visible: true })
  })

  it('sizes the first layer to the document', () => {
    const document = createDocument(stubCanvas)
    const { image } = first(document).surface

    expect([image.width, image.height]).toEqual([document.width, document.height])
  })
})

describe('addRasterLayer', () => {
  it('appends a layer, makes it active, and emits', () => {
    const document = createDocument(stubCanvas)
    const seen = emissions(document)
    const before = seen.length

    const added = addRasterLayer(document)

    expect(document.layers.at(-1)).toBe(added)
    expect(activeRaster(document)).toBe(added)
    expect(added.label).toBe('Raster 2')
    expect(added.id).not.toBe(document.layers[0].id)
    expect(seen.length).toBe(before + 1)
  })
})

describe('addVectorLayer', () => {
  it('appends an empty graph, makes it active, and emits', () => {
    const document = createDocument(stubCanvas)
    const seen = emissions(document)
    const before = seen.length

    const added = addVectorLayer(document)

    expect(activeLayer(document)).toBe(added)
    expect(activeVector(document)).toBe(added)
    expect(activeRaster(document)).toBeUndefined()
    expect(added).toMatchObject({ kind: 'vector', label: 'Vector 1', visible: true })
    expect([added.graph.vertexCount, added.graph.edgeCount]).toEqual([0, 0])
    expect(seen.length).toBe(before + 1)
  })

  it('numbers the layers of each kind apart', () => {
    const document = createDocument(stubCanvas)

    addVectorLayer(document)
    addRasterLayer(document)
    addVectorLayer(document)

    expect(document.layers.map((layer) => layer.label)).toEqual([
      'Raster 1',
      'Vector 1',
      'Raster 2',
      'Vector 2',
    ])
    expect(activeVector(document)).toBe(document.layers[3])
  })
})

describe('activeVector', () => {
  it('is undefined while the active layer is a raster one', () => {
    expect(activeVector(createDocument(stubCanvas))).toBeUndefined()
  })
})

describe('selectLayer', () => {
  /** Four layers, the last one added being active and alone selected. */
  const four = () => {
    const document = createDocument(stubCanvas)
    addVectorLayer(document)
    addRasterLayer(document)
    addVectorLayer(document)
    return { document, ids: document.layers.map((layer) => layer.id) }
  }

  it('selects one layer alone, makes it active, and emits', () => {
    const { document, ids } = four()
    const seen = emissions(document)
    const before = seen.length

    selectLayer(document, ids[0])

    expect(document.selectedIds).toEqual([ids[0]])
    expect(activeRaster(document)).toBe(first(document))
    expect(seen.length).toBe(before + 1)
  })

  it('adds a layer to the selection on toggle, and makes it the active one', () => {
    const { document, ids } = four()
    selectLayer(document, ids[0])

    selectLayer(document, ids[2], 'toggle')

    expect(document.selectedIds).toEqual([ids[0], ids[2]])
    expect(activeLayer(document)).toBe(document.layers[2])
  })

  it('removes a selected layer on toggle, and the one selected before it becomes active', () => {
    const { document, ids } = four()
    selectLayer(document, ids[0])
    selectLayer(document, ids[2], 'toggle')

    selectLayer(document, ids[2], 'toggle')
    expect(document.selectedIds).toEqual([ids[0]])
    expect(activeLayer(document)).toBe(document.layers[0])

    selectLayer(document, ids[0], 'toggle')
    expect(document.selectedIds).toEqual([])
    expect(activeLayer(document)).toBeUndefined()
  })

  it('selects every layer from the active one to the one named on range, in either direction', () => {
    const { document, ids } = four()
    selectLayer(document, ids[1])

    selectLayer(document, ids[3], 'range')
    expect(document.selectedIds).toEqual([ids[1], ids[2], ids[3]])
    expect(activeLayer(document)).toBe(document.layers[3])

    selectLayer(document, ids[0], 'range')
    expect(document.selectedIds).toEqual(ids)
  })

  it('ignores an id no layer has', () => {
    const { document, ids } = four()
    const seen = emissions(document)
    const before = seen.length

    selectLayer(document, 99)

    expect(document.selectedIds).toEqual([ids[3]])
    expect(seen.length).toBe(before)
  })
})

describe('adding at an index', () => {
  it('puts the layer at that rank, active and alone selected', () => {
    const document = createDocument(stubCanvas)
    addVectorLayer(document)

    const added = addRasterLayer(document, 0)
    const between = addVectorLayer(document, 2)

    expect(document.layers.map((layer) => layer.label)).toEqual([
      'Raster 2',
      'Raster 1',
      'Vector 2',
      'Vector 1',
    ])
    expect(document.layers[0]).toBe(added)
    expect(document.selectedIds).toEqual([between.id])
    expect(activeLayer(document)).toBe(between)
  })
})

describe('removeLayers', () => {
  it('removes the named layers, marks the whole document dirty, and emits', () => {
    const document = createDocument(stubCanvas)
    const second = addRasterLayer(document)
    const third = addVectorLayer(document)
    const seen = emissions(document)
    const before = seen.length

    removeLayers(document, [second.id])

    expect(document.layers).toEqual([first(document), third])
    expect(activeLayer(document)).toBe(third)
    expect(document.dirty).toEqual({ x: 0, y: 0, width: 300, height: 150 })
    expect(seen.length).toBe(before + 1)
  })

  it('makes the last remaining layer active when the active one is removed', () => {
    const document = createDocument(stubCanvas)
    const second = addRasterLayer(document)
    const third = addVectorLayer(document)

    removeLayers(document, [third.id])

    expect(activeLayer(document)).toBe(second)
  })

  it('drops removed layers from the selection, and selects the layer it makes active', () => {
    const document = createDocument(stubCanvas)
    const second = addRasterLayer(document)
    const third = addVectorLayer(document)
    selectLayer(document, second.id, 'toggle')

    removeLayers(document, [second.id])
    expect(document.selectedIds).toEqual([third.id])
    expect(activeLayer(document)).toBe(third)

    removeLayers(document, [third.id])
    expect(document.selectedIds).toEqual([first(document).id])
  })

  it('leaves no active layer when every layer is removed', () => {
    const document = createDocument(stubCanvas)

    removeLayers(document, [first(document).id])

    expect(document.layers).toEqual([])
    expect(activeLayer(document)).toBeUndefined()
    expect(activeRaster(document)).toBeUndefined()
  })

  it('changes nothing and emits nothing for an id no layer has', () => {
    const document = createDocument(stubCanvas)
    const seen = emissions(document)
    const before = seen.length

    removeLayers(document, [99])

    expect(document.layers.length).toBe(1)
    expect(seen.length).toBe(before)
  })
})

describe('layersContainer', () => {
  it('declares a raster and a vector kind, and adds a layer of the kind asked', () => {
    const document = createDocument(stubCanvas)
    const container = layersContainer(document)

    expect(container.kinds().map((kind) => kind.id)).toEqual(['raster', 'vector'])
    container.add('vector', { x: 0, y: 0, index: 1 })
    container.add('raster', { x: 0, y: 0, index: 0 })
    container.add('unknown', { x: 0, y: 0, index: 0 })

    expect(document.layers.map((layer) => layer.label)).toEqual(['Raster 2', 'Raster 1', 'Vector 1'])
  })

  it('removes the layers whose ids it is given as text', () => {
    const document = createDocument(stubCanvas)
    const second = addVectorLayer(document)

    layersContainer(document).remove([String(second.id)])

    expect(document.layers).toEqual([first(document)])
  })
})

describe('verticesContainer', () => {
  it('declares no kind and adds nothing while a raster layer is active', () => {
    const document = createDocument(stubCanvas)
    const { graph } = addVectorLayer(document)
    selectLayer(document, first(document).id)
    const container = verticesContainer(document)

    container.add('vertex', { x: 5, y: 6, index: undefined })

    expect(container.kinds()).toEqual([])
    expect(graph.vertexCount).toBe(0)
    expect(document.dirty).toEqual(Region.empty)
  })

  it('adds a vertex at the position to the active vector layer and marks the document dirty', () => {
    const document = createDocument(stubCanvas)
    const { graph } = addVectorLayer(document)
    const container = verticesContainer(document)

    container.add('vertex', { x: 40, y: 30, index: undefined })

    expect(container.kinds().map((kind) => kind.id)).toEqual(['vertex'])
    expect([graph.vertexCount, graph.positions[0], graph.positions[1]]).toEqual([1, 40, 30])
    expect(document.dirty).toEqual({ x: 0, y: 0, width: 300, height: 150 })
  })

  it('removes the vertices named', () => {
    const document = createDocument(stubCanvas)
    const { graph } = addVectorLayer(document)
    const container = verticesContainer(document)
    container.add('vertex', { x: 40, y: 30, index: undefined })
    container.add('vertex', { x: 80, y: 30, index: undefined })

    container.remove(['0'])

    expect([graph.vertexCount, graph.positions[0]]).toEqual([1, 80])
  })
})

describe('verticesView', () => {
  /** A canvas whose top-left corner is at (100, 50) in the viewport, showing two vertices. */
  const shown = () => {
    const document = createDocument(stubCanvas)
    addVectorLayer(document)
    const container = verticesContainer(document)
    container.add('vertex', { x: 40, y: 30, index: undefined })
    container.add('vertex', { x: 80, y: 30, index: undefined })
    return { document, container, view: verticesView(document, () => ({ left: 100, top: 50, right: 400, bottom: 200 })) }
  }

  const reach = (x: number, y: number) => ({ kind: 'disc' as const, x, y, radius: 6 })

  it('names the vertex within a few pixels of a point of the viewport, and none farther', () => {
    const { view } = shown()

    expect(nearest(view, reach(142, 81))).toBe('0')
    expect(nearest(view, reach(178, 80))).toBe('1')
    expect(nearest(view, reach(160, 80))).toBeUndefined()
  })

  it('names the nearer of two vertices closer than twice the reach', () => {
    const { container, view } = shown()
    container.add('vertex', { x: 88, y: 30, index: undefined })

    expect(nearest(view, reach(183, 80))).toBe('1')
    expect(nearest(view, reach(185, 80))).toBe('2')
  })

  it('draws each vertex as a rectangle of zero size at its place, in the viewport', () => {
    const { view } = shown()

    expect(correspondence(view).image(['1'])).toEqual([{ left: 180, top: 80, right: 180, bottom: 80 }])
    expect(correspondence(view).image(['7'])).toEqual([])
  })

  it('agrees with itself in both directions on samples', () => {
    const { view } = shown()
    const regions = [
      pointRegion(140, 80),
      pointRegion(160, 80),
      rectRegion({ left: 0, top: 0, right: 500, bottom: 500 }),
      { kind: 'disc' as const, x: 160, y: 80, radius: 16 },
    ]

    for (const region of regions)
      for (const id of ['0', '1'])
        expect(converse(view).image(region).includes(id)).toBe(
          correspondence(view)
            .image([id])
            .some((rect) => meets(region, rect)),
        )
  })

  it('is unordered, and shows nothing while a raster layer is active', () => {
    const { document, view } = shown()
    expect(view.ordered ?? false).toBe(false)

    selectLayer(document, first(document).id)

    expect(converse(view).image(rectRegion({ left: 0, top: 0, right: 500, bottom: 500 }))).toEqual([])
    expect(correspondence(view).image(['0'])).toEqual([])
  })
})

describe('markDirty', () => {
  it('accumulates the union of the regions marked', () => {
    const document = createDocument(stubCanvas)
    const a = { x: 3, y: 2, width: 2, height: 2 }
    const b = { x: 8, y: 1, width: 3, height: 1 }

    markDirty(document, a)
    expect(document.dirty).toEqual(a)

    markDirty(document, b)
    expect(document.dirty).toEqual(Region.union(a, b))
  })
})

describe('growTo', () => {
  it('grows every raster layer, marks the whole document dirty, and emits', () => {
    const document = createDocument(stubCanvas)
    const rasters = [first(document), addRasterLayer(document)]
    addVectorLayer(document)
    const seen = emissions(document)
    const before = seen.length

    growTo(document, 400, 300)

    expect([document.width, document.height]).toEqual([400, 300])
    for (const layer of rasters) {
      expect([layer.surface.canvas.width, layer.surface.canvas.height]).toEqual([400, 300])
      expect([layer.surface.image.width, layer.surface.image.height]).toEqual([400, 300])
    }
    expect(document.dirty).toEqual({ x: 0, y: 0, width: 400, height: 300 })
    expect(seen.length).toBe(before + 1)
  })

  it('grows one axis without shrinking the other', () => {
    const document = createDocument(stubCanvas)

    growTo(document, 400, 100)

    expect([document.width, document.height]).toEqual([400, 150])
  })

  it('changes nothing and emits nothing for a size no larger on either axis', () => {
    const document = createDocument(stubCanvas)
    const seen = emissions(document)
    const before = seen.length

    growTo(document, 300, 100)

    expect([document.width, document.height]).toEqual([300, 150])
    expect(document.dirty).toEqual(Region.empty)
    expect(seen.length).toBe(before)
  })
})

describe('loadImage', () => {
  it('draws into the active raster layer only, keeps the size, and marks the whole dirty', async () => {
    const document = createDocument(stubCanvas)
    const added = addRasterLayer(document)

    await loadImage(imageFile(400, 300), document)

    expect([document.width, document.height]).toEqual([300, 150])
    expect(drawnOn(added).length).toBe(1)
    expect(drawnOn(first(document)).length).toBe(0)
    expect(document.dirty).toEqual({ x: 0, y: 0, width: 300, height: 150 })
  })

  it('draws nothing while the active layer is a vector one', async () => {
    const document = createDocument(stubCanvas)
    addVectorLayer(document)

    await loadImage(imageFile(40, 30), document)

    expect(drawnOn(first(document)).length).toBe(0)
    expect(document.dirty).toEqual(Region.empty)
  })
})

describe('an interface layer', () => {
  const VIEWPORT = { width: 1000, height: 600 }
  const SIZE = { width: 200, height: 100 }

  const fresh = (): Document => createDocument(stubCanvas)

  /** One raster layer, then one interface layer that holds two boxes. */
  const withBoxes = () => {
    const document = fresh()
    const layer = addInterfaceLayer(document)
    const first = addBox(document, layer.id, { title: 'A', content: 'a', x: 10, y: 20 })!
    const second = addBox(document, layer.id, { title: 'B', content: 'b', x: 300, y: 20 })!
    return { document, layer, first, second }
  }

  it('goes above every layer, leaves the selection where it is, and emits', () => {
    const document = fresh()
    const base = activeLayer(document)!
    const emitted = vi.fn()
    documentChanges(document).subscribe({ next: emitted })
    emitted.mockClear()

    const layer = addInterfaceLayer(document)

    expect(document.layers.at(-1)).toBe(layer)
    expect(layer.label).toBe('Interface 1')
    expect([document.activeId, document.selectedIds]).toEqual([base.id, [base.id]])
    expect(emitted).toHaveBeenCalledTimes(1)
  })

  it('stays above a drawing layer added afterwards, at any index', () => {
    const { document, layer } = withBoxes()

    const raster = addRasterLayer(document)
    const vector = addVectorLayer(document, 99)
    const low = addVectorLayer(document, 0)

    expect(document.layers.map(({ id }) => id).slice(-3)).toEqual([raster.id, vector.id, layer.id])
    expect(document.layers[0]).toBe(low)
  })

  it('is left in place by removeLayers, and a drawing layer becomes active, not it', () => {
    const { document, layer } = withBoxes()
    const base = document.layers[0]
    const other = addRasterLayer(document)

    removeLayers(document, [layer.id, other.id])

    expect(document.layers.map(({ id }) => id)).toEqual([base.id, layer.id])
    expect(document.activeId).toBe(base.id)
  })

  it('holds its boxes in the order they were added, each under an id of its own', () => {
    const { document, layer, first, second } = withBoxes()

    expect(interfaceLayers(document)).toEqual([layer])
    expect(layer.boxes).toEqual([first, second])
    expect(first.id).not.toBe(second.id)
    expect(boxOf(document, second.id)).toBe(second)
    expect(addBox(document, 9999, { title: 'C', content: 'c', x: 0, y: 0 })).toBeUndefined()
  })

  it('moves a box to the nearest position inside the viewport, and emits only when it moved', () => {
    const { document, first } = withBoxes()
    const emitted = vi.fn()
    documentChanges(document).subscribe({ next: emitted })
    emitted.mockClear()

    moveBox(document, first.id, { x: 950, y: -30 }, SIZE, VIEWPORT)
    expect([first.x, first.y]).toEqual([800, 0])

    moveBox(document, first.id, { x: 2000, y: -5 }, SIZE, VIEWPORT)
    expect(emitted).toHaveBeenCalledTimes(1)
  })

  it('draws a raised box last, and changes nothing for the one already last', () => {
    const { document, layer, first, second } = withBoxes()
    const emitted = vi.fn()
    documentChanges(document).subscribe({ next: emitted })
    emitted.mockClear()

    raiseBox(document, second.id)
    expect(emitted).not.toHaveBeenCalled()

    raiseBox(document, first.id)
    expect(layer.boxes).toEqual([second, first])
    expect(emitted).toHaveBeenCalledTimes(1)
  })
})

describe('boxesPlaced', () => {
  const room = () => ({ size: { width: 200, height: 100 }, viewport: { width: 1000, height: 600 } })

  it('gives the position of a box, moves it inside the viewport, and draws it above the others', () => {
    const document = createDocument(stubCanvas)
    const layer = addInterfaceLayer(document)
    const first = addBox(document, layer.id, { title: 'A', content: 'a', x: 10, y: 20 })!
    const second = addBox(document, layer.id, { title: 'B', content: 'b', x: 300, y: 20 })!
    const placed = boxesPlaced(document, room)

    expect(placed.position(String(first.id))).toEqual({ x: 10, y: 20 })
    expect(placed.position('9999')).toBeUndefined()

    placed.move(String(first.id), { x: 950, y: 40 })

    expect([first.x, first.y]).toEqual([800, 40])
    expect(layer.boxes).toEqual([second, first])
  })

  it('moves nothing while the page cannot measure the box', () => {
    const document = createDocument(stubCanvas)
    const layer = addInterfaceLayer(document)
    const only = addBox(document, layer.id, { title: 'A', content: 'a', x: 10, y: 20 })!

    boxesPlaced(document, () => undefined).move(String(only.id), { x: 50, y: 50 })

    expect([only.x, only.y]).toEqual([10, 20])
  })
})

describe('verticesPlaced', () => {
  it('gives and sets the position of a vertex of the active vector layer, and marks the document dirty', () => {
    const document = createDocument(stubCanvas)
    addVectorLayer(document)
    verticesContainer(document).add('vertex', { x: 5, y: 6, index: undefined })
    const placed = verticesPlaced(document)
    document.dirty = Region.empty

    expect(placed.position('0')).toEqual({ x: 5, y: 6 })
    placed.move('0', { x: 40, y: 50 })

    expect(placed.position('0')).toEqual({ x: 40, y: 50 })
    expect(document.dirty).toEqual({ x: 0, y: 0, width: document.width, height: document.height })
  })

  it('has no position for a vertex that does not exist, or while a raster layer is active', () => {
    const document = createDocument(stubCanvas)
    const placed = verticesPlaced(document)
    expect(placed.position('0')).toBeUndefined()

    addVectorLayer(document)
    expect(placed.position('0')).toBeUndefined()
    expect(() => placed.move('3', { x: 1, y: 1 })).not.toThrow()
  })
})

describe('layersWritten', () => {
  it('takes a written text for the label of the layer named', async () => {
    const { addVectorLayer, createDocument, documentChanges, layersWritten } = await import('./document')
    const document = createDocument(
      (width, height) =>
        ({
          width,
          height,
          getContext: () => ({ createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }) }),
        }) as unknown as HTMLCanvasElement,
    )
    const vector = addVectorLayer(document)
    const before = documentChanges(document).deref()
    const written = layersWritten(document)

    expect(written.write(String(vector.id), ' Sky ')).toBe(true)
    expect(vector.label).toBe('Sky')
    expect(documentChanges(document).deref()).not.toBe(before)
    expect(written.write(String(vector.id), '  ')).toBe(false)
    expect(written.write('999', 'Sea')).toBe(false)
    expect(vector.label).toBe('Sky')
  })
})
