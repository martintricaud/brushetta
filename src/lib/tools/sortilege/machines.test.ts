import { describe, expect, it } from 'vitest'
import { pixelsOf } from '../../field/field'
import type { SortMethod } from '../types'
import { brightness } from './comparators'
import { createRun, createSortMachine, loadRun, storeRun } from './machines'
import type { SortRun } from './machines'

const METHODS: SortMethod[] = ['bubble', 'insertion', 'merge']

/**
 * A sequence of grey pixels, one per level, each carrying its starting slot in
 * its alpha channel. `brightness` ignores alpha and returns the grey level, so a
 * level is the pixel's rank and the alpha says where that pixel started, which
 * is how the tests below read a permutation back out of the run.
 */
const sequenceOf = (levels: readonly number[]) => {
  const rgba = new Uint8ClampedArray(levels.length * 4)
  levels.forEach((level, i) => {
    rgba.set([level, level, level, i], i * 4)
  })
  const pixels = pixelsOf(rgba)
  const offsets = Int32Array.from(levels, (_, i) => i)
  const run = createRun()
  loadRun(run, offsets, pixels, brightness)
  return { run, rgba, pixels, offsets }
}

/** The grey levels the run's slots now rank, in slot order. */
const levelsOf = (run: SortRun): number[] =>
  Array.from(run.keys.subarray(0, run.length), (key) => Math.round(key))

/**
 * The starting slot of the pixel now in each slot, read back through the pixel
 * buffer so that the check covers `storeRun` and never depends on how a platform
 * packs the four channels into a word.
 */
const originsOf = ({ run, rgba, pixels, offsets }: ReturnType<typeof sequenceOf>): number[] => {
  storeRun(run, offsets, pixels)
  return Array.from({ length: run.length }, (_, i) => rgba[i * 4 + 3])
}

/** Sorted by level, keeping equal levels in their starting order, as all three machines do. */
const stableOrder = (levels: readonly number[]): number[] =>
  levels.map((_, i) => i).sort((a, b) => levels[a] - levels[b])

/** Steps until the machine reports it is done, with a ceiling so a stuck machine fails loudly. */
const runToCompletion = (method: SortMethod, run: SortRun, budget: number): number => {
  const machine = createSortMachine(method, run)
  let steps = 0
  while (!machine.done) {
    machine.step(budget)
    steps++
    if (steps > 100_000) throw new Error(`${method} did not finish within 100000 steps`)
  }
  return steps
}

const LEVELS = [140, 12, 200, 12, 77, 255, 3, 140, 91, 30, 30, 180]

describe.each(METHODS)('the %s machine', (method) => {
  it('fully orders the sequence when it is given enough steps', () => {
    const sequence = sequenceOf(LEVELS)
    runToCompletion(method, sequence.run, 1_000_000)

    expect(levelsOf(sequence.run)).toEqual([...LEVELS].sort((a, b) => a - b))
    expect(originsOf(sequence)).toEqual(stableOrder(LEVELS))
  })

  it('reaches the same sequence in many small steps as in one unbounded step', () => {
    const oneShot = sequenceOf(LEVELS)
    runToCompletion(method, oneShot.run, 1_000_000)

    const resumed = sequenceOf(LEVELS)
    const steps = runToCompletion(method, resumed.run, 3)

    expect(steps).toBeGreaterThan(1)
    expect(levelsOf(resumed.run)).toEqual(levelsOf(oneShot.run))
    expect(originsOf(resumed)).toEqual(originsOf(oneShot))
  })

  it('is done from the start on a sequence too short to reorder', () => {
    for (const levels of [[], [42]]) {
      const sequence = sequenceOf(levels)
      const machine = createSortMachine(method, sequence.run)
      expect(machine.done).toBe(true)
      machine.step(1000)
      expect(levelsOf(sequence.run)).toEqual(levels)
    }
  })
})

describe('a machine against a reference sort', () => {
  /** Levels chosen with many duplicates, so that an unstable machine would show up. */
  const noisy = Array.from({ length: 64 }, (_, i) => (i * 37) % 8)

  it.each(METHODS)('leaves %s holding the same order as a stable reference sort', (method) => {
    const sequence = sequenceOf(noisy)
    runToCompletion(method, sequence.run, 500)

    expect(levelsOf(sequence.run)).toEqual([...noisy].sort((a, b) => a - b))
    expect(originsOf(sequence)).toEqual(stableOrder(noisy))
  })
})

describe('the operation budget', () => {
  /** Reversed, so every comparison costs a move and progress is easy to bound. */
  const reversed = Array.from({ length: 40 }, (_, i) => 40 - i)

  it.each(['bubble', 'insertion'] as const)(
    'keeps %s within its budget, counted in slots it may have touched',
    (method) => {
      const sequence = sequenceOf(reversed)
      const before = levelsOf(sequence.run)
      const machine = createSortMachine(method, sequence.run)
      const budget = 6

      machine.step(budget)

      const after = levelsOf(sequence.run)
      const changed = after.filter((level, i) => level !== before[i])
      expect(machine.done).toBe(false)
      expect(changed.length).toBeGreaterThan(0)
      expect(changed.length).toBeLessThanOrEqual(budget)
    },
  )

  it('advances merge by a single merge when the budget covers no more', () => {
    const sequence = sequenceOf(reversed)
    const before = levelsOf(sequence.run)
    const machine = createSortMachine('merge', sequence.run)

    machine.step(1)

    const after = levelsOf(sequence.run)
    expect(machine.done).toBe(false)
    expect(after.slice(0, 2)).toEqual([before[1], before[0]])
    expect(after.slice(2)).toEqual(before.slice(2))
  })

  it('leaves a paused sequence holding every pixel exactly once', () => {
    for (const method of METHODS) {
      const sequence = sequenceOf(reversed)
      const machine = createSortMachine(method, sequence.run)
      machine.step(7)

      expect([...originsOf(sequence)].sort((a, b) => a - b)).toEqual(reversed.map((_, i) => i))
    }
  })
})

describe('loadRun', () => {
  it('ranks each masked pixel by brightness and carries the pixel itself along', () => {
    const rgba = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255, 255, 0, 0, 255])
    const pixels = pixelsOf(rgba)
    const run = createRun()

    loadRun(run, Int32Array.from([2, 0]), pixels, brightness)

    expect(run.length).toBe(2)
    expect(run.keys[0]).toBeCloseTo(0.2126 * 255, 5)
    expect(run.keys[1]).toBeCloseTo(255, 5)
    expect(run.values[0]).toBe(pixels.words[2])
    expect(run.values[1]).toBe(pixels.words[0])
  })

  it('reuses its buffers when a later gather is no longer than an earlier one', () => {
    const long = sequenceOf(LEVELS)
    const keys = long.run.keys
    const values = long.run.values

    const short = sequenceOf(LEVELS.slice(0, 4))
    loadRun(long.run, short.offsets, short.pixels, brightness)

    expect(long.run.keys).toBe(keys)
    expect(long.run.values).toBe(values)
    expect(long.run.length).toBe(4)
    expect(levelsOf(long.run)).toEqual(LEVELS.slice(0, 4))
  })
})
