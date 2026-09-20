import type { MaskShape, PointerPosition } from '../tools/types'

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
 * `scale`: a circle of radius `scale`, or a square of side `2 * scale`. Both
 * span `centre - scale` to `centre + scale` on each axis, which is the extent
 * `gatherMask` gathers its pixels from, so the outline contains every pixel that
 * mask sorts.
 */
export const outlineGeometry = (
  shape: MaskShape,
  centre: PointerPosition,
  scale: number,
): OutlineGeometry =>
  shape === 'circle'
    ? { shape, cx: centre.x, cy: centre.y, r: scale }
    : { shape, x: centre.x - scale, y: centre.y - scale, size: 2 * scale }
