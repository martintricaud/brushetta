import type { ISubscribable, Stream } from '@thi.ng/rstream'
import { mapStore, toStore } from './streams'
import type { Readable } from './streams'
import { member } from 'olduvai'
import type { Domain } from 'olduvai'

export interface ChoiceControl {
  readonly kind: 'choice'
  readonly label: string
  readonly value: Readable<string>
  readonly options: readonly (readonly [string, string])[]
  /** Shown as a gallery when present. */
  readonly pictures?: { readonly side: number; of(option: string): Uint8ClampedArray | undefined }
  choose(option: string): void
}

export interface NumberControl {
  readonly kind: 'number'
  readonly label: string
  readonly value: Readable<number>
  readonly domain: Domain
  readonly min: number
  readonly max: number
  read(): number
  set(value: number): void
}


export const choice = <T>(
  label: string,
  param: Stream<T>,
  values: readonly T[],
  key: (value: T) => string,
  text: (value: T) => string,
  pictured?: { readonly side: number; readonly levels: (value: T) => Uint8ClampedArray },
): ChoiceControl => ({
  kind: 'choice',
  label,
  value: mapStore(param, key),
  options: values.map((value) => [key(value), text(value)] as const),
  pictures: pictured && {
    side: pictured.side,
    of: (option) => {
      const shown = values.find((value) => key(value) === option)
      return shown && pictured.levels(shown)
    },
  },
  choose: (option) => {
    const chosen = values.find((value) => key(value) === option)
    if (chosen !== undefined) param.next(chosen)
  },
})

export const bounded = (label: string, param: Stream<number>, domain: Domain): NumberControl => ({
  kind: 'number',
  label,
  value: toStore(param),
  domain,
  min: domain.chart.bounds[0],
  max: domain.chart.bounds[1],
  read: () => param.deref() ?? domain.chart.bounds[0],
  set: (value) => {
    if (member(domain, value)) param.next(value)
  },
})

/** Shows grey levels and writes nothing. `reach` is the centre-to-side distance its graduations show. */
export const raster = <T>(
  label: string,
  param: ISubscribable<T>,
  side: number,
  levels: (value: T) => Uint8ClampedArray,
  reach: (value: T) => number = () => 0,
) => ({
  kind: 'raster' as const,
  label,
  side,
  value: mapStore(param, levels),
  reach: mapStore(param, reach),
})

/** A value with two axes, each in `domain`. */
export const handle = (param: Stream<{ readonly x: number; readonly y: number }>, domain: Domain) => ({
  value: toStore(param),
  domain,
  read: () => param.deref() ?? { x: 0, y: 0 },
  set: (to: { readonly x: number; readonly y: number }): void =>
    param.next({ x: domain.into(to.x), y: domain.into(to.y) }),
})

export type Handle = ReturnType<typeof handle>

/** A picture under arrows, beside the parameters it shows. */
export const field = <T>(
  picture: ReturnType<typeof raster<T>>,
  param: ISubscribable<T>,
  arrows: (value: T) => Float32Array,
  moved: Handle,
  parameters: readonly NumberControl[],
) => ({
  ...picture,
  kind: 'field' as const,
  arrows: mapStore(param, arrows),
  handle: moved,
  parameters,
})

export type FieldControl = ReturnType<typeof field>

const ROUND_STEPS = [1, 2, 5, 10]

/** Round values, each with its place from 0 to 1 along the side. */
export const graduations = (reach: number, most = 5) => {
  if (!(reach > 0)) return []
  const rough = (2 * reach) / (most - 1)
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = power * (ROUND_STEPS.find((round) => round * power >= rough) ?? 10)
  const last = Math.floor(reach / step)
  return Array.from({ length: 2 * last + 1 }, (_, index) => {
    const value = (index - last) * step
    return { at: (value + reach) / (2 * reach), label: String(Number(value.toPrecision(6))) }
  })
}

export type RasterControl = ReturnType<typeof raster>

export const file = (label: string, load: (picked: Blob) => void) => ({
  kind: 'file' as const,
  label,
  load,
})

export type FileControl = ReturnType<typeof file>

export type Control = ChoiceControl | NumberControl | RasterControl | FileControl | FieldControl
