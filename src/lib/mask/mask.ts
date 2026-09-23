import { clamp } from 'remeda'
import { Region } from '../field/field'
import type { Point } from '../field/field'

/** The shape of the region a mask covers around its centre. */
export type MaskShape = 'circle' | 'square'

export const maskBounds = (centre: Point, scale: number): Region => ({
  x: centre.x - scale,
  y: centre.y - scale,
  width: scale * 2,
  height: scale * 2,
})

/** The pixels one mask covers, and the rectangle they sit inside. */
export type Mask = {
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

const emptyMask: Mask = { rect: Region.empty, offsets: new Int32Array(0) }

export const Mask = {
  empty: emptyMask,
  union: (a: Mask, b: Mask): Mask => ({
    rect: Region.union(a.rect, b.rect),
    offsets: Int32Array.from(new Set([...a.offsets, ...b.offsets])).sort(),
  }),
}

/** A mask wholly off the canvas gathers nothing, which the caller must skip. */
export const gatherMask = (
  shape: MaskShape,
  centre: Point,
  scale: number,
  canvas: { readonly width: number; readonly height: number },
): Mask => {
  const bounds = maskBounds(centre, scale)
  // -0 would survive clamp.
  const left = Math.ceil(clamp(bounds.x, { min: 0 }))
  const right = Math.floor(clamp(bounds.x + bounds.width, { max: canvas.width - 1 }))
  const top = Math.ceil(clamp(bounds.y, { min: 0 }))
  const bottom = Math.floor(clamp(bounds.y + bounds.height, { max: canvas.height - 1 }))
  if (right < left || bottom < top) return Mask.empty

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

export const outlineGeometry = (
  shape: MaskShape,
  centre: Point,
  scale: number,
): OutlineGeometry => {
  const { x, y, width, height } = maskBounds(centre, scale)
  return shape === 'circle'
    ? { shape, cx: x + width / 2, cy: y + height / 2, r: width / 2 }
    : { shape, x, y, size: width }
}
