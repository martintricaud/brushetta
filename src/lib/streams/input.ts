import { fromDOMEvent, reactive } from '@thi.ng/rstream'
import type { ISubscribable, Stream } from '@thi.ng/rstream'
import { filter, map } from '@thi.ng/transducers'

/** Pointer coordinates in the event target's own pixel space (`offsetX`/`offsetY`). */
export interface PointerPosition {
  readonly x: number
  readonly y: number
}

/**
 * What `createInputStreams` requires of its target: an event target that may
 * also support pointer capture. Both capture methods are declared optional so
 * that a bare `EventTarget` stays a valid target, which is what the tests pass;
 * an `Element` satisfies the interface with its own required methods.
 */
export interface InputTarget extends EventTarget {
  setPointerCapture?(pointerId: number): void
  releasePointerCapture?(pointerId: number): void
}

/** The raw input streams that a wiring layer connects to tool parameters. */
export interface InputStreams {
  /** Cursor position, emitted on every `pointermove` over the target. */
  readonly position: ISubscribable<PointerPosition>
  /** True while a pointer is held down on the target, false after it is released or cancelled. */
  readonly held: ISubscribable<boolean>
  /** True while the pointer is over the target, false once it leaves. */
  readonly hovering: ISubscribable<boolean>
  /** The `deltaY` of wheel events fired without the meta key. */
  readonly wheel: ISubscribable<number>
  /** The `deltaY` of wheel events fired with the meta key held. */
  readonly cmdWheel: ISubscribable<number>
}

/**
 * Options for every stream created here. rstream's default `closeOut` mode is
 * `"last"`, which closes a stream once its last subscriber leaves; the input
 * streams outlive their subscribers, because a wiring swap unsubscribes every
 * connection and then attaches new ones, so they must be created with `"never"`.
 */
const KEEP_OPEN = { closeOut: 'never' } as const

/**
 * Options for the two wheel-delta streams. A wheel delta is an increment, valid
 * only at the moment it is fired: rstream caches the last value by default and
 * pushes it to every new subscriber, so a re-applied wiring would receive the
 * previous delta and apply it a second time as a fresh multiplicative step,
 * moving speed or scale with no wheel event. `cache: false` drops the cache, so
 * these streams deliver only deltas fired while a subscriber is attached, and
 * `deref()` on them returns undefined.
 */
const WHEEL_DELTA_OPTS = { closeOut: 'never', cache: false } as const

/**
 * Creates the raw input streams for `target`, attaching one DOM listener per
 * event kind. `position` reports coordinates relative to `target`, so the caller
 * passes the element those coordinates must belong to, normally the canvas.
 *
 * The wheel listener is registered as non-passive and calls `preventDefault()`
 * on every wheel event, because the app consumes both plain wheel (sorting
 * speed) and meta+wheel (mask size), and the browser would otherwise scroll or
 * zoom the page.
 *
 * The target captures the pointer on `pointerdown` and releases it on
 * `pointerup`/`pointercancel`. Capture keeps `position` reporting coordinates
 * while a drag leaves the target, and it guarantees the release event arrives
 * here, so `held` cannot stay true after the pointer is let go off-target.
 */
export const createInputStreams = (target: InputTarget): InputStreams => {
  const position = fromDOMEvent(target, 'pointermove', false, KEEP_OPEN).transform(
    map((e: PointerEvent): PointerPosition => ({ x: e.offsetX, y: e.offsetY })),
    KEEP_OPEN,
  )

  const held: Stream<boolean> = reactive(false, KEEP_OPEN)
  const grab = {
    next: (e: PointerEvent) => {
      target.setPointerCapture?.(e.pointerId)
      held.next(true)
    },
  }
  // Built per call: rstream wraps each subscriber object in a subscription and
  // tags it, so `pointerup` and `pointercancel` need one object each.
  const release = () => ({
    next: (e: PointerEvent) => {
      target.releasePointerCapture?.(e.pointerId)
      held.next(false)
    },
  })
  fromDOMEvent(target, 'pointerdown', false, KEEP_OPEN).subscribe(grab, KEEP_OPEN)
  fromDOMEvent(target, 'pointerup', false, KEEP_OPEN).subscribe(release(), KEEP_OPEN)
  fromDOMEvent(target, 'pointercancel', false, KEEP_OPEN).subscribe(release(), KEEP_OPEN)

  // `hovering` reports presence over the target, which no other stream does:
  // `position` only moves on `pointermove`, so a consumer that draws at the
  // cursor would otherwise draw at the top-left corner from page load until the
  // first move.
  const hovering: Stream<boolean> = reactive(false, KEEP_OPEN)
  fromDOMEvent(target, 'pointerenter', false, KEEP_OPEN).subscribe(
    { next: () => hovering.next(true) },
    KEEP_OPEN,
  )
  fromDOMEvent(target, 'pointerleave', false, KEEP_OPEN).subscribe(
    { next: () => hovering.next(false) },
    KEEP_OPEN,
  )

  const wheelEvents = fromDOMEvent(target, 'wheel', { passive: false }, KEEP_OPEN)
  wheelEvents.subscribe({ next: (e: WheelEvent) => e.preventDefault() }, KEEP_OPEN)
  const wheelDelta = (withMetaKey: boolean) =>
    wheelEvents.transform(
      filter((e: WheelEvent) => e.metaKey === withMetaKey),
      map((e: WheelEvent) => e.deltaY),
      WHEEL_DELTA_OPTS,
    )

  return {
    position,
    held,
    hovering,
    wheel: wheelDelta(false),
    cmdWheel: wheelDelta(true),
  }
}
