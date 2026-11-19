import { reactive } from '@thi.ng/rstream'
import { Marks, marks, takePointer } from './container'
import type { Container, PointerInput } from './container'
import { KEEP_OPEN } from './streams'
import { createOutlineParams, defineTool } from './tool'

const idle = (hovered?: { name: string; element: string }) => ({ phase: 'idle' as const, hovered })

const collecting = (name: string, container: Container, ids: readonly string[]) => ({
  phase: 'collecting' as const,
  name,
  container,
  ids,
})

const confirming = (
  name: string,
  container: Container,
  ids: readonly string[],
  x: number,
  y: number,
) => ({ phase: 'confirming' as const, name, container, ids, x, y })

export type DeleteState =
  | ReturnType<typeof idle>
  | ReturnType<typeof collecting>
  | ReturnType<typeof confirming>

const NOTHING = idle()

export const stepDelete = (state: DeleteState, input: PointerInput): DeleteState => {
  const { hit } = input
  if (input.type === 'down') {
    if (hit === undefined) return state
    return collecting(hit.name, hit.container, hit.element === undefined ? [] : [hit.element])
  }
  if (state.phase === 'collecting') {
    if (input.type === 'up')
      return state.ids.length === 0
        ? NOTHING
        : confirming(state.name, state.container, state.ids, input.x, input.y)
    if (hit?.name !== state.name || hit.element === undefined || state.ids.includes(hit.element))
      return state
    return collecting(state.name, state.container, [...state.ids, hit.element])
  }
  if (state.phase === 'confirming' || input.type === 'up') return state
  if (hit?.element === undefined) return state.hovered === undefined ? state : NOTHING
  if (state.hovered?.name === hit.name && state.hovered.element === hit.element) return state
  return idle({ name: hit.name, element: hit.element })
}

export const marksFor = (state: DeleteState): Marks =>
  state.phase === 'idle'
    ? state.hovered === undefined
      ? Marks.none
      : { container: state.hovered.name, hovered: state.hovered.element, pending: [] }
    : { container: state.name, hovered: undefined, pending: state.ids }

export const deleteState = reactive<DeleteState>(NOTHING, KEEP_OPEN)

const become = (state: DeleteState): void => {
  if (state === deleteState.deref()) return
  deleteState.next(state)
  marks.next(marksFor(state))
}

export const confirmDelete = (): void => {
  const state = deleteState.deref()!
  if (state.phase !== 'confirming') return
  become(NOTHING)
  state.container.remove(state.ids)
}

export const cancelDelete = (): void => become(NOTHING)

export const attachDelete = (target: EventTarget): (() => void) => {
  const release = takePointer(target, (input) => become(stepDelete(deleteState.deref()!, input)))
  return () => {
    release()
    cancelDelete()
  }
}

export const remove = defineTool({
  name: 'Delete',
  params: createOutlineParams(),
  controls: [],
  wiring: [],
  attach: () => attachDelete(window),
})
