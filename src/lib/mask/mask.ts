import { clamp } from 'remeda'
import type { Region } from '../field/field'
import type { PointerPosition } from '../streams/input'

/** The shape of the region a mask covers around its centre. */
export type MaskShape = 'circle' | 'square'

/** The pixel dimensions a mask is clipped to, which a canvas element satisfies. */
export interface CanvasBounds {
  readonly width: number
  readonly height: number
}

/**
 * The box one mask spans before any clipping, as its four edges in canvas
 * pixels. The edges are fractional, because a centre and a half-extent are.
 */
export interface MaskBounds {
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
}

/**
 * The box a mask centred on `centre` with half-extent `scale` spans: `scale`
 * pixels either side of the centre on each axis. Both shapes span this same
 * box, because the shape decides which pixels inside the box are covered rather
 * than how far the mask reaches.
 *
 * This is the one statement of that extent. `gatherMask` clips these edges to
 * the canvas to decide which pixels it gathers, and `outlineGeometry` draws
 * them, so the outline and the gathered pixels agree by construction.
 */
export const maskBounds = (centre: PointerPosition, scale: number): MaskBounds => ({
  left: centre.x - scale,
  top: centre.y - scale,
  right: centre.x + scale,
  bottom: centre.y + scale,
})

/** The pixels one mask covers, and the rectangle they sit inside. */
export interface Mask {
  /**
   * The mask's bounding box, clipped to the canvas. It names the dirty
   * rectangle a blit passes once the masked pixels have changed.
   */
  readonly rect: Region
  /**
   * The masked pixels in row-major order, each as an index into the canvas' own
   * pixel grid: pixel (x, y) is at `y * canvas.width + x`, for the `canvas` the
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
 * distance. The result is clipped to `canvas`, and a mask lying entirely outside
 * it comes back with a zero-sized rect and no offsets, which the caller must
 * treat as nothing to sort.
 */
export const gatherMask = (
  shape: MaskShape,
  centre: PointerPosition,
  scale: number,
  canvas: CanvasBounds,
): Mask => {
  const bounds = maskBounds(centre, scale)
  // Each edge is clipped to the canvas first and rounded inward to a whole pixel
  // after. The order is free — `ceil` and `floor` are monotone and a canvas'
  // dimensions are whole pixels — and it keeps `-0` out of the rect, which is
  // what `Math.ceil` returns for an edge lying just outside the left or top one.
  const left = Math.ceil(clamp(bounds.left, { min: 0 }))
  const right = Math.floor(clamp(bounds.right, { max: canvas.width - 1 }))
  const top = Math.ceil(clamp(bounds.top, { min: 0 }))
  const bottom = Math.floor(clamp(bounds.bottom, { max: canvas.height - 1 }))
  if (right < left || bottom < top) return { rect: EMPTY_RECT, offsets: EMPTY_OFFSETS }

  const rect: Region = { x: left, y: top, width: right - left + 1, height: bottom - top + 1 }
  const offsets = new Int32Array(rect.width * rect.height)
  // The coverage test is written inline, one branch for the two shapes, rather
  // than fetched from a registry or taken as a per-pixel predicate. Measured at
  // scale 200: a registry closure costs 971 µs against 362 µs for this loop,
  // because the call site goes megamorphic and V8 stops inlining through it;
  // `pointInside` from `@thi.ng/geom` costs roughly 24 ns per pixel against
  // 1.5 ns here; and caching a per-scale offset stamp and translating it per
  // move buys only 1.35x, which no cache pays for. What the outline shares with
  // the gather is the extent above, not this test.
  const isCircle = shape === 'circle'
  const radiusSquared = scale * scale
  let count = 0
  for (let y = top; y <= bottom; y++) {
    const row = y * canvas.width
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

/**
 * The shape one mask outline draws, in canvas pixels, already in the numbers the
 * matching SVG element takes: a circle carries `cx`, `cy` and `r`, a square
 * carries the `x` and `y` of its top-left corner and its side length.
 *
 * This is the idealized shape the Scale parameter names, not the rasterized
 * pixel set `gatherMask` collects. The two differ by less than a pixel at the
 * boundary, and tracing the pixel set would draw a staircase where the
 * parameter means a circle.
 */
export type OutlineGeometry =
  | { readonly shape: 'circle'; readonly cx: number; readonly cy: number; readonly r: number }
  | { readonly shape: 'square'; readonly x: number; readonly y: number; readonly size: number }

/**
 * The outline of a mask of `shape` centred on `centre` with half-extent
 * `scale`: a circle inscribed in the box `maskBounds` returns, or that box
 * itself. Both are drawn from that one box, which is the extent `gatherMask`
 * clips its pixels to, so the outline contains every pixel that mask sorts.
 */
export const outlineGeometry = (
  shape: MaskShape,
  centre: PointerPosition,
  scale: number,
): OutlineGeometry => {
  const { left, top, right, bottom } = maskBounds(centre, scale)
  const size = right - left
  return shape === 'circle'
    ? { shape, cx: left + size / 2, cy: top + (bottom - top) / 2, r: size / 2 }
    : { shape, x: left, y: top, size }
}
