import { describe, expect, it } from 'vitest'
import { Region, blitRegion, createSurface, drawImage, pixelsOf, resizeSurface } from './surface'

/** Node provides no `ImageData` constructor. */
const imageData = (width: number, height: number, data?: ImageDataArray): ImageData => ({
  colorSpace: 'srgb',
  data: data ?? new Uint8ClampedArray(width * height * 4),
  width,
  height,
})

const greys = (levels: readonly number[]): ImageDataArray => {
  const rgba = new Uint8ClampedArray(levels.length * 4)
  levels.forEach((level, x) => rgba.set([level, level, level, 255], x * 4))
  return rgba
}

/** Names an image by its pixels, never by its bytes. */
const bitmapOf = (levels: readonly number[]): ImageBitmap =>
  ({ width: levels.length, height: 1, levels }) as unknown as ImageBitmap

const stubCanvas = (width: number) => {
  let screen = new Uint8ClampedArray(width * 4)
  const blits: (Region | undefined)[] = []
  let reads = 0

  const context = {
    createImageData: (w: number, h: number): ImageData => imageData(w, h),
    drawImage: (bitmap: ImageBitmap): void => {
      const { levels } = bitmap as unknown as { levels: readonly number[] }
      screen.set(greys(levels).subarray(0, screen.length))
    },
    // The surface reads only the whole canvas back, so the stub ignores sub-rectangles.
    getImageData: (): ImageData => {
      reads++
      return imageData(screen.length / 4, 1, screen.slice())
    },
    putImageData: (
      image: ImageData,
      dx: number,
      dy: number,
      x?: number,
      y?: number,
      w?: number,
      h?: number,
    ): void => {
      const dirty =
        x !== undefined && y !== undefined && w !== undefined && h !== undefined
          ? { x, y, width: w, height: h }
          : undefined
      blits.push(dirty)
      const from = dirty ?? { x: 0, y: 0, width: image.width, height: image.height }
      for (let line = 0; line < from.height; line++) {
        const at = ((from.y + line) * image.width + from.x) * 4
        const to = ((dy + from.y + line) * (screen.length / 4) + dx + from.x) * 4
        screen.set(image.data.subarray(at, at + from.width * 4), to)
      }
    },
  }

  const element = {
    get width(): number {
      return screen.length / 4
    },
    // Setting a canvas dimension clears it.
    set width(next: number) {
      screen = new Uint8ClampedArray(next * 4)
    },
    height: 1,
    getContext: () => context,
  } as unknown as HTMLCanvasElement

  return {
    element,
    row: (): number[] => Array.from({ length: screen.length / 4 }, (_, x) => screen[x * 4]),
    blits: (): (Region | undefined)[] => blits,
    reads: (): number => reads,
  }
}

const REGIONS: Region[] = [
  { x: 3, y: 2, width: 2, height: 2 },
  { x: 8, y: 1, width: 3, height: 1 },
  { x: -2, y: 6, width: 1, height: 4 },
]

describe('Region', () => {
  const [a, b, c] = REGIONS

  it('leaves a region away from the origin unchanged when unioned with the empty one', () => {
    expect(Region.union(Region.empty, a)).toEqual(a)
    expect(Region.union(a, Region.empty)).toEqual(a)
  })

  it('unions three regions to the same region whichever pair is unioned first', () => {
    expect(Region.union(Region.union(a, b), c)).toEqual(Region.union(a, Region.union(b, c)))
  })
})

describe('createSurface', () => {
  it('owns a transparent buffer the size of the canvas, read back from nothing', () => {
    const canvas = stubCanvas(4)

    const surface = createSurface(canvas.element)

    expect(surface.image.width).toBe(4)
    expect(surface.image.height).toBe(1)
    expect(Array.from(surface.image.data)).toEqual(Array.from({ length: 16 }, () => 0))
    expect(canvas.reads()).toBe(0)
  })
})

describe('drawImage', () => {
  it('reads the canvas back exactly once per image drawn', () => {
    const canvas = stubCanvas(4)
    const surface = createSurface(canvas.element)

    drawImage(bitmapOf([10, 20, 30, 40]), surface)
    expect(canvas.reads()).toBe(1)

    drawImage(bitmapOf([50, 60, 70, 80]), surface)
    expect(canvas.reads()).toBe(2)
  })

  it('draws at the origin, keeps the canvas size, and owns what the canvas then shows', () => {
    const canvas = stubCanvas(4)
    const surface = createSurface(canvas.element)
    drawImage(bitmapOf([10, 20, 30, 40]), surface)
    const first = surface.image

    // Dirties the buffer, as a sort would, without showing it.
    surface.pixels.rgba.set([255, 255, 255, 255])
    drawImage(bitmapOf([50, 60, 70]), surface)

    expect(surface.image).not.toBe(first)
    expect(surface.image.width).toBe(4)
    expect(Array.from(surface.image.data)).toEqual(Array.from(greys([50, 60, 70, 40])))
    expect(surface.pixels.rgba.buffer).toBe(surface.image.data.buffer)
    expect(surface.pixels.words.length).toBe(4)
  })

  it('clips an image wider than the canvas', () => {
    const canvas = stubCanvas(2)
    const surface = createSurface(canvas.element)

    drawImage(bitmapOf([10, 20, 30]), surface)

    expect(canvas.row()).toEqual([10, 20])
  })
})

describe('resizeSurface', () => {
  it('keeps every pixel at its place when growing, shows them, and leaves the rest transparent', () => {
    const canvas = stubCanvas(4)
    const surface = createSurface(canvas.element)
    drawImage(bitmapOf([10, 20, 30, 40]), surface)
    // A sort the canvas has not shown yet must survive too.
    surface.pixels.rgba.set([11, 11, 11, 255])

    resizeSurface(surface, 6, 1)

    expect(canvas.element.width).toBe(6)
    expect(surface.image.width).toBe(6)
    expect(Array.from(surface.image.data)).toEqual([...greys([11, 20, 30, 40]), 0, 0, 0, 0, 0, 0, 0, 0])
    expect(canvas.row()).toEqual([11, 20, 30, 40, 0, 0])
    expect(surface.pixels.rgba.buffer).toBe(surface.image.data.buffer)
    expect(surface.pixels.words.length).toBe(6)
  })

  it('keeps the pixels that fit when shrinking', () => {
    const canvas = stubCanvas(4)
    const surface = createSurface(canvas.element)
    drawImage(bitmapOf([10, 20, 30, 40]), surface)

    resizeSurface(surface, 2, 1)

    expect(Array.from(surface.image.data)).toEqual(Array.from(greys([10, 20])))
    expect(canvas.row()).toEqual([10, 20])
  })
})

describe('blitRegion', () => {
  it('shows only the pixels the named region covers', () => {
    const canvas = stubCanvas(4)
    const surface = createSurface(canvas.element)
    drawImage(bitmapOf([10, 20, 30, 40]), surface)

    surface.pixels.rgba.set(greys([11, 22, 33, 44]))
    blitRegion(surface, { x: 1, y: 0, width: 2, height: 1 })

    expect(canvas.row()).toEqual([10, 22, 33, 40])
    expect(canvas.blits()).toEqual([{ x: 1, y: 0, width: 2, height: 1 }])
  })
})

describe('pixelsOf', () => {
  it('shows a write through the words in the channels', () => {
    const rgba = new Uint8ClampedArray([12, 34, 56, 255, 0, 0, 0, 0])
    const pixels = pixelsOf(rgba)

    pixels.words[1] = pixels.words[0]

    expect(Array.from(pixels.rgba.subarray(4, 8))).toEqual([12, 34, 56, 255])
  })

  it('holds one word per pixel, which is one word per four channel bytes', () => {
    const rgba = new Uint8ClampedArray(64)

    expect(pixelsOf(rgba).words.length).toBe(rgba.length / 4)
  })
})
