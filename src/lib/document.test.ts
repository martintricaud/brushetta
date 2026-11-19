import { describe, expect, it, vi } from 'vitest'
import {
  activeLayer,
  activeRaster,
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
  setVisible,
  verticesContainer,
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
  it('makes a layer of the document active and emits', () => {
    const document = createDocument(stubCanvas)
    addVectorLayer(document)
    const seen = emissions(document)
    const before = seen.length

    selectLayer(document, first(document).id)

    expect(activeRaster(document)).toBe(first(document))
    expect(seen.length).toBe(before + 1)
  })

  it('ignores an id no layer has', () => {
    const document = createDocument(stubCanvas)
    const seen = emissions(document)
    const before = seen.length

    selectLayer(document, 99)

    expect(activeRaster(document)).toBe(first(document))
    expect(seen.length).toBe(before)
  })
})

describe('setVisible', () => {
  it('hides one layer, marks the whole document dirty, and emits', () => {
    const document = createDocument(stubCanvas)
    const added = addRasterLayer(document)
    const seen = emissions(document)
    const before = seen.length

    setVisible(document, added.id, false)

    expect(document.layers.map((layer) => layer.visible)).toEqual([true, false])
    expect(document.dirty).toEqual({ x: 0, y: 0, width: 300, height: 150 })
    expect(seen.length).toBe(before + 1)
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
    container.add('vector', 0, 0)
    container.add('raster', 0, 0)
    container.add('unknown', 0, 0)

    expect(document.layers.map((layer) => layer.label)).toEqual(['Raster 1', 'Vector 1', 'Raster 2'])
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

    container.add('vertex', 5, 6)

    expect(container.kinds()).toEqual([])
    expect(container.elementAt?.(5, 6)).toBeUndefined()
    expect(graph.vertexCount).toBe(0)
    expect(document.dirty).toEqual(Region.empty)
  })

  it('adds a vertex at the position to the active vector layer and marks the document dirty', () => {
    const document = createDocument(stubCanvas)
    const { graph } = addVectorLayer(document)
    const container = verticesContainer(document)

    container.add('vertex', 40, 30)

    expect(container.kinds().map((kind) => kind.id)).toEqual(['vertex'])
    expect([graph.vertexCount, graph.positions[0], graph.positions[1]]).toEqual([1, 40, 30])
    expect(document.dirty).toEqual({ x: 0, y: 0, width: 300, height: 150 })
  })

  it('names the vertex near a position, and removes the vertices named', () => {
    const document = createDocument(stubCanvas)
    const { graph } = addVectorLayer(document)
    const container = verticesContainer(document)
    container.add('vertex', 40, 30)
    container.add('vertex', 80, 30)

    expect(container.elementAt?.(42, 31)).toBe('0')
    expect(container.elementAt?.(78, 30)).toBe('1')
    expect(container.elementAt?.(60, 30)).toBeUndefined()

    container.remove(['0'])

    expect([graph.vertexCount, graph.positions[0]]).toEqual([1, 80])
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
