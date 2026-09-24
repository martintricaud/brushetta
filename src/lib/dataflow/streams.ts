import { fromDOMEvent, fromRAF, reactive } from '@thi.ng/rstream'
import type { ISubscribable, Stream } from '@thi.ng/rstream'
import { dedupe, filter, map } from '@thi.ng/transducers'
import { Vec2 } from '@thi.ng/vectors/vec2'

// `never` keeps the stream open across a wiring swap.
export const KEEP_OPEN = { closeOut: 'never' } as const

const WHEEL_DELTA_OPTS = { ...KEEP_OPEN, cache: false } as const

export interface PointerTarget extends EventTarget {
  setPointerCapture?(pointerId: number): void
  releasePointerCapture?(pointerId: number): void
}

const samePosition = (a: Vec2, b: Vec2): boolean => a.x === b.x && a.y === b.y

export const createInputStreams = (target: PointerTarget) => {
  // Vec2 is mutable: each event builds its own and nothing writes it.
  const moves = fromDOMEvent(target, 'pointermove', false, KEEP_OPEN)
  const position: ISubscribable<Vec2> = moves.transform(
    map((e: PointerEvent): Vec2 => new Vec2([e.offsetX, e.offsetY])),
    dedupe<Vec2>(samePosition),
    KEEP_OPEN,
  )

  const held: Stream<boolean> = reactive(false, KEEP_OPEN)
  const grab = {
    next: (e: PointerEvent) => {
      target.setPointerCapture?.(e.pointerId)
      held.next(true)
    },
  }
  // rstream tags each subscriber object; two events need two.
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
  const wheelDelta = (withMetaKey: boolean): ISubscribable<number> =>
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

export type InputStreams = ReturnType<typeof createInputStreams>

let clock: Stream<number> | undefined

export const frameClock = (): Stream<number> => (clock ??= fromRAF(KEEP_OPEN))

/** `ISubscribable` is invariant in `T`; a `Stream<SortMethod>` is not one over `string`. */
export interface Readable<T> {
  subscribe(run: (value: T) => void): { unsubscribe(): boolean }
}

export const toStore = <T>(src: ISubscribable<T>): Readable<T> => ({
  subscribe: (run: (value: T) => void) => src.subscribe({ next: run }),
})

export const mapStore = <A, B>(src: ISubscribable<A>, project: (value: A) => B): Readable<B> => ({
  subscribe: (run: (value: B) => void) => src.subscribe({ next: (value: A) => run(project(value)) }),
})
