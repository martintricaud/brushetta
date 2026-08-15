import type { SortMethod } from '../types'
import type { PixelRank } from './comparators'

/**
 * One pixel buffer seen two ways at once: `rgba` reads a pixel's channels, which
 * is what ranking needs, and `words` moves a whole pixel in a single assignment,
 * which is what sorting needs. Both views share one buffer, so a write through
 * `words` is visible through `rgba`.
 */
export interface PixelView {
  readonly rgba: Uint8ClampedArray
  readonly words: Uint32Array
}

/**
 * Builds both views over `rgba`, which is normally the `data` of an `ImageData`
 * read back from the canvas. The words carry the four channels in whatever order
 * the platform packs them; nothing here interprets a word, it only moves it.
 */
export const viewPixels = (rgba: Uint8ClampedArray): PixelView => ({
  rgba,
  words: new Uint32Array(rgba.buffer, rgba.byteOffset, rgba.length >> 2),
})

/**
 * The slots a sort machine reorders: `keys[i]` ranks the pixel in slot `i` and
 * `values[i]` is that pixel packed as one word. The two arrays are always
 * reordered together, so the ranks stay attached to their pixels.
 *
 * The buffers are reused across re-gathers, and `length` says how many slots the
 * current sequence uses; the arrays stay as long as the longest sequence seen so
 * far. Re-gathering happens on every pointer move while the tool is engaged, so
 * this reuse is what keeps a moving mask from allocating per frame.
 */
export interface SortRun {
  length: number
  keys: Float64Array
  values: Uint32Array
  /**
   * Where a merge assembles its result before copying it back. Stays empty until
   * a merge machine asks for it, so the two in-place methods never pay for it.
   */
  auxKeys: Float64Array
  auxValues: Uint32Array
}

/** Builds an empty run, whose buffers `loadRun` grows on demand. */
export const createRun = (): SortRun => ({
  length: 0,
  keys: new Float64Array(0),
  values: new Uint32Array(0),
  auxKeys: new Float64Array(0),
  auxValues: new Uint32Array(0),
})

/**
 * Fills `run` with the pixels `offsets` names inside `pixels`, ranking each one
 * with `rank`. The buffers grow when the new sequence is longer than any
 * previous one and are reused otherwise.
 */
export const loadRun = (
  run: SortRun,
  offsets: Int32Array,
  pixels: PixelView,
  rank: PixelRank,
): void => {
  const length = offsets.length
  if (run.keys.length < length) {
    run.keys = new Float64Array(length)
    run.values = new Uint32Array(length)
  }
  run.length = length
  const { keys, values } = run
  const { rgba, words } = pixels
  for (let i = 0; i < length; i++) {
    const pixel = offsets[i]
    keys[i] = rank(rgba, pixel)
    values[i] = words[pixel]
  }
}

/**
 * Writes the run's slots back into the pixels `offsets` names, so that slot `i`
 * lands on the `i`-th masked pixel in row-major order. The sequence may be
 * partly sorted: this is what makes sorting progress visible.
 */
export const storeRun = (run: SortRun, offsets: Int32Array, pixels: PixelView): void => {
  const { values, length } = run
  const { words } = pixels
  for (let i = 0; i < length; i++) words[offsets[i]] = values[i]
}

/** A sort that can be paused and resumed between frames. */
export interface SortMachine {
  /**
   * Orders the run a little further, spending about `budget` elementary
   * operations (comparisons plus writes) before returning. A later call
   * continues where this one stopped, and the sequence any number of calls
   * arrives at is the one a single unbounded call would produce.
   */
  step(budget: number): void
  /** True once the sequence is fully ordered, after which `step` does nothing. */
  readonly done: boolean
}

/**
 * Bubble sort, swapping slots in place. It pauses between any two comparisons,
 * so the sequence it leaves behind is always a permutation of the gathered
 * pixels.
 */
const bubble = (run: SortRun): SortMachine => {
  /** Everything from this slot up is already in its final place. */
  let limit = run.length - 1
  /** The slot being compared with its neighbour. */
  let j = 0
  /** Whether this pass has moved anything; a pass without a swap ends the sort. */
  let swapped = false

  return {
    get done() {
      return limit <= 0
    },
    step(budget) {
      const { keys, values } = run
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

/**
 * Insertion sort, shifting the ordered prefix up in place to open a slot for the
 * value it holds. When the budget runs out mid-insertion the held value is
 * parked in the slot the shifting has opened, so that here too every paused
 * sequence is a permutation of the gathered pixels.
 */
const insertion = (run: SortRun): SortMachine => {
  /** The first slot not yet inserted into the ordered prefix. */
  let i = 1
  /** The slot being compared with the held value. */
  let j = 0
  /** Whether a value has been lifted out of the sequence and not yet placed. */
  let holding = false
  let heldKey = 0
  let heldValue = 0

  return {
    get done() {
      return !holding && i >= run.length
    },
    step(budget) {
      const { keys, values } = run
      const length = run.length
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

/** Grows the auxiliary buffers to the size of the run's own, the first time a merge needs them. */
const ensureAux = (run: SortRun): void => {
  if (run.auxKeys.length >= run.length) return
  run.auxKeys = new Float64Array(run.keys.length)
  run.auxValues = new Uint32Array(run.values.length)
}

/**
 * Merges the two ordered ranges [lo, mid) and [mid, hi) into the auxiliary
 * arrays, then copies the result back over the same range. Returns what the
 * merge cost: one comparison and one auxiliary write per slot, plus one write
 * per slot to copy back.
 */
const mergeRange = (run: SortRun, lo: number, mid: number, hi: number): number => {
  const { keys, values, auxKeys, auxValues } = run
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

/**
 * Bottom-up merge sort: it merges neighbouring ordered runs of width 1, then 2,
 * then 4, and so on. Each merge copies its result back before the next one
 * starts, so the sequence between merges is always a permutation of the gathered
 * pixels and the sort stays visible as it advances. One merge is therefore the
 * smallest step it can take, and a step overshoots its budget by at most the
 * cost of the merge it was in the middle of starting.
 */
const merge = (run: SortRun): SortMachine => {
  /** The width of the ordered runs the current pass merges pairwise. */
  let width = 1
  /** Where the next merge of this pass starts. */
  let lo = 0

  return {
    get done() {
      return width >= run.length
    },
    step(budget) {
      const length = run.length
      if (width >= length) return
      ensureAux(run)
      let ops = 0
      while (ops < budget && width < length) {
        const mid = Math.min(lo + width, length)
        const hi = Math.min(lo + 2 * width, length)
        // A trailing run with no partner is already in place.
        if (mid < hi) ops += mergeRange(run, lo, mid, hi)
        lo += 2 * width
        if (lo >= length) {
          width *= 2
          lo = 0
        }
      }
    },
  }
}

const MACHINES: Record<SortMethod, (run: SortRun) => SortMachine> = { bubble, insertion, merge }

/** Builds the machine `method` names over `run`, starting from an unsorted sequence. */
export const createSortMachine = (method: SortMethod, run: SortRun): SortMachine =>
  MACHINES[method](run)
