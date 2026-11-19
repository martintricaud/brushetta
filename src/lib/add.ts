import { reactive } from '@thi.ng/rstream'
import { takePointer } from './container'
import type { Hit, PointerInput } from './container'
import { KEEP_OPEN } from './streams'
import { createOutlineParams, defineTool } from './tool'

const idle = { phase: 'idle' as const }

const choosing = (hit: Hit, kinds: ReturnType<Hit['container']['kinds']>, x: number, y: number) => ({
  phase: 'choosing' as const,
  hit,
  kinds,
  x,
  y,
})

export type AddState = typeof idle | ReturnType<typeof choosing>

/** `run`, when present, is the effect on the container; the step itself changes nothing. */
export const stepAdd = (
  state: AddState,
  input: PointerInput,
): { state: AddState; run?: () => void } => {
  const { hit } = input
  if (input.type !== 'down' || hit === undefined) return { state }
  const kinds = hit.container.kinds()
  if (kinds.length === 0) return { state: idle }
  if (kinds.length > 1) return { state: choosing(hit, kinds, input.x, input.y) }
  return { state: idle, run: () => hit.container.add(kinds[0].id, hit.x, hit.y) }
}

export const addState = reactive<AddState>(idle, KEEP_OPEN)

export const chooseKind = (kind: string): void => {
  const state = addState.deref()!
  if (state.phase !== 'choosing') return
  addState.next(idle)
  state.hit.container.add(kind, state.hit.x, state.hit.y)
}

export const cancelAdd = (): void => addState.next(idle)

export const attachAdd = (target: EventTarget): (() => void) => {
  const release = takePointer(target, (input) => {
    const { state, run } = stepAdd(addState.deref()!, input)
    if (state !== addState.deref()) addState.next(state)
    run?.()
  })
  return () => {
    release()
    cancelAdd()
  }
}

export const add = defineTool({
  name: 'Add',
  params: createOutlineParams(),
  controls: [],
  wiring: [],
  attach: () => attachAdd(window),
})
