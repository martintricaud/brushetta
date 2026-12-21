import { reactive } from '@thi.ng/rstream'
import { createHost } from 'oldowan'
import { KEEP_OPEN } from './streams'

export const refused = reactive(false, KEEP_OPEN)

export const host = createHost({ onWrite: (accepted) => refused.next(!accepted) })

export const {
  machine,
  views,
  registerContainer,
  registerPlaced,
  registerWritten,
  registerView,
  targets,
  listen,
} = host
