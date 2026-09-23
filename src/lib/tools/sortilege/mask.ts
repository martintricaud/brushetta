import type { Region } from '../../field/field'
import type { MaskShape, PointerPosition } from '../types'

/** The pixel dimensions a mask is clipped to, which a canvas element satisfies. */
export interface CanvasBounds {
  readonly width: number
  readonly height: number
}

/** The pixels one mask covers, and the rectangle they sit inside. */
export interface Mask {
  /**
   * The mask's bounding box, clipped to the canvas. It names the dirty
   * rectangle a blit passes once the masked pixels have changed.
   */
  readonly rect: Region
  /**
   * The masked pixels in row-major order, each as an index into the canvas' own
   * pixel grid: pixel (x, y) is at `y * bounds.width + x`, for the `bounds` the
   * mask was gathered against.
   *
   * The indices are canvas-relative because the effect indexes the field's
   * owned full-canvas buffer directly. Nothing copies the rect's pixels out of
   * that buffer, so nothing converts a coordinate per pixel per frame either.
   */
  readonly offsets: Int32Array
}

/** What a mask lying entirely outside the canvas covers. */
const EMPTY_RECT: Region = { x: 0, y: 0, width: 0, height: 0 }
const EMPTY_OFFSETS = new Int32Array(0)

/**
 * Collects the pixels the mask covers when it is centred on `centre` with
 * half-extent `scale`: for a square, every pixel within `scale` of the centre on
 * both axes; for a circle, every pixel within `scale` of the centre by Euclidean
 * distance. The result is clipped to `bounds`, and a mask lying entirely outside
 * them comes back with a zero-sized rect and no offsets, which the caller must
 * treat as nothing to sort.
 */
export const gatherMask = (
  shape: MaskShape,
  centre: PointerPosition,
  scale: number,
  bounds: CanvasBounds,
): Mask => {
  const left = Math.max(0, Math.ceil(centre.x - scale))
  const right = Math.min(bounds.width - 1, Math.floor(centre.x + scale))
  const top = Math.max(0, Math.ceil(centre.y - scale))
  const bottom = Math.min(bounds.height - 1, Math.floor(centre.y + scale))
  if (right < left || bottom < top) return { rect: EMPTY_RECT, offsets: EMPTY_OFFSETS }

  const rect: Region = { x: left, y: top, width: right - left + 1, height: bottom - top + 1 }
  const offsets = new Int32Array(rect.width * rect.height)
  const isCircle = shape === 'circle'
  const radiusSquared = scale * scale
  let count = 0
  for (let y = top; y <= bottom; y++) {
    const row = y * bounds.width
    const dy = y - centre.y
    for (let x = left; x <= right; x++) {
      const dx = x - centre.x
      if (isCircle && dx * dx + dy * dy > radiusSquared) continue
      offsets[count++] = row + x
    }
  }
  // A circle leaves the corners of its bounding box out, so the filled prefix is
  // shorter than the box; the subarray is a view, not a second allocation.
  return { rect, offsets: offsets.subarray(0, count) }
}
