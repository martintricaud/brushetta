import { describe, expect, it } from 'vitest'
import { smudge, smudger } from './smudge'

const WIDTH = 60
const HEIGHT = 40

/** Every pixel holds a different opaque colour. */
const distinct = (): Uint32Array =>
  Uint32Array.from({ length: WIDTH * HEIGHT }, (_, at) => (0xff000000 | (at * 2654435761)) >>> 0)

const at = (x: number, y: number): number => y * WIDTH + x

const once = (words: Uint32Array, moves: number[][], span: number) =>
  smudge(
    smudger(WIDTH, HEIGHT),
    words,
    Float32Array.from(moves.flatMap(([fromX, fromY]) => [fromX, fromY])),
    Float32Array.from(moves.flatMap(([, , toX, toY]) => [toX, toY])),
    2,
    span,
  )

describe('smudge', () => {
  it('carries the pixels across the start of a move along the move', () => {
    const before = distinct()
    const words = distinct()

    once(words, [[5, 10, 15, 10]], 7)

    for (let y = 0; y < HEIGHT; y++)
      for (let x = 0; x < WIDTH; x++) {
        const carried = y >= 7 && y <= 13 && x >= 6 && x <= 15
        expect(words[at(x, y)], `(${x}, ${y})`).toBe(before[carried ? at(5, y) : at(x, y)])
      }
  })

  it('leaves no pixel of the band unwritten, in 20 directions', () => {
    const MARK = 0xff336699
    for (let turn = 0; turn < 20; turn++) {
      const angle = (turn / 20) * Math.PI * 2
      const [alongX, alongY] = [Math.cos(angle), Math.sin(angle)]
      const big = 160
      const state = smudger(big, big)
      const words = new Uint32Array(big * big)
      const inBand = (x: number, y: number) => ({
        along: (x - 80) * alongX + (y - 80) * alongY,
        across: Math.abs(-(x - 80) * alongY + (y - 80) * alongX),
      })
      for (let y = 0; y < big; y++)
        for (let x = 0; x < big; x++) {
          const { along, across } = inBand(x, y)
          if (Math.abs(along) <= 2 && across <= 14) words[y * big + x] = MARK
        }

      for (let frame = 0; frame < 20; frame++)
        smudge(
          state,
          words,
          Float32Array.of(80 + frame * 2 * alongX, 80 + frame * 2 * alongY),
          Float32Array.of(80 + (frame + 1) * 2 * alongX, 80 + (frame + 1) * 2 * alongY),
          2,
          24,
        )

      let unwritten = 0
      for (let y = 0; y < big; y++)
        for (let x = 0; x < big; x++) {
          const { along, across } = inBand(x, y)
          if (along > 2 && along < 38 && across < 9.5 && words[y * big + x] !== MARK) unwritten++
        }
      expect(unwritten, `direction ${turn}`).toBe(0)
    }
  })

  it('gives the same pixels whichever agent is listed first', () => {
    const one = distinct()
    const other = distinct()
    const crossing = [
      [10, 20, 30, 22],
      [20, 10, 22, 30],
    ]

    once(one, crossing, 9)
    once(other, [crossing[1], crossing[0]], 9)

    expect(one).toEqual(other)
  })

  it('gives a pixel written by two agents the mean of the two colours', () => {
    const before = distinct()
    const words = distinct()

    once(
      words,
      [
        [5, 10, 10, 10],
        [8, 5, 8, 10],
      ],
      1,
    )

    const [first, second] = [before[at(5, 10)], before[at(8, 5)]]
    const mean = (shift: number): number =>
      Math.round((((first >>> shift) & 255) + ((second >>> shift) & 255)) / 2)
    expect(words[at(8, 10)]).toBe(((mean(24) << 24) | (mean(16) << 16) | (mean(8) << 8) | mean(0)) >>> 0)
    expect(words[at(7, 10)]).toBe(first)
    expect(words[at(8, 7)]).toBe(second)
  })

  it('changes nothing for an agent that did not move', () => {
    const words = distinct()

    expect(once(words, [[20, 20, 20, 20]], 9)).toEqual({ x: 0, y: 0, width: 0, height: 0 })
    expect(words).toEqual(distinct())
  })

  it('writes only inside the layer when a move leaves it', () => {
    const before = distinct()
    const words = distinct()

    once(words, [[3, 10, -9, 10]], 1)
    once(words, [[1e9, 1e9, 2e9, 2e9]], 5)
    once(words, [[Number.NaN, 5, 8, 5]], 5)

    for (let y = 0; y < HEIGHT; y++)
      for (let x = 0; x < WIDTH; x++)
        expect(words[at(x, y)]).toBe(before[y === 10 && x <= 2 ? at(3, 10) : at(x, y)])
  })

  it('returns a region that holds every changed pixel', () => {
    const before = distinct()
    const words = distinct()

    const region = once(words, [[12, 8, 30, 25]], 5)

    expect(region.width).toBeGreaterThan(0)
    for (let y = 0; y < HEIGHT; y++)
      for (let x = 0; x < WIDTH; x++)
        if (words[at(x, y)] !== before[at(x, y)]) {
          expect(x).toBeGreaterThanOrEqual(region.x)
          expect(x).toBeLessThan(region.x + region.width)
          expect(y).toBeGreaterThanOrEqual(region.y)
          expect(y).toBeLessThan(region.y + region.height)
        }
  })
})
