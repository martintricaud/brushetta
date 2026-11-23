import { describe, expect, it } from 'vitest'
import {
  DENSITIES,
  DENSITY_SIDE,
  density,
  gaussian,
  greyOf,
  imageDensity,
  sample,
  uniformOver,
} from './density'
import { circle, square } from './shape'

const seeded = (seed: number) => (): number => {
  seed = (seed + 0x6d2b79f5) | 0
  let mixed = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
  return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
}

const of = (side: number, levels: number[]) =>
  density('test', 'Test', side, Uint8ClampedArray.from(levels), square)

/** The pixel a unit-square position falls in. */
const pixelOf = (side: number, x: number, y: number): number =>
  Math.floor(((y + 1) / 2) * side) * side + Math.floor(((x + 1) / 2) * side)

describe('sample', () => {
  it('gives one position per agent, inside the unit square', () => {
    const positions = sample(gaussian, 500, seeded(1))

    expect(positions.length).toBe(1000)
    expect(positions.every((value) => value >= -1 && value < 1)).toBe(true)
  })

  it('puts no agent on a pixel of level 0', () => {
    const levels = [0, 255, 0, 0, 0, 0, 40, 0, 0]
    const positions = sample(of(3, levels), 2000, seeded(2))

    for (let agent = 0; agent < 2000; agent++)
      expect(levels[pixelOf(3, positions[agent * 2], positions[agent * 2 + 1])]).toBeGreaterThan(0)
  })

  it('shares the agents between two pixels in proportion to their levels', () => {
    const positions = sample(of(2, [64, 192, 0, 0]), 10_000, seeded(3))
    let second = 0
    for (let agent = 0; agent < 10_000; agent++)
      if (pixelOf(2, positions[agent * 2], positions[agent * 2 + 1]) === 1) second++

    expect(second / 10_000).toBeGreaterThan(0.73)
    expect(second / 10_000).toBeLessThan(0.77)
  })

  it('spreads the agents inside a pixel', () => {
    const positions = sample(of(1, [255]), 2, seeded(4))

    expect(positions[0]).not.toBe(positions[2])
    expect(positions[1]).not.toBe(positions[3])
  })

  it('gives no position when every level is 0', () => {
    expect(sample(of(2, [0, 0, 0, 0]), 50, seeded(5)).length).toBe(0)
  })
})

describe('the built-in densities', () => {
  it('fills the square, and leaves the corners of the circle empty', () => {
    const last = DENSITY_SIDE * DENSITY_SIDE - 1

    expect(uniformOver(square).levels.every((level) => level === 255)).toBe(true)
    for (const corner of [0, DENSITY_SIDE - 1, last - DENSITY_SIDE + 1, last])
      expect(uniformOver(circle).levels[corner]).toBe(0)
  })

  it('decreases from the centre for the Gaussian, down to 0 outside its disc', () => {
    const centre = (DENSITY_SIDE / 2) * DENSITY_SIDE + DENSITY_SIDE / 2

    expect(gaussian.levels[centre]).toBeGreaterThan(250)
    expect(gaussian.levels[centre + 20]).toBeLessThan(gaussian.levels[centre])
    expect(gaussian.levels[0]).toBe(0)
  })

  it('offers one density per shape and the Gaussian, each outlined by a shape', () => {
    expect(DENSITIES.map(({ label }) => label)).toEqual([
      'Circle',
      'Square',
      'Superellipse',
      'Blob',
      'Gaussian',
    ])
    expect(DENSITIES.every(({ outline }) => outline.forms.length > 0)).toBe(true)
  })
})

describe('greyOf', () => {
  it('gives 255 for opaque white, 0 for opaque black, and 0 for any transparent pixel', () => {
    const rgba = Uint8ClampedArray.of(255, 255, 255, 255, 0, 0, 0, 255, 255, 255, 255, 0, 90, 200, 30, 0)

    expect([...greyOf(rgba)]).toEqual([255, 0, 0, 0])
  })

  it('weighs green above red, and red above blue', () => {
    const [red, green, blue] = greyOf(
      Uint8ClampedArray.of(255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255),
    )

    expect(green).toBeGreaterThan(red)
    expect(red).toBeGreaterThan(blue)
  })
})

describe('imageDensity', () => {
  it('is a uniform square of its own until an image is loaded', () => {
    const one = imageDensity()

    expect(one.levels.every((level) => level === 255)).toBe(true)
    expect(one.levels.length).toBe(DENSITY_SIDE * DENSITY_SIDE)
    expect(imageDensity().levels).not.toBe(one.levels)
  })
})
