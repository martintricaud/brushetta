import { Vec2 } from '@thi.ng/vectors/vec2'
import { describe, expect, it } from 'vitest'
import { pointsOf, trace, transformOf } from './trace'
import type { Ring } from './trace'

const RESOLUTION = 128

/** One grid cell: no contour is resolved finer than the grid it was sampled on. */
const TOLERANCE = 2 / (RESOLUTION - 1)

const disc =
  (radius: number) =>
  (x: number, y: number): number =>
    x * x + y * y - radius * radius

const annulus = (x: number, y: number): number => Math.abs(Math.hypot(x, y) - 0.6) - 0.2

const everywhere = (value: number) => (): number => value

const boundsOf = (ring: Ring) => ({
  left: Math.min(...ring.map(([x]) => x)),
  right: Math.max(...ring.map(([x]) => x)),
  top: Math.min(...ring.map(([, y]) => y)),
  bottom: Math.max(...ring.map(([, y]) => y)),
})

const widest = (rings: readonly Ring[]): readonly Ring[] =>
  [...rings].sort((a, b) => boundsOf(b).right - boundsOf(a).right)

const placed = (ring: Ring, centre: Vec2, scale: number) => ({
  points: pointsOf(ring),
  transform: transformOf(centre, scale),
})

describe('trace', () => {
  it('returns one ring, in unit space, spanning the contour it was given', () => {
    const rings = trace(disc(0.5), RESOLUTION)

    expect(rings.length).toBe(1)
    expect(boundsOf(rings[0]).left).toBeCloseTo(-0.5, 2)
    expect(boundsOf(rings[0]).right).toBeCloseTo(0.5, 2)
    expect(boundsOf(rings[0]).top).toBeCloseTo(-0.5, 2)
    expect(boundsOf(rings[0]).bottom).toBeCloseTo(0.5, 2)
  })

  it('resolves the contour to within one grid cell', () => {
    const [ring] = trace(disc(0.5), RESOLUTION)

    for (const [x, y] of ring) expect(Math.abs(Math.hypot(x, y) - 0.5)).toBeLessThan(TOLERANCE)
  })

  it('returns no ring for a field that is outside everywhere', () => {
    expect(trace(everywhere(1), RESOLUTION)).toEqual([])
  })

  it('returns one ring per contour, so a field with a hole returns two', () => {
    const rings = trace(annulus, RESOLUTION)

    expect(rings.length).toBe(2)
    const [outer, inner] = widest(rings)
    expect(boundsOf(outer).right).toBeCloseTo(0.8, 2)
    expect(boundsOf(inner).right).toBeCloseTo(0.4, 2)
  })

  it('closes a contour that reaches the edge half a cell inside it', () => {
    const [ring] = trace(everywhere(-1), 256)

    expect(boundsOf(ring).right).toBeCloseTo(0.996, 3)
    expect(boundsOf(ring).left).toBeCloseTo(-0.996, 3)
  })
})

describe('pointsOf', () => {
  it('writes each point as x,y and separates the points by spaces', () => {
    expect(pointsOf([[-1, 0.5] as const, [0.25, 1] as const])).toBe('-1,0.5 0.25,1')
  })

  it('writes the same string at two placements, which only the transform tells apart', () => {
    const [ring] = trace(disc(0.5), RESOLUTION)
    const here = placed(ring, new Vec2([40, 25]), 12)
    const there = placed(ring, new Vec2([10, 90]), 3)

    expect(here.points).toBe(there.points)
    expect(here.transform).not.toBe(there.transform)
  })
})

describe('transformOf', () => {
  it('translates to the centre and scales by the half-extent', () => {
    expect(transformOf(new Vec2([40, 25]), 12)).toBe('translate(40 25) scale(12)')
  })

  it('carries a fractional centre and a fractional scale unrounded', () => {
    expect(transformOf(new Vec2([33.5, -2.25]), 5.5)).toBe('translate(33.5 -2.25) scale(5.5)')
  })
})
