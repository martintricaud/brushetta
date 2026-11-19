import { containerCommandType, createMachine, createRouter, heldPerformer } from 'oldowan'
import type { Target } from 'oldowan'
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
        else reached?.remove(command.ids)
      }),
    )
  return enrol(name, container)
}

export const targets = (): readonly Target[] => [...performers.values()]
