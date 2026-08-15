import { describe, expect, it } from 'vitest'
import { gatherMask } from './mask'
import type { Mask } from './mask'

/** A canvas ten pixels on each side, big enough to hold a small mask and to clip one. */
const CANVAS = { width: 10, height: 10 }

/**
 * The canvas coordinates the mask's offsets stand for, which is what the
 * expectations below are written in: an offset indexes the mask's own rect, so
 * reading it back through the rect proves the rect and the offsets agree.
 */
const coordinates = (mask: Mask): [number, number][] =>
  Array.from(mask.offsets, (offset) => [
    mask.rect.x + (offset % mask.rect.width),
    mask.rect.y + Math.floor(offset / mask.rect.width),
  ])

describe('gatherMask', () => {
  it('gathers a square as every pixel within the scale on both axes', () => {
    const mask = gatherMask('square', { x: 5, y: 5 }, 2, CANVAS)

    expect(mask.rect).toEqual({ x: 3, y: 3, width: 5, height: 5 })
    expect(mask.offsets.length).toBe(25)
    expect(Array.from(mask.offsets)).toEqual(Array.from({ length: 25 }, (_, i) => i))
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
    expect(Array.from(mask.offsets)).toEqual([2, 6, 7, 8, 10, 11, 12, 13, 14, 16, 17, 18, 22])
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
    expect(Array.from(circle.offsets)).toEqual([0, 1, 2, 3, 4, 6])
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
