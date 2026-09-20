import { reactive, stream } from '@thi.ng/rstream'
import { afterEach, describe, expect, it } from 'vitest'
import { createInputStreams } from '../streams/input'
import { selectedTool, wireWhileSelected } from './selection'
import { SORTILEGE_DEFAULTS, createSortilegeParams } from './sortilege/params'
import type { InputStreams, PointerPosition } from './types'
import { SCALE_BOUNDS, SPEED_BOUNDS, applyWiring, defaultSortilegeWiring } from './wiring'

const KEEP_OPEN = { closeOut: 'never' } as const

/** Wheel deltas are not cached; see `WHEEL_DELTA_OPTS` in `streams/input.ts`. */
const WHEEL_DELTA_OPTS = { closeOut: 'never', cache: false } as const

/**
 * Input streams the test pushes into directly, standing in for the streams
 * `createInputStreams` builds from DOM events: `position`, `wheel` and
 * `cmdWheel` carry no value until one is pushed, `held` and `hovering` start
 * false, and the two wheel streams cache nothing, which is how the real bundle
 * behaves.
 */
const syntheticInputs = () => {
  const position = stream<PointerPosition>(KEEP_OPEN)
  const held = reactive(false, KEEP_OPEN)
  const hovering = reactive(false, KEEP_OPEN)
  const wheel = stream<number>(WHEEL_DELTA_OPTS)
  const cmdWheel = stream<number>(WHEEL_DELTA_OPTS)
  const inputs: InputStreams = { position, held, hovering, wheel, cmdWheel }
  return { inputs, position, held, hovering, wheel, cmdWheel }
}

/**
 * Dispatches a synthetic wheel event on `target`, carrying the fields the wheel
 * streams read. Node's `EventTarget` accepts a plain `Event` with extra fields
 * assigned, so the real input streams run here without a DOM.
 */
const dispatchWheel = (target: EventTarget, deltaY: number, metaKey: boolean) => {
  target.dispatchEvent(Object.assign(new Event('wheel', { cancelable: true }), { deltaY, metaKey }))
}

/** A `deltaY` large enough that a handful of events reach either clamp. */
const BIG_WHEEL_STEP = 1000

describe('defaultSortilegeWiring', () => {
  it('routes every input to its own parameter', () => {
    const { inputs, position, held, hovering, wheel, cmdWheel } = syntheticInputs()
    const params = createSortilegeParams()
    applyWiring(inputs, params, defaultSortilegeWiring)

    position.next({ x: 20, y: 30 })
    expect(params.position.deref()).toEqual({ x: 20, y: 30 })

    held.next(true)
    expect(params.engaged.deref()).toBe(true)
    held.next(false)
    expect(params.engaged.deref()).toBe(false)

    hovering.next(true)
    expect(params.hovering.deref()).toBe(true)
    expect(params.engaged.deref()).toBe(false)
    hovering.next(false)
    expect(params.hovering.deref()).toBe(false)

    wheel.next(-100)
    expect(params.speed.deref()).toBeGreaterThan(SORTILEGE_DEFAULTS.speed)
    expect(params.scale.deref()).toBe(SORTILEGE_DEFAULTS.scale)

    const speedBeforeCmdWheel = params.speed.deref()
    cmdWheel.next(-100)
    expect(params.scale.deref()).toBeGreaterThan(SORTILEGE_DEFAULTS.scale)
    expect(params.speed.deref()).toBe(speedBeforeCmdWheel)

    wheel.next(200)
    expect(params.speed.deref()).toBeLessThan(SORTILEGE_DEFAULTS.speed)
    cmdWheel.next(200)
    expect(params.scale.deref()).toBeLessThan(SORTILEGE_DEFAULTS.scale)
  })

  it('clamps speed and scale at both ends', () => {
    const { inputs, wheel, cmdWheel } = syntheticInputs()
    const params = createSortilegeParams()
    applyWiring(inputs, params, defaultSortilegeWiring)

    for (let i = 0; i < 20; i++) wheel.next(-BIG_WHEEL_STEP)
    expect(params.speed.deref()).toBe(SPEED_BOUNDS.max)
    for (let i = 0; i < 20; i++) wheel.next(BIG_WHEEL_STEP)
    expect(params.speed.deref()).toBe(SPEED_BOUNDS.min)

    for (let i = 0; i < 20; i++) cmdWheel.next(-BIG_WHEEL_STEP)
    expect(params.scale.deref()).toBe(SCALE_BOUNDS.max)
    for (let i = 0; i < 20; i++) cmdWheel.next(BIG_WHEEL_STEP)
    expect(params.scale.deref()).toBe(SCALE_BOUNDS.min)
  })
})

describe('applyWiring', () => {
  it('stops every parameter update once disposed, and leaves the inputs live', () => {
    const { inputs, position, held, wheel, cmdWheel } = syntheticInputs()
    const params = createSortilegeParams()
    const dispose = applyWiring(inputs, params, defaultSortilegeWiring)

    position.next({ x: 1, y: 1 })
    wheel.next(-100)
    const speedWhenDisposed = params.speed.deref()
    dispose()

    const seen: PointerPosition[] = []
    const observer = inputs.position.subscribe({
      next: (value: PointerPosition) => {
        seen.push(value)
      },
    })

    position.next({ x: 2, y: 2 })
    held.next(true)
    wheel.next(-100)
    cmdWheel.next(-100)

    expect(params.position.deref()).toEqual({ x: 1, y: 1 })
    expect(params.engaged.deref()).toBe(false)
    expect(params.speed.deref()).toBe(speedWhenDisposed)
    expect(params.scale.deref()).toBe(SORTILEGE_DEFAULTS.scale)
    expect(seen).toEqual([
      { x: 1, y: 1 },
      { x: 2, y: 2 },
    ])

    observer.unsubscribe()
  })

  it('resumes updates when the same wiring is applied again', () => {
    const { inputs, position } = syntheticInputs()
    const params = createSortilegeParams()

    const dispose = applyWiring(inputs, params, defaultSortilegeWiring)
    position.next({ x: 1, y: 1 })
    dispose()
    position.next({ x: 2, y: 2 })
    expect(params.position.deref()).toEqual({ x: 1, y: 1 })

    const disposeAgain = applyWiring(inputs, params, defaultSortilegeWiring)
    position.next({ x: 3, y: 3 })
    expect(params.position.deref()).toEqual({ x: 3, y: 3 })

    disposeAgain()
  })

  it('leaves speed and scale untouched when re-applied with no wheel event in between', () => {
    const target = new EventTarget()
    const inputs = createInputStreams(target)
    const params = createSortilegeParams()

    const dispose = applyWiring(inputs, params, defaultSortilegeWiring)
    dispatchWheel(target, -100, false)
    dispatchWheel(target, -100, true)
    const speedAfterWheel = params.speed.deref()
    const scaleAfterCmdWheel = params.scale.deref()
    expect(speedAfterWheel).toBeGreaterThan(SORTILEGE_DEFAULTS.speed)
    expect(scaleAfterCmdWheel).toBeGreaterThan(SORTILEGE_DEFAULTS.scale)

    dispose()
    const disposeAgain = applyWiring(inputs, params, defaultSortilegeWiring)

    expect(params.speed.deref()).toBe(speedAfterWheel)
    expect(params.scale.deref()).toBe(scaleAfterCmdWheel)

    disposeAgain()
  })
})

describe('wireWhileSelected', () => {
  afterEach(() => {
    selectedTool.next(null)
  })

  it('applies the wiring while the tool is selected and disposes it on deselect', () => {
    const { inputs, position } = syntheticInputs()
    const params = createSortilegeParams()
    const stopFollowing = wireWhileSelected('sortilege', inputs, params, defaultSortilegeWiring)

    position.next({ x: 1, y: 1 })
    expect(params.position.deref()).toEqual(SORTILEGE_DEFAULTS.position)

    selectedTool.next('sortilege')
    position.next({ x: 2, y: 2 })
    expect(params.position.deref()).toEqual({ x: 2, y: 2 })

    selectedTool.next(null)
    position.next({ x: 3, y: 3 })
    expect(params.position.deref()).toEqual({ x: 2, y: 2 })

    stopFollowing()
  })

  it('stops following the selection once its disposer runs', () => {
    const { inputs, position } = syntheticInputs()
    const params = createSortilegeParams()
    const stopFollowing = wireWhileSelected('sortilege', inputs, params, defaultSortilegeWiring)

    selectedTool.next('sortilege')
    position.next({ x: 4, y: 4 })
    stopFollowing()

    position.next({ x: 5, y: 5 })
    expect(params.position.deref()).toEqual({ x: 4, y: 4 })

    selectedTool.next('sortilege')
    position.next({ x: 6, y: 6 })
    expect(params.position.deref()).toEqual({ x: 4, y: 4 })
  })
})
