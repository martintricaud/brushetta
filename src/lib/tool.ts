import { reactive } from '@thi.ng/rstream'
import type { Stream } from '@thi.ng/rstream'
import { KEEP_OPEN } from './dataflow/streams'
import type { InputStreams } from './dataflow/streams'
import { SCALE_BOUNDS, SPEED_BOUNDS, scaleByWheel } from './dataflow/wiring'
import type { Point } from './field/field'
import type { MaskShape } from './mask/mask'
import type { RankId } from './rules/rank'
import type { SortMethod } from './rules/sort'
import { bounded, choice } from './ui/field'
import type { Field } from './ui/field'

/** The tool's parameters as plain values. */
export interface ParamValues {
  /** Centre of the mask, in canvas pixels. */
  readonly position: Point
  /** Radius of a circular mask, or half-width of a square one, in canvas pixels. */
  readonly scale: number
  /** Elementary sort operations (comparisons plus swaps or writes) performed per frame. */
  readonly speed: number
  /** Which sort machine orders the gathered pixels. */
  readonly method: SortMethod
  /** Which shape the mask gathers. */
  readonly shape: MaskShape
  /** Which rank function ranks each gathered pixel. */
  readonly rank: RankId
  /** True while the tool sorts; the default wiring drives it from the held pointer. */
  readonly engaged: boolean
  /**
   * True while the pointer is over the canvas. It drives the mask outline only
   * and has no effect on sorting: every other parameter here changes what the
   * tool does to the image, this one changes only what is drawn over it.
   */
  readonly hovering: boolean
}

/** The same parameters as streams, one per value, which is what a wiring writes into. */
export type Params = {
  readonly [K in keyof ParamValues]: Stream<ParamValues[K]>
}

/** The value each parameter carries until an input or the panel changes it. */
export const DEFAULTS: ParamValues = {
  position: { x: 0, y: 0 },
  scale: 48,
  speed: 2000,
  method: 'bubble',
  shape: 'circle',
  rank: 'brightness',
  engaged: false,
  hovering: false,
}

/** Builds one independent parameter bundle, seeded with the defaults. */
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

/**
 * The connections the tool starts with: the cursor drives the mask position, the
 * held pointer drives engagement, the pointer's presence over the canvas drives
 * the mask outline, the wheel scales the sorting speed and meta+wheel scales the
 * mask.
 *
 * The list lives beside the parameters it writes into, because it names them and
 * falls back to their defaults. `dataflow/` holds the machinery a wiring is made
 * of and knows no tool.
 */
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

/**
 * The bundle the running application shares: the wiring writes into it, the
 * panel reads and writes it, and the rule reads it once per frame. A test that
 * needs isolated parameter streams builds its own bundle with `createParams`.
 */
const params = createParams()

/**
 * The controls the panel draws, in the order they appear in the bar. Each
 * select's options are keyed by its parameter's own type, so adding a sort
 * method, a mask shape or a rank function stops the panel compiling until this
 * list gives the new member a label. `Comparator` is the text shown for the rank
 * parameter; a visible label is data and needs no agreement with the identifier
 * behind it.
 */
const fields: readonly Field[] = [
  choice('Method', params.method, { bubble: 'Bubble', insertion: 'Insertion', merge: 'Merge' }),
  choice('Shape', params.shape, { circle: 'Circle', square: 'Square' }),
  choice('Comparator', params.rank, {
    brightness: 'Brightness',
    hue: 'Hue',
    saturation: 'Saturation',
    red: 'Red',
    green: 'Green',
    blue: 'Blue',
  }),
  bounded('Speed (operations per frame)', params.speed, SPEED_BOUNDS),
  bounded('Scale (mask radius in pixels)', params.scale, SCALE_BOUNDS),
]

/**
 * The tool the application runs, as one value. Its name is a string it carries
 * rather than a token in any identifier or path, because a tool is meant to
 * become editable by the person using it and a name they supply must not appear
 * in source.
 */
export const tool = {
  /** The name shown for this tool. */
  name: 'Sortilege',
  /** The parameter streams the wiring writes into and the panel reads. */
  params,
  /** The controls the panel draws for those parameters. */
  fields,
  /** The connections applied when the tool goes live. */
  wiring: defaultWiring,
}
