import { reactive } from '@thi.ng/rstream'
import { containerCommandType, from, gripType, marksOfDelete, pickUp, removeInstrument } from 'olduvai'
import type { ContainerInput, DeleteAttrs } from 'olduvai'
import { Marks, holds, marks } from './container'
import { PICK_RADIUS, listen, machine, targets } from './instruments'
import { KEEP_OPEN } from './streams'
import { createOutlineParams, defineTool } from './tool'

export const deleteState = reactive<DeleteAttrs>(removeInstrument.initial, KEEP_OPEN)

let feed: ((input: ContainerInput) => void) | undefined

export const deleteInput = (input: ContainerInput): void => feed?.(input)

export const confirmDelete = (): void => deleteInput({ kind: 'confirm' })

export const cancelDelete = (): void => deleteInput({ kind: 'cancel' })

const show = (attrs: DeleteAttrs): void => {
  if (attrs !== deleteState.deref()) deleteState.next(attrs)
  const shown = marksOfDelete(attrs)
  if (shown !== marks.deref()) marks.next(shown)
}

export const attachDelete = (target: EventTarget): (() => void) => {
  const inputs = machine.pushChannel<ContainerInput>('delete:inputs')
  const held = pickUp(
    machine,
    'delete',
    removeInstrument,
    gripType(containerCommandType),
    from(machine, inputs),
    targets(),
  )
  const unwatch = machine.output(held.attrsStream(), show)
  feed = inputs.push
  const release = listen(target, deleteInput, { accepts: holds, radius: PICK_RADIUS })
  return () => {
    release()
    feed = undefined
    unwatch()
    held.drop()
    inputs.close()
    show(removeInstrument.initial)
    marks.next(Marks.none)
  }
}

export const remove = defineTool({
  name: 'Delete',
  params: createOutlineParams(),
  controls: [],
  wiring: [],
  attach: () => attachDelete(window),
})
