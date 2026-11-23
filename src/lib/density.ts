import { Vec2 } from '@thi.ng/vectors/vec2'
import { coverage } from './render'
import { SHAPES, circle } from './shape'
import type { Shape } from './shape'

export const DENSITY_SIDE = 96

/** A level is the relative probability that an agent starts on its pixel. */
export const density = (
  id: string,
  label: string,
  side: number,
  levels: Uint8ClampedArray,
  outline: Shape,
) => ({ id, label, side, levels, outline })

export type Density = ReturnType<typeof density>

const HALF = (DENSITY_SIDE - 1) / 2

export const uniformOver = (shape: Shape): Density => {
  const levels = new Uint8ClampedArray(DENSITY_SIDE * DENSITY_SIDE)
  const covered = coverage(
    shape,
    new Vec2([HALF, HALF]),
    HALF,
    { x: 0, y: 0, width: DENSITY_SIDE, height: DENSITY_SIDE },
    DENSITY_SIDE,
  )
  for (const position of covered) levels[position] = 255
  return density(shape.id, shape.label, DENSITY_SIDE, levels, shape)
}

const DEVIATION = 0.4

const gaussianLevels = (): Uint8ClampedArray => {
  const levels = new Uint8ClampedArray(DENSITY_SIDE * DENSITY_SIDE)
  for (let row = 0; row < DENSITY_SIDE; row++)
    for (let column = 0; column < DENSITY_SIDE; column++) {
      const squared = ((column - HALF) / HALF) ** 2 + ((row - HALF) / HALF) ** 2
      if (squared <= 1)
        levels[row * DENSITY_SIDE + column] = 255 * Math.exp(-squared / (2 * DEVIATION ** 2))
    }
  return levels
}

export const gaussian = density('gaussian', 'Gaussian', DENSITY_SIDE, gaussianLevels(), circle)

export const DENSITIES: readonly Density[] = [...SHAPES.map(uniformOver), gaussian]

/** Positions in the unit square, x then y. */
export const sample = (from: Density, count: number, random: () => number): Float32Array => {
  const { side, levels } = from
  const cumulative = new Float64Array(levels.length)
  let total = 0
  for (let at = 0; at < levels.length; at++) cumulative[at] = total += levels[at]
  if (total === 0) return new Float32Array(0)
  const positions = new Float32Array(count * 2)
  for (let agent = 0; agent < count; agent++) {
    const drawn = random() * total
    // The first pixel whose sum exceeds the draw.
    let low = 0
    let high = levels.length - 1
    while (low < high) {
      const middle = (low + high) >> 1
      if (cumulative[middle] > drawn) high = middle
      else low = middle + 1
    }
    positions[agent * 2] = (((low % side) + random()) / side) * 2 - 1
    positions[agent * 2 + 1] = ((Math.floor(low / side) + random()) / side) * 2 - 1
  }
  return positions
}
