import { Vec2 } from '@thi.ng/vectors/vec2'
import { describe, expect, it } from 'vitest'
import type { Region } from '../surface/surface'
import { clippedBounds, coveredPositions, maskBounds, outlineGeometry } from './mask'
import type { MaskShape, OutlineGeometry } from './mask'

/** Ten a side: big enough to hold a small mask and to clip one. */
const CANVAS: Region = { x: 0, y: 0, width: 10, height: 10 }

const offsetOf = (x: number, y: number): number => y * CANVAS.width + x

const coordinates = (positions: Int32Array): [number, number][] =>
  Array.from(positions, (position) => [
    position % CANVAS.width,
    Math.floor(position / CANVAS.width),
  ])

/** Large enough that no sweep below is clipped. */
const SWEEP_CANVAS: Region = { x: 0, y: 0, width: 100, height: 100 }

/** Small enough that the same sweeps clip at the right and bottom edges. */
const CLIPPING_CANVAS: Region = { x: 0, y: 0, width: 40, height: 40 }

const CENTRES = [20, 33.5, 50]

/** Half-extents, in canvas pixels. */
const SCALES = [2, 5.5, 12]

const SHAPES: MaskShape[] = ['circle', 'square']

const extent = (geometry: OutlineGeometry): Region =>
  geometry.shape === 'circle'
    ? {
        x: geometry.cx - geometry.r,
        y: geometry.cy - geometry.r,
        width: geometry.r * 2,
        height: geometry.r * 2,
      }
    : { x: geometry.x, y: geometry.y, width: geometry.size, height: geometry.size }

const outside = (positions: Int32Array, bounds: Region, stride: number): number[] =>
  Array.from(positions).filter((position) => {
    const x = position % stride
    const y = Math.floor(position / stride)
    return (
      x < bounds.x || x > bounds.x + bounds.width || y < bounds.y || y > bounds.y + bounds.height
    )
  })

describe('maskBounds', () => {
  it('spans the scale either side of the centre on each axis', () => {
    expect(maskBounds(new Vec2([40, 25]), 12)).toEqual({
      x: 28,
      y: 13,
      width: 24,
      height: 24,
    })
  })
})

describe('clippedBounds', () => {
  it('rounds the bounds inward to whole pixels when nothing is clipped', () => {
    expect(clippedBounds(new Vec2([5, 5]), 2, CANVAS)).toEqual({
      x: 3,
      y: 3,
      width: 5,
      height: 5,
    })
  })

  it('clips to the extent at a corner', () => {
    expect(clippedBounds(new Vec2([0, 0]), 2, CANVAS)).toEqual({
      x: 0,
      y: 0,
      width: 3,
      height: 3,
    })
  })

  it('clips at the far edges, where the extent ends before the mask does', () => {
    expect(clippedBounds(new Vec2([9, 9]), 3, CANVAS)).toEqual({
      x: 6,
      y: 6,
      width: 4,
      height: 4,
    })
  })

  it('names no region when the mask lies entirely outside the extent', () => {
    expect(clippedBounds(new Vec2([-5, 4]), 2, CANVAS)).toEqual({
      x: 0,
      y: 0,
      width: 0,
      height: 0,
    })
  })

  it('names a positive zero at an edge a fractional placement overhangs', () => {
    const region = clippedBounds(new Vec2([0.5, 0.5]), 1, CANVAS)
    expect(Object.is(region.x, 0)).toBe(true)
    expect(Object.is(region.y, 0)).toBe(true)
  })

  it('clips against the given extent, not against the buffer the positions index', () => {
    const half: Region = { x: 0, y: 0, width: 5, height: 10 }

    expect(clippedBounds(new Vec2([5, 5]), 2, half)).toEqual({
      x: 3,
      y: 3,
      width: 2,
      height: 5,
    })
  })
})

describe('coveredPositions', () => {
  it('covers a square as every pixel within the scale on both axes', () => {
    const centre = new Vec2([5, 5])
    const region = clippedBounds(centre, 2, CANVAS)
    const positions = coveredPositions('square', centre, 2, region, CANVAS.width)

    expect(positions.length).toBe(25)
    expect(Array.from(positions)).toEqual(
      [3, 4, 5, 6, 7].flatMap((y) => [3, 4, 5, 6, 7].map((x) => offsetOf(x, y))),
    )
    expect(coordinates(positions).slice(0, 6)).toEqual([
      [3, 3],
      [4, 3],
      [5, 3],
      [6, 3],
      [7, 3],
      [3, 4],
    ])
  })

  it('covers a circle as the pixels within the scale by distance, in row-major order', () => {
    const centre = new Vec2([5, 5])
    const region = clippedBounds(centre, 2, CANVAS)
    const positions = coveredPositions('circle', centre, 2, region, CANVAS.width)

    expect(Array.from(positions)).toEqual([35, 44, 45, 46, 53, 54, 55, 56, 57, 64, 65, 66, 75])
    expect(coordinates(positions)).toEqual([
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

  it('covers both shapes only within a region clipped at a corner', () => {
    const centre = new Vec2([0, 0])
    const region = clippedBounds(centre, 2, CANVAS)

    const square = coveredPositions('square', centre, 2, region, CANVAS.width)
    expect(square.length).toBe(9)
    expect(coordinates(square)[0]).toEqual([0, 0])
    expect(coordinates(square)[8]).toEqual([2, 2])

    const circle = coveredPositions('circle', centre, 2, region, CANVAS.width)
    expect(Array.from(circle)).toEqual([0, 1, 2, 10, 11, 20])
    expect(coordinates(circle)).toEqual([
      [0, 0],
      [1, 0],
      [2, 0],
      [0, 1],
      [1, 1],
      [0, 2],
    ])
  })

  it('covers up to the far edges, where the region ends before the mask does', () => {
    const centre = new Vec2([9, 9])
    const region = clippedBounds(centre, 3, CANVAS)
    const positions = coveredPositions('square', centre, 3, region, CANVAS.width)

    expect(positions.length).toBe(16)
    expect(coordinates(positions).at(-1)).toEqual([9, 9])
  })

  it('covers nothing within a region that names none', () => {
    const centre = new Vec2([-5, 4])
    const region = clippedBounds(centre, 2, CANVAS)
    const positions = coveredPositions('circle', centre, 2, region, CANVAS.width)

    expect(positions.length).toBe(0)
  })

  it('indexes the buffer by the stride it is given, not by the region', () => {
    const centre = new Vec2([5, 5])
    const region = clippedBounds(centre, 2, CANVAS)
    const positions = coveredPositions('square', centre, 2, region, 100)

    expect(Array.from(positions.slice(0, 5))).toEqual([303, 304, 305, 306, 307])
  })

  it('stays within maskBounds for every shape, centre and scale, clipped or not', () => {
    for (const canvas of [SWEEP_CANVAS, CLIPPING_CANVAS]) {
      for (const shape of SHAPES) {
        for (const x of CENTRES) {
          for (const y of CENTRES) {
            for (const scale of SCALES) {
              const centre = new Vec2([x, y])
              const bounds = maskBounds(centre, scale)
              const region = clippedBounds(centre, scale, canvas)
              const positions = coveredPositions(shape, centre, scale, region, canvas.width)

              // The zero region names no region, so there is nothing to compare.
              if (region.width === 0) {
                expect(region).toEqual({ x: 0, y: 0, width: 0, height: 0 })
                expect(positions.length).toBe(0)
                continue
              }

              const right = bounds.x + bounds.width
              const bottom = bounds.y + bounds.height
              expect(region.x).toBeGreaterThanOrEqual(bounds.x)
              expect(region.y).toBeGreaterThanOrEqual(bounds.y)
              expect(region.x + region.width - 1).toBeLessThanOrEqual(right)
              expect(region.y + region.height - 1).toBeLessThanOrEqual(bottom)
              expect(outside(positions, bounds, canvas.width)).toEqual([])
            }
          }
        }
      }
    }
  })
})

describe('outlineGeometry', () => {
  it('draws a circle of the given radius on the given centre', () => {
    expect(outlineGeometry('circle', new Vec2([40, 25]), 12)).toEqual({
      shape: 'circle',
      cx: 40,
      cy: 25,
      r: 12,
    })
  })

  it('draws a square of twice the scale, centred on the given centre', () => {
    expect(outlineGeometry('square', new Vec2([40, 25]), 12)).toEqual({
      shape: 'square',
      x: 28,
      y: 13,
      size: 24,
    })
  })

  it('contains every pixel covered for the same shape, centre and scale', () => {
    for (const shape of SHAPES) {
      for (const x of CENTRES) {
        for (const y of CENTRES) {
          for (const scale of SCALES) {
            const centre = new Vec2([x, y])
            const box = extent(outlineGeometry(shape, centre, scale))
            const region = clippedBounds(centre, scale, SWEEP_CANVAS)
            const positions = coveredPositions(shape, centre, scale, region, SWEEP_CANVAS.width)

            // Clipping only shrinks the region, so the invariant needs an unclipped one.
            expect(box.x).toBeGreaterThanOrEqual(0)
            expect(box.y).toBeGreaterThanOrEqual(0)
            expect(box.x + box.width).toBeLessThanOrEqual(SWEEP_CANVAS.width - 1)
            expect(box.y + box.height).toBeLessThanOrEqual(SWEEP_CANVAS.height - 1)
            expect(positions.length).toBeGreaterThan(0)

            // A pixel is measured from its own integer coordinate, hence the -1.
            expect(region.x).toBeGreaterThanOrEqual(box.x)
            expect(region.y).toBeGreaterThanOrEqual(box.y)
            expect(region.x + region.width - 1).toBeLessThanOrEqual(box.x + box.width)
            expect(region.y + region.height - 1).toBeLessThanOrEqual(box.y + box.height)
          }
        }
      }
    }
  })
})
