import { sync } from '@thi.ng/rstream'
import { blitRegion } from '../../field/field'
import type { Field } from '../../field/field'
import { gatherMask } from '../../mask/mask'
import type { Mask } from '../../mask/mask'
import { frameClock } from '../../streams/raf'
import { comparatorFor } from './comparators'
import { createRun, createSortMachine, loadRun, storeRun } from './machines'
import type { SortMachine } from './machines'
import { sortilegeParams } from './params'
import type { SortilegeValues } from './params'

/**
 * One emission of the join: every parameter the sort reads, plus the frame that
 * carried it. `hovering` is left out because the join below does not carry it.
 * That parameter drives the mask outline and nothing else, so joining it here
 * would re-emit the tuple on every pointer entry and exit for no gain; leaving
 * it in this type without joining it would declare a `boolean` field that reads
 * as `undefined`.
 */
interface FrameState extends Omit<SortilegeValues, 'hovering'> {
  readonly frame: number
}

/**
 * The parameters that decide which pixels are gathered and how they are ordered.
 * A change to any of them re-gathers the mask and restarts the sort, which is
 * what makes a held pointer smear rather than continue one sort across moves.
 * `speed` and `engaged` are absent: they change what a frame does, not what the
 * frame works on.
 */
interface GatherState {
  readonly x: number
  readonly y: number
  readonly scale: number
  readonly shape: SortilegeValues['shape']
  readonly method: SortilegeValues['method']
  readonly comparator: SortilegeValues['comparator']
}

/** Everything one gather produced, held together so that no half-gathered state exists. */
interface Gathered {
  readonly state: GatherState
  readonly mask: Mask
  readonly machine: SortMachine
}

const gatherStateOf = (state: FrameState): GatherState => ({
  x: state.position.x,
  y: state.position.y,
  scale: state.scale,
  shape: state.shape,
  method: state.method,
  comparator: state.comparator,
})

/**
 * Whether `gathered` was made for the parameters `state` now carries. It
 * compares field by field rather than by identity, because the position stream
 * emits a fresh object on every pointer event, including ones that report the
 * pixel the mask is already centred on.
 */
const stillMatches = (gathered: GatherState, state: FrameState): boolean =>
  gathered.x === state.position.x &&
  gathered.y === state.position.y &&
  gathered.scale === state.scale &&
  gathered.shape === state.shape &&
  gathered.method === state.method &&
  gathered.comparator === state.comparator

/**
 * Runs the sortilege tool on `field`: while the tool is engaged, each frame
 * advances the sort of the pixels under the mask inside the field's owned
 * buffer, then blits the mask's bounding rect so the sorting is watched as it
 * happens. The transformation is destructive; reloading the image is the way
 * back to the original pixels.
 *
 * The join emits on every parameter change as well as on every frame, so the
 * handler acts only when the frame counter has moved and lets the other
 * emissions do nothing but refresh the tuple. Sorting speed is therefore
 * operations per frame, whatever rate the pointer events arrive at.
 *
 * The returned disposer detaches this subscription. It does not stop the frame
 * clock, which is an app-lifetime resource (see `streams/raf.ts`), and it leaves
 * the join attached to the parameter streams, because the join is created with
 * `closeOut: "never"` for the reason `streams/input.ts` records.
 */
export const attachSortilegeEffect = (field: Field): (() => void) => {
  const params = sortilegeParams
  const run = createRun()
  let current: Gathered | undefined
  let lastFrame = -1

  const gather = (state: FrameState): Gathered | undefined => {
    // The mask is clipped to the owned buffer rather than to the canvas element,
    // because its offsets index that buffer.
    const mask = gatherMask(state.shape, state.position, state.scale, field.image)
    if (mask.offsets.length === 0) return undefined
    loadRun(run, mask.offsets, field.pixels, comparatorFor(state.comparator))
    return {
      state: gatherStateOf(state),
      mask,
      machine: createSortMachine(state.method, run),
    }
  }

  const onFrame = (state: FrameState): void => {
    if (state.frame === lastFrame) return
    lastFrame = state.frame
    if (!state.engaged) {
      // Dropping the gather makes the next engagement read the buffer as this
      // one left it, rather than resume over pixels that have since moved.
      current = undefined
      return
    }
    if (current === undefined || !stillMatches(current.state, state)) current = gather(state)
    if (current === undefined || current.machine.done) return
    current.machine.step(state.speed)
    storeRun(run, current.mask.offsets, field.pixels)
    blitRegion(field, current.mask.rect)
  }

  const join = sync({
    src: {
      position: params.position,
      scale: params.scale,
      speed: params.speed,
      method: params.method,
      shape: params.shape,
      comparator: params.comparator,
      engaged: params.engaged,
      frame: frameClock(),
    },
    closeOut: 'never',
  })

  const subscription = join.subscribe({
    next: onFrame,
    // Without this handler an exception in `next` unsubscribes the effect for
    // good, leaving only a console warning, and the tool goes dead for the rest
    // of the session. Returning true keeps the subscription alive, so the next
    // frame tries again.
    error: (error: unknown): boolean => {
      console.error('sortilege effect failed on this frame', error)
      return true
    },
  })

  return () => {
    subscription.unsubscribe()
  }
}
