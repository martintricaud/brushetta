import type { Stream } from '@thi.ng/rstream'
import { clamp } from 'remeda'
import type { InputStreams } from './streams'

/** The lowest and highest value the wheel may drive a parameter to. */
export type Bounds = {
  readonly min: number
  readonly max: number
}

const unbounded: Bounds = { min: -Infinity, max: Infinity }

export const Bounds = {
  unbounded,
  intersect: (a: Bounds, b: Bounds): Bounds => ({
    min: Math.max(a.min, b.min),
    max: Math.min(a.max, b.max),
  }),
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

/**
 * Multiplies the parameter's current value by the factor `deltaY` denotes and
 * clamps the result. A seeded parameter stream answers `deref()` with a value;
 * `fallback` covers the type rstream declares for the general, unseeded case.
 */
export const scaleByWheel = (
  param: Stream<number>,
  fallback: number,
  bounds: Bounds,
  deltaY: number,
) => param.next(clamp((param.deref() ?? fallback) * Math.exp(-deltaY * WHEEL_SENSITIVITY), bounds))

/**
 * Applies every connection in `wiring` and returns a disposer that unsubscribes
 * all of them. One connection subscribes one input stream into one parameter of
 * `params` and hands back the subscription that undoes it, which every rstream
 * subscription is; `P` is the parameter bundle of the tool the wiring drives, so
 * this module applies a wiring without naming a tool.
 *
 * A wiring is data rather than code baked into a tool, so one list can be
 * disposed and another applied at runtime. The connections are ordinary
 * subscriptions with rstream's default close behavior, because a connection is
 * meant to be disposed; unsubscribing one detaches it from its input stream and
 * leaves that stream live, which is what `KEEP_OPEN` on the inputs guarantees.
 */
export const applyWiring = <P>(
  inputs: InputStreams,
  params: P,
  wiring: readonly ((inputs: InputStreams, params: P) => { unsubscribe(): boolean })[],
): (() => void) => {
  const connections = wiring.map((connect) => connect(inputs, params))
  return () => {
    for (const connection of connections) connection.unsubscribe()
  }
}
