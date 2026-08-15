import { reactive } from '@thi.ng/rstream'
import type { Stream } from '@thi.ng/rstream'
import type { InputStreams, ToolId, Wiring } from './types'
import { applyWiring } from './wiring'

/** See `streams/input.ts` for why every long-lived stream is created this way. */
const KEEP_OPEN = { closeOut: 'never' } as const

/** The tool the toolbar has selected, or null while no tool is selected. */
export const selectedTool: Stream<ToolId | null> = reactive<ToolId | null>(null, KEEP_OPEN)

/**
 * Keeps `wiring` applied exactly while `tool` is the selected tool: it is
 * applied when the selection becomes `tool` and disposed when the selection
 * moves away. Returns a disposer that stops following the selection and
 * disposes the wiring if it is currently applied.
 */
export const wireWhileSelected = <P>(
  tool: ToolId,
  inputs: InputStreams,
  params: P,
  wiring: Wiring<P>,
): (() => void) => {
  let dispose: (() => void) | undefined

  const follow = selectedTool.subscribe({
    next: (selected) => {
      if (selected === tool && dispose === undefined) {
        dispose = applyWiring(inputs, params, wiring)
      }
      if (selected !== tool && dispose !== undefined) {
        dispose()
        dispose = undefined
      }
    },
  })

  return () => {
    follow.unsubscribe()
    dispose?.()
    dispose = undefined
  }
}
