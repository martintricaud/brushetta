import type { Bounds } from './wiring'

/**
 * Spacing and goal: Olfati-Saber, "Flocking for Multi-Agent Dynamic Systems" (2006).
 * Alignment: Motsch and Tadmor, "A New Model for Self-organized Dynamics" (2011).
 */
export const FLOCK_DEFAULTS = {
  spacing: 10,
  // In spacings.
  rangeRatio: 1.2,
  softness: 0.1,
  attraction: 5,
  repulsion: 5,
  plateau: 0.2,
  spacingGain: 1,
  alignmentGain: 1,
  goalPositionGain: 1,
  goalVelocityGain: 2,
}

export type FlockParams = typeof FLOCK_DEFAULTS

export const FLOCK_BOUNDS: Readonly<Record<keyof FlockParams, Bounds>> = {
  spacing: { min: 2, max: 200 },
  rangeRatio: { min: 1.05, max: 2 },
  softness: { min: 0.05, max: 0.9 },
  attraction: { min: 0.1, max: 20 },
  repulsion: { min: 0.1, max: 20 },
  plateau: { min: 0.05, max: 0.95 },
  spacingGain: { min: 0, max: 10 },
  alignmentGain: { min: 0, max: 10 },
  goalPositionGain: { min: 0, max: 10 },
  goalVelocityGain: { min: 0, max: 10 },
}

/** The first two numbers of an agent are its position. */
export const flock = (dimension: number, coordinates: Float32Array) => {
  const count = coordinates.length / dimension
  return {
    dimension,
    count,
    coordinates,
    rates: new Float32Array(coordinates.length),
    forces: new Float32Array(coordinates.length),
    drift: new Float32Array(coordinates.length),
    weights: new Float32Array(count),
    near: new Uint16Array(count),
    next: new Int32Array(count),
    heads: new Int32Array(0),
    // The most neighbours one agent had at the last step.
    crowd: 6,
  }
}

export type Flock = ReturnType<typeof flock>

const bump = (z: number, plateau: number): number =>
  z < plateau ? 1 : z <= 1 ? 0.5 * (1 + Math.cos((Math.PI * (z - plateau)) / (1 - plateau))) : 0

const sigma1 = (z: number): number => z / Math.sqrt(1 + z * z)

const sigmaNorm = (squared: number, softness: number): number =>
  (Math.sqrt(1 + softness * squared) - 1) / softness

/** The spacing term's force on an agent at `distance` from another: toward it when positive. */
export const spacingForce = (params: FlockParams, distance: number): number => {
  const { softness, attraction, repulsion, plateau } = params
  const range = params.rangeRatio * params.spacing
  const root = Math.sqrt(1 + softness * distance * distance)
  const norm = (root - 1) / softness
  const offset = Math.abs(attraction - repulsion) / Math.sqrt(4 * attraction * repulsion)
  const settled = norm - sigmaNorm(params.spacing * params.spacing, softness) + offset
  return distance >= range
    ? 0
    : (bump(norm / sigmaNorm(range * range, softness), plateau) *
        0.5 *
        ((attraction + repulsion) * sigma1(settled) + (attraction - repulsion)) *
        distance) /
        root
}

export const neighbourWeight = (params: FlockParams, distance: number): number => {
  const range = params.rangeRatio * params.spacing
  return distance >= range
    ? 0
    : bump(
        sigmaNorm(distance * distance, params.softness) / sigmaNorm(range * range, params.softness),
        params.plateau,
      )
}

/** What an agent gives a neighbour at (x, y) from it, moving at (vx, vy) relative to it. */
export const pairAcceleration = (
  params: FlockParams,
  x: number,
  y: number,
  vx: number,
  vy: number,
): readonly [number, number] => {
  const distance = Math.hypot(x, y)
  const toward = distance === 0 ? 0 : (params.spacingGain * spacingForce(params, distance)) / distance
  // Alone with the agent, the neighbour aligns with it only.
  const align = neighbourWeight(params, distance) > 0 ? params.alignmentGain : 0
  return [-toward * x - align * vx, -toward * y - align * vy]
}

// In ranges.
const FIELD_REACH = 1.25

export const fieldReach = (params: FlockParams): number =>
  FIELD_REACH * params.rangeRatio * params.spacing
const FIELD_SAMPLES = 512

/** The fourth root of the potential: 0 where a neighbour settles. */
export const fieldLevels = (params: FlockParams, side: number): Uint8ClampedArray => {
  const reach = fieldReach(params)
  const step = (reach * Math.SQRT2) / FIELD_SAMPLES
  const summed = new Float64Array(FIELD_SAMPLES + 1)
  for (let at = 1; at <= FIELD_SAMPLES; at++)
    summed[at] =
      summed[at - 1] +
      (0.5 * (spacingForce(params, (at - 1) * step) + spacingForce(params, at * step))) * step
  const settled = summed[Math.min(FIELD_SAMPLES, Math.round(params.spacing / step))]
  const highest = summed.reduce((most, value) => Math.max(most, value - settled), 0)
  const levels = new Uint8ClampedArray(side * side)
  const half = (side - 1) / 2
  for (let row = 0; row < side; row++)
    for (let column = 0; column < side; column++) {
      const distance = (Math.hypot(column - half, row - half) / half) * reach
      const potential = summed[Math.min(FIELD_SAMPLES, Math.round(distance / step))] - settled
      levels[row * side + column] = highest > 0 ? 255 * Math.max(0, potential / highest) ** 0.25 : 0
    }
  return levels
}

const AHEAD = [
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
]

/** At most 4 cells per agent, however far one agent is. */
const eachNearPair = (state: Flock, range: number, visit: (i: number, j: number) => void): void => {
  const { dimension, count, coordinates, next } = state
  const second = dimension > 1 ? 1 : 0
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (let i = 0; i < count; i++) {
    const x = coordinates[i * dimension]
    const y = coordinates[i * dimension + second]
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
    if (y > maxY) maxY = y
  }
  if (!Number.isFinite(minX + maxX + minY + maxY)) return
  const limit = Math.ceil(Math.sqrt(4 * count)) + 1
  const side = Math.max(range, (maxX - minX) / limit, (maxY - minY) / limit)
  const columns = Math.floor((maxX - minX) / side) + 1
  const rows = Math.floor((maxY - minY) / side) + 1
  if (state.heads.length < columns * rows) state.heads = new Int32Array(columns * rows)
  const { heads } = state
  heads.fill(-1, 0, columns * rows)
  for (let i = 0; i < count; i++) {
    const cell =
      Math.floor((coordinates[i * dimension + second] - minY) / side) * columns +
      Math.floor((coordinates[i * dimension] - minX) / side)
    next[i] = heads[cell]
    heads[cell] = i
  }
  for (let row = 0; row < rows; row++)
    for (let column = 0; column < columns; column++)
      for (let i = heads[row * columns + column]; i !== -1; i = next[i]) {
        for (let j = next[i]; j !== -1; j = next[j]) visit(i, j)
        for (const [right, down] of AHEAD) {
          const beside = column + right
          if (beside < 0 || beside >= columns || row + down >= rows) continue
          for (let j = heads[(row + down) * columns + beside]; j !== -1; j = next[j]) visit(i, j)
        }
      }
}

const eachPair = (state: Flock, _range: number, visit: (i: number, j: number) => void): void => {
  for (let i = 0; i < state.count; i++) for (let j = i + 1; j < state.count; j++) visit(i, j)
}

export const SEARCHES = { grid: eachNearPair, all: eachPair }

export const goal = (position: ArrayLike<number>, velocity: ArrayLike<number>) => ({
  position,
  velocity,
})

export type Goal = ReturnType<typeof goal>

/** With the grid, 1000 agents take 1.5 ms; all pairs, 5.4 ms. */
export const step = (
  state: Flock,
  params: FlockParams,
  toward: Goal,
  dt: number,
  search: keyof typeof SEARCHES = 'grid',
): void => {
  const { dimension, count, coordinates, rates, forces, drift, weights, near } = state
  const { softness, attraction, repulsion, plateau, spacingGain, alignmentGain } = params
  const range = params.rangeRatio * params.spacing
  const rangeSquared = range * range
  const rangeNorm = sigmaNorm(rangeSquared, softness)
  const spacingNorm = sigmaNorm(params.spacing * params.spacing, softness)
  const offset = Math.abs(attraction - repulsion) / Math.sqrt(4 * attraction * repulsion)
  forces.fill(0)
  drift.fill(0)
  weights.fill(0)
  near.fill(0)
  SEARCHES[search](state, range, (i, j) => {
    const a = i * dimension
    const b = j * dimension
    let squared = 0
    for (let k = 0; k < dimension; k++) {
      const apart = coordinates[b + k] - coordinates[a + k]
      squared += apart * apart
    }
    if (squared >= rangeSquared) return
    near[i]++
    near[j]++
    const root = Math.sqrt(1 + softness * squared)
    const norm = (root - 1) / softness
    const weight = bump(norm / rangeNorm, plateau)
    const action =
      weight *
      0.5 *
      ((attraction + repulsion) * sigma1(norm - spacingNorm + offset) + (attraction - repulsion))
    const pull = (spacingGain * action) / root
    weights[i] += weight
    weights[j] += weight
    for (let k = 0; k < dimension; k++) {
      const force = pull * (coordinates[b + k] - coordinates[a + k])
      forces[a + k] += force
      forces[b + k] -= force
      const faster = weight * (rates[b + k] - rates[a + k])
      drift[a + k] += faster
      drift[b + k] -= faster
    }
  })
  let crowd = 0
  for (let i = 0; i < count; i++) {
    const a = i * dimension
    if (near[i] > crowd) crowd = near[i]
    let squared = 0
    for (let k = 0; k < dimension; k++) {
      const away = coordinates[a + k] - toward.position[k]
      squared += away * away
    }
    // Saturates: a pull that grows with distance compresses the flock.
    const toGoal = params.goalPositionGain / Math.sqrt(1 + squared)
    // Toward the weighted mean of the neighbours, not by their sum.
    const align = weights[i] > 0 ? alignmentGain / weights[i] : 0
    for (let k = 0; k < dimension; k++) {
      rates[a + k] +=
        (forces[a + k] +
          align * drift[a + k] -
          toGoal * (coordinates[a + k] - toward.position[k]) -
          params.goalVelocityGain * (rates[a + k] - toward.velocity[k])) *
        dt
      coordinates[a + k] += rates[a + k] * dt
    }
  }
  state.crowd = crowd
}

const LONGEST_SUBSTEP = 0.02
const MOST_SUBSTEPS = 32

const substep = (params: FlockParams, crowd: number): number =>
  Math.min(
    LONGEST_SUBSTEP,
    1 /
      Math.sqrt(
        1 +
          (crowd * params.spacingGain * Math.max(params.attraction, params.repulsion)) /
            params.softness +
          params.goalPositionGain,
      ),
    1 / (1 + params.alignmentGain + params.goalVelocityGain),
  )

export const advance = (state: Flock, params: FlockParams, toward: Goal, seconds: number): void => {
  let left = seconds
  for (let taken = 0; taken < MOST_SUBSTEPS && left > 1e-9; taken++) {
    const dt = Math.min(substep(params, state.crowd), left)
    step(state, params, toward, dt)
    left -= dt
  }
}

const HALF_LENGTH_AT = 1

/** Per arrow: its middle, then its extent. The length saturates. */
export const fieldArrows = (
  params: FlockParams,
  vx: number,
  vy: number,
  side: number,
  perSide: number,
): Float32Array => {
  const reach = fieldReach(params)
  const cell = side / perSide
  const half = side / 2
  const arrows = new Float32Array(perSide * perSide * 4)
  for (let row = 0; row < perSide; row++)
    for (let column = 0; column < perSide; column++) {
      const x = (column + 0.5) * cell
      const y = (row + 0.5) * cell
      const [ax, ay] = pairAcceleration(
        params,
        ((x - half) / half) * reach,
        ((y - half) / half) * reach,
        vx,
        vy,
      )
      const size = Math.hypot(ax, ay)
      const length = size === 0 ? 0 : (0.9 * cell * size) / (size + HALF_LENGTH_AT)
      arrows.set(
        [x, y, size === 0 ? 0 : (ax / size) * length, size === 0 ? 0 : (ay / size) * length],
        (row * perSide + column) * 4,
      )
    }
  return arrows
}
