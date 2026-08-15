import type { ComparatorId } from '../types'

/**
 * Ranks one pixel of an RGBA byte buffer: `rgba` is the buffer and `pixel` the
 * pixel's index in it, so its red channel sits at byte `pixel * 4`.
 *
 * Ranking each pixel with a number is how this tool expresses "compare two
 * pixels": the mask ranks every gathered pixel once, and the sort machines then
 * order the sequence by ascending rank, comparing two numbers instead of
 * re-deriving a colour from the buffer on every comparison.
 */
export type PixelRank = (rgba: Uint8ClampedArray, pixel: number) => number

/**
 * Rec. 709 luma of the pixel's colour channels, in the range [0, 255]. Alpha is
 * ignored, so a transparent pixel ranks by the colour it carries.
 */
export const brightness: PixelRank = (rgba, pixel) => {
  const red = pixel * 4
  return 0.2126 * rgba[red] + 0.7152 * rgba[red + 1] + 0.0722 * rgba[red + 2]
}

/** Every comparator the tool offers, under the id its parameter stream carries. */
const COMPARATORS: Record<ComparatorId, PixelRank> = { brightness }

/** The rank function `id` names. */
export const comparatorFor = (id: ComparatorId): PixelRank => COMPARATORS[id]
