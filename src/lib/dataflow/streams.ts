import type { Point } from '../field/field'
import { fromDOMEvent, fromRAF, reactive } from '@thi.ng/rstream'
import type { ISubscribable, Stream } from '@thi.ng/rstream'
import { dedupe, filter, map } from '@thi.ng/transducers'

/** A wiring swap unsubscribes every connection; `never` keeps the stream open across it. */
export const KEEP_OPEN = { closeOut: 'never' } as const

/** A cached delta would reach each new subscriber as a second wheel step. */
const WHEEL_DELTA_OPTS = { ...KEEP_OPEN, cache: false } as const

export interface InputTarget extends EventTarget {
  setPointerCapture?(pointerId: number): void
  releasePointerCapture?(pointerId: number): void
}

export interface InputStreams {
  readonly position: ISubscribable<Point>
  readonly held: ISubscribable<boolean>
  readonly hovering: ISubscribable<boolean>
  readonly wheel: ISubscribable<number>
  readonly cmdWheel: ISubscribable<number>
}

const samePoint = (a: Point, b: Point): boolean => a.x === b.x && a.y === b.y

export const createInputStreams = (target: InputTarget): InputStreams => {
  const position = fromDOMEvent(target, 'pointermove', false, KEEP_OPEN).transform(
    map((e: PointerEvent): Point => ({ x: e.offsetX, y: e.offsetY })),
    dedupe<Point>(samePoint),
    KEEP_OPEN,
  )

  const held: Stream<boolean> = reactive(false, KEEP_OPEN)
  const grab = {
    next: (e: PointerEvent) => {
      target.setPointerCapture?.(e.pointerId)
      held.next(true)
    },
  }
  // rstream tags each subscriber object, so these two events need two.
  const release = () => ({
    next: (e: PointerEvent) => {
      target.releasePointerCapture?.(e.pointerId)
      held.next(false)
    },
  })
  fromDOMEvent(target, 'pointerdown', false, KEEP_OPEN).subscribe(grab, KEEP_OPEN)
  fromDOMEvent(target, 'pointerup', false, KEEP_OPEN).subscribe(release(), KEEP_OPEN)
  fromDOMEvent(target, 'pointercancel', false, KEEP_OPEN).subscribe(release(), KEEP_OPEN)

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

let clock: Stream<number> | undefined

export const frameClock = (): Stream<number> => (clock ??= fromRAF(KEEP_OPEN))
