/** An axis-aligned region of the canvas, in canvas pixels. */
export interface Region {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/**
 * Returns the canvas' 2D context. `getContext` returns the same context object
 * on every call for a given canvas, so callers need not hold on to it; it
 * returns null only when the canvas already carries a context of another kind,
 * which is a programming error here rather than a runtime condition to recover
 * from.
 *
 * `willReadFrequently` tells the browser to keep the canvas' pixels in main
 * memory rather than on the GPU, because the sortilege effect reads the mask's
 * bounding region back on every frame; Chrome logs an advisory when a canvas is
 * read back that often without the flag. The attributes only apply to the call
 * that creates the context, so every caller here goes through this function.
 */
const context2d = (canvas: HTMLCanvasElement): CanvasRenderingContext2D => {
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (context === null) throw new Error('canvas has no 2D context')
  return context
}

/**
 * Draws `file` onto `canvas` at its natural size: the canvas' pixel dimensions
 * are set to the decoded image's, and the image is drawn at the origin. Writing
 * `width`/`height` also clears the canvas, so the previous image leaves nothing
 * behind.
 *
 * The canvas carries no CSS sizing, so one canvas pixel stays one CSS pixel and
 * the `offsetX`/`offsetY` the input streams report are canvas pixel
 * coordinates.
 */
export const drawImage = async (file: Blob, canvas: HTMLCanvasElement): Promise<void> => {
  const bitmap = await createImageBitmap(file)
  try {
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    context2d(canvas).drawImage(bitmap, 0, 0)
  } finally {
    bitmap.close()
  }
}

/** Reads back the pixels of `region`. */
export const readRegion = (canvas: HTMLCanvasElement, region: Region): ImageData =>
  context2d(canvas).getImageData(region.x, region.y, region.width, region.height)

/**
 * Writes `image` back at the origin of `region`, which must be the region
 * `readRegion` was given: `putImageData` takes the extent from the image itself,
 * so the region's width and height are what the caller already applied when
 * reading.
 */
export const writeRegion = (canvas: HTMLCanvasElement, region: Region, image: ImageData): void => {
  context2d(canvas).putImageData(image, region.x, region.y)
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
 * Builds both views over `rgba`, which is normally the `data` of an `ImageData`
 * read back from the canvas. The words carry the four channels in whatever order
 * the platform packs them; nothing here interprets a word, it only moves it.
 */
export const pixelsOf = (rgba: Uint8ClampedArray): Pixels => ({
  rgba,
  words: new Uint32Array(rgba.buffer, rgba.byteOffset, rgba.length >> 2),
})
