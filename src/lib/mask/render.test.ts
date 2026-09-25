import { Vec2 } from '@thi.ng/vectors/vec2'
import { describe, expect, it } from 'vitest'
import type { Region } from '../surface/surface'
import { clippedBounds, coverage } from './render'
import { circle, square } from './shape'

/** Ten a side: big enough to hold a small mask and to clip one. */
const CANVAS: Region = { x: 0, y: 0, width: 10, height: 10 }

const offsetOf = (x: number, y: number): number => y * CANVAS.width + x

const coordinates = (positions: Int32Array): [number, number][] =>
  Array.from(positions, (position) => [
    position % CANVAS.width,
    Math.floor(position / CANVAS.width),
  ])

describe('clippedBounds', () => {
  it('rounds the bounds inward to whole pixels when nothing is clipped', () => {
    expect(clippedBounds(square, new Vec2([5, 5]), 2, CANVAS)).toEqual({
      x: 3,
      y: 3,
      width: 5,
      height: 5,
    })
  })

  it('clips to the extent at a corner', () => {
    expect(clippedBounds(square, new Vec2([0, 0]), 2, CANVAS)).toEqual({
      x: 0,
      y: 0,
      width: 3,
      height: 3,
    })
  })

  it('clips at the far edges, where the extent ends before the mask does', () => {
    expect(clippedBounds(square, new Vec2([9, 9]), 3, CANVAS)).toEqual({
      x: 6,
      y: 6,
      width: 4,
      height: 4,
    })
  })

  it('names no region when the mask lies entirely outside the extent', () => {
    expect(clippedBounds(square, new Vec2([-5, 4]), 2, CANVAS)).toEqual({
      x: 0,
      y: 0,
      width: 0,
      height: 0,
    })
  })

  it('names a positive zero at an edge a fractional placement overhangs', () => {
    const region = clippedBounds(square, new Vec2([0.5, 0.5]), 1, CANVAS)
    expect(Object.is(region.x, 0)).toBe(true)
    expect(Object.is(region.y, 0)).toBe(true)
  })

  it('clips against the given extent, not against the buffer the positions index', () => {
    const half: Region = { x: 0, y: 0, width: 5, height: 10 }

    expect(clippedBounds(square, new Vec2([5, 5]), 2, half)).toEqual({
      x: 3,
      y: 3,
      width: 2,
      height: 5,
    })
  })
})

describe('coverage', () => {
  it('covers a square as every pixel within the scale on both axes', () => {
    const centre = new Vec2([5, 5])
    const region = clippedBounds(square, centre, 2, CANVAS)
    const positions = coverage(square, centre, 2, region, CANVAS.width)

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
    const region = clippedBounds(square, centre, 2, CANVAS)
    const positions = coverage(circle, centre, 2, region, CANVAS.width)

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
    const region = clippedBounds(square, centre, 2, CANVAS)

    const covered = coverage(square, centre, 2, region, CANVAS.width)
    expect(covered.length).toBe(9)
    expect(coordinates(covered)[0]).toEqual([0, 0])
    expect(coordinates(covered)[8]).toEqual([2, 2])

    const disc = coverage(circle, centre, 2, region, CANVAS.width)
    expect(Array.from(disc)).toEqual([0, 1, 2, 10, 11, 20])
    expect(coordinates(disc)).toEqual([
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
    const region = clippedBounds(square, centre, 3, CANVAS)
    const positions = coverage(square, centre, 3, region, CANVAS.width)

    expect(positions.length).toBe(16)
    expect(coordinates(positions).at(-1)).toEqual([9, 9])
  })

  it('covers nothing within a region that names none', () => {
    const centre = new Vec2([-5, 4])
    const region = clippedBounds(square, centre, 2, CANVAS)
    const positions = coverage(circle, centre, 2, region, CANVAS.width)

    expect(positions.length).toBe(0)
  })

  it('indexes the buffer by the stride it is given, not by the region', () => {
    const centre = new Vec2([5, 5])
    const region = clippedBounds(square, centre, 2, CANVAS)
    const positions = coverage(square, centre, 2, region, 100)

    expect(Array.from(positions.slice(0, 5))).toEqual([303, 304, 305, 306, 307])
  })
})
