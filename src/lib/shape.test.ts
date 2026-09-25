import { Vec2 } from '@thi.ng/vectors/vec2'
import { describe, expect, it } from 'vitest'
import { Region } from './surface'

import { bounds, clippedBounds, coverage, outline } from './render'
import type { SvgElement } from './render'
import { SHAPES, Shape, blob, circle, square, superellipse } from './shape'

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

const unitPoints = (element: SvgElement): [number, number][] => {
  const value = element.attrs.points
  if (typeof value !== 'string') throw new Error(`${element.tag} carries no points`)
  return value.split(' ').map((pair): [number, number] => {
    const [x, y] = pair.split(',')
    return [Number(x), Number(y)]
  })
}

const drawnBox = (element: SvgElement, centre: Vec2, scale: number): Region => {
  if (element.tag !== 'polygon') return boxOf(element)
  const points = unitPoints(element)
  const xs = points.map(([x]) => centre.x + x * scale)
  const ys = points.map(([, y]) => centre.y + y * scale)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }
}

/** Named edges rather than a boolean, so a failure says which side escaped. */
const overhanging = (drawn: Region, box: Region): string[] =>
  [
    drawn.x < box.x ? 'left' : '',
    drawn.y < box.y ? 'top' : '',
    drawn.x + drawn.width > box.x + box.width ? 'right' : '',
    drawn.y + drawn.height > box.y + box.height ? 'bottom' : '',
  ].filter((edge) => edge !== '')

const insideRing = (ring: readonly [number, number][], x: number, y: number): boolean => {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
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
    expect(SHAPES.includes(superellipse)).toBe(true)
    expect(SHAPES.includes(blob)).toBe(true)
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
    for (const shape of SHAPES) {
      expect(derivations(Shape.union(Shape.empty, shape))).toEqual(derivations(shape))
      expect(derivations(Shape.union(shape, Shape.empty))).toEqual(derivations(shape))
    }
  })
})

describe('the union of shapes', () => {
  it('derives the same bounds, coverage and outline under either grouping', () => {
    const left = derivations(Shape.union(Shape.union(circle, superellipse), bar))
    const right = derivations(Shape.union(circle, Shape.union(superellipse, bar)))

    expect(left).toEqual(right)
  })

  it('unions the bounds, concatenates the coverage and concatenates the outline', () => {
    const parts = [circle, square, superellipse, bar].map(derivations)
    const whole = derivations([circle, square, superellipse, bar].reduce(Shape.union, Shape.empty))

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

  it('covers at least one pixel, within one outline that fills its bounds to half a pixel', () => {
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

            const elements = outline(shape, centre, scale)
            expect(elements.length).toBe(1)
            const drawn = drawnBox(elements[0], centre, scale)
            expect(overhanging(drawn, box)).toEqual([])
            expect(drawn.width).toBeGreaterThan(box.width - 0.5)
            expect(drawn.height).toBeGreaterThan(box.height - 0.5)
          }
        }
      }
    }
  })
})

describe('the superellipse', () => {
  const covered = (shape: Shape): number =>
    coverage(shape, CENTRE, SCALE, REGION, SWEEP_CANVAS.width).length

  it('covers more than the circle inside it and less than the square around it', () => {
    expect(covered(superellipse)).toBeGreaterThan(covered(circle))
    expect(covered(superellipse)).toBeLessThan(covered(square))
  })

  it('draws one polygon, placed by a transform that leaves its stroke width alone', () => {
    expect(outline(superellipse, CENTRE, SCALE)).toEqual([
      {
        tag: 'polygon',
        attrs: {
          points: expect.any(String),
          transform: 'translate(40 25) scale(12)',
          'vector-effect': 'non-scaling-stroke',
        },
      },
    ])
  })

  it('encloses every pixel it covers, within an outline grown by half a pixel', () => {
    const [element] = outline(superellipse, CENTRE, SCALE)
    const grown = unitPoints(element).map(([x, y]): [number, number] => [
      CENTRE.x + x * (SCALE + 0.5),
      CENTRE.y + y * (SCALE + 0.5),
    ])
    const positions = coverage(superellipse, CENTRE, SCALE, REGION, SWEEP_CANVAS.width)

    const escaping = Array.from(positions).filter(
      (position) =>
        !insideRing(grown, position % SWEEP_CANVAS.width, Math.floor(position / SWEEP_CANVAS.width)),
    )

    expect(escaping).toEqual([])
    expect(insideRing(grown, CENTRE.x + SCALE, CENTRE.y + SCALE)).toBe(false)
  })
})

describe('the blob', () => {
  const covered = new Set(coverage(blob, CENTRE, SCALE, REGION, SWEEP_CANVAS.width))

  const pixel = (dx: number, dy: number): number =>
    (CENTRE.y + dy) * SWEEP_CANVAS.width + (CENTRE.x + dx)

  it('covers a point whose reflection through its centre it leaves bare, so it is not round', () => {
    const [dx, dy] = [7, -4]

    expect(covered.has(pixel(dx, dy))).toBe(true)
    expect(covered.has(pixel(-dx, -dy))).toBe(false)
  })

  it('leaves the midpoint of two covered points bare, so it is not convex', () => {
    const [[ax, ay], [bx, by]] = [
      [1, -11],
      [11, -1],
    ]

    expect(covered.has(pixel(ax, ay))).toBe(true)
    expect(covered.has(pixel(bx, by))).toBe(true)
    expect(covered.has(pixel((ax + bx) / 2, (ay + by) / 2))).toBe(false)
  })
})
