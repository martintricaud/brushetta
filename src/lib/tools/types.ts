/** The input bundle a wiring reads from. Declared once, in the module that builds it. */
export type { InputStreams } from '../dataflow/streams'
export type { Point } from '../field/field'

/** A list of connection specs. Declared by the dataflow, which applies one. */
export type { Wiring } from '../dataflow/wiring'

/** Identifies a tool. The toolbar selects one of these at a time. */
export type ToolId = 'sortilege'

/** How sortilege orders the pixels it has gathered. Declared by the rules. */
export type { SortMethod } from '../rules/sort'

/** The shape of the region sortilege gathers around the cursor. Declared by the mask. */
export type { MaskShape } from '../mask/mask'

/** Identifies the function that ranks a pixel. Declared by the rules. */
export type { RankId } from '../rules/rank'
