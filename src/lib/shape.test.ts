import { Vec2 } from '@thi.ng/vectors/vec2'
import { describe, expect, it } from 'vitest'
import { Region } from './surface'

import { bounds, clippedBounds, coverage, outline } from './render'
import type { SvgElement } from './render'
import { SHAPES, Shape, circle, square } from './shape'

/** Large enough that no sweep below is clipped. */
const SWEEP_CANVAS: Region = { x: 0, y: 0, width: 100, height: 100 }

/** Small enough that the same sweeps clip at the right and bottom edges. */
const CLIPPING_CANVAS: Region = { x: 0, y: 0, width: 40, height: 40 }

const CENTRES = [20, 33.5, 50]

/** Half-extents, in canvas pixels. */
const SCALES = [2, 5.5, 12]

const CENTRE = new Vec2([40, 25])

const SCALE = 12

/** One region for every shape under test, so their coverage counts compare. */
const REGION = clippedBounds(square, CENTRE, SCALE, SWEEP_CANVAS)

/** A shape defined by nothing but data, as a user-defined one would be. */
const bar: Shape = {
  id: 'bar',
  label: 'Bar',
  forms: [
    { representation: 'parametric', curve: { tag: 'rect', x: -1, y: -0.5, width: 2, height: 1 } },
  ],
}

const derivations = (shape: Shape) => ({
  bounds: bounds(shape, CENTRE, SCALE),
  covered: coverage(shape, CENTRE, SCALE, REGION, SWEEP_CANVAS.width).length,
  outline: outline(shape, CENTRE, SCALE),
})

const measure = (element: SvgElement, name: string): number => {
  const value = element.attrs[name]
  if (typeof value !== 'number') throw new Error(`${element.tag} carries no numeric ${name}`)
  return value
}

const boxOf = (element: SvgElement): Region =>
  element.tag === 'ellipse'
    ? {
        x: measure(element, 'cx') - measure(element, 'rx'),
        y: measure(element, 'cy') - measure(element, 'ry'),
        width: measure(element, 'rx') * 2,
        height: measure(element, 'ry') * 2,
      }
    : {
        x: measure(element, 'x'),
        y: measure(element, 'y'),
        width: measure(element, 'width'),
        height: measure(element, 'height'),
      }

const outsideBounds = (positions: Int32Array, box: Region, stride: number): number[] =>
  Array.from(positions).filter((position) => {
    const x = position % stride
    const y = Math.floor(position / stride)
    return x < box.x || x > box.x + box.width || y < box.y || y > box.y + box.height
  })

describe('SHAPES', () => {
  it('holds the shape values themselves, so a chosen one compares by identity', () => {
    expect(SHAPES.includes(circle)).toBe(true)
    expect(SHAPES.includes(square)).toBe(true)
  })

  it('gives every shape it offers the id and the label a panel needs', () => {
    expect(SHAPES.every((shape) => shape.id !== '' && shape.label !== '')).toBe(true)
    expect(new Set(SHAPES.map((shape) => shape.id)).size).toBe(SHAPES.length)
  })
})

describe('the neutral shape', () => {
  it('bounds nothing, covers nothing and draws nothing', () => {
    expect(derivations(Shape.empty)).toEqual({
      bounds: Region.empty,
      covered: 0,
      outline: [],
    })
  })

  it('leaves a shape as it was on either side of a union', () => {
    expect(derivations(Shape.union(Shape.empty, circle))).toEqual(derivations(circle))
    expect(derivations(Shape.union(circle, Shape.empty))).toEqual(derivations(circle))
    expect(derivations(Shape.union(Shape.empty, square))).toEqual(derivations(square))
    expect(derivations(Shape.union(square, Shape.empty))).toEqual(derivations(square))
  })
})

describe('the union of shapes', () => {
  it('derives the same bounds, coverage and outline under either grouping', () => {
    const left = derivations(Shape.union(Shape.union(circle, square), bar))
    const right = derivations(Shape.union(circle, Shape.union(square, bar)))

    expect(left).toEqual(right)
  })

  it('unions the bounds, concatenates the coverage and concatenates the outline', () => {
    const parts = [circle, square, bar].map(derivations)
    const whole = derivations(Shape.union(Shape.union(circle, square), bar))

    expect(whole.bounds).toEqual(
      parts.map((part) => part.bounds).reduce((a, b) => Region.union(a, b), Region.empty),
    )
    expect(whole.covered).toBe(parts.reduce((total, part) => total + part.covered, 0))
    expect(whole.outline).toEqual(parts.flatMap((part) => part.outline))
  })
})

describe('bounds', () => {
  it('spans the scale either side of the centre on each axis', () => {
    expect(bounds(circle, CENTRE, SCALE)).toEqual({ x: 28, y: 13, width: 24, height: 24 })
    expect(bounds(square, CENTRE, SCALE)).toEqual({ x: 28, y: 13, width: 24, height: 24 })
  })

  it('spans only what its own curve fills', () => {
    expect(bounds(bar, CENTRE, SCALE)).toEqual({ x: 28, y: 19, width: 24, height: 12 })
  })
})

describe('outline', () => {
  it('draws a circle of the given radius on the given centre', () => {
    expect(outline(circle, CENTRE, SCALE)).toEqual([
      { tag: 'ellipse', attrs: { cx: 40, cy: 25, rx: 12, ry: 12 } },
    ])
  })

  it('draws a square of twice the scale, centred on the given centre', () => {
    expect(outline(square, CENTRE, SCALE)).toEqual([
      { tag: 'rect', attrs: { x: 28, y: 13, width: 24, height: 24 } },
    ])
  })

  // A form yields a list, so mapping over the forms would nest rather than flatten.
  it('draws every element a form yields in one flat list', () => {
    expect(outline(Shape.union(circle, square), CENTRE, SCALE)).toEqual([
      { tag: 'ellipse', attrs: { cx: 40, cy: 25, rx: 12, ry: 12 } },
      { tag: 'rect', attrs: { x: 28, y: 13, width: 24, height: 24 } },
    ])
  })
})

describe('coverage', () => {
  it('stays within the shape bounds for every shape, centre and scale, clipped or not', () => {
    for (const canvas of [SWEEP_CANVAS, CLIPPING_CANVAS]) {
      for (const shape of SHAPES) {
        for (const x of CENTRES) {
          for (const y of CENTRES) {
            for (const scale of SCALES) {
              const centre = new Vec2([x, y])
              const box = bounds(shape, centre, scale)
              const region = clippedBounds(shape, centre, scale, canvas)
              const positions = coverage(shape, centre, scale, region, canvas.width)

              // The zero region names no region, so there is nothing to compare.
              if (region.width === 0) {
                expect(region).toEqual(Region.empty)
                expect(positions.length).toBe(0)
                continue
              }

              // The region is clipped from the placement, which every shape sits within.
              expect(region.x).toBeGreaterThanOrEqual(x - scale)
              expect(region.y).toBeGreaterThanOrEqual(y - scale)
              expect(region.x + region.width - 1).toBeLessThanOrEqual(x + scale)
              expect(region.y + region.height - 1).toBeLessThanOrEqual(y + scale)
              expect(outsideBounds(positions, box, canvas.width)).toEqual([])
            }
          }
        }
      }
    }
  })

  it('covers at least one pixel, within an outline that matches its bounds', () => {
    for (const shape of SHAPES) {
      for (const x of CENTRES) {
        for (const y of CENTRES) {
          for (const scale of SCALES) {
            const centre = new Vec2([x, y])
            const box = bounds(shape, centre, scale)
            const region = clippedBounds(shape, centre, scale, SWEEP_CANVAS)
            const positions = coverage(shape, centre, scale, region, SWEEP_CANVAS.width)

            // Clipping only shrinks the region, so the invariant needs an unclipped one.
            expect(box.x).toBeGreaterThanOrEqual(0)
            expect(box.y).toBeGreaterThanOrEqual(0)
            expect(box.x + box.width).toBeLessThanOrEqual(SWEEP_CANVAS.width - 1)
            expect(box.y + box.height).toBeLessThanOrEqual(SWEEP_CANVAS.height - 1)
            expect(positions.length).toBeGreaterThan(0)
            expect(outline(shape, centre, scale).map(boxOf)).toEqual([box])
          }
        }
      }
    }
  })
})
