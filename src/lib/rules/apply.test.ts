import { afterEach, describe, expect, it, vi } from 'vitest'
import { frameClock } from '../dataflow/streams'
import { createField } from '../field/field'
import type { Region } from '../field/field'
import { gatherMask } from '../mask/mask'
import { DEFAULTS, createParams } from '../tool'
import type { ParamValues, Params } from '../tool'
import { attachRule } from './apply'

/**
 * The frame clock, replaced by a stream this file pushes into: the real one is
 * driven by `requestAnimationFrame`, which Node does not provide and which no
 * test could step one frame at a time. `frameClock` returns the same stream on
 * every call, as the real module does, so the rule and the tests below share it.
 * Everything else the dataflow exports is the real thing.
 */
vi.mock('../dataflow/streams', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../dataflow/streams')>()
  const { reactive } = await import('@thi.ng/rstream')
  const clock = reactive(0, actual.KEEP_OPEN)
  return { ...actual, frameClock: () => clock }
})

/**
 * The mask, wrapped in a spy that calls straight through. A gather is otherwise
 * invisible to a test when it changes no pixel, and the count of gathers per
 * frame is what one case below asserts.
 */
vi.mock('../mask/mask', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../mask/mask')>()
  return { ...actual, gatherMask: vi.fn(actual.gatherMask) }
})

const clock = frameClock()

let frame = 0

/** Advances the frame counter by one frame, which is what makes the rule act. */
const tick = (): void => {
  frame++
  clock.next(frame)
}

/**
 * A field over a stub canvas, seeded once with `levels`. The field owns the
 * pixels the rule sorts; the canvas holds only what a blit has put there, so
 * `row` answers what a viewer would see. `blits` records the dirty rectangle
 * each `putImageData` was given, which is how the tests tell a frame that sorted
 * something from a frame that did nothing and how they tell a rectangle blit
 * from a whole-canvas one. `reads` counts `getImageData` calls, which a stroke
 * must never make.
 *
 * The field is one row of opaque greys, so `brightness` ranks a pixel by its
 * grey level and one number per pixel describes the whole field.
 */
const stubField = (levels: readonly number[]) => {
  const width = levels.length
  const height = 1
  const screen = new Uint8ClampedArray(width * height * 4)
  const blits: (Region | undefined)[] = []
  let reads = 0

  const context = {
    createImageData: (w: number, h: number): ImageData => ({
      colorSpace: 'srgb',
      data: new Uint8ClampedArray(w * h * 4),
      width: w,
      height: h,
    }),
    getImageData: (): ImageData => {
      reads++
      return { colorSpace: 'srgb', data: screen.slice(), width, height }
    },
    putImageData: (
      image: ImageData,
      dx: number,
      dy: number,
      x?: number,
      y?: number,
      w?: number,
      h?: number,
    ): void => {
      const dirty =
        x !== undefined && y !== undefined && w !== undefined && h !== undefined
          ? { x, y, width: w, height: h }
          : undefined
      blits.push(dirty)
      const from = dirty ?? { x: 0, y: 0, width: image.width, height: image.height }
      for (let line = 0; line < from.height; line++) {
        const at = ((from.y + line) * image.width + from.x) * 4
        const to = ((dy + from.y + line) * width + dx + from.x) * 4
        screen.set(image.data.subarray(at, at + from.width * 4), to)
      }
    },
  }

  const element = { width, height, getContext: () => context } as unknown as HTMLCanvasElement
  const field = createField(element)

  /**
   * Puts `values` in both the owned buffer and the canvas, which is what an
   * image load does: it replaces the pixels the rule will gather next without
   * going through the rule.
   */
  const paint = (values: readonly number[]): void => {
    values.forEach((level, x) => {
      field.pixels.rgba.set([level, level, level, 255], x * 4)
      screen.set([level, level, level, 255], x * 4)
    })
  }

  paint(levels)
  return {
    field,
    /** The grey level of every pixel the canvas displays, left to right. */
    row: (): number[] => Array.from({ length: width }, (_, x) => screen[x * 4]),
    paint,
    blits: (): (Region | undefined)[] => blits,
    reads: (): number => reads,
  }
}

/**
 * Pushes one complete parameter set into `params`. Every test states all seven
 * parameters through the defaults, so no case depends on the order the writes
 * below happen in.
 */
const setParams = (params: Params, values: Partial<ParamValues>): void => {
  const next: ParamValues = { ...DEFAULTS, ...values }
  params.position.next(next.position)
  params.scale.next(next.scale)
  params.speed.next(next.speed)
  params.method.next(next.method)
  params.shape.next(next.shape)
  params.rank.next(next.rank)
  params.engaged.next(next.engaged)
}

/** A budget large enough to sort any sequence these tests gather in one frame. */
const WHOLE_SORT = 1000

let detach: (() => void) | undefined

afterEach(() => {
  detach?.()
  detach = undefined
})

describe('attachRule', () => {
  it('advances the sort once per frame, whatever is written between frames', () => {
    const stub = stubField([250, 200, 150, 100, 50, 0])
    const params = createParams()
    setParams(params, { position: { x: 2.5, y: 0.5 }, scale: 3, shape: 'square', speed: WHOLE_SORT })
    detach = attachRule(stub.field, params)

    // Engaging and moving the mask write parameters, and a sort step costs a
    // frame, not a write.
    params.engaged.next(true)
    params.position.next({ x: 2.4, y: 0.5 })
    params.speed.next(WHOLE_SORT)
    expect(stub.blits()).toEqual([])
    expect(stub.row()).toEqual([250, 200, 150, 100, 50, 0])

    // One frame, one step: the frame reads the values the writes above left.
    tick()
    expect(stub.blits()).toEqual([{ x: 0, y: 0, width: 6, height: 1 }])
    expect(stub.row()).toEqual([0, 50, 100, 150, 200, 250])

    // The same holds once sorting has started: writes between two frames change
    // what the next frame works on, and nothing else.
    params.position.next({ x: 2.6, y: 0.5 })
    params.speed.next(WHOLE_SORT / 2)
    params.rank.next('red')
    expect(stub.blits().length).toBe(1)
    expect(stub.row()).toEqual([0, 50, 100, 150, 200, 250])

    tick()
    expect(stub.blits().length).toBe(2)

    // The field owns the pixels, so the whole stroke ran without reading the
    // canvas back once.
    expect(stub.reads()).toBe(0)
  })

  it('keeps advancing the sort over frames in which nothing is written', () => {
    const stub = stubField([250, 200, 150, 100, 50, 0])
    const params = createParams()
    // One comparison and one swap per frame, so ordering six pixels takes many
    // frames and each frame's progress is visible.
    setParams(params, { position: { x: 2.5, y: 0.5 }, scale: 3, shape: 'square', speed: 2 })
    detach = attachRule(stub.field, params)
    params.engaged.next(true)

    // A held, motionless pointer writes no parameter. The clock alone carries
    // these frames, and the sort runs to completion across them.
    for (let i = 0; i < 100; i++) tick()

    expect(stub.row()).toEqual([0, 50, 100, 150, 200, 250])
    expect(stub.blits().length).toBeGreaterThan(1)
  })

  it('gathers at most once per frame, however many pointer events arrive', () => {
    const stub = stubField([250, 200, 150, 100, 50, 0])
    const params = createParams()
    setParams(params, { position: { x: 2.5, y: 0.5 }, scale: 3, shape: 'square', speed: 1 })
    detach = attachRule(stub.field, params)
    params.engaged.next(true)
    vi.mocked(gatherMask).mockClear()

    for (const x of [0.5, 1.5, 2.5, 3.5, 4.5]) params.position.next({ x, y: 0.5 })
    tick()
    expect(vi.mocked(gatherMask)).toHaveBeenCalledTimes(1)
    expect(vi.mocked(gatherMask).mock.calls[0][1]).toEqual({ x: 4.5, y: 0.5 })

    for (const x of [1.5, 2.5, 3.5]) params.position.next({ x, y: 0.5 })
    tick()
    expect(vi.mocked(gatherMask)).toHaveBeenCalledTimes(2)
    expect(vi.mocked(gatherMask).mock.calls[1][1]).toEqual({ x: 3.5, y: 0.5 })
  })

  it('gathers at the new mask when the position changes', () => {
    const stub = stubField([40, 30, 20, 10, 240, 230, 220, 210])
    const params = createParams()
    setParams(params, { position: { x: 1.5, y: 0.5 }, scale: 2, shape: 'square', speed: WHOLE_SORT })
    detach = attachRule(stub.field, params)

    params.engaged.next(true)
    tick()
    expect(stub.row()).toEqual([10, 20, 30, 40, 240, 230, 220, 210])

    params.position.next({ x: 5.5, y: 0.5 })
    tick()
    // The right half is now sorted and the left half is untouched: the frame
    // gathered the pixels the moved mask covers, not the ones it held, and each
    // frame showed just that half.
    expect(stub.row()).toEqual([10, 20, 30, 40, 210, 220, 230, 240])
    expect(stub.blits()).toEqual([
      { x: 0, y: 0, width: 4, height: 1 },
      { x: 4, y: 0, width: 4, height: 1 },
    ])
  })

  it('restarts the sort over the pixels the field now holds when the method changes', () => {
    const stub = stubField([250, 200, 150, 100, 50, 0])
    const params = createParams()
    setParams(params, {
      position: { x: 2.5, y: 0.5 },
      scale: 3,
      shape: 'square',
      speed: WHOLE_SORT,
      method: 'bubble',
    })
    detach = attachRule(stub.field, params)

    params.engaged.next(true)
    tick()
    expect(stub.row()).toEqual([0, 50, 100, 150, 200, 250])

    // A finished sort holds still: the frames that follow write nothing, so the
    // pixels painted here from the outside survive them.
    stub.paint([0, 50, 250, 100, 200, 150])
    tick()
    tick()
    expect(stub.blits().length).toBe(1)
    expect(stub.row()).toEqual([0, 50, 250, 100, 200, 150])

    // Changing the method starts a new machine over a fresh gather from the
    // field's buffer, so the sort runs again and orders the pixels painted from
    // the outside.
    params.method.next('insertion')
    tick()
    expect(stub.blits().length).toBe(2)
    expect(stub.row()).toEqual([0, 50, 100, 150, 200, 250])
  })
})
