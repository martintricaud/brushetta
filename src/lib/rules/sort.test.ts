import { describe, expect, it } from 'vitest'
import { pixelsOf } from '../field/field'
import { brightness } from './rank'
import { createSequence, createStepper, loadSequence, storeSequence } from './sort'
import type { Sequence, SortMethod } from './sort'

const METHODS: SortMethod[] = ['bubble', 'insertion', 'merge']

/**
 * A sequence of grey pixels, one per level, each carrying its starting slot in
 * its alpha channel. `brightness` ignores alpha and returns the grey level, so a
 * level is the pixel's rank and the alpha says where that pixel started, which
 * is how the tests below read a permutation back out of the sequence.
 */
const sequenceOf = (levels: readonly number[]) => {
  const rgba = new Uint8ClampedArray(levels.length * 4)
  levels.forEach((level, i) => {
    rgba.set([level, level, level, i], i * 4)
  })
  const pixels = pixelsOf(rgba)
  const offsets = Int32Array.from(levels, (_, i) => i)
  const sequence = createSequence()
  loadSequence(sequence, offsets, pixels, brightness)
  return { sequence, rgba, pixels, offsets }
}

/** The grey levels the sequence's slots now rank, in slot order. */
const levelsOf = (sequence: Sequence): number[] =>
  Array.from(sequence.keys.subarray(0, sequence.length), (key) => Math.round(key))

/**
 * The starting slot of the pixel now in each slot, read back through the pixel
 * buffer so that the check covers `storeSequence` and never depends on how a
 * platform packs the four channels into a word.
 */
const originsOf = ({ sequence, rgba, pixels, offsets }: ReturnType<typeof sequenceOf>): number[] => {
  storeSequence(sequence, offsets, pixels)
  return Array.from({ length: sequence.length }, (_, i) => rgba[i * 4 + 3])
}

/** Sorted by level, keeping equal levels in their starting order, as all three steppers do. */
const stableOrder = (levels: readonly number[]): number[] =>
  levels.map((_, i) => i).sort((a, b) => levels[a] - levels[b])

/** Steps until the stepper reports it is done, with a ceiling so a stuck stepper fails loudly. */
const stepToCompletion = (method: SortMethod, sequence: Sequence, budget: number): number => {
  const stepper = createStepper(method, sequence)
  let steps = 0
  while (!stepper.done) {
    stepper.step(budget)
    steps++
    if (steps > 100_000) throw new Error(`${method} did not finish within 100000 steps`)
  }
  return steps
}

const LEVELS = [140, 12, 200, 12, 77, 255, 3, 140, 91, 30, 30, 180]

describe.each(METHODS)('the %s stepper', (method) => {
  it('fully orders the sequence when it is given enough steps', () => {
    const fixture = sequenceOf(LEVELS)
    stepToCompletion(method, fixture.sequence, 1_000_000)

    expect(levelsOf(fixture.sequence)).toEqual([...LEVELS].sort((a, b) => a - b))
    expect(originsOf(fixture)).toEqual(stableOrder(LEVELS))
  })

  it('reaches the same sequence in many small steps as in one unbounded step', () => {
    const oneShot = sequenceOf(LEVELS)
    stepToCompletion(method, oneShot.sequence, 1_000_000)

    const resumed = sequenceOf(LEVELS)
    const steps = stepToCompletion(method, resumed.sequence, 3)

    expect(steps).toBeGreaterThan(1)
    expect(levelsOf(resumed.sequence)).toEqual(levelsOf(oneShot.sequence))
    expect(originsOf(resumed)).toEqual(originsOf(oneShot))
  })

  it('is done from the start on a sequence too short to reorder', () => {
    for (const levels of [[], [42]]) {
      const fixture = sequenceOf(levels)
      const stepper = createStepper(method, fixture.sequence)
      expect(stepper.done).toBe(true)
      stepper.step(1000)
      expect(levelsOf(fixture.sequence)).toEqual(levels)
    }
  })
})

describe('a stepper against a reference sort', () => {
  /** Levels chosen with many duplicates, so that an unstable stepper would show up. */
  const noisy = Array.from({ length: 64 }, (_, i) => (i * 37) % 8)

  it.each(METHODS)('leaves %s holding the same order as a stable reference sort', (method) => {
    const fixture = sequenceOf(noisy)
    stepToCompletion(method, fixture.sequence, 500)

    expect(levelsOf(fixture.sequence)).toEqual([...noisy].sort((a, b) => a - b))
    expect(originsOf(fixture)).toEqual(stableOrder(noisy))
  })
})

describe('the operation budget', () => {
  /** Reversed, so every comparison costs a move and progress is easy to bound. */
  const reversed = Array.from({ length: 40 }, (_, i) => 40 - i)

  it.each(['bubble', 'insertion'] as const)(
    'keeps %s within its budget, counted in slots it may have touched',
    (method) => {
      const fixture = sequenceOf(reversed)
      const before = levelsOf(fixture.sequence)
      const stepper = createStepper(method, fixture.sequence)
      const budget = 6

      stepper.step(budget)

      const after = levelsOf(fixture.sequence)
      const changed = after.filter((level, i) => level !== before[i])
      expect(stepper.done).toBe(false)
      expect(changed.length).toBeGreaterThan(0)
      expect(changed.length).toBeLessThanOrEqual(budget)
    },
  )

  it('advances merge by a single merge when the budget covers no more', () => {
    const fixture = sequenceOf(reversed)
    const before = levelsOf(fixture.sequence)
    const stepper = createStepper('merge', fixture.sequence)

    stepper.step(1)

    const after = levelsOf(fixture.sequence)
    expect(stepper.done).toBe(false)
    expect(after.slice(0, 2)).toEqual([before[1], before[0]])
    expect(after.slice(2)).toEqual(before.slice(2))
  })

  it('leaves a paused sequence holding every pixel exactly once', () => {
    for (const method of METHODS) {
      const fixture = sequenceOf(reversed)
      const stepper = createStepper(method, fixture.sequence)
      stepper.step(7)

      expect([...originsOf(fixture)].sort((a, b) => a - b)).toEqual(reversed.map((_, i) => i))
    }
  })
})

describe('loadSequence', () => {
  it('ranks each masked pixel by brightness and carries the pixel itself along', () => {
    const rgba = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255, 255, 0, 0, 255])
    const pixels = pixelsOf(rgba)
    const sequence = createSequence()

    loadSequence(sequence, Int32Array.from([2, 0]), pixels, brightness)

    expect(sequence.length).toBe(2)
    expect(sequence.keys[0]).toBeCloseTo(0.2126 * 255, 5)
    expect(sequence.keys[1]).toBeCloseTo(255, 5)
    expect(sequence.values[0]).toBe(pixels.words[2])
    expect(sequence.values[1]).toBe(pixels.words[0])
  })

  it('reuses its buffers when a later gather is no longer than an earlier one', () => {
    const long = sequenceOf(LEVELS)
    const keys = long.sequence.keys
    const values = long.sequence.values

    const short = sequenceOf(LEVELS.slice(0, 4))
    loadSequence(long.sequence, short.offsets, short.pixels, brightness)

    expect(long.sequence.keys).toBe(keys)
    expect(long.sequence.values).toBe(values)
    expect(long.sequence.length).toBe(4)
    expect(levelsOf(long.sequence)).toEqual(LEVELS.slice(0, 4))
  })
})
