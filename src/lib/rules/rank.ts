export type RankId = 'brightness' | 'hue' | 'saturation' | 'red' | 'green' | 'blue'

// No rank reads alpha.
export type PixelRank = (rgba: Uint8ClampedArray, pixel: number) => number

export const brightness: PixelRank = (rgba, pixel) => {
  const red = pixel * 4
  return 0.2126 * rgba[red] + 0.7152 * rgba[red + 1] + 0.0722 * rgba[red + 2]
}

const channels = (rgba: Uint8ClampedArray, pixel: number): [number, number, number] => {
  const first = pixel * 4
  return [rgba[first], rgba[first + 1], rgba[first + 2]]
}

export const red: PixelRank = (rgba, pixel) => rgba[pixel * 4]

export const green: PixelRank = (rgba, pixel) => rgba[pixel * 4 + 1]

export const blue: PixelRank = (rgba, pixel) => rgba[pixel * 4 + 2]

export const saturation: PixelRank = (rgba, pixel) => {
  const [redByte, greenByte, blueByte] = channels(rgba, pixel)
  const max = Math.max(redByte, greenByte, blueByte)
  const min = Math.min(redByte, greenByte, blueByte)
  return max === 0 ? 0 : (max - min) / max
}

/** Hue wraps, so a gradient crossing 360° sorts into a seam. */
export const hue: PixelRank = (rgba, pixel) => {
  const [redByte, greenByte, blueByte] = channels(rgba, pixel)
  const max = Math.max(redByte, greenByte, blueByte)
  const min = Math.min(redByte, greenByte, blueByte)
  const chroma = max - min
  if (chroma === 0) return 0

  // A red-leading colour can go negative, hence the +6.
  const sixths =
    max === redByte ? (greenByte - blueByte) / chroma
    : max === greenByte ? (blueByte - redByte) / chroma + 2
    : (redByte - greenByte) / chroma + 4
  return 60 * ((sixths + 6) % 6)
}

const RANKS: Record<RankId, PixelRank> = {
  brightness,
  hue,
  saturation,
  red,
  green,
  blue,
}

export const rankFor = (id: RankId): PixelRank => RANKS[id]
