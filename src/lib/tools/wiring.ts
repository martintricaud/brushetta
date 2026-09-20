import type { Stream } from '@thi.ng/rstream'
import { SORTILEGE_DEFAULTS } from './sortilege/params'
import type { SortilegeParams } from './sortilege/params'
import type { InputStreams, Wiring } from './types'

/** The lowest and highest value the wheel may drive a parameter to. */
export interface Bounds {
  readonly min: number
  readonly max: number
}

/** Sorting speed stays between one operation per frame and a million. */
export const SPEED_BOUNDS: Bounds = { min: 1, max: 1_000_000 }

/** Mask scale stays between two pixels and half a large canvas. */
export const SCALE_BOUNDS: Bounds = { min: 2, max: 512 }

/**
 * The exponent applied per unit of `deltaY`. One notch of a typical mouse wheel
 * reports a `deltaY` of about 100, which multiplies the parameter by roughly
 * 1.22 when scrolling up (`deltaY` negative) and 0.82 when scrolling down.
 */
const WHEEL_SENSITIVITY = 0.002

const clamp = (value: number, { min, max }: Bounds): number => Math.min(Math.max(value, min), max)

/**
 * Multiplies the parameter's current value by the factor `deltaY` denotes and
 * clamps the result. The parameter streams are seeded by
 * `createSortilegeParams`, so `deref()` returns a value; `fallback` covers the
 * type rstream declares for the general, unseeded case.
 */
const scaleByWheel = (param: Stream<number>, fallback: number, bounds: Bounds, deltaY: number) =>
  param.next(clamp((param.deref() ?? fallback) * Math.exp(-deltaY * WHEEL_SENSITIVITY), bounds))

/**
 * Applies every connection in `wiring` and returns a disposer that unsubscribes
 * all of them. The connections are ordinary subscriptions with rstream's
 * default close behavior, because a connection is meant to be disposed;
 * unsubscribing one detaches it from its input stream and leaves that stream
 * live, which is what the `closeOut: "never"` on the inputs guarantees.
 */
export const applyWiring = <P>(
  inputs: InputStreams,
  params: P,
  wiring: Wiring<P>,
): (() => void) => {
  const connections = wiring.map((connect) => connect(inputs, params))
  return () => {
    for (const connection of connections) connection.unsubscribe()
  }
}

/**
 * The wiring sortilege starts with: the cursor drives the mask position, the
 * held pointer drives engagement, the pointer's presence over the canvas drives
 * the mask outline, the wheel scales the sorting speed and meta+wheel scales the
 * mask.
 */
export const defaultSortilegeWiring: Wiring<SortilegeParams> = [
  (inputs, params) =>
    inputs.position.subscribe({ next: (position) => params.position.next(position) }),
  (inputs, params) => inputs.held.subscribe({ next: (held) => params.engaged.next(held) }),
  (inputs, params) =>
    inputs.hovering.subscribe({ next: (hovering) => params.hovering.next(hovering) }),
  (inputs, params) =>
    inputs.wheel.subscribe({
      next: (deltaY) =>
        scaleByWheel(params.speed, SORTILEGE_DEFAULTS.speed, SPEED_BOUNDS, deltaY),
    }),
  (inputs, params) =>
    inputs.cmdWheel.subscribe({
      next: (deltaY) =>
        scaleByWheel(params.scale, SORTILEGE_DEFAULTS.scale, SCALE_BOUNDS, deltaY),
    }),
]
