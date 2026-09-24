import type { Stream } from '@thi.ng/rstream'
import { entries } from 'remeda'
import type { Bounds } from '../dataflow/wiring'

/** `ISubscribable` is invariant in `T`, so no field could hold a `Stream<SortMethod>` as one over `string`. */
export interface Readable<T> {
  subscribe(run: (value: T) => void): { unsubscribe(): boolean }
}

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

export const choice = <T extends string>(
  label: string,
  param: Stream<T>,
  labels: Record<T, string>,
): ChoiceControl => {
  const options = entries(labels)
  return {
    kind: 'choice',
    label,
    value: { subscribe: (run) => param.subscribe({ next: run }) },
    options,
    choose: (option) => {
      const offered = options.find(([value]) => value === option)
      if (offered !== undefined) param.next(offered[0])
    },
  }
}

export const bounded = (label: string, param: Stream<number>, bounds: Bounds): NumberControl => ({
  kind: 'number',
  label,
  value: { subscribe: (run) => param.subscribe({ next: run }) },
  min: bounds.min,
  max: bounds.max,
  set: (value) => {
    if (value >= bounds.min && value <= bounds.max) param.next(value)
  },
})
