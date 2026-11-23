import { reactive } from '@thi.ng/rstream'
import type { Stream } from '@thi.ng/rstream'
import { Vec2 } from '@thi.ng/vectors/vec2'
import { keys } from 'remeda'
import { KEEP_OPEN } from './streams'
import type { InputStreams } from './streams'
import { SCALE_BOUNDS, SPEED_BOUNDS, applyWiring, scaleByWheel } from './wiring'
import { attachRule } from './apply'
import type { Document } from './document'
import { SHAPES, circle } from './shape'
import type { Shape } from './shape'
import { coverage } from './render'
import type { RankId } from './rank'
import type { SortMethod } from './sort'
import { bounded, choice, raster } from './control'
import type { Control } from './control'

export const DEFAULTS = {
  position: Vec2.ZERO.copy(),
  // The half-extent the mask is placed at on each axis, in canvas pixels.
  scale: 48,
  // Sort operations per frame: comparisons plus swaps or writes.
  speed: 2000,
  method: 'bubble' as SortMethod,
  shape: circle,
  rank: 'brightness' as RankId,
  engaged: false,
  // Drives the mask outline only; sorting ignores it.
  hovering: false,
}

export type ParamValues = typeof DEFAULTS

export type Params = {
  readonly [K in keyof ParamValues]: Stream<ParamValues[K]>
}

/** What the outline reads of any tool. */
export type OutlineParams = Pick<Params, 'position' | 'scale' | 'shape' | 'engaged' | 'hovering'>

export const createOutlineParams = (): OutlineParams => ({
  position: reactive(DEFAULTS.position, KEEP_OPEN),
  scale: reactive(DEFAULTS.scale, KEEP_OPEN),
  shape: reactive(DEFAULTS.shape, KEEP_OPEN),
  engaged: reactive(DEFAULTS.engaged, KEEP_OPEN),
  hovering: reactive(DEFAULTS.hovering, KEEP_OPEN),
})

export const createParams = (): Params => ({
  ...createOutlineParams(),
  speed: reactive(DEFAULTS.speed, KEEP_OPEN),
  method: reactive(DEFAULTS.method, KEEP_OPEN),
  rank: reactive(DEFAULTS.rank, KEEP_OPEN),
})

export const outlineWiring = [
  (inputs: InputStreams, params: OutlineParams) =>
    inputs.position.subscribe({ next: (position) => params.position.next(position) }),
  (inputs: InputStreams, params: OutlineParams) =>
    inputs.held.subscribe({ next: (held) => params.engaged.next(held) }),
  (inputs: InputStreams, params: OutlineParams) =>
    inputs.hovering.subscribe({ next: (hovering) => params.hovering.next(hovering) }),
  (inputs: InputStreams, params: OutlineParams) =>
    inputs.cmdWheel.subscribe({
      next: (deltaY) => scaleByWheel(params.scale, DEFAULTS.scale, SCALE_BOUNDS, deltaY),
    }),
]

export const defaultWiring = [
  ...outlineWiring,
  (inputs: InputStreams, params: Params) =>
    inputs.wheel.subscribe({
      next: (deltaY) => scaleByWheel(params.speed, DEFAULTS.speed, SPEED_BOUNDS, deltaY),
    }),
]

const params = createParams()

const METHOD_LABELS: Record<SortMethod, string> = {
  bubble: 'Bubble',
  insertion: 'Insertion',
  merge: 'Merge',
}

const RANK_LABELS: Record<RankId, string> = {
  brightness: 'Brightness',
  hue: 'Hue',
  saturation: 'Saturation',
  red: 'Red',
  green: 'Green',
  blue: 'Blue',
}

const MASK_SIDE = DEFAULTS.scale * 2
const MASK_HALF = (MASK_SIDE - 1) / 2

/** The pixels the sort would take. */
const maskOf = (shape: Shape): Int32Array =>
  coverage(
    shape,
    new Vec2([MASK_HALF, MASK_HALF]),
    MASK_HALF,
    { x: 0, y: 0, width: MASK_SIDE, height: MASK_SIDE },
    MASK_SIDE,
  )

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
    SHAPES,
    (shape) => shape.id,
    (shape) => shape.label,
  ),
  raster('Mask', params.shape, MASK_SIDE, maskOf),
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

/** Closes over the parameters, so tools of unlike parameters fit one list. */
export const defineTool = <P extends OutlineParams>(spec: {
  // Data, because a user may rename the tool.
  name: string
  params: P
  controls: readonly Control[]
  wiring: Parameters<typeof applyWiring<P>>[2]
  attach: (document: Document, params: P) => () => void
}) => ({
  name: spec.name,
  params: spec.params,
  controls: spec.controls,
  wire: (inputs: InputStreams) => applyWiring(inputs, spec.params, spec.wiring),
  attach: (document: Document) => spec.attach(document, spec.params),
})

export type Tool<P extends OutlineParams = OutlineParams> = ReturnType<typeof defineTool<P>>

export const sortilege = defineTool({
  name: 'Sortilege',
  params,
  controls,
  wiring: defaultWiring,
  attach: attachRule,
})
