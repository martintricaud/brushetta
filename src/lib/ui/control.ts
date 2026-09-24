import type { Stream } from '@thi.ng/rstream'
import { mapStore, toStore } from '../dataflow/streams'
import type { Readable } from '../dataflow/streams'
import type { Bounds } from '../dataflow/wiring'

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

export type Control = ChoiceControl | NumberControl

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
