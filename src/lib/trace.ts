import { isolines, setBorder } from '@thi.ng/geom-isoline'
import type { Vec2 } from '@thi.ng/vectors/vec2'

const OUTSIDE = 1

const CELL_CENTRE = 0.5

const sampled = (
  field: (x: number, y: number) => number,
  resolution: number,
  perCell: number,
): Float32Array => {
  const grid = new Float32Array(resolution * resolution)
  for (let row = 0; row < resolution; row++) {
    const y = row * perCell - 1
    const offset = row * resolution
    for (let column = 0; column < resolution; column++)
      grid[offset + column] = field(column * perCell - 1, y)
  }
  return grid
}

const unitRing = (traced: readonly ArrayLike<number>[], perCell: number) =>
  traced.map(
    (point) =>
      [(point[0] - CELL_CENTRE) * perCell - 1, (point[1] - CELL_CENTRE) * perCell - 1] as const,
  )

export type Ring = ReturnType<typeof unitRing>

export const trace = (
  field: (x: number, y: number) => number,
  resolution: number,
): readonly Ring[] => {
  const perCell = 2 / (resolution - 1)
  const grid = sampled(field, resolution, perCell)
  // Forcing the border outside closes every contour inside the grid: |x| = 1 traces to 0.996 at 256.
  setBorder(grid, resolution, resolution, OUTSIDE)
  return [...isolines(grid, resolution, resolution, 0)].map((traced) => unitRing(traced, perCell))
}

export const pointsOf = (ring: Ring): string => ring.map(([x, y]) => `${x},${y}`).join(' ')

export const transformOf = (centre: Vec2, scale: number): string =>
  `translate(${centre.x} ${centre.y}) scale(${scale})`
