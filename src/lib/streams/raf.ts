import { fromRAF } from '@thi.ng/rstream'
import type { Stream } from '@thi.ng/rstream'

let clock: Stream<number> | undefined

/**
 * Returns the shared frame-clock stream, a monotonically increasing counter
 * driven by `requestAnimationFrame()`. The stream is created on the first call
 * and reused afterwards, so importing this module outside a browser starts
 * nothing.
 *
 * It is created with `closeOut: "never"` so that it survives an effect being
 * detached and reattached; see `input.ts` for the reasoning.
 */
export const frameClock = (): Stream<number> => (clock ??= fromRAF({ closeOut: 'never' }))
