import { Region } from './surface'

export const smudger = (width: number, height: number) => ({
  width,
  height,
  red: new Uint32Array(width * height),
  green: new Uint32Array(width * height),
  blue: new Uint32Array(width * height),
  alpha: new Uint32Array(width * height),
  writes: new Uint16Array(width * height),
  touched: new Int32Array(1 << 12),
  count: 0,
})

export type Smudger = ReturnType<typeof smudger>

// A step of 1 leaves 810 of 14 349 pixels unwritten on oblique paths.
const STEP = 0.5

const write = (state: Smudger, at: number, word: number): void => {
  if (state.writes[at]++ === 0) {
    if (state.count === state.touched.length) {
      const grown = new Int32Array(state.touched.length * 2)
      grown.set(state.touched)
      state.touched = grown
    }
    state.touched[state.count++] = at
  }
  state.red[at] += word & 255
  state.green[at] += (word >>> 8) & 255
  state.blue[at] += (word >>> 16) & 255
  state.alpha[at] += word >>> 24
}

/** Reads the segment across the start of the move and writes it along the move. */
const sweep = (
  state: Smudger,
  words: Uint32Array,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  span: number,
): void => {
  const { width, height } = state
  const alongX = toX - fromX
  const alongY = toY - fromY
  const length = Math.hypot(alongX, alongY)
  if (!(length > 0 && length < width + height)) return
  const acrossX = -alongY / length
  const acrossY = alongX / length
  const half = (span - 1) / 2
  const steps = Math.ceil(length / STEP)
  for (let offset = -half; offset <= half; offset += STEP) {
    const startX = fromX + offset * acrossX
    const startY = fromY + offset * acrossY
    const sourceX = Math.round(startX)
    const sourceY = Math.round(startY)
    if (sourceX < 0 || sourceX >= width || sourceY < 0 || sourceY >= height) continue
    const word = words[sourceY * width + sourceX]
    for (let taken = 1; taken <= steps; taken++) {
      const x = Math.round(startX + (taken / steps) * alongX)
      const y = Math.round(startY + (taken / steps) * alongY)
      if (x < 0 || x >= width || y < 0 || y >= height) continue
      write(state, y * width + x, word)
    }
  }
}

/** The mean of the writes: the order of the agents has no effect. */
const settle = (state: Smudger, words: Uint32Array): Region => {
  const { width, red, green, blue, alpha, writes, touched } = state
  if (state.count === 0) return Region.empty
  let left = Infinity
  let right = -Infinity
  let top = Infinity
  let bottom = -Infinity
  for (let index = 0; index < state.count; index++) {
    const at = touched[index]
    const share = 1 / writes[at]
    words[at] =
      ((Math.round(alpha[at] * share) << 24) |
        (Math.round(blue[at] * share) << 16) |
        (Math.round(green[at] * share) << 8) |
        Math.round(red[at] * share)) >>>
      0
    red[at] = green[at] = blue[at] = alpha[at] = writes[at] = 0
    const x = at % width
    const y = (at - x) / width
    if (x < left) left = x
    if (x > right) right = x
    if (y < top) top = y
    if (y > bottom) bottom = y
  }
  state.count = 0
  return { x: left, y: top, width: right - left + 1, height: bottom - top + 1 }
}

/** Every agent reads the pixels of before the call. */
export const smudge = (
  state: Smudger,
  words: Uint32Array,
  before: Float32Array,
  after: Float32Array,
  dimension: number,
  span: number,
): Region => {
  for (let at = 0; at + 1 < before.length; at += dimension)
    sweep(state, words, before[at], before[at + 1], after[at], after[at + 1], span)
  return settle(state, words)
}
