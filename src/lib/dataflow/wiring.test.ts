import { reactive, stream } from '@thi.ng/rstream'
import type { Stream } from '@thi.ng/rstream'
import { describe, expect, it } from 'vitest'
import type { Point } from '../field/field'
import { KEEP_OPEN, createInputStreams } from './streams'
import type { InputStreams } from './streams'
import { Bounds, SCALE_BOUNDS, SPEED_BOUNDS, applyWiring, scaleByWheel } from './wiring'

/** Wheel deltas are not cached; see `WHEEL_DELTA_OPTS` in `streams.ts`. */
const WHEEL_DELTA_OPTS = { ...KEEP_OPEN, cache: false } as const

/**
 * Input streams the test pushes into directly, standing in for the streams
 * `createInputStreams` builds from DOM events: `position`, `wheel` and
 * `cmdWheel` carry no value until one is pushed, `held` and `hovering` start
 * false, and the two wheel streams cache nothing, which is how the real bundle
 * behaves.
 */
const syntheticInputs = () => {
  const position = stream<Point>(KEEP_OPEN)
  const held = reactive(false, KEEP_OPEN)
  const hovering = reactive(false, KEEP_OPEN)
  const wheel = stream<number>(WHEEL_DELTA_OPTS)
  const cmdWheel = stream<number>(WHEEL_DELTA_OPTS)
  const inputs: InputStreams = { position, held, hovering, wheel, cmdWheel }
  return { inputs, position, held, hovering, wheel, cmdWheel }
}

/**
 * A parameter bundle standing in for a tool's, holding the four kinds of value
 * a wiring drives: a position, a flag and two wheel-scaled numbers. `applyWiring`
 * is generic over the bundle, so these tests own theirs and name no tool.
 */
interface TestParams {
  readonly position: Stream<Point>
  readonly engaged: Stream<boolean>
  readonly speed: Stream<number>
  readonly scale: Stream<number>
}

/** The value each test parameter carries until the wiring writes into it. */
const TEST_DEFAULTS = { position: { x: 0, y: 0 }, engaged: false, speed: 2000, scale: 48 }

const testParams = (): TestParams => ({
  position: reactive<Point>(TEST_DEFAULTS.position, KEEP_OPEN),
  engaged: reactive(TEST_DEFAULTS.engaged, KEEP_OPEN),
  speed: reactive(TEST_DEFAULTS.speed, KEEP_OPEN),
  scale: reactive(TEST_DEFAULTS.scale, KEEP_OPEN),
})

/** The wiring under test: one connection per input, as a tool's own wiring is built. */
const testWiring = [
  (inputs: InputStreams, params: TestParams) =>
    inputs.position.subscribe({ next: (position) => params.position.next(position) }),
  (inputs: InputStreams, params: TestParams) =>
    inputs.held.subscribe({ next: (held) => params.engaged.next(held) }),
  (inputs: InputStreams, params: TestParams) =>
    inputs.wheel.subscribe({
      next: (deltaY) => scaleByWheel(params.speed, TEST_DEFAULTS.speed, SPEED_BOUNDS, deltaY),
    }),
  (inputs: InputStreams, params: TestParams) =>
    inputs.cmdWheel.subscribe({
      next: (deltaY) => scaleByWheel(params.scale, TEST_DEFAULTS.scale, SCALE_BOUNDS, deltaY),
    }),
]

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

const BOUNDS: Bounds[] = [
  { min: 0, max: 10 },
  { min: 5, max: 20 },
  { min: -5, max: 8 },
]

describe('Bounds', () => {
  const [a, b, c] = BOUNDS

  it('leaves bounds unchanged when intersected with the unbounded ones on either side', () => {
    expect(Bounds.intersect(Bounds.unbounded, a)).toEqual(a)
    expect(Bounds.intersect(a, Bounds.unbounded)).toEqual(a)
  })

  it('intersects three bounds to the same bounds whichever pair is intersected first', () => {
    expect(Bounds.intersect(Bounds.intersect(a, b), c)).toEqual(
      Bounds.intersect(a, Bounds.intersect(b, c)),
    )
  })
})

describe('scaleByWheel', () => {
  const bounds: Bounds = { min: 10, max: 1000 }

  it('multiplies the value up on a negative delta and down on a positive one', () => {
    const param = reactive(100, KEEP_OPEN)

    scaleByWheel(param, 100, bounds, -100)
    expect(param.deref()).toBeGreaterThan(100)

    const raised = param.deref() ?? 0
    scaleByWheel(param, 100, bounds, 100)
    expect(param.deref()).toBeLessThan(raised)
  })

  it('holds the value within the bounds at both ends', () => {
    const param = reactive(100, KEEP_OPEN)

    for (let i = 0; i < 20; i++) scaleByWheel(param, 100, bounds, -BIG_WHEEL_STEP)
    expect(param.deref()).toBe(bounds.max)

    for (let i = 0; i < 20; i++) scaleByWheel(param, 100, bounds, BIG_WHEEL_STEP)
    expect(param.deref()).toBe(bounds.min)
  })

  it('scales the fallback when the stream carries no value', () => {
    const param = stream<number>(KEEP_OPEN)

    scaleByWheel(param, 100, bounds, -100)
    expect(param.deref()).toBeGreaterThan(100)
  })
})

describe('applyWiring', () => {
  it('stops every parameter update once disposed, and leaves the inputs live', () => {
    const { inputs, position, held, wheel, cmdWheel } = syntheticInputs()
    const params = testParams()
    const dispose = applyWiring(inputs, params, testWiring)

    position.next({ x: 1, y: 1 })
    wheel.next(-100)
    const speedWhenDisposed = params.speed.deref()
    dispose()

    const seen: Point[] = []
    const observer = inputs.position.subscribe({
      next: (value: Point) => {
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
    expect(params.scale.deref()).toBe(TEST_DEFAULTS.scale)
    expect(seen).toEqual([
      { x: 1, y: 1 },
      { x: 2, y: 2 },
    ])

    observer.unsubscribe()
  })

  it('resumes updates when the same wiring is applied again', () => {
    const { inputs, position } = syntheticInputs()
    const params = testParams()

    const dispose = applyWiring(inputs, params, testWiring)
    position.next({ x: 1, y: 1 })
    dispose()
    position.next({ x: 2, y: 2 })
    expect(params.position.deref()).toEqual({ x: 1, y: 1 })

    const disposeAgain = applyWiring(inputs, params, testWiring)
    position.next({ x: 3, y: 3 })
    expect(params.position.deref()).toEqual({ x: 3, y: 3 })

    disposeAgain()
  })

  it('leaves speed and scale untouched when re-applied with no wheel event in between', () => {
    const target = new EventTarget()
    const inputs = createInputStreams(target)
    const params = testParams()

    const dispose = applyWiring(inputs, params, testWiring)
    dispatchWheel(target, -100, false)
    dispatchWheel(target, -100, true)
    const speedAfterWheel = params.speed.deref()
    const scaleAfterCmdWheel = params.scale.deref()
    expect(speedAfterWheel).toBeGreaterThan(TEST_DEFAULTS.speed)
    expect(scaleAfterCmdWheel).toBeGreaterThan(TEST_DEFAULTS.scale)

    dispose()
    const disposeAgain = applyWiring(inputs, params, testWiring)

    expect(params.speed.deref()).toBe(speedAfterWheel)
    expect(params.scale.deref()).toBe(scaleAfterCmdWheel)

    disposeAgain()
  })
})
