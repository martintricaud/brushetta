import { reactive } from '@thi.ng/rstream'
import type { Stream } from '@thi.ng/rstream'
import { KEEP_OPEN } from '../../dataflow/streams'
import { SCALE_BOUNDS, SPEED_BOUNDS, scaleByWheel } from '../../dataflow/wiring'
import type { MaskShape, Point, RankId, SortMethod, Wiring } from '../types'

/** The parameters of the sortilege tool as plain values. */
export interface SortilegeValues {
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
export type SortilegeParams = {
  readonly [K in keyof SortilegeValues]: Stream<SortilegeValues[K]>
}

/** The value each parameter carries until an input or the configuration panel changes it. */
export const SORTILEGE_DEFAULTS: SortilegeValues = {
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
export const createSortilegeParams = (): SortilegeParams => ({
  position: reactive(SORTILEGE_DEFAULTS.position, KEEP_OPEN),
  scale: reactive(SORTILEGE_DEFAULTS.scale, KEEP_OPEN),
  speed: reactive(SORTILEGE_DEFAULTS.speed, KEEP_OPEN),
  method: reactive(SORTILEGE_DEFAULTS.method, KEEP_OPEN),
  shape: reactive(SORTILEGE_DEFAULTS.shape, KEEP_OPEN),
  rank: reactive(SORTILEGE_DEFAULTS.rank, KEEP_OPEN),
  engaged: reactive(SORTILEGE_DEFAULTS.engaged, KEEP_OPEN),
  hovering: reactive(SORTILEGE_DEFAULTS.hovering, KEEP_OPEN),
})

/**
 * The single bundle the running application shares: the wiring writes into it,
 * the configuration panel reads and writes it, and the canvas effect reads it.
 * A test that needs isolated parameter streams builds its own bundle with
 * `createSortilegeParams`; vitest's per-file isolation protects the tests that
 * drive this shared one.
 */
export const sortilegeParams: SortilegeParams = createSortilegeParams()

/**
 * The wiring sortilege starts with: the cursor drives the mask position, the
 * held pointer drives engagement, the pointer's presence over the canvas drives
 * the mask outline, the wheel scales the sorting speed and meta+wheel scales the
 * mask.
 *
 * It lives beside the parameters it writes into, because it names them and
 * falls back to their defaults. `dataflow/` holds the machinery a wiring is
 * made of and knows no tool.
 */
export const defaultSortilegeWiring: Wiring<SortilegeParams> = [
  (inputs, params) =>
    inputs.position.subscribe({ next: (position) => params.position.next(position) }),
  (inputs, params) => inputs.held.subscribe({ next: (held) => params.engaged.next(held) }),
  (inputs, params) =>
    inputs.hovering.subscribe({ next: (hovering) => params.hovering.next(hovering) }),
  (inputs, params) =>
    inputs.wheel.subscribe({
      next: (deltaY) =>
        scaleByWheel(params.speed, SORTILEGE_DEFAULTS.speed, SPEED_BOUNDS, deltaY),
    }),
  (inputs, params) =>
    inputs.cmdWheel.subscribe({
      next: (deltaY) =>
        scaleByWheel(params.scale, SORTILEGE_DEFAULTS.scale, SCALE_BOUNDS, deltaY),
    }),
]
