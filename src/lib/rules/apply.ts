import { frameClock } from '../dataflow/streams'
import { blitRegion } from '../field/field'
import type { Field } from '../field/field'
import { gatherMask } from '../mask/mask'
import type { Mask } from '../mask/mask'
import type { ParamValues, Params } from '../tool'
import { rankFor } from './rank'
import { createSequence, createStepper, loadSequence, storeSequence } from './sort'
import type { Stepper } from './sort'

/**
 * Every parameter the sort reads, as one frame sees them. `hovering` is absent
 * because it drives the mask outline alone: it changes what is drawn over the
 * image, not what a frame does to it.
 */
type FrameState = Omit<ParamValues, 'hovering'>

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
  readonly shape: ParamValues['shape']
  readonly method: ParamValues['method']
  readonly rank: ParamValues['rank']
}

/** Everything one gather produced, held together so that no half-gathered state exists. */
interface Gathered {
  readonly state: GatherState
  readonly mask: Mask
  readonly stepper: Stepper
}

/**
 * The value each parameter carries at the moment the frame runs. `createParams`
 * seeds every stream, so each `deref()` answers with a value; rstream declares
 * the general, unseeded case, which the assertions discount.
 */
const frameState = (params: Params): FrameState => ({
  position: params.position.deref()!,
  scale: params.scale.deref()!,
  speed: params.speed.deref()!,
  method: params.method.deref()!,
  shape: params.shape.deref()!,
  rank: params.rank.deref()!,
  engaged: params.engaged.deref()!,
})

const gatherStateOf = (state: FrameState): GatherState => ({
  x: state.position.x,
  y: state.position.y,
  scale: state.scale,
  shape: state.shape,
  method: state.method,
  rank: state.rank,
})

/**
 * Whether `gathered` was made for the parameters `state` now carries. It
 * compares field by field rather than by identity, because the position stream
 * carries a fresh object per pointer event and the panel writes a fresh scale
 * per keystroke.
 *
 * The six comparisons are written out rather than delegated to a deep-equality
 * function, which costs 40 times as much for `equiv` and 72 times as much for
 * remeda's `isDeepEqual` over a million calls. This runs once per frame.
 */
const stillMatches = (gathered: GatherState, state: FrameState): boolean =>
  gathered.x === state.position.x &&
  gathered.y === state.position.y &&
  gathered.scale === state.scale &&
  gathered.shape === state.shape &&
  gathered.method === state.method &&
  gathered.rank === state.rank

/**
 * Runs the sorting rule on `field` with `params`: while the tool is engaged,
 * each frame advances the sort of the pixels under the mask inside the field's
 * owned buffer, then blits the mask's bounding rect so the sorting is watched as
 * it happens. The transformation is destructive; reloading the image is the way
 * back to the original pixels.
 *
 * The parameters arrive as an argument, so the rule reads the bundle its caller
 * hands it and holds no bundle of its own.
 *
 * The frame clock alone drives the handler, which reads each parameter's
 * current value when the frame arrives. Sorting speed is therefore operations
 * per frame, whatever rate the pointer events come in at, and a pointer that
 * moves several times within one frame costs one gather. Joining the parameters
 * with the clock instead would emit once per parameter write on top of once per
 * frame: measured with 50 writes injected between frames, such a join emits 65
 * times across 15 frames, of which 50 carry no new frame and do nothing, where
 * the clock alone emits 16 times across 16 frames and each emission carries the
 * latest value of every parameter.
 *
 * The returned disposer detaches this subscription. It does not stop the frame
 * clock, which is an app-lifetime resource; see `dataflow/streams.ts`.
 */
export const attachRule = (field: Field, params: Params): (() => void) => {
  const sequence = createSequence()
  let current: Gathered | undefined

  const gather = (state: FrameState): Gathered | undefined => {
    // The mask is clipped to the owned buffer rather than to the canvas element,
    // because its offsets index that buffer.
    const mask = gatherMask(state.shape, state.position, state.scale, field.image)
    if (mask.offsets.length === 0) return undefined
    loadSequence(sequence, mask.offsets, field.pixels, rankFor(state.rank))
    return {
      state: gatherStateOf(state),
      mask,
      stepper: createStepper(state.method, sequence),
    }
  }

  const onFrame = (): void => {
    const state = frameState(params)
    if (!state.engaged) {
      // Dropping the gather makes the next engagement read the buffer as this
      // one left it, rather than resume over pixels that have since moved. The
      // handler runs on every frame whether or not the tool is engaged, so a
      // frame reaches this branch as soon as the pointer is released.
      current = undefined
      return
    }
    if (current === undefined || !stillMatches(current.state, state)) current = gather(state)
    if (current === undefined || current.stepper.done) return
    current.stepper.step(state.speed)
    storeSequence(sequence, current.mask.offsets, field.pixels)
    blitRegion(field, current.mask.rect)
  }

  const subscription = frameClock().subscribe({
    next: onFrame,
    // Without this handler an exception in `next` unsubscribes the rule for
    // good, leaving only a console warning, and the tool goes dead for the rest
    // of the session. Returning true keeps the subscription alive, so the next
    // frame tries again.
    error: (error: unknown): boolean => {
      console.error('the rule failed on this frame', error)
      return true
    },
  })

  return () => {
    subscription.unsubscribe()
  }
}
