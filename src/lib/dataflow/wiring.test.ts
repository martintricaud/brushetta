import { reactive, stream } from '@thi.ng/rstream'
import type { Stream } from '@thi.ng/rstream'
import { Vec2 } from '@thi.ng/vectors/vec2'
import { describe, expect, it } from 'vitest'
import { KEEP_OPEN, createInputStreams } from './streams'
import type { InputStreams } from './streams'
import { Bounds, SCALE_BOUNDS, SPEED_BOUNDS, applyWiring, scaleByWheel } from './wiring'

/** Mirrors `WHEEL_DELTA_OPTS` in `streams.ts`. */
const WHEEL_DELTA_OPTS = { ...KEEP_OPEN, cache: false } as const

const syntheticInputs = () => {
  const position = stream<Vec2>(KEEP_OPEN)
  const held = reactive(false, KEEP_OPEN)
  const hovering = reactive(false, KEEP_OPEN)
  const wheel = stream<number>(WHEEL_DELTA_OPTS)
  const cmdWheel = stream<number>(WHEEL_DELTA_OPTS)
  const inputs: InputStreams = { position, held, hovering, wheel, cmdWheel }
  return { inputs, position, held, hovering, wheel, cmdWheel }
}

/** `applyWiring` is generic over the bundle, so these tests own theirs and name no tool. */
interface TestParams {
  readonly position: Stream<Vec2>
  readonly engaged: Stream<boolean>
  readonly speed: Stream<number>
  readonly scale: Stream<number>
}

const TEST_DEFAULTS = { position: new Vec2([0, 0]), engaged: false, speed: 2000, scale: 48 }

const testParams = (): TestParams => ({
  position: reactive<Vec2>(TEST_DEFAULTS.position, KEEP_OPEN),
  engaged: reactive(TEST_DEFAULTS.engaged, KEEP_OPEN),
  speed: reactive(TEST_DEFAULTS.speed, KEEP_OPEN),
  scale: reactive(TEST_DEFAULTS.scale, KEEP_OPEN),
})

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

    position.next(new Vec2([1, 1]))
    wheel.next(-100)
    const speedWhenDisposed = params.speed.deref()
    dispose()

    const seen: Vec2[] = []
    const observer = inputs.position.subscribe({
      next: (value: Vec2) => {
        seen.push(value)
      },
    })

    position.next(new Vec2([2, 2]))
    held.next(true)
    wheel.next(-100)
    cmdWheel.next(-100)

    expect(params.position.deref()).toEqual(new Vec2([1, 1]))
    expect(params.engaged.deref()).toBe(false)
    expect(params.speed.deref()).toBe(speedWhenDisposed)
    expect(params.scale.deref()).toBe(TEST_DEFAULTS.scale)
    expect(seen).toEqual([new Vec2([1, 1]), new Vec2([2, 2])])

    observer.unsubscribe()
  })

  it('resumes updates when the same wiring is applied again', () => {
    const { inputs, position } = syntheticInputs()
    const params = testParams()

    const dispose = applyWiring(inputs, params, testWiring)
    position.next(new Vec2([1, 1]))
    dispose()
    position.next(new Vec2([2, 2]))
    expect(params.position.deref()).toEqual(new Vec2([1, 1]))

    const disposeAgain = applyWiring(inputs, params, testWiring)
    position.next(new Vec2([3, 3]))
    expect(params.position.deref()).toEqual(new Vec2([3, 3]))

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
