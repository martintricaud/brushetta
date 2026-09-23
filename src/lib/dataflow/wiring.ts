import type { Stream } from '@thi.ng/rstream'
import { clamp } from 'remeda'
import type { InputStreams } from './streams'

/**
 * A live connection: what applying one connection spec returns, narrowed to the
 * single method that undoes it. Every rstream subscription satisfies it.
 */
export interface ActiveConnection {
  unsubscribe(): boolean
}

/**
 * One connection spec: subscribes one input stream into one parameter stream
 * and returns the subscription that undoes it. `P` is the parameter bundle of
 * the tool the wiring drives.
 */
export type Connection<P> = (inputs: InputStreams, params: P) => ActiveConnection

/**
 * A wiring is data, not code baked into the tool: the list of connection specs
 * that bind inputs to a tool's parameters. `applyWiring` turns it into live
 * subscriptions and hands back a disposer, so a wiring can be swapped at
 * runtime by disposing one list and applying another.
 */
export type Wiring<P> = readonly Connection<P>[]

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
 * all of them. The connections are ordinary subscriptions with rstream's
 * default close behavior, because a connection is meant to be disposed;
 * unsubscribing one detaches it from its input stream and leaves that stream
 * live, which is what `KEEP_OPEN` on the inputs guarantees.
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
