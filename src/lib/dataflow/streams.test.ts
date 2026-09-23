import { reactive } from '@thi.ng/rstream'
import type { ISubscribable } from '@thi.ng/rstream'
import { describe, expect, it, vi } from 'vitest'
import { toStore } from './store'
import { KEEP_OPEN, createInputStreams, frameClock } from './streams'

/**
 * Dispatches a synthetic event carrying the fields the streams read. Node's
 * `EventTarget` accepts a plain `Event` with extra fields assigned, so these
 * tests need no DOM environment. Events are cancelable so that a test can
 * observe `preventDefault()`.
 */
const dispatch = <T extends object>(target: EventTarget, type: string, fields: T) => {
  const event = Object.assign(new Event(type, { cancelable: true }), fields)
  target.dispatchEvent(event)
  return event
}

/**
 * An event target carrying spies for the two pointer-capture methods, standing
 * in for the canvas element. Node's `EventTarget` has no pointer capture of its
 * own, so the spies are what makes the capture calls observable in these tests.
 */
const targetWithCaptureSpies = () =>
  Object.assign(new EventTarget(), {
    setPointerCapture: vi.fn<(pointerId: number) => void>(),
    releasePointerCapture: vi.fn<(pointerId: number) => void>(),
  })

/** Subscribes to `src` and records everything it delivers until `unsubscribe` is called. */
const collect = <T>(src: ISubscribable<T>) => {
  const values: T[] = []
  const sub = src.subscribe({
    next: (value: T) => {
      values.push(value)
    },
  })
  return { values, unsubscribe: () => sub.unsubscribe() }
}

/**
 * Asserts the `KEEP_OPEN` guarantee on one stream: after its last subscriber
 * leaves, the stream stays live, so a later subscriber receives the cached value
 * and every value fired afterwards. `fire(step)` triggers one input event and
 * `expected(step)` is the value the stream must then carry.
 */
const expectSurvivesResubscribe = <T>(
  src: ISubscribable<T>,
  fire: (step: number) => void,
  expected: (step: number) => T,
) => {
  const first = collect(src)
  fire(1)
  expect(first.values.at(-1)).toEqual(expected(1))

  first.unsubscribe()
  fire(2)
  expect(first.values.at(-1)).toEqual(expected(1))

  const second = collect(src)
  expect(second.values).toEqual([expected(2)])
  fire(3)
  expect(second.values).toEqual([expected(2), expected(3)])
}

/**
 * Asserts the same `KEEP_OPEN` guarantee on a stream that caches nothing, which
 * is how the two wheel streams are built. The witness differs because there is
 * no cached value to redeliver: a new subscriber must receive nothing until the
 * next event is fired, and must receive that event, which proves both that the
 * stream stayed live and that it replays no earlier delta.
 */
const expectUncachedSurvivesResubscribe = <T>(
  src: ISubscribable<T>,
  fire: (step: number) => void,
  expected: (step: number) => T,
) => {
  const first = collect(src)
  fire(1)
  expect(first.values).toEqual([expected(1)])

  first.unsubscribe()
  fire(2)
  expect(first.values).toEqual([expected(1)])

  const second = collect(src)
  expect(second.values).toEqual([])
  fire(3)
  expect(second.values).toEqual([expected(3)])
}

describe('createInputStreams', () => {
  it('maps each pointermove to the position within the target', () => {
    const target = new EventTarget()
    const position = collect(createInputStreams(target).position)

    dispatch(target, 'pointermove', { offsetX: 12, offsetY: 34 })
    dispatch(target, 'pointermove', { offsetX: 56, offsetY: 78 })

    expect(position.values).toEqual([
      { x: 12, y: 34 },
      { x: 56, y: 78 },
    ])
  })

  it('emits once for two pointer events reporting the same pixel', () => {
    const target = new EventTarget()
    const position = collect(createInputStreams(target).position)

    dispatch(target, 'pointermove', { offsetX: 12, offsetY: 34 })
    dispatch(target, 'pointermove', { offsetX: 12, offsetY: 34 })
    dispatch(target, 'pointermove', { offsetX: 12, offsetY: 35 })
    dispatch(target, 'pointermove', { offsetX: 12, offsetY: 35 })
    dispatch(target, 'pointermove', { offsetX: 12, offsetY: 34 })

    expect(position.values).toEqual([
      { x: 12, y: 34 },
      { x: 12, y: 35 },
      { x: 12, y: 34 },
    ])
  })

  it('holds while the pointer is down and releases on pointerup or pointercancel', () => {
    const target = new EventTarget()
    const held = collect(createInputStreams(target).held)

    expect(held.values).toEqual([false])

    dispatch(target, 'pointerdown', {})
    dispatch(target, 'pointerup', {})
    dispatch(target, 'pointerdown', {})
    dispatch(target, 'pointercancel', {})

    expect(held.values).toEqual([false, true, false, true, false])
  })

  it('hovers between pointerenter and pointerleave', () => {
    const target = new EventTarget()
    const hovering = collect(createInputStreams(target).hovering)

    expect(hovering.values).toEqual([false])

    dispatch(target, 'pointerenter', {})
    dispatch(target, 'pointerleave', {})
    dispatch(target, 'pointerenter', {})

    expect(hovering.values).toEqual([false, true, false, true])
  })

  it('captures the pointer on pointerdown and releases it on pointerup', () => {
    const target = targetWithCaptureSpies()
    const held = collect(createInputStreams(target).held)

    dispatch(target, 'pointerdown', { pointerId: 7 })
    expect(target.setPointerCapture).toHaveBeenCalledWith(7)
    expect(target.releasePointerCapture).not.toHaveBeenCalled()

    dispatch(target, 'pointerup', { pointerId: 7 })
    expect(target.releasePointerCapture).toHaveBeenCalledWith(7)
    expect(held.values).toEqual([false, true, false])
  })

  it('releases the captured pointer on pointercancel', () => {
    const target = targetWithCaptureSpies()
    createInputStreams(target)

    dispatch(target, 'pointerdown', { pointerId: 3 })
    dispatch(target, 'pointercancel', { pointerId: 3 })

    expect(target.setPointerCapture).toHaveBeenCalledWith(3)
    expect(target.releasePointerCapture).toHaveBeenCalledWith(3)
  })

  it('routes each wheel event to exactly one stream, on the meta key', () => {
    const target = new EventTarget()
    const inputs = createInputStreams(target)
    const wheel = collect(inputs.wheel)
    const cmdWheel = collect(inputs.cmdWheel)

    dispatch(target, 'wheel', { deltaY: 3, metaKey: false })
    expect(wheel.values).toEqual([3])
    expect(cmdWheel.values).toEqual([])

    dispatch(target, 'wheel', { deltaY: -5, metaKey: true })
    expect(wheel.values).toEqual([3])
    expect(cmdWheel.values).toEqual([-5])
  })

  it('prevents the default action of every wheel event', () => {
    const target = new EventTarget()
    createInputStreams(target)

    const plain = dispatch(target, 'wheel', { deltaY: 3, metaKey: false })
    const withMeta = dispatch(target, 'wheel', { deltaY: 3, metaKey: true })

    expect(plain.defaultPrevented).toBe(true)
    expect(withMeta.defaultPrevented).toBe(true)
  })

  it('keeps the position stream live across a full unsubscribe and resubscribe', () => {
    const target = new EventTarget()
    expectSurvivesResubscribe(
      createInputStreams(target).position,
      (step) => dispatch(target, 'pointermove', { offsetX: step, offsetY: step }),
      (step) => ({ x: step, y: step }),
    )
  })

  it('keeps the held stream live across a full unsubscribe and resubscribe', () => {
    const target = new EventTarget()
    expectSurvivesResubscribe(
      createInputStreams(target).held,
      (step) => dispatch(target, step % 2 === 1 ? 'pointerdown' : 'pointerup', {}),
      (step) => step % 2 === 1,
    )
  })

  it('keeps the hovering stream live across a full unsubscribe and resubscribe', () => {
    const target = new EventTarget()
    expectSurvivesResubscribe(
      createInputStreams(target).hovering,
      (step) => dispatch(target, step % 2 === 1 ? 'pointerenter' : 'pointerleave', {}),
      (step) => step % 2 === 1,
    )
  })

  it('keeps the wheel stream live across a resubscribe without replaying a delta', () => {
    const target = new EventTarget()
    expectUncachedSurvivesResubscribe(
      createInputStreams(target).wheel,
      (step) => dispatch(target, 'wheel', { deltaY: step, metaKey: false }),
      (step) => step,
    )
  })

  it('keeps the cmd+wheel stream live across a resubscribe without replaying a delta', () => {
    const target = new EventTarget()
    expectUncachedSurvivesResubscribe(
      createInputStreams(target).cmdWheel,
      (step) => dispatch(target, 'wheel', { deltaY: step, metaKey: true }),
      (step) => step,
    )
  })
})

describe('toStore', () => {
  it('delivers the cached value and every later value to a plain callback', () => {
    const src = reactive('a', KEEP_OPEN)
    const seen: string[] = []

    const sub = toStore(src).subscribe((value) => {
      seen.push(value)
    })
    expect(seen).toEqual(['a'])

    src.next('b')
    expect(seen).toEqual(['a', 'b'])

    sub.unsubscribe()
    src.next('c')
    expect(seen).toEqual(['a', 'b'])
  })
})

describe('frameClock', () => {
  it('returns one shared stream, created on first call', () => {
    expect(frameClock()).toBe(frameClock())
  })
})
