import { pointsOf, trace } from './trace'

/** Unit space: the centre is the origin and the scale is one on each axis. */
export type Curve =
  | {
      readonly tag: 'ellipse'
      readonly cx: number
      readonly cy: number
      readonly rx: number
      readonly ry: number
    }
  | {
      readonly tag: 'rect'
      readonly x: number
      readonly y: number
      readonly width: number
      readonly height: number
    }

export type Form =
  | { readonly representation: 'parametric'; readonly curve: Curve }
  | {
      readonly representation: 'distance'
      readonly field: (x: number, y: number) => number
      readonly contours: readonly string[]
    }
  | {
      readonly representation: 'raster'
      readonly covered: Uint8Array
      readonly resolution: number
      readonly contours: readonly string[]
    }

export type Shape = {
  readonly id: string
  readonly label: string
  readonly forms: readonly Form[]
}

const RESOLUTION = 256

const parametric = (curve: Curve): Form => ({ representation: 'parametric', curve })

// Tracing here, not per frame: rebuilding a contour's points costs 102.5 µs against 0.1 µs.
const distance = (field: (x: number, y: number) => number): Form => ({
  representation: 'distance',
  field,
  contours: trace(field, RESOLUTION).map(pointsOf),
})

// One grid for both, so a bitmap and its contour cannot disagree.
const stamped = (field: (x: number, y: number) => number, resolution: number): Uint8Array => {
  const perCell = 2 / (resolution - 1)
  const covered = new Uint8Array(resolution * resolution)
  for (let row = 0; row < resolution; row++) {
    const y = row * perCell - 1
    const offset = row * resolution
    for (let column = 0; column < resolution; column++)
      covered[offset + column] = field(column * perCell - 1, y) <= 0 ? 1 : 0
  }
  return covered
}

const raster = (field: (x: number, y: number) => number): Form => ({
  representation: 'raster',
  covered: stamped(field, RESOLUTION),
  resolution: RESOLUTION,
  contours: trace(field, RESOLUTION).map(pointsOf),
})

const emptyShape: Shape = { id: 'empty', label: 'Empty', forms: [] }

export const Shape = {
  empty: emptyShape,
  union: (a: Shape, b: Shape): Shape => {
    if (a.forms.length === 0) return b
    if (b.forms.length === 0) return a
    return {
      id: `${a.id}+${b.id}`,
      label: `${a.label} + ${b.label}`,
      forms: [...a.forms, ...b.forms],
    }
  },
}

export const circle: Shape = {
  id: 'circle',
  label: 'Circle',
  forms: [parametric({ tag: 'ellipse', cx: 0, cy: 0, rx: 1, ry: 1 })],
}

export const square: Shape = {
  id: 'square',
  label: 'Square',
  forms: [parametric({ tag: 'rect', x: -1, y: -1, width: 2, height: 2 })],
}

const quartic = (n: number): number => {
  const squared = n * n
  return squared * squared
}

export const superellipse: Shape = {
  id: 'superellipse',
  label: 'Superellipse',
  forms: [distance((x, y) => quartic(x) + quartic(y) - 1)],
}

const lobe =
  (cx: number, cy: number, radius: number) =>
  (x: number, y: number): number =>
    Math.hypot(x - cx, y - cy) - radius

const lobeA = lobe(-0.38, -0.34, 0.8)
const lobeB = lobe(0.34, 0.34, 0.78)
const bite = lobe(-0.75, 0.55, 0.45)

// Negating a disc subtracts it.
export const blob: Shape = {
  id: 'blob',
  label: 'Blob',
  forms: [raster((x, y) => Math.max(Math.min(lobeA(x, y), lobeB(x, y)), -bite(x, y)))],
}

export const SHAPES: readonly Shape[] = [circle, square, superellipse, blob]
