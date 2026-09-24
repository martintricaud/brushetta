import { reactive } from '@thi.ng/rstream'
import type { ISubscribable } from '@thi.ng/rstream'
import { Vec2 } from '@thi.ng/vectors/vec2'
import { describe, expect, it, vi } from 'vitest'
import { KEEP_OPEN, createInputStreams, frameClock, mapStore, toStore } from './streams'

/**
 * A plain `Event` with fields assigned: Node's `EventTarget` needs no DOM.
 * Cancelable, so `preventDefault()` is observable.
 */
const dispatch = <T extends object>(target: EventTarget, type: string, fields: T) => {
  const event = Object.assign(new Event(type, { cancelable: true }), fields)
  target.dispatchEvent(event)
  return event
}

/** Node's `EventTarget` has no pointer capture, so spies stand in for it. */
const targetWithCaptureSpies = () =>
  Object.assign(new EventTarget(), {
    setPointerCapture: vi.fn<(pointerId: number) => void>(),
    releasePointerCapture: vi.fn<(pointerId: number) => void>(),
  })

const collect = <T>(src: ISubscribable<T>) => {
  const values: T[] = []
  const sub = src.subscribe({
    next: (value: T) => {
      values.push(value)
    },
  })
  return { values, unsubscribe: () => sub.unsubscribe() }
}

/** The `KEEP_OPEN` guarantee: the stream outlives its last subscriber. */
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

/** The same guarantee without a cache: nothing reaches a new subscriber until the next event. */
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

    expect(position.values).toEqual([new Vec2([12, 34]), new Vec2([56, 78])])
  })

  it('emits once for two pointer events reporting the same pixel', () => {
    const target = new EventTarget()
    const position = collect(createInputStreams(target).position)

    dispatch(target, 'pointermove', { offsetX: 12, offsetY: 34 })
    dispatch(target, 'pointermove', { offsetX: 12, offsetY: 34 })
    dispatch(target, 'pointermove', { offsetX: 12, offsetY: 35 })
    dispatch(target, 'pointermove', { offsetX: 12, offsetY: 35 })
    dispatch(target, 'pointermove', { offsetX: 12, offsetY: 34 })

    expect(position.values).toEqual([new Vec2([12, 34]), new Vec2([12, 35]), new Vec2([12, 34])])
  })

  it('leaves a delivered position untouched when the next pointer event arrives', () => {
    const target = new EventTarget()
    const position = collect(createInputStreams(target).position)

    dispatch(target, 'pointermove', { offsetX: 12, offsetY: 34 })
    const delivered = position.values[0]
    dispatch(target, 'pointermove', { offsetX: 56, offsetY: 78 })

    expect([delivered.x, delivered.y]).toEqual([12, 34])
    expect(position.values[1]).not.toBe(delivered)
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
      (step) => new Vec2([step, step]),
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

describe('mapStore', () => {
  it('projects the cached value and every later value', () => {
    const src = reactive({ id: 'a' }, KEEP_OPEN)
    const seen: string[] = []

    const sub = mapStore(src, (value) => value.id).subscribe((id) => {
      seen.push(id)
    })
    expect(seen).toEqual(['a'])

    src.next({ id: 'b' })
    expect(seen).toEqual(['a', 'b'])

    sub.unsubscribe()
    src.next({ id: 'c' })
    expect(seen).toEqual(['a', 'b'])
  })
})

describe('frameClock', () => {
  it('returns one shared stream, created on first call', () => {
    expect(frameClock()).toBe(frameClock())
  })
})
