import type { Stream } from '@thi.ng/rstream'
import { entries } from 'remeda'
import type { Bounds } from '../dataflow/wiring'

/**
 * Svelte's store contract over `T`: a callback in, a handle that ends the
 * subscription out. A field carries one of these rather than the parameter
 * stream it shows, because rstream's `ISubscribable<T>` is invariant in `T`, so
 * a `Stream<SortMethod>` is not an `ISubscribable<string>` and a field declared
 * over the wider type could not hold one. The callback here is declared over the
 * wider type and handed the narrower one, which is sound and is what erases each
 * parameter's own type at this boundary.
 */
export interface Readable<T> {
  subscribe(run: (value: T) => void): { unsubscribe(): boolean }
}

/** A select over the values one union type admits. */
export interface ChoiceField {
  readonly kind: 'choice'
  /** The text shown beside the control. */
  readonly label: string
  /** The option the parameter currently holds. */
  readonly value: Readable<string>
  /** Each option, as the value written back and the text shown for it. */
  readonly options: readonly (readonly [string, string])[]
  /** Writes `option` into the parameter, dropping one this field never offered. */
  choose(option: string): void
}

/** A number input bounded on both sides. */
export interface NumberField {
  readonly kind: 'number'
  /** The text shown beside the control. */
  readonly label: string
  /** The number the parameter currently holds. */
  readonly value: Readable<number>
  /** The lowest value the parameter accepts, which the input also advertises. */
  readonly min: number
  /** The highest value the parameter accepts, which the input also advertises. */
  readonly max: number
  /** Writes `value` into the parameter, dropping one outside the bounds. */
  set(value: number): void
}

/** One control of a generated panel. */
export type Field = ChoiceField | NumberField

/**
 * A select for `param`, offering one option per member of the parameter's own
 * type. `labels` is keyed by that type, so a member with no label stops the
 * panel compiling, and remeda's `entries` carries the key type through, so the
 * option `choose` finds is already the type `param` accepts and needs no cast.
 */
export const choice = <T extends string>(
  label: string,
  param: Stream<T>,
  labels: Record<T, string>,
): ChoiceField => {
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

/**
 * A number input for `param`, holding it within `bounds`. A number input reports
 * whatever was typed and its `min`/`max` attributes only mark the field invalid,
 * so the check below is what keeps an out-of-range value out of the parameter;
 * these are also the bounds the wheel clamps the same parameter to. An empty or
 * unparsable field reports `NaN`, which fails the same check.
 */
export const bounded = (label: string, param: Stream<number>, bounds: Bounds): NumberField => ({
  kind: 'number',
  label,
  value: { subscribe: (run) => param.subscribe({ next: run }) },
  min: bounds.min,
  max: bounds.max,
  set: (value) => {
    if (value >= bounds.min && value <= bounds.max) param.next(value)
  },
})
