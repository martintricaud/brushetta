import type { Stream } from '@thi.ng/rstream'
import { Vec2 } from '@thi.ng/vectors/vec2'
import { describe, expect, it } from 'vitest'
import { toStore } from './dataflow/store'
import { createInputStreams } from './dataflow/streams'
import { SCALE_BOUNDS, SPEED_BOUNDS, applyWiring } from './dataflow/wiring'
import { DEFAULTS, createParams, defaultWiring, tool } from './tool'
import type { ParamValues } from './tool'

/** Svelte ends a panel's subscription on destroy, which is the unsubscribe here. */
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

describe('DEFAULTS', () => {
  it('holds a position of its own rather than the shared Vec2.ZERO', () => {
    expect(DEFAULTS.position).not.toBe(Vec2.ZERO)
    expect(DEFAULTS.position).toEqual(Vec2.ZERO)
  })

  it('types each closed-set default by its whole set, not by the literal it holds', () => {
    // The three assignments are the assertion: a literal type would reject them.
    const method: ParamValues['method'] = 'merge'
    const shape: ParamValues['shape'] = 'square'
    const rank: ParamValues['rank'] = 'hue'
    expect([method, shape, rank]).toEqual(['merge', 'square', 'hue'])
  })
})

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

const dispatch = <T extends object>(target: EventTarget, type: string, fields: T): void => {
  target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), fields))
}

const BIG_WHEEL_STEP = 1000

describe('defaultWiring', () => {
  it('routes every input to its own parameter', () => {
    const target = new EventTarget()
    const params = createParams()
    applyWiring(createInputStreams(target), params, defaultWiring)

    dispatch(target, 'pointermove', { offsetX: 20, offsetY: 30 })
    expect(params.position.deref()).toEqual(new Vec2([20, 30]))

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
