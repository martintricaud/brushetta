import type { Stream } from '@thi.ng/rstream'
import { interval, ratio } from 'olduvai'
import type { Domain } from 'olduvai'
import { clamp } from 'remeda'
import type { InputStreams } from './streams'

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

export const intervalOf = (bounds: Bounds): Domain => interval(bounds.min, bounds.max)

export const ratioOf = (bounds: Bounds): Domain => ratio(bounds.min, bounds.max)

export const SPEED_BOUNDS: Bounds = { min: 1, max: 1_000_000 }

export const SCALE_BOUNDS: Bounds = { min: 2, max: 512 }

/** One wheel notch reports a deltaY near 100, scaling by about 1.22 up or 0.82 down. */
const WHEEL_SENSITIVITY = 0.002

export const scaleByWheel = (
  param: Stream<number>,
  fallback: number,
  bounds: Bounds,
  deltaY: number,
) => param.next(clamp((param.deref() ?? fallback) * Math.exp(-deltaY * WHEEL_SENSITIVITY), bounds))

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
