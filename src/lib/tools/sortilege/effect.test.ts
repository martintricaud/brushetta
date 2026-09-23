import { afterEach, describe, expect, it, vi } from 'vitest'
import { frameClock } from '../../streams/raf'
import { attachSortilegeEffect } from './effect'
import { SORTILEGE_DEFAULTS, sortilegeParams } from './params'
import type { SortilegeValues } from './params'

/**
 * The frame clock, replaced by a stream this file pushes into: the real one is
 * driven by `requestAnimationFrame`, which Node does not provide and which no
 * test could step one frame at a time. `frameClock` returns the same stream on
 * every call, as the real module does, so the effect and the tests below share
 * it.
 */
vi.mock('../../streams/raf', async () => {
  const { reactive } = await import('@thi.ng/rstream')
  const clock = reactive(0, { closeOut: 'never' } as const)
  return { frameClock: () => clock }
})

const clock = frameClock()

let frame = 0

/** Advances the frame counter by one frame, which is what makes the effect act. */
const tick = (): void => {
  frame++
  clock.next(frame)
}

/**
 * A canvas whose pixels live in one array: `getImageData` copies a rect out of
 * it and `putImageData` copies a rect back in, which is all `readRegion` and
 * `writeRegion` ask of a canvas. `writes` counts the write-backs, which is how the
 * tests tell a frame that sorted something from a frame that did nothing.
 *
 * The canvas is one row of opaque greys, so `brightness` ranks a pixel by its
 * grey level and one number per pixel describes the whole canvas.
 */
const stubCanvas = (levels: readonly number[]) => {
  const width = levels.length
  const height = 1
  const data = new Uint8ClampedArray(width * height * 4)
  let writes = 0

  const setRow = (values: readonly number[]): void => {
    values.forEach((level, x) => data.set([level, level, level, 255], x * 4))
  }

  const context = {
    getImageData: (x: number, y: number, w: number, h: number): ImageData => {
      const out = new Uint8ClampedArray(w * h * 4)
      for (let line = 0; line < h; line++) {
        const from = ((y + line) * width + x) * 4
        out.set(data.subarray(from, from + w * 4), line * w * 4)
      }
      return { colorSpace: 'srgb', data: out, width: w, height: h }
    },
    putImageData: (image: ImageData, x: number, y: number): void => {
      writes++
      for (let line = 0; line < image.height; line++) {
        const from = line * image.width * 4
        data.set(image.data.subarray(from, from + image.width * 4), ((y + line) * width + x) * 4)
      }
    },
  }

  setRow(levels)
  return {
    element: { width, height, getContext: () => context } as unknown as HTMLCanvasElement,
    /** The grey level of every pixel, left to right. */
    row: (): number[] => Array.from({ length: width }, (_, x) => data[x * 4]),
    /** Overwrites the pixels behind the effect's back, standing in for a fresh image. */
    setRow,
    writes: (): number => writes,
  }
}

/**
 * Pushes one complete parameter set into the shared bundle the effect reads.
 * Every test states all seven parameters through the defaults, so no test
 * inherits the values another left behind.
 */
const setParams = (values: Partial<SortilegeValues>): void => {
  const next: SortilegeValues = { ...SORTILEGE_DEFAULTS, ...values }
  sortilegeParams.position.next(next.position)
  sortilegeParams.scale.next(next.scale)
  sortilegeParams.speed.next(next.speed)
  sortilegeParams.method.next(next.method)
  sortilegeParams.shape.next(next.shape)
  sortilegeParams.comparator.next(next.comparator)
  sortilegeParams.engaged.next(next.engaged)
}

/** A budget large enough to sort any sequence these tests gather in one frame. */
const WHOLE_SORT = 1000

let detach: (() => void) | undefined

afterEach(() => {
  detach?.()
  detach = undefined
  sortilegeParams.engaged.next(false)
})

describe('attachSortilegeEffect', () => {
  it('advances the sort only when the frame counter moves', () => {
    const canvas = stubCanvas([250, 200, 150, 100, 50, 0])
    setParams({ position: { x: 2.5, y: 0.5 }, scale: 3, shape: 'square', speed: WHOLE_SORT })
    detach = attachSortilegeEffect(canvas.element)

    // Engaging and moving the mask emit the join without moving the frame
    // counter, and a sort step costs a frame, not an emission.
    sortilegeParams.engaged.next(true)
    sortilegeParams.position.next({ x: 2.4, y: 0.5 })
    sortilegeParams.speed.next(WHOLE_SORT)
    expect(canvas.writes()).toBe(0)
    expect(canvas.row()).toEqual([250, 200, 150, 100, 50, 0])

    tick()
    expect(canvas.writes()).toBe(1)
    expect(canvas.row()).toEqual([0, 50, 100, 150, 200, 250])

    // The same holds once sorting has started: emissions between two frames
    // change what the next frame works on, and nothing else.
    sortilegeParams.position.next({ x: 2.6, y: 0.5 })
    sortilegeParams.speed.next(WHOLE_SORT / 2)
    expect(canvas.writes()).toBe(1)
    expect(canvas.row()).toEqual([0, 50, 100, 150, 200, 250])
  })

  it('gathers at the new mask when the position changes', () => {
    const canvas = stubCanvas([40, 30, 20, 10, 240, 230, 220, 210])
    setParams({ position: { x: 1.5, y: 0.5 }, scale: 2, shape: 'square', speed: WHOLE_SORT })
    detach = attachSortilegeEffect(canvas.element)

    sortilegeParams.engaged.next(true)
    tick()
    expect(canvas.row()).toEqual([10, 20, 30, 40, 240, 230, 220, 210])

    sortilegeParams.position.next({ x: 5.5, y: 0.5 })
    tick()
    // The right half is now sorted and the left half is untouched: the frame
    // gathered the pixels the moved mask covers, not the ones it held.
    expect(canvas.row()).toEqual([10, 20, 30, 40, 210, 220, 230, 240])
    expect(canvas.writes()).toBe(2)
  })

  it('restarts the sort over the pixels the canvas now holds when the method changes', () => {
    const canvas = stubCanvas([250, 200, 150, 100, 50, 0])
    setParams({
      position: { x: 2.5, y: 0.5 },
      scale: 3,
      shape: 'square',
      speed: WHOLE_SORT,
      method: 'bubble',
    })
    detach = attachSortilegeEffect(canvas.element)

    sortilegeParams.engaged.next(true)
    tick()
    expect(canvas.row()).toEqual([0, 50, 100, 150, 200, 250])

    // A finished sort holds still: the frames that follow write nothing, so the
    // pixels written here from the outside survive them.
    canvas.setRow([0, 50, 250, 100, 200, 150])
    tick()
    tick()
    expect(canvas.writes()).toBe(1)
    expect(canvas.row()).toEqual([0, 50, 250, 100, 200, 150])

    // Changing the method starts a new machine over a fresh read of the canvas,
    // so the sort runs again and orders the pixels written from the outside.
    sortilegeParams.method.next('insertion')
    tick()
    expect(canvas.writes()).toBe(2)
    expect(canvas.row()).toEqual([0, 50, 100, 150, 200, 250])
  })
})
