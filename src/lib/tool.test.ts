import type { Stream } from '@thi.ng/rstream'
import { describe, expect, it } from 'vitest'
import { toStore } from './dataflow/store'
import { createInputStreams } from './dataflow/streams'
import { SCALE_BOUNDS, SPEED_BOUNDS, applyWiring } from './dataflow/wiring'
import { DEFAULTS, createParams, defaultWiring, tool } from './tool'

/**
 * Runs the cycle a mounted, unmounted and remounted panel puts a parameter
 * through, reading it the way the panel does: through `toStore`, whose
 * subscription Svelte ends with `unsubscribe()` when the component is destroyed.
 *
 * It reports what each of the two subscribers saw. `whileWatched` is pushed
 * while the first subscriber is attached, `whileUnwatched` while the parameter
 * has no subscriber at all, and `afterResubscribe` while the second one is
 * attached.
 */
const panelCycle = <T>(
  param: Stream<T>,
  whileWatched: T,
  whileUnwatched: T,
  afterResubscribe: T,
) => {
  const store = toStore(param)

  const seenWhileMounted: T[] = []
  const mounted = store.subscribe((value) => seenWhileMounted.push(value))
  param.next(whileWatched)
  mounted.unsubscribe()

  param.next(whileUnwatched)

  const seenAfterRemount: T[] = []
  const remounted = store.subscribe((value) => seenAfterRemount.push(value))
  param.next(afterResubscribe)
  remounted.unsubscribe()

  return { seenWhileMounted, seenAfterRemount }
}

/**
 * The panel is the first thing to unsubscribe a parameter stream, so it is the
 * first thing that would close one: under rstream's default close mode a stream
 * closes when its last subscriber leaves, and the closed stream would drop every
 * later value, leaving the tool deaf to the wiring. The bundle is built with
 * `KEEP_OPEN` against exactly that, and these are the tests that hold it in
 * place.
 */
describe("the tool's parameters, read through the store adapter", () => {
  it('delivers the value it holds to the panel that subscribes to it', () => {
    const { seenWhileMounted } = panelCycle(tool.params.speed, 11, 22, 33)
    expect(seenWhileMounted).toEqual([DEFAULTS.speed, 11])
  })

  it('records values while no panel is subscribed and delivers them to the next one', () => {
    const speed = panelCycle(tool.params.speed, 110, 220, 330)
    expect(speed.seenAfterRemount).toEqual([220, 330])

    const scale = panelCycle(tool.params.scale, 12, 24, 36)
    expect(scale.seenAfterRemount).toEqual([24, 36])

    const method = panelCycle(tool.params.method, 'insertion', 'merge', 'bubble')
    expect(method.seenAfterRemount).toEqual(['merge', 'bubble'])

    const shape = panelCycle(tool.params.shape, 'square', 'circle', 'square')
    expect(shape.seenAfterRemount).toEqual(['circle', 'square'])
  })
})

/**
 * Dispatches a synthetic pointer or wheel event on `target`, carrying the fields
 * the input streams read. Node's `EventTarget` accepts a plain `Event` with
 * extra fields assigned, so the real input streams run here without a DOM.
 */
const dispatch = <T extends object>(target: EventTarget, type: string, fields: T): void => {
  target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), fields))
}

/** A `deltaY` large enough that a handful of events reach either clamp. */
const BIG_WHEEL_STEP = 1000

describe('defaultWiring', () => {
  it('routes every input to its own parameter', () => {
    const target = new EventTarget()
    const params = createParams()
    applyWiring(createInputStreams(target), params, defaultWiring)

    dispatch(target, 'pointermove', { offsetX: 20, offsetY: 30 })
    expect(params.position.deref()).toEqual({ x: 20, y: 30 })

    dispatch(target, 'pointerdown', { pointerId: 1 })
    expect(params.engaged.deref()).toBe(true)
    dispatch(target, 'pointerup', { pointerId: 1 })
    expect(params.engaged.deref()).toBe(false)

    dispatch(target, 'pointerenter', {})
    expect(params.hovering.deref()).toBe(true)
    expect(params.engaged.deref()).toBe(false)
    dispatch(target, 'pointerleave', {})
    expect(params.hovering.deref()).toBe(false)

    dispatch(target, 'wheel', { deltaY: -100, metaKey: false })
    expect(params.speed.deref()).toBeGreaterThan(DEFAULTS.speed)
    expect(params.scale.deref()).toBe(DEFAULTS.scale)

    const speedBeforeCmdWheel = params.speed.deref()
    dispatch(target, 'wheel', { deltaY: -100, metaKey: true })
    expect(params.scale.deref()).toBeGreaterThan(DEFAULTS.scale)
    expect(params.speed.deref()).toBe(speedBeforeCmdWheel)

    dispatch(target, 'wheel', { deltaY: 200, metaKey: false })
    expect(params.speed.deref()).toBeLessThan(DEFAULTS.speed)
    dispatch(target, 'wheel', { deltaY: 200, metaKey: true })
    expect(params.scale.deref()).toBeLessThan(DEFAULTS.scale)
  })

  it('clamps speed and scale at the bounds the wheel drives them within', () => {
    const target = new EventTarget()
    const params = createParams()
    applyWiring(createInputStreams(target), params, defaultWiring)

    const spin = (deltaY: number, metaKey: boolean) => {
      for (let i = 0; i < 20; i++) dispatch(target, 'wheel', { deltaY, metaKey })
    }

    spin(-BIG_WHEEL_STEP, false)
    expect(params.speed.deref()).toBe(SPEED_BOUNDS.max)
    spin(BIG_WHEEL_STEP, false)
    expect(params.speed.deref()).toBe(SPEED_BOUNDS.min)

    spin(-BIG_WHEEL_STEP, true)
    expect(params.scale.deref()).toBe(SCALE_BOUNDS.max)
    spin(BIG_WHEEL_STEP, true)
    expect(params.scale.deref()).toBe(SCALE_BOUNDS.min)
  })
})
