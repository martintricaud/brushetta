import { frameClock } from '../dataflow/streams'
import { blitRegion } from '../field/field'
import type { Field } from '../field/field'
import { gatherMask } from '../mask/mask'
import type { ParamValues, Params } from '../tool'
import { rankFor } from './rank'
import { createSequence, createStepper, loadSequence, storeSequence } from './sort'
import type { Sequence } from './sort'

type FrameState = Omit<ParamValues, 'hovering'>

const frameState = (params: Params): FrameState => ({
  position: params.position.deref()!,
  scale: params.scale.deref()!,
  speed: params.speed.deref()!,
  method: params.method.deref()!,
  shape: params.shape.deref()!,
  rank: params.rank.deref()!,
  engaged: params.engaged.deref()!,
})

const gatherStateOf = (state: FrameState) => ({
  x: state.position.x,
  y: state.position.y,
  scale: state.scale,
  shape: state.shape,
  method: state.method,
  rank: state.rank,
})

type GatherState = ReturnType<typeof gatherStateOf>

const stillMatches = (gathered: GatherState, state: FrameState): boolean =>
  gathered.x === state.position.x &&
  gathered.y === state.position.y &&
  gathered.scale === state.scale &&
  gathered.shape === state.shape &&
  gathered.method === state.method &&
  gathered.rank === state.rank

const gather = (field: Field, sequence: Sequence, state: FrameState) => {
  const mask = gatherMask(state.shape, state.position, state.scale, field.image)
  if (mask.offsets.length === 0) return undefined
  loadSequence(sequence, mask.offsets, field.pixels, rankFor(state.rank))
  return {
    state: gatherStateOf(state),
    mask,
    stepper: createStepper(state.method, sequence),
  }
}

type Gathered = NonNullable<ReturnType<typeof gather>>

export const attachRule = (field: Field, params: Params): (() => void) => {
  const sequence = createSequence()
  let current: Gathered | undefined

  const onFrame = (): void => {
    const state = frameState(params)
    if (!state.engaged) {
      current = undefined
      return
    }
    if (current === undefined || !stillMatches(current.state, state))
      current = gather(field, sequence, state)
    if (current === undefined || current.stepper.done) return
    current.stepper.step(state.speed)
    storeSequence(sequence, current.mask.offsets, field.pixels)
    blitRegion(field, current.mask.rect)
  }

  // The clock is a source, not a debounce: it emits 16 times over 16 frames, where
  // joining the parameters to it emits 65 over 15, of which 50 carry no new frame.
  const subscription = frameClock().subscribe({
    next: onFrame,
    // Without this, one exception unsubscribes the rule for the session.
    error: (error: unknown): boolean => {
      console.error('the rule failed on this frame', error)
      return true
    },
  })

  return () => {
    subscription.unsubscribe()
  }
}
