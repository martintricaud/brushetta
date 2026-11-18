import { describe, expect, it } from 'vitest'
import { composite } from './composite'
import { addRasterLayer, createDocument, markDirty } from './document'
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

/** Records each call on its context as the method's name followed by its arguments. */
const stubDisplay = (width: number, height: number) => {
  const calls: unknown[][] = []
  const context = {
    clearRect: (...args: number[]) => calls.push(['clearRect', ...args]),
    drawImage: (...args: unknown[]) => calls.push(['drawImage', ...args]),
  }
  const element = { width, height, getContext: () => context } as unknown as HTMLCanvasElement
  return { element, calls }
}

const DIRTY = { x: 3, y: 2, width: 20, height: 10 }

describe('composite', () => {
  it('clears the dirty region, then draws that region of each visible layer in order', () => {
    const document = createDocument(stubLayerCanvas)
    const [first] = document.layers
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
})
