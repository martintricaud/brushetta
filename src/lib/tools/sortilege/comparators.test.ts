import { describe, expect, it } from 'vitest'
import type { ComparatorId } from '../types'
import { blue, brightness, comparatorFor, green, hue, red, saturation } from './comparators'

/**
 * An RGBA buffer holding the pixels given, in order. A rank takes the whole
 * buffer and an index into it, so every test that cares about the index builds a
 * buffer of more than one pixel: a rank that ignored its index would still pass
 * on a one-pixel buffer.
 */
const buffer = (...pixels: [number, number, number, number][]): Uint8ClampedArray =>
  new Uint8ClampedArray(pixels.flat())

/** An opaque pixel of the colour given, for a buffer built by `buffer`. */
const opaque = (r: number, g: number, b: number): [number, number, number, number] => [r, g, b, 255]

/**
 * Every comparator id, as a record keyed by the type: adding a seventh
 * comparator stops this file compiling until the test below covers it too, the
 * same mechanism the panel's record of labels uses.
 */
const ALL_IDS: Record<ComparatorId, true> = {
  brightness: true,
  hue: true,
  saturation: true,
  red: true,
  green: true,
  blue: true,
}
const ids = Object.keys(ALL_IDS) as ComparatorId[]

describe('comparatorFor', () => {
  it('returns a rank function for every comparator id', () => {
    for (const id of ids) expect(typeof comparatorFor(id)).toBe('function')
  })

  it('returns the rank each id names, so no id is registered against another rank', () => {
    expect(comparatorFor('brightness')).toBe(brightness)
    expect(comparatorFor('hue')).toBe(hue)
    expect(comparatorFor('saturation')).toBe(saturation)
    expect(comparatorFor('red')).toBe(red)
    expect(comparatorFor('green')).toBe(green)
    expect(comparatorFor('blue')).toBe(blue)
  })
})

describe('the channel ranks', () => {
  it("return the pixel's own channel byte", () => {
    const rgba = buffer([10, 20, 30, 255])

    expect(red(rgba, 0)).toBe(10)
    expect(green(rgba, 0)).toBe(20)
    expect(blue(rgba, 0)).toBe(30)
  })

  it('read the pixel at pixel * 4, not the first pixel of the buffer', () => {
    const rgba = buffer(opaque(0, 0, 0), [10, 20, 30, 255], opaque(255, 255, 255))

    expect(red(rgba, 1)).toBe(10)
    expect(green(rgba, 1)).toBe(20)
    expect(blue(rgba, 1)).toBe(30)
  })

  it('ignore the alpha byte, ranking a transparent pixel by the colour it carries', () => {
    expect(red(buffer([10, 20, 30, 0]), 0)).toBe(10)
    expect(green(buffer([10, 20, 30, 0]), 0)).toBe(20)
    expect(blue(buffer([10, 20, 30, 0]), 0)).toBe(30)
  })
})

describe('saturation', () => {
  it('returns 0 for a grey pixel, at every level including black and white', () => {
    for (const level of [0, 1, 128, 254, 255]) {
      expect(saturation(buffer(opaque(level, level, level)), 0)).toBe(0)
    }
  })

  it('returns 1 for a fully saturated pixel', () => {
    expect(saturation(buffer(opaque(255, 0, 0)), 0)).toBe(1)
    expect(saturation(buffer(opaque(0, 255, 0)), 0)).toBe(1)
    expect(saturation(buffer(opaque(0, 0, 255)), 0)).toBe(1)
  })

  it('measures the spread between the highest and lowest channel against the highest', () => {
    expect(saturation(buffer(opaque(200, 100, 150)), 0)).toBeCloseTo(0.5, 6)
  })

  it('stays within [0, 1] and reads the pixel at pixel * 4', () => {
    const rgba = buffer(opaque(255, 0, 0), opaque(200, 100, 150), opaque(7, 7, 7))

    expect(saturation(rgba, 1)).toBeCloseTo(0.5, 6)
    expect(saturation(rgba, 2)).toBe(0)
  })
})

describe('hue', () => {
  it('returns 0 for red, 120 for green and 240 for blue', () => {
    expect(hue(buffer(opaque(255, 0, 0)), 0)).toBeCloseTo(0, 3)
    expect(hue(buffer(opaque(0, 255, 0)), 0)).toBeCloseTo(120, 3)
    expect(hue(buffer(opaque(0, 0, 255)), 0)).toBeCloseTo(240, 3)
  })

  it('returns the secondary colours at the sixths between them', () => {
    expect(hue(buffer(opaque(255, 255, 0)), 0)).toBeCloseTo(60, 3)
    expect(hue(buffer(opaque(0, 255, 255)), 0)).toBeCloseTo(180, 3)
    expect(hue(buffer(opaque(255, 0, 255)), 0)).toBeCloseTo(300, 3)
  })

  it('returns 0 for a grey pixel, where the three channels are equal', () => {
    for (const level of [0, 1, 128, 254, 255]) {
      expect(hue(buffer(opaque(level, level, level)), 0)).toBe(0)
    }
  })

  it('stays below 360 for a red-leading colour that leans towards blue', () => {
    const almostRed = hue(buffer(opaque(255, 0, 1)), 0)

    expect(almostRed).toBeLessThan(360)
    expect(almostRed).toBeGreaterThan(359)
  })

  it('stays within [0, 360) over every combination of channel extremes', () => {
    for (const r of [0, 1, 128, 255]) {
      for (const g of [0, 1, 128, 255]) {
        for (const b of [0, 1, 128, 255]) {
          const degrees = hue(buffer(opaque(r, g, b)), 0)
          expect(degrees).toBeGreaterThanOrEqual(0)
          expect(degrees).toBeLessThan(360)
        }
      }
    }
  })

  it('reads the pixel at pixel * 4, not the first pixel of the buffer', () => {
    const rgba = buffer(opaque(255, 0, 0), opaque(0, 255, 0), opaque(0, 0, 255))

    expect(hue(rgba, 1)).toBeCloseTo(120, 3)
    expect(hue(rgba, 2)).toBeCloseTo(240, 3)
  })
})
