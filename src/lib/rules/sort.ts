import type { Pixels } from '../field/field'
import type { PixelRank } from './rank'

export type SortMethod = 'bubble' | 'insertion' | 'merge'

/**
 * Slot `i` holds the pixel `values[i]` ranked `keys[i]`, and both arrays are
 * reordered together. `length` is the slots in use; the buffers keep the
 * longest length seen.
 */
export interface Sequence {
  length: number
  keys: Float64Array
  values: Uint32Array
  auxKeys: Float64Array
  auxValues: Uint32Array
}

export const createSequence = (): Sequence => ({
  length: 0,
  keys: new Float64Array(0),
  values: new Uint32Array(0),
  auxKeys: new Float64Array(0),
  auxValues: new Uint32Array(0),
})

export const loadSequence = (
  sequence: Sequence,
  offsets: Int32Array,
  pixels: Pixels,
  rank: PixelRank,
): void => {
  const length = offsets.length
  if (sequence.keys.length < length) {
    sequence.keys = new Float64Array(length)
    sequence.values = new Uint32Array(length)
  }
  sequence.length = length
  const { keys, values } = sequence
  const { rgba, words } = pixels
  for (let i = 0; i < length; i++) {
    const pixel = offsets[i]
    keys[i] = rank(rgba, pixel)
    values[i] = words[pixel]
  }
}

export const storeSequence = (sequence: Sequence, offsets: Int32Array, pixels: Pixels): void => {
  const { values, length } = sequence
  const { words } = pixels
  for (let i = 0; i < length; i++) words[offsets[i]] = values[i]
}

/** A sort that pauses between frames; every pause leaves a permutation of the gathered pixels. */
export interface Stepper {
  /** Spends about `budget` comparisons and writes, then returns. */
  step(budget: number): void
  readonly done: boolean
}

const bubble = (sequence: Sequence): Stepper => {
  let limit = sequence.length - 1
  let j = 0
  let swapped = false

  return {
    get done() {
      return limit <= 0
    },
    step(budget) {
      const { keys, values } = sequence
      let ops = 0
      while (ops < budget && limit > 0) {
        ops++
        if (keys[j] > keys[j + 1]) {
          const key = keys[j]
          keys[j] = keys[j + 1]
          keys[j + 1] = key
          const value = values[j]
          values[j] = values[j + 1]
          values[j + 1] = value
          swapped = true
          ops++
        }
        j++
        if (j >= limit) {
          limit = swapped ? limit - 1 : 0
          j = 0
          swapped = false
        }
      }
    },
  }
}

const insertion = (sequence: Sequence): Stepper => {
  let i = 1
  let j = 0
  let holding = false
  let heldKey = 0
  let heldValue = 0

  return {
    get done() {
      return !holding && i >= sequence.length
    },
    step(budget) {
      const { keys, values } = sequence
      const length = sequence.length
      let ops = 0
      while (ops < budget) {
        if (!holding) {
          if (i >= length) break
          heldKey = keys[i]
          heldValue = values[i]
          j = i - 1
          holding = true
          ops++
          continue
        }
        if (j >= 0 && keys[j] > heldKey) {
          keys[j + 1] = keys[j]
          values[j + 1] = values[j]
          j--
          ops += 2
          continue
        }
        keys[j + 1] = heldKey
        values[j + 1] = heldValue
        i++
        holding = false
        ops++
      }
      if (holding) {
        keys[j + 1] = heldKey
        values[j + 1] = heldValue
      }
    },
  }
}

const ensureAux = (sequence: Sequence): void => {
  if (sequence.auxKeys.length >= sequence.length) return
  sequence.auxKeys = new Float64Array(sequence.keys.length)
  sequence.auxValues = new Uint32Array(sequence.values.length)
}

/** Returns the cost: three operations per slot. */
const mergeRange = (sequence: Sequence, lo: number, mid: number, hi: number): number => {
  const { keys, values, auxKeys, auxValues } = sequence
  let left = lo
  let right = mid
  let out = lo
  while (left < mid && right < hi) {
    if (keys[left] <= keys[right]) {
      auxKeys[out] = keys[left]
      auxValues[out] = values[left]
      left++
    } else {
      auxKeys[out] = keys[right]
      auxValues[out] = values[right]
      right++
    }
    out++
  }
  while (left < mid) {
    auxKeys[out] = keys[left]
    auxValues[out] = values[left]
    left++
    out++
  }
  while (right < hi) {
    auxKeys[out] = keys[right]
    auxValues[out] = values[right]
    right++
    out++
  }
  for (let i = lo; i < hi; i++) {
    keys[i] = auxKeys[i]
    values[i] = auxValues[i]
  }
  return (hi - lo) * 3
}

const merge = (sequence: Sequence): Stepper => {
  let width = 1
  let lo = 0

  return {
    get done() {
      return width >= sequence.length
    },
    step(budget) {
      const length = sequence.length
      if (width >= length) return
      ensureAux(sequence)
      let ops = 0
      while (ops < budget && width < length) {
        const mid = Math.min(lo + width, length)
        const hi = Math.min(lo + 2 * width, length)
        if (mid < hi) ops += mergeRange(sequence, lo, mid, hi)
        lo += 2 * width
        if (lo >= length) {
          width *= 2
          lo = 0
        }
      }
    },
  }
}

const STEPPERS: Record<SortMethod, (sequence: Sequence) => Stepper> = { bubble, insertion, merge }

export const createStepper = (method: SortMethod, sequence: Sequence): Stepper =>
  STEPPERS[method](sequence)
