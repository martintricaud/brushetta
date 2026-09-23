/** Identifies the function that ranks a pixel. */
export type RankId = 'brightness' | 'hue' | 'saturation' | 'red' | 'green' | 'blue'

/**
 * Ranks one pixel of an RGBA byte buffer: `rgba` is the buffer and `pixel` the
 * pixel's index in it, so its red channel sits at byte `pixel * 4`.
 *
 * Ranking each pixel with a number is how this tool expresses "compare two
 * pixels": the mask ranks every gathered pixel once, and the steppers then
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

/**
 * The pixel's three colour channels as bytes, each in the range [0, 255], in
 * red, green, blue order. Alpha is left out, so the ranks below all agree with
 * `brightness` in ranking a transparent pixel by the colour it carries.
 */
const channels = (rgba: Uint8ClampedArray, pixel: number): [number, number, number] => {
  const first = pixel * 4
  return [rgba[first], rgba[first + 1], rgba[first + 2]]
}

/** The pixel's red channel byte, in the range [0, 255]. */
export const red: PixelRank = (rgba, pixel) => rgba[pixel * 4]

/** The pixel's green channel byte, in the range [0, 255]. */
export const green: PixelRank = (rgba, pixel) => rgba[pixel * 4 + 1]

/** The pixel's blue channel byte, in the range [0, 255]. */
export const blue: PixelRank = (rgba, pixel) => rgba[pixel * 4 + 2]

/**
 * HSV saturation of the pixel's colour, in the range [0, 1]: how far the colour
 * is from grey, as the spread between its highest and lowest channel measured
 * against the highest. A grey pixel ranks 0, and black ranks 0 as well, since it
 * has no highest channel to measure against.
 */
export const saturation: PixelRank = (rgba, pixel) => {
  const [redByte, greenByte, blueByte] = channels(rgba, pixel)
  const max = Math.max(redByte, greenByte, blueByte)
  const min = Math.min(redByte, greenByte, blueByte)
  return max === 0 ? 0 : (max - min) / max
}

/**
 * HSV hue of the pixel's colour in degrees, in the range [0, 360): 0 for red,
 * 120 for green, 240 for blue. An achromatic pixel, one whose three channels are
 * equal, has no hue at all and ranks 0.
 *
 * Hue is circular, so ordering pixels by it is not continuous: red sits at both
 * ends of the range, and a gradient crossing 360° sorts into a visible seam.
 * That is a property of the quantity, not a defect of this function.
 */
export const hue: PixelRank = (rgba, pixel) => {
  const [redByte, greenByte, blueByte] = channels(rgba, pixel)
  const max = Math.max(redByte, greenByte, blueByte)
  const min = Math.min(redByte, greenByte, blueByte)
  const chroma = max - min
  if (chroma === 0) return 0

  /**
   * Which sixth of the colour wheel the pixel falls in, plus how far across that
   * sixth it sits: the two channels that are not the highest say which way the
   * colour leans, and the leading channel says where the sixth starts. Adding 6
   * before the modulo brings the one negative case, a red-leading colour whose
   * blue exceeds its green, back into [0, 6).
   */
  const sixths =
    max === redByte ? (greenByte - blueByte) / chroma
    : max === greenByte ? (blueByte - redByte) / chroma + 2
    : (redByte - greenByte) / chroma + 4
  return 60 * ((sixths + 6) % 6)
}

/** Every rank the tool offers, under the id its parameter stream carries. */
const RANKS: Record<RankId, PixelRank> = {
  brightness,
  hue,
  saturation,
  red,
  green,
  blue,
}

/** The rank function `id` names. */
export const rankFor = (id: RankId): PixelRank => RANKS[id]
