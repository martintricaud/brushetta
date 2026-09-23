import { frameClock } from '../dataflow/streams'
import { blitRegion } from '../field/field'
import type { Field } from '../field/field'
import { gatherMask } from '../mask/mask'
import type { Mask } from '../mask/mask'
import type { ParamValues, Params } from '../tool'
import { rankFor } from './rank'
import { createSequence, createStepper, loadSequence, storeSequence } from './sort'
import type { Stepper } from './sort'

type FrameState = Omit<ParamValues, 'hovering'>

interface GatherState {
  readonly x: number
  readonly y: number
  readonly scale: number
  readonly shape: ParamValues['shape']
  readonly method: ParamValues['method']
  readonly rank: ParamValues['rank']
}

interface Gathered {
  readonly state: GatherState
  readonly mask: Mask
  readonly stepper: Stepper
}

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

const stillMatches = (gathered: GatherState, state: FrameState): boolean =>
  gathered.x === state.position.x &&
  gathered.y === state.position.y &&
  gathered.scale === state.scale &&
  gathered.shape === state.shape &&
  gathered.method === state.method &&
  gathered.rank === state.rank

export const attachRule = (field: Field, params: Params): (() => void) => {
  const sequence = createSequence()
  let current: Gathered | undefined

  const gather = (state: FrameState): Gathered | undefined => {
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
      current = undefined
      return
    }
    if (current === undefined || !stillMatches(current.state, state)) current = gather(state)
    if (current === undefined || current.stepper.done) return
    current.stepper.step(state.speed)
    storeSequence(sequence, current.mask.offsets, field.pixels)
    blitRegion(field, current.mask.rect)
  }

  // The clock is a source, not a debounce: it emits 16 times across 16 frames
  // where joining the parameters with it emits 65 across 15, of which 50 carry
  // no new frame.
  const subscription = frameClock().subscribe({
    next: onFrame,
    // Without this, one exception unsubscribes the rule for the rest of the session.
    error: (error: unknown): boolean => {
      console.error('the rule failed on this frame', error)
      return true
    },
  })

  return () => {
    subscription.unsubscribe()
  }
}
