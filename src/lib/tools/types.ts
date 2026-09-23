import type { InputStreams } from '../streams/input'

/** The input bundle a wiring reads from. Declared once, in the module that builds it. */
export type { InputStreams } from '../streams/input'
export type { Point } from '../field/field'

/** Identifies a tool. The toolbar selects one of these at a time. */
export type ToolId = 'sortilege'

/** How sortilege orders the pixels it has gathered. */
export type SortMethod = 'bubble' | 'insertion' | 'merge'

/** The shape of the region sortilege gathers around the cursor. Declared by the mask. */
export type { MaskShape } from '../mask/mask'

/** Identifies the function that ranks two pixels against each other. */
export type ComparatorId = 'brightness' | 'hue' | 'saturation' | 'red' | 'green' | 'blue'

/**
 * A live connection: what applying one connection spec returns, narrowed to the
 * single method that undoes it. Every rstream subscription satisfies it.
 */
export interface ActiveConnection {
  unsubscribe(): boolean
}

/**
 * One connection spec: subscribes one input stream into one parameter stream
 * and returns the subscription that undoes it. `P` is the tool's parameter
 * bundle, for instance `SortilegeParams`.
 */
export type Connection<P> = (inputs: InputStreams, params: P) => ActiveConnection

/**
 * A wiring is data, not code baked into the tool: the list of connection specs
 * that bind inputs to a tool's parameters. `applyWiring` turns it into live
 * subscriptions and hands back a disposer, so a wiring can be swapped at
 * runtime by disposing one list and applying another.
 */
export type Wiring<P> = readonly Connection<P>[]
