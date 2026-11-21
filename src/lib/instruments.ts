import {
  containerCommandType,
  createMachine,
  createRouter,
  createViews,
  heldPerformer,
  takePointer,
} from 'oldowan'
import type { ContainerInput, Target, View } from 'oldowan'
import { enrol, enrolled } from './container'
import type { Container } from './container'

export const machine = createMachine()

const router = createRouter(machine)

const performers = new Map<string, Target>()

/** The document is mutated in place, so each command is performed once, not folded. */
export const registerContainer = (name: string, container: Container): (() => void) => {
  if (!performers.has(name))
    performers.set(
      name,
      heldPerformer(machine, router, name, containerCommandType, (command) => {
        const reached = enrolled(name)
        if (command.kind === 'add') reached?.add(command.of, command.place)
        else if (command.kind === 'remove') reached?.remove(command.ids)
      }),
    )
  return enrol(name, container)
}

export const targets = (): readonly Target[] => [...performers.values()]

export const views = createViews()

export const registerView = (view: View): (() => void) => views.register(view)

export const listen = (target: EventTarget, onInput: (input: ContainerInput) => void): (() => void) =>
  takePointer(target, views, (name) => enrolled(name)?.kinds() ?? [], onInput)
