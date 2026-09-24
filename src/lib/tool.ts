import { reactive } from '@thi.ng/rstream'
import type { Stream } from '@thi.ng/rstream'
import { Vec2 } from '@thi.ng/vectors/vec2'
import { keys } from 'remeda'
import { KEEP_OPEN } from './dataflow/streams'
import type { InputStreams } from './dataflow/streams'
import { SCALE_BOUNDS, SPEED_BOUNDS, scaleByWheel } from './dataflow/wiring'
import type { MaskShape } from './mask/mask'
import type { RankId } from './rules/rank'
import type { SortMethod } from './rules/sort'
import { bounded, choice } from './ui/control'
import type { Control } from './ui/control'

export const DEFAULTS = {
  position: Vec2.ZERO.copy(),
  // Radius of a circular mask, or half-width of a square one, in canvas pixels.
  scale: 48,
  // Sort operations per frame: comparisons plus swaps or writes.
  speed: 2000,
  method: 'bubble' as SortMethod,
  shape: 'circle' as MaskShape,
  rank: 'brightness' as RankId,
  engaged: false,
  // Drives the mask outline only; sorting ignores it.
  hovering: false,
}

export type ParamValues = typeof DEFAULTS

export type Params = {
  readonly [K in keyof ParamValues]: Stream<ParamValues[K]>
}

export const createParams = (): Params => ({
  position: reactive(DEFAULTS.position, KEEP_OPEN),
  scale: reactive(DEFAULTS.scale, KEEP_OPEN),
  speed: reactive(DEFAULTS.speed, KEEP_OPEN),
  method: reactive(DEFAULTS.method, KEEP_OPEN),
  shape: reactive(DEFAULTS.shape, KEEP_OPEN),
  rank: reactive(DEFAULTS.rank, KEEP_OPEN),
  engaged: reactive(DEFAULTS.engaged, KEEP_OPEN),
  hovering: reactive(DEFAULTS.hovering, KEEP_OPEN),
})

export const defaultWiring = [
  (inputs: InputStreams, params: Params) =>
    inputs.position.subscribe({ next: (position) => params.position.next(position) }),
  (inputs: InputStreams, params: Params) =>
    inputs.held.subscribe({ next: (held) => params.engaged.next(held) }),
  (inputs: InputStreams, params: Params) =>
    inputs.hovering.subscribe({ next: (hovering) => params.hovering.next(hovering) }),
  (inputs: InputStreams, params: Params) =>
    inputs.wheel.subscribe({
      next: (deltaY) => scaleByWheel(params.speed, DEFAULTS.speed, SPEED_BOUNDS, deltaY),
    }),
  (inputs: InputStreams, params: Params) =>
    inputs.cmdWheel.subscribe({
      next: (deltaY) => scaleByWheel(params.scale, DEFAULTS.scale, SCALE_BOUNDS, deltaY),
    }),
]

const params = createParams()

const METHOD_LABELS: Record<SortMethod, string> = {
  bubble: 'Bubble',
  insertion: 'Insertion',
  merge: 'Merge',
}

const SHAPE_LABELS: Record<MaskShape, string> = {
  circle: 'Circle',
  square: 'Square',
}

const RANK_LABELS: Record<RankId, string> = {
  brightness: 'Brightness',
  hue: 'Hue',
  saturation: 'Saturation',
  red: 'Red',
  green: 'Green',
  blue: 'Blue',
}

const controls: readonly Control[] = [
  choice(
    'Method',
    params.method,
    keys(METHOD_LABELS),
    (method) => method,
    (method) => METHOD_LABELS[method],
  ),
  choice(
    'Shape',
    params.shape,
    keys(SHAPE_LABELS),
    (shape) => shape,
    (shape) => SHAPE_LABELS[shape],
  ),
  choice(
    'Comparator',
    params.rank,
    keys(RANK_LABELS),
    (rank) => rank,
    (rank) => RANK_LABELS[rank],
  ),
  bounded('Speed (operations per frame)', params.speed, SPEED_BOUNDS),
  bounded('Scale (mask radius in pixels)', params.scale, SCALE_BOUNDS),
]

/** The name is data, because a user may rename the tool. */
export const tool = {
  name: 'Sortilege',
  params,
  controls,
  wiring: defaultWiring,
}
