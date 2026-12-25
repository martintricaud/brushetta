import { reactive } from '@thi.ng/rstream'
import { addInstrument, containerCommandType, from, gripType, marksOfAdd, pickUp } from 'olduvai'
import type { AddAttrs, ContainerInput } from 'olduvai'
import { Marks, holds, marks } from './container'
import { PICK_RADIUS, listen, machine, targets } from './instruments'
import { KEEP_OPEN } from './streams'
import { createOutlineParams, defineTool } from './tool'

export const addState = reactive<AddAttrs>(addInstrument.initial, KEEP_OPEN)

let feed: ((input: ContainerInput) => void) | undefined

/** The only way Add's state changes, and only while it is in hand. */
export const addInput = (input: ContainerInput): void => feed?.(input)

export const chooseKind = (kind: string): void => addInput({ kind: 'choose', of: kind })

export const cancelAdd = (): void => addInput({ kind: 'cancel' })

const show = (attrs: AddAttrs): void => {
  if (attrs !== addState.deref()) addState.next(attrs)
  const shown = marksOfAdd(attrs)
  if (shown !== marks.deref()) marks.next(shown)
}

export const attachAdd = (target: EventTarget): (() => void) => {
  const inputs = machine.pushChannel<ContainerInput>('add:inputs')
  const held = pickUp(
    machine,
    'add',
    addInstrument,
    gripType(containerCommandType),
    from(machine, inputs),
    targets(),
  )
  const unwatch = machine.output(held.attrsStream(), show)
  feed = inputs.push
  const release = listen(target, addInput, { accepts: holds, radius: PICK_RADIUS })
  return () => {
    release()
    feed = undefined
    unwatch()
    held.drop()
    inputs.close()
    show(addInstrument.initial)
    marks.next(Marks.none)
  }
}

export const add = defineTool({
  name: 'Add',
  params: createOutlineParams(),
  controls: [],
  wiring: [],
  attach: () => attachAdd(window),
})
