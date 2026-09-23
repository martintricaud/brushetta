/**
 * A position in canvas pixel space. The field defines it because the field
 * defines that space: everything addressing a pixel, whether it came from a
 * pointer event or from a parameter the panel wrote, is a position in it.
 */
export interface Point {
  readonly x: number
  readonly y: number
}

/** An axis-aligned region of the canvas, in canvas pixels. */
export type Region = {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

const emptyRegion: Region = { x: 0, y: 0, width: 0, height: 0 }

export const Region = {
  empty: emptyRegion,
  union: (a: Region, b: Region): Region => {
    // Zero area is the neutral.
    if (a.width <= 0 || a.height <= 0) return b
    if (b.width <= 0 || b.height <= 0) return a
    const x = Math.min(a.x, b.x)
    const y = Math.min(a.y, b.y)
    return {
      x,
      y,
      width: Math.max(a.x + a.width, b.x + b.width) - x,
      height: Math.max(a.y + a.height, b.y + b.height) - y,
    }
  },
}

/**
 * One pixel buffer seen two ways at once: `rgba` reads a pixel's channels, which
 * is what ranking needs, and `words` moves a whole pixel in a single assignment,
 * which is what sorting needs. Both views share one buffer, so a write through
 * `words` is visible through `rgba`.
 */
export interface Pixels {
  readonly rgba: Uint8ClampedArray
  readonly words: Uint32Array
}

/**
 * Builds both views over `rgba`, which is normally the `data` of the field's
 * owned `ImageData`. The words carry the four channels in whatever order the
 * platform packs them; nothing here interprets a word, it only moves it.
 */
export const pixelsOf = (rgba: Uint8ClampedArray): Pixels => ({
  rgba,
  words: new Uint32Array(rgba.buffer, rgba.byteOffset, rgba.length >> 2),
})

/**
 * The authoritative pixels of the image being worked on, together with the
 * canvas element that displays them. `image` covers the whole canvas: the
 * sorting effect reads and writes it in memory and then blits the rectangle it
 * touched, so the canvas is a view of the buffer rather than the place the
 * pixels live.
 *
 * That ownership is what keeps a stroke cheap. At scale 200 on a 1600x1200
 * canvas, mutating the owned buffer and blitting the dirty rectangle costs
 * 0.030 ms, against 0.288 ms to read the region back, mutate it and write it
 * whole. The canvas is read back once per image load, in `drawImage`, and never
 * during a stroke.
 *
 * `image` and `pixels` are replaced together, by `drawImage` alone; `pixels` is
 * always the pair of views over the current `image`'s data.
 */
export interface Field {
  readonly canvas: HTMLCanvasElement
  image: ImageData
  pixels: Pixels
}

/**
 * Returns the canvas' 2D context. `getContext` returns the same context object
 * on every call for a given canvas, so callers need not hold on to it; it
 * returns null only when the canvas already carries a context of another kind,
 * which is a programming error here rather than a runtime condition to recover
 * from.
 */
const context2d = (canvas: HTMLCanvasElement): CanvasRenderingContext2D => {
  const context = canvas.getContext('2d')
  if (context === null) throw new Error('canvas has no 2D context')
  return context
}

/**
 * Builds the field over `canvas`, whose pixels the field owns from here on. The
 * buffer starts transparent black at the canvas' current size, which is what a
 * canvas that has not been drawn on holds, so nothing is read back to establish
 * it. `drawImage` replaces it with the pixels of the first image loaded.
 */
export const createField = (canvas: HTMLCanvasElement): Field => {
  const image = context2d(canvas).createImageData(canvas.width, canvas.height)
  return { canvas, image, pixels: pixelsOf(image.data) }
}

/**
 * Draws `file` into `field` at its natural size: the canvas' pixel dimensions
 * are set to the decoded image's, the image is drawn at the origin, and the
 * result becomes the field's owned buffer. Writing `width`/`height` also clears
 * the canvas, so the previous image leaves nothing behind. This is the only
 * read-back the field performs.
 *
 * The canvas carries no CSS sizing, so one canvas pixel stays one CSS pixel and
 * the `offsetX`/`offsetY` the input streams report are canvas pixel
 * coordinates.
 */
export const drawImage = async (file: Blob, field: Field): Promise<void> => {
  const bitmap = await createImageBitmap(file)
  try {
    const { canvas } = field
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const context = context2d(canvas)
    context.drawImage(bitmap, 0, 0)
    const image = context.getImageData(0, 0, canvas.width, canvas.height)
    field.image = image
    field.pixels = pixelsOf(image.data)
  } finally {
    bitmap.close()
  }
}

/**
 * Shows the part of the owned buffer that `region` names, leaving the rest of
 * the canvas as it was. The buffer covers the whole canvas at the same
 * coordinates, so the blit's destination is the origin and `region` is the dirty
 * rectangle inside the image.
 */
export const blitRegion = (field: Field, region: Region): void => {
  context2d(field.canvas).putImageData(
    field.image,
    0,
    0,
    region.x,
    region.y,
    region.width,
    region.height,
  )
}
