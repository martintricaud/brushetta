import { describe, expect, it } from 'vitest'
import {
  FLOCK_BOUNDS,
  FLOCK_DEFAULTS,
  advance,
  fieldArrows,
  fieldLevels,
  flock,
  goal,
  neighbourWeight,
  pairAcceleration,
  spacingForce,
  step,
} from './flock'
import type { Flock, FlockParams } from './flock'

const seeded = (seed: number) => (): number => {
  seed = (seed + 0x6d2b79f5) | 0
  let mixed = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
  return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
}

const NO_GOAL: FlockParams = { ...FLOCK_DEFAULTS, goalPositionGain: 0, goalVelocityGain: 0 }
const REST = goal([500, 400, 0], [0, 0, 0])

/** Agents spread evenly over a disc around (500, 400). */
const disc = (count: number, radius: number, seed: number): Float32Array => {
  const random = seeded(seed)
  const coordinates = new Float32Array(count * 2)
  for (let agent = 0; agent < count; agent++) {
    const angle = random() * 2 * Math.PI
    const distance = radius * Math.sqrt(random())
    coordinates[agent * 2] = 500 + distance * Math.cos(angle)
    coordinates[agent * 2 + 1] = 400 + distance * Math.sin(angle)
  }
  return coordinates
}

const pair = (apart: number): Flock => flock(2, Float32Array.of(0, 0, apart, 0))

const gap = (state: Flock): number => state.coordinates[2] - state.coordinates[0]

const centre = (state: Flock): [number, number] => {
  let x = 0
  let y = 0
  for (let agent = 0; agent < state.count; agent++) {
    x += state.coordinates[agent * state.dimension]
    y += state.coordinates[agent * state.dimension + 1]
  }
  return [x / state.count, y / state.count]
}

const farthest = (state: Flock, [x, y]: readonly [number, number]): number => {
  let far = 0
  for (let agent = 0; agent < state.count; agent++)
    far = Math.max(far, Math.hypot(state.coordinates[agent * 2] - x, state.coordinates[agent * 2 + 1] - y))
  return far
}

describe('step, for two agents with no goal', () => {
  const after = (apart: number): number => {
    const state = pair(apart)
    for (let taken = 0; taken < 10; taken++) step(state, NO_GOAL, REST, 0.02)
    return gap(state)
  }

  it('moves them apart when they are closer than the spacing', () => {
    expect(after(6)).toBeGreaterThan(6)
  })

  it('moves them closer when they are between the spacing and the range', () => {
    expect(after(11.5)).toBeLessThan(11.5)
  })

  it('leaves them where they are beyond the range', () => {
    expect(after(12.5)).toBe(12.5)
  })
})

describe('spacingForce', () => {
  it('is the force that a step applies between two agents at rest', () => {
    for (const apart of [3, 8, 10, 11, 11.9, 12.5, 40]) {
      const state = pair(apart)
      step(state, { ...NO_GOAL, spacingGain: 2, alignmentGain: 0 }, REST, 0.001)

      expect(state.rates[0] / 0.001, `at ${apart}`).toBeCloseTo(2 * spacingForce(FLOCK_DEFAULTS, apart), 3)
      expect(state.rates[2], `at ${apart}`).toBeCloseTo(-state.rates[0], 6)
    }
  })

  it('pushes apart inside the spacing, pulls together up to the range, and is zero beyond', () => {
    expect(spacingForce(FLOCK_DEFAULTS, 6)).toBeLessThan(0)
    expect(spacingForce(FLOCK_DEFAULTS, 10)).toBeCloseTo(0, 6)
    expect(spacingForce(FLOCK_DEFAULTS, 11)).toBeGreaterThan(0)
    expect(spacingForce(FLOCK_DEFAULTS, 12)).toBe(0)
    expect(spacingForce(FLOCK_DEFAULTS, 0)).toBeCloseTo(0, 9)
  })
})

describe('pairAcceleration', () => {
  const GAINS = { ...NO_GOAL, spacingGain: 2, alignmentGain: 3 }

  it('is the spacing force along the line to the agent when nothing moves', () => {
    const [ax, ay] = pairAcceleration(GAINS, 6, 0, 0, 0)

    expect(ax).toBeCloseTo(-2 * spacingForce(GAINS, 6), 9)
    expect(ax).toBeGreaterThan(0)
    expect(ay).toBeCloseTo(0, 9)
  })

  it('is the change of velocity that a step gives a moving neighbour', () => {
    for (const apart of [3, 8, 10, 11, 11.9]) {
      const state = flock(2, Float32Array.of(0, 0, apart * 0.6, apart * 0.8))
      state.rates.set([0, 0, 3, -2])
      step(state, GAINS, REST, 0.001)
      const [ax, ay] = pairAcceleration(GAINS, apart * 0.6, apart * 0.8, 3, -2)

      expect((state.rates[2] - 3) / 0.001, `x at ${apart}`).toBeCloseTo(ax, 2)
      expect((state.rates[3] + 2) / 0.001, `y at ${apart}`).toBeCloseTo(ay, 2)
    }
  })

  it('is zero beyond the range, whatever the relative velocity', () => {
    expect(pairAcceleration(GAINS, 9, 9, 20, -20).map(Math.abs)).toEqual([0, 0])
    expect(neighbourWeight(GAINS, 12)).toBe(0)
    expect(neighbourWeight(GAINS, 1)).toBe(1)
  })
})

describe('fieldArrows', () => {
  const arrowAt = (arrows: Float32Array, row: number, column: number) => arrows.subarray((row * 8 + column) * 4, (row * 8 + column) * 4 + 4)

  it('gives one arrow per cell, each in the middle of its cell', () => {
    const arrows = fieldArrows(FLOCK_DEFAULTS, 0, 0, 96, 8)

    expect(arrows.length).toBe(256)
    expect([...arrowAt(arrows, 0, 0).subarray(0, 2)]).toEqual([6, 6])
    expect([...arrowAt(arrows, 7, 7).subarray(0, 2)]).toEqual([90, 90])
  })

  it('points along the line to the agent when nothing moves', () => {
    const arrows = fieldArrows(FLOCK_DEFAULTS, 0, 0, 96, 8)
    for (let row = 0; row < 8; row++)
      for (let column = 0; column < 8; column++) {
        const [x, y, dx, dy] = arrowAt(arrows, row, column)
        expect((x - 48) * dy - (y - 48) * dx, `${row}, ${column}`).toBeCloseTo(0, 3)
      }
  })

  it('gains a part against the relative velocity near the agent, and none beyond the range', () => {
    const still = fieldArrows(FLOCK_DEFAULTS, 0, 0, 96, 8)
    const moving = fieldArrows(FLOCK_DEFAULTS, 20, 0, 96, 8)

    expect(arrowAt(moving, 3, 3)[2]).toBeLessThan(arrowAt(still, 3, 3)[2])
    expect([...arrowAt(moving, 0, 0)]).toEqual([...arrowAt(still, 0, 0)])
  })

  it('never draws an arrow longer than its cell', () => {
    const arrows = fieldArrows({ ...FLOCK_DEFAULTS, repulsion: 20, spacingGain: 10 }, 24, 24, 96, 8)
    for (let at = 0; at < arrows.length; at += 4)
      expect(Math.hypot(arrows[at + 2], arrows[at + 3])).toBeLessThan(12)
  })
})

describe('fieldLevels', () => {
  const SIDE = 97
  const CENTRE = 48
  // The picture reaches 1.25 ranges, so one pixel from the centre is this many pixels of the layer.
  const perPixel = (params: typeof FLOCK_DEFAULTS): number =>
    (1.25 * params.rangeRatio * params.spacing) / CENTRE
  const along = (params: typeof FLOCK_DEFAULTS, distance: number): number =>
    fieldLevels(params, SIDE)[CENTRE * SIDE + CENTRE + Math.round(distance / perPixel(params))]

  it('is highest on the agent and 0 where a neighbour settles', () => {
    expect(along(FLOCK_DEFAULTS, 0)).toBe(255)
    expect(along(FLOCK_DEFAULTS, 10)).toBeLessThan(40)
    expect(along(FLOCK_DEFAULTS, 5)).toBeGreaterThan(along(FLOCK_DEFAULTS, 8))
    expect(along(FLOCK_DEFAULTS, 8)).toBeGreaterThan(along(FLOCK_DEFAULTS, 10))
  })

  it('rises again from the spacing to the range, and is level beyond the range', () => {
    expect(along(FLOCK_DEFAULTS, 12)).toBeGreaterThan(along(FLOCK_DEFAULTS, 10))
    expect(along(FLOCK_DEFAULTS, 14.5)).toBe(along(FLOCK_DEFAULTS, 12.5))
  })

  it('is the same in every direction', () => {
    const levels = fieldLevels(FLOCK_DEFAULTS, SIDE)

    expect(levels[CENTRE * SIDE + CENTRE + 20]).toBe(levels[(CENTRE + 20) * SIDE + CENTRE])
    expect(levels[CENTRE * SIDE + CENTRE + 20]).toBe(levels[(CENTRE - 20) * SIDE + CENTRE])
  })

  it('shows a deeper well beyond the spacing when the attraction is stronger', () => {
    const strong = { ...FLOCK_DEFAULTS, attraction: 20, repulsion: 20, rangeRatio: 2 }
    const weak = { ...strong, attraction: 0.1 }

    expect(along(strong, 30)).toBeGreaterThan(along(weak, 30))
  })
})

describe('step', () => {
  it('keeps the mean velocity when only the spacing term acts', () => {
    const random = seeded(7)
    const state = flock(2, disc(60, 30, 1))
    state.rates.set(Float32Array.from({ length: 120 }, () => random() * 40 - 20))
    const mean = (): number => state.rates.reduce((sum, rate) => sum + rate, 0) / 120
    const before = mean()

    for (let taken = 0; taken < 50; taken++) step(state, { ...NO_GOAL, alignmentGain: 0 }, REST, 0.02)

    expect(mean()).toBeCloseTo(before, 3)
  })

  it('turns an agent toward the mean velocity of its neighbours, however many they are', () => {
    const ONLY_ALIGN = { ...NO_GOAL, spacingGain: 0, alignmentGain: 2 }
    for (const neighbours of [1, 3, 6]) {
      const coordinates = new Float32Array((neighbours + 1) * 2)
      for (let other = 0; other < neighbours; other++) {
        const angle = (other / neighbours) * 2 * Math.PI
        coordinates.set([8 * Math.cos(angle), 8 * Math.sin(angle)], (other + 1) * 2)
      }
      const state = flock(2, coordinates)
      for (let other = 1; other <= neighbours; other++) state.rates.set([4, -2], other * 2)

      step(state, ONLY_ALIGN, REST, 0.001)

      expect(state.rates[0] / 0.001, `${neighbours} neighbours`).toBeCloseTo(2 * 4, 3)
      expect(state.rates[1] / 0.001, `${neighbours} neighbours`).toBeCloseTo(2 * -2, 3)
    }
  })

  it('leaves the velocity of an agent with no neighbour alone', () => {
    const state = pair(40)
    state.rates.set([1, 2, -3, 4])

    step(state, { ...NO_GOAL, spacingGain: 0, alignmentGain: 5 }, REST, 0.02)

    expect([...state.rates]).toEqual([1, 2, -3, 4])
  })

  it('brings the velocities of neighbours together', () => {
    const random = seeded(8)
    const state = flock(2, disc(12, 4, 2))
    state.rates.set(Float32Array.from({ length: 24 }, () => random() * 2 - 1))
    // Each new velocity is a mean of old ones, so the widest gap on an axis cannot grow.
    const gap = (axis: number): number => {
      const along = state.rates.filter((_, at) => at % 2 === axis)
      return Math.max(...along) - Math.min(...along)
    }
    const start = [gap(0), gap(1)]

    for (let taken = 0; taken < 20; taken++) {
      const before = [gap(0), gap(1)]
      step(state, { ...NO_GOAL, spacingGain: 0 }, REST, 0.01)
      expect(gap(0)).toBeLessThanOrEqual(before[0] + 1e-6)
      expect(gap(1)).toBeLessThanOrEqual(before[1] + 1e-6)
    }
    expect(gap(0)).toBeLessThan(start[0])
    expect(gap(1)).toBeLessThan(start[1])
  })

  it('gives the same flock with the grid as with every pair compared', () => {
    const gridded = flock(2, disc(300, 48, 3))
    const compared = flock(2, disc(300, 48, 3))

    for (let taken = 0; taken < 200; taken++) {
      step(gridded, FLOCK_DEFAULTS, REST, 0.02, 'grid')
      step(compared, FLOCK_DEFAULTS, REST, 0.02, 'all')
    }

    const worst = gridded.coordinates.reduce(
      (most, value, at) => Math.max(most, Math.abs(value - compared.coordinates[at])),
      0,
    )
    expect(worst).toBeLessThan(0.01)
  })

  it('moves the first two coordinates alike in two and in three dimensions', () => {
    const flat = flock(2, disc(80, 40, 4))
    const start = disc(80, 40, 4)
    const deep = flock(3, Float32Array.from({ length: 240 }, (_, at) => (at % 3 === 2 ? 5 : start[((at / 3) | 0) * 2 + (at % 3)])))
    const level = goal([500, 400, 5], [0, 0, 0])

    for (let taken = 0; taken < 100; taken++) {
      step(flat, FLOCK_DEFAULTS, level, 0.02)
      step(deep, FLOCK_DEFAULTS, level, 0.02)
    }

    for (let agent = 0; agent < 80; agent++) {
      expect(deep.coordinates[agent * 3]).toBeCloseTo(flat.coordinates[agent * 2], 2)
      expect(deep.coordinates[agent * 3 + 1]).toBeCloseTo(flat.coordinates[agent * 2 + 1], 2)
      expect(deep.coordinates[agent * 3 + 2]).toBe(5)
    }
  })

  it('takes under 50 ms when one agent is a billion pixels away', () => {
    const coordinates = disc(200, 48, 5)
    coordinates[0] = 1e9
    const state = flock(2, coordinates)

    const started = performance.now()
    step(state, FLOCK_DEFAULTS, REST, 0.02)

    expect(performance.now() - started).toBeLessThan(50)
  })
})

describe('advance, with the defaults', () => {
  it('settles the agents at about one spacing from their nearest neighbour', () => {
    const state = flock(2, disc(100, 48, 6))
    for (let frame = 0; frame < 400; frame++) advance(state, FLOCK_DEFAULTS, REST, 0.05)

    let sum = 0
    for (let agent = 0; agent < 100; agent++) {
      let nearest = Infinity
      for (let other = 0; other < 100; other++)
        if (other !== agent)
          nearest = Math.min(
            nearest,
            Math.hypot(
              state.coordinates[other * 2] - state.coordinates[agent * 2],
              state.coordinates[other * 2 + 1] - state.coordinates[agent * 2 + 1],
            ),
          )
      sum += nearest
    }
    expect(sum / 100).toBeGreaterThan(0.8 * FLOCK_DEFAULTS.spacing)
    expect(sum / 100).toBeLessThan(1.1 * FLOCK_DEFAULTS.spacing)
  })

  it('rejoins a goal that moved 240 pixels in 2 seconds, within 3 seconds of its stop', () => {
    const state = flock(2, disc(100, 48, 6))
    const place = [500, 400]
    for (let frame = 0; frame < 40; frame++) {
      place[0] += 6
      advance(state, FLOCK_DEFAULTS, goal(place, [120, 0]), 0.05)
    }
    for (let frame = 0; frame < 60; frame++) advance(state, FLOCK_DEFAULTS, goal(place, [0, 0]), 0.05)

    expect(Math.abs(centre(state)[0] - place[0])).toBeLessThan(5)
    expect(Math.abs(centre(state)[1] - place[1])).toBeLessThan(5)
  })
})

describe('advance, with every parameter at one of its bounds', () => {
  const VARIED = [
    'rangeRatio',
    'softness',
    'attraction',
    'repulsion',
    'plateau',
    'spacingGain',
    'alignmentGain',
    'goalPositionGain',
    'goalVelocityGain',
  ] as const

  const corner = (mask: number): FlockParams => ({
    ...FLOCK_DEFAULTS,
    ...Object.fromEntries(
      VARIED.map((name, bit) => [name, FLOCK_BOUNDS[name][(mask >> bit) & 1 ? 'max' : 'min']]),
    ),
  })

  // One combination in 9: the 512 take 34 s and pass. 9 is odd, so each bound of each parameter is met.
  const STRIDE = 9

  it('keeps every coordinate finite, and keeps a damped flock near its goal', { timeout: 120_000 }, () => {
    for (let mask = 0; mask < 1 << VARIED.length; mask += STRIDE) {
      const params = corner(mask)
      const state = flock(2, disc(100, 52, 3))
      for (let frame = 0; frame < 120; frame++) advance(state, params, REST, 0.05)

      expect(state.coordinates.every(Number.isFinite), `mask ${mask}`).toBe(true)
      // Alignment damps the motion of neighbours relative to each other only; this gain damps all of it.
      if (params.goalVelocityGain > 0)
        expect(farthest(state, [500, 400]), `mask ${mask}`).toBeLessThan(500)
    }
  })
})
