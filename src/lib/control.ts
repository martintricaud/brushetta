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

/** Shows a square of grey levels and writes nothing. `levels` gives one level per pixel. */
export const raster = <T>(
  label: string,
  param: Stream<T>,
  side: number,
  levels: (value: T) => Uint8ClampedArray,
) => ({
  kind: 'raster' as const,
  label,
  side,
  value: mapStore(param, levels),
})

export type RasterControl = ReturnType<typeof raster>

/** Hands the image file the user picks to `load`. */
export const file = (label: string, load: (picked: Blob) => void) => ({
  kind: 'file' as const,
  label,
  load,
})

export type FileControl = ReturnType<typeof file>

export type Control = ChoiceControl | NumberControl | RasterControl | FileControl
