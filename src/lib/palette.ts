import type { Pt } from 'oldowan'
import { placeWithin } from './box'

type Size = Parameters<typeof placeWithin>[1]

// Beside the pointer: it is on no entry until it moves.
const OFFSET = 8

const palette = (pointer: Pt, pressing: boolean, at?: Pt) => ({ pointer, pressing, at })

/** Open at `at`. */
export type Palette = ReturnType<typeof palette>

export const Palette = {
  closed: palette({ x: 0, y: 0 }, false),

  pointed: (state: Palette, pointer: Pt, pressing: boolean): Palette =>
    palette(pointer, pressing, state.at),

  held: (state: Palette, key: { readonly repeat: boolean; readonly typing: boolean }): Palette =>
    state.at !== undefined || key.repeat || key.typing || state.pressing
      ? state
      : palette(state.pointer, state.pressing, state.pointer),

  released: (state: Palette): Palette => palette(state.pointer, state.pressing),

  placed: (state: Palette, size: Size, viewport: Size): Pt | undefined =>
    state.at && placeWithin({ x: state.at.x + OFFSET, y: state.at.y + OFFSET }, size, viewport),
}
