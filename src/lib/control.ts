import type { Stream } from '@thi.ng/rstream'
import { mapStore, toStore } from './streams'
import type { Readable } from './streams'
import type { Bounds } from './wiring'

export interface ChoiceControl {
  readonly kind: 'choice'
  readonly label: string
  readonly value: Readable<string>
  readonly options: readonly (readonly [string, string])[]
  choose(option: string): void
}

export interface NumberControl {
  readonly kind: 'number'
  readonly label: string
  readonly value: Readable<number>
  readonly min: number
  readonly max: number
  set(value: number): void
}


export const choice = <T>(
  label: string,
  param: Stream<T>,
  values: readonly T[],
  key: (value: T) => string,
  text: (value: T) => string,
): ChoiceControl => ({
  kind: 'choice',
  label,
  value: mapStore(param, key),
  options: values.map((value) => [key(value), text(value)] as const),
  choose: (option) => {
    const chosen = values.find((value) => key(value) === option)
    if (chosen !== undefined) param.next(chosen)
  },
})

export const bounded = (label: string, param: Stream<number>, bounds: Bounds): NumberControl => ({
  kind: 'number',
  label,
  value: toStore(param),
  min: bounds.min,
  max: bounds.max,
  set: (value) => {
    if (value >= bounds.min && value <= bounds.max) param.next(value)
  },
})

/** Shows pixels and writes nothing. `cover` gives the positions drawn, in rows of `side`. */
export const raster = <T>(
  label: string,
  param: Stream<T>,
  side: number,
  cover: (value: T) => Int32Array,
) => ({
  kind: 'raster' as const,
  label,
  side,
  value: mapStore(param, cover),
})

export type RasterControl = ReturnType<typeof raster>

export type Control = ChoiceControl | NumberControl | RasterControl
