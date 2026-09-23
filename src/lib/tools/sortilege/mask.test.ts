import { describe, expect, it } from 'vitest'
import { gatherMask } from './mask'
import type { Mask } from './mask'

/** A canvas ten pixels on each side, big enough to hold a small mask and to clip one. */
const CANVAS = { width: 10, height: 10 }

/** The offset the canvas grid gives pixel (x, y), which is what `gatherMask` returns. */
const offsetOf = (x: number, y: number): number => y * CANVAS.width + x

/**
 * The canvas coordinates the mask's offsets stand for, which is what the
 * expectations below are written in: an offset indexes the canvas' own pixel
 * grid, so the canvas width is the stride both here and in `gatherMask`.
 */
const coordinates = (mask: Mask): [number, number][] =>
  Array.from(mask.offsets, (offset) => [offset % CANVAS.width, Math.floor(offset / CANVAS.width)])

describe('gatherMask', () => {
  it('gathers a square as every pixel within the scale on both axes', () => {
    const mask = gatherMask('square', { x: 5, y: 5 }, 2, CANVAS)

    expect(mask.rect).toEqual({ x: 3, y: 3, width: 5, height: 5 })
    expect(mask.offsets.length).toBe(25)
    expect(Array.from(mask.offsets)).toEqual(
      [3, 4, 5, 6, 7].flatMap((y) => [3, 4, 5, 6, 7].map((x) => offsetOf(x, y))),
    )
    expect(coordinates(mask).slice(0, 6)).toEqual([
      [3, 3],
      [4, 3],
      [5, 3],
      [6, 3],
      [7, 3],
      [3, 4],
    ])
  })

  it('gathers a circle as the pixels within the scale by distance, in row-major order', () => {
    const mask = gatherMask('circle', { x: 5, y: 5 }, 2, CANVAS)

    expect(mask.rect).toEqual({ x: 3, y: 3, width: 5, height: 5 })
    expect(Array.from(mask.offsets)).toEqual([35, 44, 45, 46, 53, 54, 55, 56, 57, 64, 65, 66, 75])
    expect(coordinates(mask)).toEqual([
      [5, 3],
      [4, 4],
      [5, 4],
      [6, 4],
      [3, 5],
      [4, 5],
      [5, 5],
      [6, 5],
      [7, 5],
      [4, 6],
      [5, 6],
      [6, 6],
      [5, 7],
    ])
  })

  it('clips both shapes to the canvas at a corner', () => {
    const square = gatherMask('square', { x: 0, y: 0 }, 2, CANVAS)
    expect(square.rect).toEqual({ x: 0, y: 0, width: 3, height: 3 })
    expect(square.offsets.length).toBe(9)
    expect(coordinates(square)[0]).toEqual([0, 0])
    expect(coordinates(square)[8]).toEqual([2, 2])

    const circle = gatherMask('circle', { x: 0, y: 0 }, 2, CANVAS)
    expect(circle.rect).toEqual({ x: 0, y: 0, width: 3, height: 3 })
    expect(Array.from(circle.offsets)).toEqual([0, 1, 2, 10, 11, 20])
    expect(coordinates(circle)).toEqual([
      [0, 0],
      [1, 0],
      [2, 0],
      [0, 1],
      [1, 1],
      [0, 2],
    ])
  })

  it('clips at the far edges, where the canvas ends before the mask does', () => {
    const mask = gatherMask('square', { x: 9, y: 9 }, 3, CANVAS)

    expect(mask.rect).toEqual({ x: 6, y: 6, width: 4, height: 4 })
    expect(mask.offsets.length).toBe(16)
    expect(coordinates(mask).at(-1)).toEqual([9, 9])
  })

  it('gathers nothing when the mask lies entirely off the canvas', () => {
    const mask = gatherMask('circle', { x: -5, y: 4 }, 2, CANVAS)

    expect(mask.rect).toEqual({ x: 0, y: 0, width: 0, height: 0 })
    expect(mask.offsets.length).toBe(0)
  })
})
