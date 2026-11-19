import { reactive } from '@thi.ng/rstream'
import { Marks, marks, takePointer } from './container'
import type { Hit, PointerInput } from './container'
import { KEEP_OPEN } from './streams'
import { createOutlineParams, defineTool } from './tool'

const idle = (over?: Hit) => ({ phase: 'idle' as const, over })

const choosing = (hit: Hit, kinds: ReturnType<Hit['container']['kinds']>, x: number, y: number) => ({
  phase: 'choosing' as const,
  hit,
  kinds,
  x,
  y,
})

export type AddState = ReturnType<typeof idle> | ReturnType<typeof choosing>

const NOTHING = idle()

/** `run`, when present, is the effect on the container; the step itself changes nothing. */
export const stepAdd = (
  state: AddState,
  input: PointerInput,
): { state: AddState; run?: () => void } => {
  const { hit } = input
  const kinds = hit?.container.kinds() ?? []
  if (input.type === 'move' && state.phase === 'idle')
    return { state: hit !== undefined && kinds.length > 0 ? idle(hit) : NOTHING }
  if (input.type !== 'down' || hit === undefined) return { state }
  if (kinds.length === 0) return { state: NOTHING }
  if (kinds.length > 1) return { state: choosing(hit, kinds, input.x, input.y) }
  return { state: NOTHING, run: () => hit.container.add(kinds[0].id, hit) }
}

/** The ghost stays where the element will go while its kind is chosen. */
export const marksForAdd = (state: AddState): Marks => {
  const at = state.phase === 'idle' ? state.over : state.hit
  return at === undefined ? Marks.none : { ...Marks.none, container: at.name, insertion: at }
}

export const addState = reactive<AddState>(NOTHING, KEEP_OPEN)

const become = (state: AddState): void => {
  if (state === addState.deref()) return
  addState.next(state)
  marks.next(marksForAdd(state))
}

export const chooseKind = (kind: string): void => {
  const state = addState.deref()!
  if (state.phase !== 'choosing') return
  become(NOTHING)
  state.hit.container.add(kind, state.hit)
}

export const cancelAdd = (): void => become(NOTHING)

export const attachAdd = (target: EventTarget): (() => void) => {
  const release = takePointer(target, (input) => {
    const { state, run } = stepAdd(addState.deref()!, input)
    become(state)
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
