import { describe, expect, it, vi } from 'vitest'
import {
  activeLayer,
  activeRaster,
  addRasterLayer,
  createDocument,
  documentChanges,
  loadImage,
  markDirty,
  resize,
} from './document'
import type { Document, Layer } from './document'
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
    drawImage: (bitmap: ImageBitmap) => drawn.push(bitmap),
  }
  return Object.assign(element, { getContext: () => context, drawn }) as HTMLCanvasElement & {
    drawn: ImageBitmap[]
  }
}

const drawnOn = (layer: Layer): ImageBitmap[] =>
  (layer.surface.canvas as ReturnType<typeof stubCanvas>).drawn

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
    const { image } = document.layers[0].surface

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

describe('activeRaster', () => {
  it('is undefined while the active layer is not a raster one', () => {
    const document = createDocument(stubCanvas)
    // Built directly: no function adds a vector layer yet.
    const vector = { kind: 'vector', id: 99 } as unknown as Layer
    document.layers.push(vector)
    document.activeId = 99

    expect(activeLayer(document)).toBe(vector)
    expect(activeRaster(document)).toBeUndefined()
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

describe('resize', () => {
  it('resizes every layer, marks the whole document dirty, and emits', () => {
    const document = createDocument(stubCanvas)
    addRasterLayer(document)
    const seen = emissions(document)
    const before = seen.length

    resize(document, 40, 30)

    expect([document.width, document.height]).toEqual([40, 30])
    for (const layer of document.layers) {
      expect([layer.surface.canvas.width, layer.surface.canvas.height]).toEqual([40, 30])
      expect([layer.surface.image.width, layer.surface.image.height]).toEqual([40, 30])
    }
    expect(document.dirty).toEqual({ x: 0, y: 0, width: 40, height: 30 })
    expect(seen.length).toBe(before + 1)
  })
})

describe('loadImage', () => {
  it('sizes a document nothing was drawn in to the first image', async () => {
    const document = createDocument(stubCanvas)

    await loadImage(imageFile(40, 30), document)

    expect([document.width, document.height]).toEqual([40, 30])
    expect(drawnOn(document.layers[0]).length).toBe(1)
    expect(document.dirty).toEqual({ x: 0, y: 0, width: 40, height: 30 })
  })

  it('keeps the size for a later image', async () => {
    const document = createDocument(stubCanvas)
    await loadImage(imageFile(40, 30), document)

    await loadImage(imageFile(80, 60), document)

    expect([document.width, document.height]).toEqual([40, 30])
    expect(drawnOn(document.layers[0]).length).toBe(2)
  })

  it('keeps the size once a second layer exists, and draws into the active layer only', async () => {
    const document = createDocument(stubCanvas)
    const added = addRasterLayer(document)

    await loadImage(imageFile(40, 30), document)

    expect([document.width, document.height]).toEqual([300, 150])
    expect(drawnOn(added).length).toBe(1)
    expect(drawnOn(document.layers[0]).length).toBe(0)
  })

  it('draws nothing while the active layer is not a raster one', async () => {
    const document = createDocument(stubCanvas)
    document.activeId = -1

    await loadImage(imageFile(40, 30), document)

    expect(drawnOn(document.layers[0]).length).toBe(0)
    expect(document.dirty).toEqual(Region.empty)
  })
})
