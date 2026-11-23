import {
  containerCommandType,
  createMachine,
  createRouter,
  createViews,
  heldPerformer,
  takePointer,
} from 'oldowan'
import type { ContainerInput, Target, View } from 'oldowan'
import { enrol, enrolPlaced, enrolWritten, enrolled, placedIn, refused, writtenIn } from './container'
import type { Container, Placed, Written } from './container'

export const machine = createMachine()

const router = createRouter(machine)

const performers = new Map<string, Target>()

/** The document is mutated in place, so each command is performed once, not folded. */
const perform = (name: string): void => {
  if (performers.has(name)) return
  performers.set(
    name,
    heldPerformer(machine, router, name, containerCommandType, (command) => {
      if (command.kind === 'add') return enrolled(name)?.add(command.of, command.place)
      if (command.kind === 'remove') return enrolled(name)?.remove(command.ids)
      if (command.kind === 'write')
        return refused.next(!(writtenIn(name)?.write(command.id, command.text) ?? false))
      const reached = placedIn(name)?.placed
      const at = reached?.position(command.id)
      if (at !== undefined) reached?.move(command.id, command.to(at))
    }),
  )
}

export const registerContainer = (name: string, container: Container): (() => void) => {
  perform(name)
  return enrol(name, container)
}

export const registerPlaced = (name: string, container: Placed, always = false): (() => void) => {
  perform(name)
  return enrolPlaced(name, container, always)
}

export const registerWritten = (name: string, container: Written): (() => void) => {
  perform(name)
  return enrolWritten(name, container)
}

export const targets = (): readonly Target[] => [...performers.values()]

export const views = createViews()

export const registerView = (view: View): (() => void) => views.register(view)

export const listen = (
  target: EventTarget,
  onInput: (input: ContainerInput) => void,
  options: Parameters<typeof takePointer>[4] = {},
): (() => void) =>
  takePointer(target, views, (name) => enrolled(name)?.kinds() ?? [], onInput, options)
