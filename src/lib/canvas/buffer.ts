/** An axis-aligned region of the canvas, in canvas pixels. */
export interface Rect {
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
 */
const context2d = (canvas: HTMLCanvasElement): CanvasRenderingContext2D => {
  const context = canvas.getContext('2d')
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
export const loadImageToCanvas = async (file: Blob, canvas: HTMLCanvasElement): Promise<void> => {
  const bitmap = await createImageBitmap(file)
  try {
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    context2d(canvas).drawImage(bitmap, 0, 0)
  } finally {
    bitmap.close()
  }
}

/**
 * Reads back the pixels of `rect`. Forward-declared for Checkpoint 4: the
 * sortilege effect reads the mask's bounding rect once per re-gather.
 */
export const readRect = (canvas: HTMLCanvasElement, rect: Rect): ImageData =>
  context2d(canvas).getImageData(rect.x, rect.y, rect.width, rect.height)

/**
 * Writes `image` back at the origin of `rect`, which must be the rect `readRect`
 * was given: `putImageData` takes the extent from the image itself, so the
 * rect's width and height are what the caller already applied when reading.
 * Forward-declared for Checkpoint 4, which writes the mask's bounding rect back
 * once per frame.
 */
export const writeRect = (canvas: HTMLCanvasElement, rect: Rect, image: ImageData): void => {
  context2d(canvas).putImageData(image, rect.x, rect.y)
}
