import { describe, expect, it } from 'vitest'
import { pixelsOf } from './field'

describe('pixelsOf', () => {
  it('shows a write through the words in the channels', () => {
    const rgba = new Uint8ClampedArray([12, 34, 56, 255, 0, 0, 0, 0])
    const pixels = pixelsOf(rgba)

    pixels.words[1] = pixels.words[0]

    expect(Array.from(pixels.rgba.subarray(4, 8))).toEqual([12, 34, 56, 255])
  })

  it('holds one word per pixel, which is one word per four channel bytes', () => {
    const rgba = new Uint8ClampedArray(64)

    expect(pixelsOf(rgba).words.length).toBe(rgba.length / 4)
  })
})
