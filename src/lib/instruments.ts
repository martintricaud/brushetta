import { reactive } from '@thi.ng/rstream'
import { createHost } from 'olduvai'
import { KEEP_OPEN } from './streams'

export const refused = reactive(false, KEEP_OPEN)

/** How far from the pointer Add, Delete and Displace reach an element a canvas draws, in pixels. */
export const PICK_RADIUS = 6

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
