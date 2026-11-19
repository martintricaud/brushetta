import { describe, expect, it } from 'vitest'
import { composite } from './composite'
import { Marks } from './container'
import {
  addRasterLayer,
  addVectorLayer,
  createDocument,
  markDirty,
  selectLayer,
} from './document'
import type { RasterLayer } from './document'
import { addEdge, addVertex } from './graph'
import { Region } from './surface'

const stubLayerCanvas = (width: number, height: number): HTMLCanvasElement => {
  const image = (): ImageData => ({
    colorSpace: 'srgb',
    data: new Uint8ClampedArray(width * height * 4),
    width,
    height,
  })
  const context = { createImageData: image }
  return { width, height, getContext: () => context } as unknown as HTMLCanvasElement
}

const METHODS = [
  'clearRect',
  'drawImage',
  'save',
  'beginPath',
  'rect',
  'clip',
  'moveTo',
  'lineTo',
  'stroke',
  'fillRect',
  'restore',
] as const

/** Records each call on its context as the method's name followed by its arguments. */
const stubDisplay = (width: number, height: number) => {
  const calls: unknown[][] = []
  const context = Object.fromEntries(
    METHODS.map((name) => [name, (...args: unknown[]) => calls.push([name, ...args])]),
  )
  const element = { width, height, getContext: () => context } as unknown as HTMLCanvasElement
  return { element, calls, names: (): unknown[] => calls.map(([name]) => name) }
}

const rasterOf = (document: ReturnType<typeof createDocument>): RasterLayer =>
  document.layers[0] as RasterLayer

const DIRTY = { x: 3, y: 2, width: 20, height: 10 }

describe('composite', () => {
  it('clears the dirty region, then draws that region of each visible layer in order', () => {
    const document = createDocument(stubLayerCanvas)
    const first = rasterOf(document)
    const second = addRasterLayer(document)
    const display = stubDisplay(document.width, document.height)
    markDirty(document, DIRTY)

    composite(display.element, document)

    expect(display.calls).toEqual([
      ['clearRect', 3, 2, 20, 10],
      ['drawImage', first.surface.canvas, 3, 2, 20, 10, 3, 2, 20, 10],
      ['drawImage', second.surface.canvas, 3, 2, 20, 10, 3, 2, 20, 10],
    ])
  })

  it('draws no hidden layer', () => {
    const document = createDocument(stubLayerCanvas)
    const second = addRasterLayer(document)
    document.layers[0].visible = false
    const display = stubDisplay(document.width, document.height)
    markDirty(document, DIRTY)

    composite(display.element, document)

    expect(display.calls).toEqual([
      ['clearRect', 3, 2, 20, 10],
      ['drawImage', second.surface.canvas, 3, 2, 20, 10, 3, 2, 20, 10],
    ])
  })

  it('touches nothing while no region is dirty', () => {
    const document = createDocument(stubLayerCanvas)
    const display = stubDisplay(document.width, document.height)

    composite(display.element, document)

    expect(display.calls).toEqual([])
  })

  it('leaves no region dirty after a frame', () => {
    const document = createDocument(stubLayerCanvas)
    const display = stubDisplay(document.width, document.height)
    markDirty(document, DIRTY)

    composite(display.element, document)
    composite(display.element, document)

    expect(document.dirty).toEqual(Region.empty)
    expect(display.calls.length).toBe(2)
  })

  it('takes the size of the document', () => {
    const document = createDocument(stubLayerCanvas)
    const display = stubDisplay(10, 10)

    composite(display.element, document)

    expect([display.element.width, display.element.height]).toEqual([300, 150])
  })

  it('draws a vector layer over the raster ones, clipped to the dirty region', () => {
    const document = createDocument(stubLayerCanvas)
    const { graph } = addVectorLayer(document)
    const [a, b, c] = [addVertex(graph, 1, 2), addVertex(graph, 30, 4), addVertex(graph, 5, 60)]
    addEdge(graph, a, b)
    addEdge(graph, b, c)
    const display = stubDisplay(document.width, document.height)
    markDirty(document, DIRTY)

    composite(display.element, document)

    expect(display.names().filter((name) => name !== 'fillRect')).toEqual([
      'clearRect',
      'drawImage',
      'save',
      'beginPath',
      'rect',
      'clip',
      'beginPath',
      'moveTo',
      'lineTo',
      'moveTo',
      'lineTo',
      'stroke',
      'stroke',
      'restore',
    ])
    expect(display.calls).toContainEqual(['rect', 3, 2, 20, 10])
    expect(display.calls.filter(([name]) => name === 'moveTo' || name === 'lineTo')).toEqual([
      ['moveTo', 1, 2],
      ['lineTo', 30, 4],
      ['moveTo', 30, 4],
      ['lineTo', 5, 60],
    ])
    // One square per vertex per ink, the last ink 3 pixels wide and centred.
    const squares = display.calls.filter(([name]) => name === 'fillRect')
    expect(squares.length).toBe(6)
    expect(squares.at(-1)).toEqual(['fillRect', 3.5, 58.5, 3, 3])
    expect(display.names().lastIndexOf('fillRect')).toBeLessThan(display.names().indexOf('restore'))
  })

  it('draws nothing for a hidden vector layer', () => {
    const document = createDocument(stubLayerCanvas)
    const vector = addVectorLayer(document)
    addEdge(vector.graph, addVertex(vector.graph, 1, 2), addVertex(vector.graph, 30, 4))
    vector.visible = false
    const display = stubDisplay(document.width, document.height)
    markDirty(document, DIRTY)

    composite(display.element, document)

    expect(display.names()).toEqual(['clearRect', 'drawImage'])
  })

  it('draws a larger square over the hovered vertex and each pending one of the active vector layer', () => {
    const document = createDocument(stubLayerCanvas)
    const { graph } = addVectorLayer(document)
    for (const px of [10, 20, 30]) addVertex(graph, px, 5)
    markDirty(document, DIRTY)
    const plain = stubDisplay(document.width, document.height)
    composite(plain.element, document)

    markDirty(document, DIRTY)
    const marked = stubDisplay(document.width, document.height)
    composite(marked.element, document, {
      ...Marks.none,
      container: 'vertices',
      hovered: '0',
      pending: ['1', '2'],
    })

    const squares = marked.calls.filter(([name]) => name === 'fillRect')
    expect(squares.length).toBe(plain.calls.filter(([name]) => name === 'fillRect').length + 3)
    expect(squares.slice(-3)).toEqual([
      ['fillRect', 5.5, 0.5, 9, 9],
      ['fillRect', 15.5, 0.5, 9, 9],
      ['fillRect', 25.5, 0.5, 9, 9],
    ])
    expect(marked.names().lastIndexOf('fillRect')).toBeLessThan(marked.names().indexOf('restore'))
  })

  it('draws no mark for a vertex the graph no longer has, or while a raster layer is active', () => {
    const document = createDocument(stubLayerCanvas)
    const { graph } = addVectorLayer(document)
    addVertex(graph, 10, 5)
    const count = (marks: Parameters<typeof composite>[2]): number => {
      markDirty(document, DIRTY)
      const display = stubDisplay(document.width, document.height)
      composite(display.element, document, marks)
      return display.calls.filter(([name]) => name === 'fillRect').length
    }
    const plain = count(undefined)

    expect(count({ ...Marks.none, container: 'vertices', hovered: '7' })).toBe(plain)

    selectLayer(document, document.layers[0].id)
    expect(count({ ...Marks.none, container: 'vertices', hovered: '0' })).toBe(plain)
  })

  it('draws the vertex Add would add as two squares centred on its place', () => {
    const document = createDocument(stubLayerCanvas)
    addVectorLayer(document)
    markDirty(document, DIRTY)
    const display = stubDisplay(document.width, document.height)

    composite(display.element, document, {
      ...Marks.none,
      container: 'vertices',
      insertion: { x: 10, y: 5, index: 0 },
    })

    expect(display.calls.filter(([name]) => name === 'fillRect')).toEqual([
      ['fillRect', 7.5, 2.5, 5, 5],
      ['fillRect', 8.5, 3.5, 3, 3],
    ])
  })
})
