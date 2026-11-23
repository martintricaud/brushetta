import { reactive } from '@thi.ng/rstream'
import type { ISubscribable } from '@thi.ng/rstream'
import { KEEP_OPEN } from './streams'
import type { InputStreams } from './streams'
import type { Document } from './document'
import { createOutlineParams, defineTool, sortilege } from './tool'
import type { Tool } from './tool'
import { polyline } from './polyline'
import { projection } from './projection'
import { fludge } from './fludge'
import { add } from './add'
import { remove } from './delete'
import { displaceTool } from './displace'
import { typeTool } from './type'

/** Acts on nothing. */
export const none = defineTool({
  name: 'None',
  params: createOutlineParams(),
  controls: [],
  wiring: [],
  attach: () => () => {},
})

export const TOOLS: readonly Tool[] = [sortilege, polyline, projection, fludge, add, remove, displaceTool, typeTool, none]

export const selectedTool = reactive<Tool>(TOOLS[0], KEEP_OPEN)

/** The last one that has options. */
export const optionsTool = reactive<Tool>(TOOLS[0], KEEP_OPEN)

export const selectTool = (name: string): void => {
  const tool = TOOLS.find((tool) => tool.name === name)
  if (tool === undefined) return
  selectedTool.next(tool)
  if (tool.controls.length > 0) optionsTool.next(tool)
}

/** Only the selected tool is wired and attached; a change releases the previous one first. */
export const attachSelectedTool = (
  selected: ISubscribable<Tool>,
  inputs: InputStreams,
  document: Document,
): (() => void) => {
  let release = (): void => {}
  const subscription = selected.subscribe({
    next: (tool) => {
      release()
      const unwire = tool.wire(inputs)
      const detach = tool.attach(document)
      release = () => {
        detach()
        unwire()
      }
    },
  })
  return () => {
    subscription.unsubscribe()
    release()
  }
}
