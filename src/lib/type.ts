import { reactive } from '@thi.ng/rstream'
import { containerCommandType, from, gripType, marksOfType, pickUp, typeInstrument } from 'oldowan'
import type { Hit, TypeAttrs, TypeInput } from 'oldowan'
import { Marks, claim, marks, refused, writtenIn, writtenNames } from './container'
import { listen, machine, targets } from './instruments'
import { KEEP_OPEN } from './streams'
import { createOutlineParams, defineTool } from './tool'

export const typeState = reactive<TypeAttrs>(typeInstrument.initial, KEEP_OPEN)

let feed: ((input: TypeInput) => void) | undefined

/** The only way Type's state changes, and only while it is in hand. */
export const typeInput = (input: TypeInput): void => feed?.(input)

/** What a key means to Type: nothing for a shortcut, which the command key marks. */
export const keyInput = (key: {
  readonly key: string
  readonly metaKey: boolean
  readonly ctrlKey: boolean
}): TypeInput | undefined => {
  const command = key.metaKey || key.ctrlKey
  if (key.key === 'Backspace') return { kind: command ? 'clear' : 'erase' }
  return key.key.length === 1 && !command ? { kind: 'character', of: key.key } : undefined
}

const takes = (hit: Hit): boolean => writtenIn(hit.container) !== undefined

const isKey = (event: Event): event is KeyboardEvent => 'key' in event && 'metaKey' in event

// A selector and a file field keep their own keys.
const elsewhere = (target: EventTarget | null): boolean =>
  typeof HTMLElement !== 'undefined' &&
  (target instanceof HTMLSelectElement || target instanceof HTMLInputElement)

const show = (attrs: TypeAttrs): void => {
  if (attrs !== typeState.deref()) typeState.next(attrs)
  const shown = marksOfType(attrs)
  if (shown !== marks.deref()) marks.next(shown)
}

export const attachType = (target: EventTarget): (() => void) => {
  const inputs = machine.pushChannel<TypeInput>('type:inputs')
  const held = pickUp(
    machine,
    'type',
    typeInstrument,
    gripType(containerCommandType),
    from(machine, inputs),
    targets(),
  )
  const unwatch = machine.output(held.attrsStream(), show)
  feed = inputs.push
  const release = listen(
    target,
    (input) => {
      if (input.kind === 'down' || input.kind === 'move')
        typeInput({ kind: input.kind, hit: input.hit, x: input.x, y: input.y })
    },
    { accepts: takes },
  )
  // A default instrument leaves these to Type.
  const unclaim = claim(writtenNames())
  const onKey = (event: Event): void => {
    const input = isKey(event) && !elsewhere(event.target) ? keyInput(event) : undefined
    if (input === undefined) return
    event.preventDefault()
    refused.next(false)
    typeInput(input)
  }
  target.addEventListener('keydown', onKey)
  return () => {
    target.removeEventListener('keydown', onKey)
    unclaim()
    release()
    feed = undefined
    unwatch()
    held.drop()
    inputs.close()
    show(typeInstrument.initial)
    marks.next(Marks.none)
    refused.next(false)
  }
}

export const typeTool = defineTool({
  name: 'Type',
  params: createOutlineParams(),
  controls: [],
  wiring: [],
  attach: () => attachType(window),
})
