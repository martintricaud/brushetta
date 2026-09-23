import { describe, expect, it, vi } from 'vitest'
import { Region, blitRegion, createField, drawImage, pixelsOf } from './field'

/** An `ImageData` of `width` x `height`, which Node does not provide a constructor for. */
const imageData = (width: number, height: number, data?: ImageDataArray): ImageData => ({
  colorSpace: 'srgb',
  data: data ?? new Uint8ClampedArray(width * height * 4),
  width,
  height,
})

/** An opaque grey per pixel, which is enough to tell one row of pixels from another. */
const greys = (levels: readonly number[]): ImageDataArray => {
  const rgba = new Uint8ClampedArray(levels.length * 4)
  levels.forEach((level, x) => rgba.set([level, level, level, 255], x * 4))
  return rgba
}

/** What the stubbed decoder hands back for a file, standing in for a decoded image. */
interface StubBitmap {
  readonly width: number
  readonly height: number
  readonly levels: readonly number[]
  readonly close: () => void
}

/**
 * A file the stubbed `createImageBitmap` decodes back into the greys it was
 * built from, so a test names an image by its pixels and never by its bytes.
 */
const imageFile = (levels: readonly number[]): Blob => ({ levels }) as unknown as Blob

vi.stubGlobal('createImageBitmap', async (file: Blob): Promise<StubBitmap> => {
  const { levels } = file as unknown as { levels: readonly number[] }
  return { width: levels.length, height: 1, levels, close: () => {} }
})

/**
 * A canvas one row tall whose displayed pixels live in `screen`, with the four
 * context calls the field makes: `createImageData` for a canvas nothing has been
 * drawn on, `drawImage` for a decode, `getImageData` for the read-back that
 * follows it, and `putImageData` for the blit. `reads` counts the read-backs and
 * `blits` records the dirty rectangle each blit was given, so a test can tell
 * what reached the canvas and how.
 */
const stubCanvas = (width: number) => {
  let screen = new Uint8ClampedArray(width * 4)
  const blits: (Region | undefined)[] = []
  let reads = 0

  const context = {
    createImageData: (w: number, h: number): ImageData => imageData(w, h),
    drawImage: (bitmap: StubBitmap): void => {
      screen = greys(bitmap.levels)
    },
    // The field only ever reads the whole canvas back, so the stub hands over
    // the whole screen rather than honouring a sub-rectangle it never receives.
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
    width,
    height: 1,
    getContext: () => context,
  } as unknown as HTMLCanvasElement

  return {
    element,
    /** The grey level of every pixel the canvas displays, left to right. */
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

describe('createField', () => {
  it('owns a transparent buffer the size of the canvas, read back from nothing', () => {
    const canvas = stubCanvas(4)

    const field = createField(canvas.element)

    expect(field.image.width).toBe(4)
    expect(field.image.height).toBe(1)
    expect(Array.from(field.image.data)).toEqual(Array.from({ length: 16 }, () => 0))
    expect(canvas.reads()).toBe(0)
  })
})

describe('drawImage', () => {
  it('reads the canvas back exactly once per image load', async () => {
    const canvas = stubCanvas(4)
    const field = createField(canvas.element)

    await drawImage(imageFile([10, 20, 30, 40]), field)
    expect(canvas.reads()).toBe(1)

    await drawImage(imageFile([50, 60, 70, 80]), field)
    expect(canvas.reads()).toBe(2)
  })

  it('replaces the owned buffer entirely when a second image is loaded', async () => {
    const canvas = stubCanvas(4)
    const field = createField(canvas.element)
    await drawImage(imageFile([10, 20, 30, 40]), field)
    const first = field.image

    // A sort would have left the buffer holding pixels the new image must not
    // inherit, so the second load overwrites every one of them.
    field.pixels.rgba.set([255, 255, 255, 255])
    await drawImage(imageFile([50, 60, 70]), field)

    expect(field.image).not.toBe(first)
    expect(field.image.width).toBe(3)
    expect(Array.from(field.image.data)).toEqual(Array.from(greys([50, 60, 70])))
    expect(field.pixels.rgba.buffer).toBe(field.image.data.buffer)
    expect(field.pixels.words.length).toBe(3)
  })
})

describe('blitRegion', () => {
  it('shows only the pixels the named region covers', async () => {
    const canvas = stubCanvas(4)
    const field = createField(canvas.element)
    await drawImage(imageFile([10, 20, 30, 40]), field)

    field.pixels.rgba.set(greys([11, 22, 33, 44]))
    blitRegion(field, { x: 1, y: 0, width: 2, height: 1 })

    // The two pixels outside the region still show what the image load put
    // there, although the buffer has since changed underneath them.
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
