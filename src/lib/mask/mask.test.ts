import { describe, expect, it } from 'vitest'
import type { Region } from '../field/field'
import { Mask, gatherMask, maskBounds, outlineGeometry } from './mask'
import type { MaskShape, OutlineGeometry } from './mask'

/** A canvas ten pixels on each side, big enough to hold a small mask and to clip one. */
const CANVAS = { width: 10, height: 10 }

/** The offset the canvas grid gives pixel (x, y), which is what `gatherMask` returns. */
const offsetOf = (x: number, y: number): number => y * CANVAS.width + x

/**
 * The canvas coordinates the mask's offsets stand for, which is what the
 * expectations below are written in: an offset indexes the canvas' own pixel
 * grid, so the canvas width is the stride both here and in `gatherMask`.
 */
const coordinates = (mask: Mask): [number, number][] =>
  Array.from(mask.offsets, (offset) => [offset % CANVAS.width, Math.floor(offset / CANVAS.width)])

/** A canvas large enough to hold every mask the sweeps below gather, unclipped. */
const SWEEP_CANVAS = { width: 100, height: 100 }

/** A canvas small enough that the same sweep is clipped at the right and bottom edges. */
const CLIPPING_CANVAS = { width: 40, height: 40 }

/** The centres the sweeps below use, on both axes, in canvas pixels. */
const CENTRES = [20, 33.5, 50]

/** The half-extents the sweeps below use, in canvas pixels. */
const SCALES = [2, 5.5, 12]

/** The two shapes, swept together wherever a property holds for both. */
const SHAPES: MaskShape[] = ['circle', 'square']

/** The outline's box. */
const extent = (geometry: OutlineGeometry): Region =>
  geometry.shape === 'circle'
    ? {
        x: geometry.cx - geometry.r,
        y: geometry.cy - geometry.r,
        width: geometry.r * 2,
        height: geometry.r * 2,
      }
    : { x: geometry.x, y: geometry.y, width: geometry.size, height: geometry.size }

const outside = (mask: Mask, bounds: Region, canvas: { width: number }): number[] =>
  Array.from(mask.offsets).filter((offset) => {
    const x = offset % canvas.width
    const y = Math.floor(offset / canvas.width)
    return (
      x < bounds.x || x > bounds.x + bounds.width || y < bounds.y || y > bounds.y + bounds.height
    )
  })

const MASKS: Mask[] = [
  { rect: { x: 3, y: 2, width: 2, height: 2 }, offsets: Int32Array.from([23, 24, 33, 34]) },
  { rect: { x: 8, y: 1, width: 2, height: 1 }, offsets: Int32Array.from([18, 19]) },
  { rect: { x: 0, y: 6, width: 1, height: 3 }, offsets: Int32Array.from([60, 70, 80]) },
]

describe('maskBounds', () => {
  it('spans the scale either side of the centre on each axis', () => {
    expect(maskBounds({ x: 40, y: 25 }, 12)).toEqual({
      x: 28,
      y: 13,
      width: 24,
      height: 24,
    })
  })
})

describe('Mask', () => {
  const [a, b, c] = MASKS

  it('leaves a mask away from the origin unchanged when unioned with the empty one', () => {
    expect(Mask.union(Mask.empty, a)).toEqual(a)
    expect(Mask.union(a, Mask.empty)).toEqual(a)
  })

  it('unions three masks to the same mask whichever pair is unioned first', () => {
    expect(Mask.union(Mask.union(a, b), c)).toEqual(Mask.union(a, Mask.union(b, c)))
  })
})

describe('gatherMask', () => {
  it('gathers a square as every pixel within the scale on both axes', () => {
    const mask = gatherMask('square', { x: 5, y: 5 }, 2, CANVAS)

    expect(mask.rect).toEqual({ x: 3, y: 3, width: 5, height: 5 })
    expect(mask.offsets.length).toBe(25)
    expect(Array.from(mask.offsets)).toEqual(
      [3, 4, 5, 6, 7].flatMap((y) => [3, 4, 5, 6, 7].map((x) => offsetOf(x, y))),
    )
    expect(coordinates(mask).slice(0, 6)).toEqual([
      [3, 3],
      [4, 3],
      [5, 3],
      [6, 3],
      [7, 3],
      [3, 4],
    ])
  })

  it('gathers a circle as the pixels within the scale by distance, in row-major order', () => {
    const mask = gatherMask('circle', { x: 5, y: 5 }, 2, CANVAS)

    expect(mask.rect).toEqual({ x: 3, y: 3, width: 5, height: 5 })
    expect(Array.from(mask.offsets)).toEqual([35, 44, 45, 46, 53, 54, 55, 56, 57, 64, 65, 66, 75])
    expect(coordinates(mask)).toEqual([
      [5, 3],
      [4, 4],
      [5, 4],
      [6, 4],
      [3, 5],
      [4, 5],
      [5, 5],
      [6, 5],
      [7, 5],
      [4, 6],
      [5, 6],
      [6, 6],
      [5, 7],
    ])
  })

  it('clips both shapes to the canvas at a corner', () => {
    const square = gatherMask('square', { x: 0, y: 0 }, 2, CANVAS)
    expect(square.rect).toEqual({ x: 0, y: 0, width: 3, height: 3 })
    expect(square.offsets.length).toBe(9)
    expect(coordinates(square)[0]).toEqual([0, 0])
    expect(coordinates(square)[8]).toEqual([2, 2])

    const circle = gatherMask('circle', { x: 0, y: 0 }, 2, CANVAS)
    expect(circle.rect).toEqual({ x: 0, y: 0, width: 3, height: 3 })
    expect(Array.from(circle.offsets)).toEqual([0, 1, 2, 10, 11, 20])
    expect(coordinates(circle)).toEqual([
      [0, 0],
      [1, 0],
      [2, 0],
      [0, 1],
      [1, 1],
      [0, 2],
    ])
  })

  it('clips at the far edges, where the canvas ends before the mask does', () => {
    const mask = gatherMask('square', { x: 9, y: 9 }, 3, CANVAS)

    expect(mask.rect).toEqual({ x: 6, y: 6, width: 4, height: 4 })
    expect(mask.offsets.length).toBe(16)
    expect(coordinates(mask).at(-1)).toEqual([9, 9])
  })

  it('gathers nothing when the mask lies entirely off the canvas', () => {
    const mask = gatherMask('circle', { x: -5, y: 4 }, 2, CANVAS)

    expect(mask.rect).toEqual({ x: 0, y: 0, width: 0, height: 0 })
    expect(mask.offsets.length).toBe(0)
  })

  it('stays within maskBounds for every shape, centre and scale, clipped or not', () => {
    for (const canvas of [SWEEP_CANVAS, CLIPPING_CANVAS]) {
      for (const shape of SHAPES) {
        for (const x of CENTRES) {
          for (const y of CENTRES) {
            for (const scale of SCALES) {
              const centre = { x, y }
              const bounds = maskBounds(centre, scale)
              const mask = gatherMask(shape, centre, scale, canvas)

              // A mask clipped away entirely reports the zero rect, which names
              // no region and so is not compared against the extent.
              if (mask.rect.width === 0) {
                expect(mask.rect).toEqual({ x: 0, y: 0, width: 0, height: 0 })
                expect(mask.offsets.length).toBe(0)
                continue
              }

              const right = bounds.x + bounds.width
              const bottom = bounds.y + bounds.height
              expect(mask.rect.x).toBeGreaterThanOrEqual(bounds.x)
              expect(mask.rect.y).toBeGreaterThanOrEqual(bounds.y)
              expect(mask.rect.x + mask.rect.width - 1).toBeLessThanOrEqual(right)
              expect(mask.rect.y + mask.rect.height - 1).toBeLessThanOrEqual(bottom)
              expect(outside(mask, bounds, canvas)).toEqual([])
            }
          }
        }
      }
    }
  })
})

describe('outlineGeometry', () => {
  it('draws a circle of the given radius on the given centre', () => {
    expect(outlineGeometry('circle', { x: 40, y: 25 }, 12)).toEqual({
      shape: 'circle',
      cx: 40,
      cy: 25,
      r: 12,
    })
  })

  it('draws a square of twice the scale, centred on the given centre', () => {
    expect(outlineGeometry('square', { x: 40, y: 25 }, 12)).toEqual({
      shape: 'square',
      x: 28,
      y: 13,
      size: 24,
    })
  })

  it('contains every pixel gatherMask collects for the same shape, centre and scale', () => {
    for (const shape of SHAPES) {
      for (const x of CENTRES) {
        for (const y of CENTRES) {
          for (const scale of SCALES) {
            const centre = { x, y }
            const box = extent(outlineGeometry(shape, centre, scale))
            const mask = gatherMask(shape, centre, scale, SWEEP_CANVAS)

            // Clipping can only shrink the rect, so the invariant tests the
            // geometry only while the whole mask lies inside the canvas.
            expect(box.x).toBeGreaterThanOrEqual(0)
            expect(box.y).toBeGreaterThanOrEqual(0)
            expect(box.x + box.width).toBeLessThanOrEqual(SWEEP_CANVAS.width - 1)
            expect(box.y + box.height).toBeLessThanOrEqual(SWEEP_CANVAS.height - 1)
            expect(mask.offsets.length).toBeGreaterThan(0)

            // `gatherMask` measures a pixel from its own integer coordinate, so
            // the rect covers the coordinates `rect.x` to `rect.x + width - 1`,
            // and every one of them must fall inside the outline's box.
            expect(mask.rect.x).toBeGreaterThanOrEqual(box.x)
            expect(mask.rect.y).toBeGreaterThanOrEqual(box.y)
            expect(mask.rect.x + mask.rect.width - 1).toBeLessThanOrEqual(box.x + box.width)
            expect(mask.rect.y + mask.rect.height - 1).toBeLessThanOrEqual(box.y + box.height)
          }
        }
      }
    }
  })
})
