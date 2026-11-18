import { Vec2 } from '@thi.ng/vectors/vec2'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { frameClock } from './streams'
import { coverage } from './render'
import { square } from './shape'
import { createDocument } from './document'
import type { Layer } from './document'
import { Region } from './surface'
import { DEFAULTS, createParams } from './tool'
import type { ParamValues, Params } from './tool'
import { attachRule } from './apply'

/** Node has no `requestAnimationFrame`; this stream steps one frame at a time. */
vi.mock('./streams', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./streams')>()
  const { reactive } = await import('@thi.ng/rstream')
  const clock = reactive(0, actual.KEEP_OPEN)
  return { ...actual, frameClock: () => clock }
})

/** A gather that changes no pixel is otherwise invisible to a test. */
vi.mock('./render', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./render')>()
  return { ...actual, coverage: vi.fn(actual.coverage) }
})

const clock = frameClock()

let frame = 0

const tick = (): void => {
  frame++
  clock.next(frame)
}

/** One layer of one row of opaque greys, so one number per pixel describes it. */
const stubDocument = (levels: readonly number[]) => {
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
  const document = createDocument(() => element)
  const { surface } = document.layers[0]

  /** Writes both buffers without going through the rule, as an image load does. */
  const paint = (values: readonly number[]): void => {
    values.forEach((level, x) => {
      surface.pixels.rgba.set([level, level, level, 255], x * 4)
      screen.set([level, level, level, 255], x * 4)
    })
  }

  paint(levels)
  return {
    document,
    row: (): number[] => Array.from({ length: width }, (_, x) => screen[x * 4]),
    paint,
    blits: (): (Region | undefined)[] => blits,
    reads: (): number => reads,
  }
}

/** States every parameter, so no case depends on the order of the writes. */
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

/** Large enough to finish any sort here in one frame. */
const WHOLE_SORT = 1000

let detach: (() => void) | undefined

afterEach(() => {
  detach?.()
  detach = undefined
})

describe('attachRule', () => {
  it('advances the sort once per frame, whatever is written between frames', () => {
    const stub = stubDocument([250, 200, 150, 100, 50, 0])
    const params = createParams()
    setParams(params, {
      position: new Vec2([2.5, 0.5]),
      scale: 3,
      shape: square,
      speed: WHOLE_SORT,
    })
    detach = attachRule(stub.document, params)

    params.engaged.next(true)
    params.position.next(new Vec2([2.4, 0.5]))
    params.speed.next(WHOLE_SORT)
    expect(stub.blits()).toEqual([])
    expect(stub.row()).toEqual([250, 200, 150, 100, 50, 0])

    tick()
    expect(stub.blits()).toEqual([{ x: 0, y: 0, width: 6, height: 1 }])
    expect(stub.row()).toEqual([0, 50, 100, 150, 200, 250])

    params.position.next(new Vec2([2.6, 0.5]))
    params.speed.next(WHOLE_SORT / 2)
    params.rank.next('red')
    expect(stub.blits().length).toBe(1)
    expect(stub.row()).toEqual([0, 50, 100, 150, 200, 250])

    tick()
    expect(stub.blits().length).toBe(2)

    expect(stub.reads()).toBe(0)
  })

  it('keeps advancing the sort over frames in which nothing is written', () => {
    const stub = stubDocument([250, 200, 150, 100, 50, 0])
    const params = createParams()
    // Two operations per frame, so the sort spans many frames.
    setParams(params, { position: new Vec2([2.5, 0.5]), scale: 3, shape: square, speed: 2 })
    detach = attachRule(stub.document, params)
    params.engaged.next(true)

    for (let i = 0; i < 100; i++) tick()

    expect(stub.row()).toEqual([0, 50, 100, 150, 200, 250])
    expect(stub.blits().length).toBeGreaterThan(1)
  })

  it('gathers at most once per frame, however many pointer events arrive', () => {
    const stub = stubDocument([250, 200, 150, 100, 50, 0])
    const params = createParams()
    setParams(params, { position: new Vec2([2.5, 0.5]), scale: 3, shape: square, speed: 1 })
    detach = attachRule(stub.document, params)
    params.engaged.next(true)
    vi.mocked(coverage).mockClear()

    for (const x of [0.5, 1.5, 2.5, 3.5, 4.5]) params.position.next(new Vec2([x, 0.5]))
    tick()
    expect(vi.mocked(coverage)).toHaveBeenCalledTimes(1)
    expect(vi.mocked(coverage).mock.calls[0][1]).toEqual(new Vec2([4.5, 0.5]))

    for (const x of [1.5, 2.5, 3.5]) params.position.next(new Vec2([x, 0.5]))
    tick()
    expect(vi.mocked(coverage)).toHaveBeenCalledTimes(2)
    expect(vi.mocked(coverage).mock.calls[1][1]).toEqual(new Vec2([3.5, 0.5]))
  })

  it('gathers at the new mask when the position changes', () => {
    const stub = stubDocument([40, 30, 20, 10, 240, 230, 220, 210])
    const params = createParams()
    setParams(params, {
      position: new Vec2([1.5, 0.5]),
      scale: 2,
      shape: square,
      speed: WHOLE_SORT,
    })
    detach = attachRule(stub.document, params)

    params.engaged.next(true)
    tick()
    expect(stub.row()).toEqual([10, 20, 30, 40, 240, 230, 220, 210])

    params.position.next(new Vec2([5.5, 0.5]))
    tick()
    expect(stub.row()).toEqual([10, 20, 30, 40, 210, 220, 230, 240])
    expect(stub.blits()).toEqual([
      { x: 0, y: 0, width: 4, height: 1 },
      { x: 4, y: 0, width: 4, height: 1 },
    ])
  })

  it('restarts the sort over the pixels the surface now holds when the method changes', () => {
    const stub = stubDocument([250, 200, 150, 100, 50, 0])
    const params = createParams()
    setParams(params, {
      position: new Vec2([2.5, 0.5]),
      scale: 3,
      shape: square,
      speed: WHOLE_SORT,
      method: 'bubble',
    })
    detach = attachRule(stub.document, params)

    params.engaged.next(true)
    tick()
    expect(stub.row()).toEqual([0, 50, 100, 150, 200, 250])

    stub.paint([0, 50, 250, 100, 200, 150])
    tick()
    tick()
    expect(stub.blits().length).toBe(1)
    expect(stub.row()).toEqual([0, 50, 250, 100, 200, 150])

    params.method.next('insertion')
    tick()
    expect(stub.blits().length).toBe(2)
    expect(stub.row()).toEqual([0, 50, 100, 150, 200, 250])
  })

  it('reports each region it shows as dirty on the document', () => {
    const stub = stubDocument([40, 30, 20, 10, 240, 230, 220, 210])
    const params = createParams()
    setParams(params, { position: new Vec2([1.5, 0.5]), scale: 2, shape: square, speed: WHOLE_SORT })
    detach = attachRule(stub.document, params)
    params.engaged.next(true)

    tick()
    expect(stub.document.dirty).toEqual({ x: 0, y: 0, width: 4, height: 1 })

    stub.document.dirty = Region.empty
    params.position.next(new Vec2([5.5, 0.5]))
    tick()
    expect(stub.document.dirty).toEqual({ x: 4, y: 0, width: 4, height: 1 })
  })

  it('changes no pixel while the active layer is not a raster one', () => {
    const stub = stubDocument([250, 200, 150, 100, 50, 0])
    const params = createParams()
    setParams(params, { position: new Vec2([2.5, 0.5]), scale: 3, shape: square, speed: WHOLE_SORT })
    detach = attachRule(stub.document, params)
    stub.document.layers.push({ kind: 'vector', id: 99 } as unknown as Layer)
    stub.document.activeId = 99

    params.engaged.next(true)
    tick()

    expect(stub.blits()).toEqual([])
    expect(stub.row()).toEqual([250, 200, 150, 100, 50, 0])
    expect(stub.document.dirty).toEqual(Region.empty)
  })
})
