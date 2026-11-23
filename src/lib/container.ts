import { reactive } from '@thi.ng/rstream'
import { NO_MARKS, meets, member } from 'oldowan'
import type { Chart, Kind, Marks as InstrumentMarks, Place, Pt, Rect, View } from 'oldowan'
import type { Handle, NumberControl } from './control'
import { KEEP_OPEN, mapStore } from './streams'
import type { Readable } from './streams'

export interface Container {
  /** Empty when it can create nothing now. */
  kinds(): readonly Kind[]
  add(kind: string, place: Place): void
  remove(ids: readonly string[]): void
}

const registry = new Map<string, Container>()

export const enrol = (name: string, container: Container): (() => void) => {
  registry.set(name, container)
  return () => {
    if (registry.get(name) === container) registry.delete(name)
  }
}

export const enrolled = (name: string): Container | undefined => registry.get(name)

export const holds = (hit: { readonly container: string }): boolean => registry.has(hit.container)

export interface Placed {
  position(id: string): Pt | undefined
  move(id: string, to: Pt): void
  /** Without it, both axes are in pixels of the view. */
  charts?(
    id: string,
  ): { readonly x: Chart<number> | null; readonly y: Chart<number> | null } | undefined
}

const placed = new Map<string, { readonly placed: Placed; readonly always: boolean }>()

/** With `always`, a press on an element moves it whatever tool is selected. */
export const enrolPlaced = (name: string, container: Placed, always = false): (() => void) => {
  placed.set(name, { placed: container, always })
  return () => {
    if (placed.get(name)?.placed === container) placed.delete(name)
  }
}

export const placedIn = (name: string) => placed.get(name)

const claims = new Set<string>()

/** The tool in hand acts on these itself: a default instrument leaves them. */
export const claim = (names: readonly string[]): (() => void) => {
  for (const name of names) claims.add(name)
  return () => {
    for (const name of names) claims.delete(name)
  }
}

export const claimed = (name: string): boolean => claims.has(name)

export interface Written {
  /** False when the element refuses the text. */
  write(id: string, text: string): boolean
}

const written = new Map<string, Written>()

export const enrolWritten = (name: string, container: Written): (() => void) => {
  written.set(name, container)
  return () => {
    if (written.get(name) === container) written.delete(name)
  }
}

export const writtenIn = (name: string): Written | undefined => written.get(name)

export const writtenNames = (): readonly string[] => [...written.keys()]

export const refused = reactive(false, KEEP_OPEN)

const numbers = new Map<string, NumberControl>()

export const enrolNumber = (id: string, control: NumberControl): (() => void) => {
  numbers.set(id, control)
  return () => {
    if (numbers.get(id) === control) numbers.delete(id)
  }
}

/** A number has one axis. */
export const numbersPlaced: Placed = {
  position: (id) => {
    const control = numbers.get(id)
    return control && { x: control.read(), y: 0 }
  },
  move: (id, to) => {
    const control = numbers.get(id)
    control?.set(control.domain.into(to.x))
  },
  charts: (id) => {
    const control = numbers.get(id)
    return control && { x: control.domain.chart, y: null }
  },
}

export const placesView = (
  name: string,
  frame: () => Rect,
  shown: () => readonly (readonly [string, Rect])[],
): View => ({
  name,
  rect: frame,
  ordered: false,
  axis: 'y',
  under: (region) => shown().flatMap(([id, rect]) => (meets(region, rect) ? [id] : [])),
  whereShown: (ids) => shown().flatMap(([id, rect]) => (ids.includes(id) ? [rect] : [])),
})

export type Marks = InstrumentMarks

export const Marks = { none: NO_MARKS }

export const marks = reactive<Marks>(NO_MARKS, KEEP_OPEN)

export const marksOf = (name: string): Readable<Marks> =>
  mapStore(marks, (current) => (current.container === name ? current : NO_MARKS))

export const numbersWritten: Written = {
  write: (id, text) => {
    const control = numbers.get(id)
    const value = Number(text.trim().replace(',', '.'))
    if (control === undefined || text.trim() === '' || !member(control.domain, value)) return false
    control.set(value)
    return true
  },
}

const vectors = new Map<string, Handle>()

export const enrolVector = (id: string, moved: Handle): (() => void) => {
  vectors.set(id, moved)
  return () => {
    if (vectors.get(id) === moved) vectors.delete(id)
  }
}

/** A handle has two axes with one chart. */
export const vectorsPlaced: Placed = {
  position: (id) => vectors.get(id)?.read(),
  move: (id, to) => vectors.get(id)?.set(to),
  charts: (id) => {
    const moved = vectors.get(id)
    return moved && { x: moved.domain.chart, y: moved.domain.chart }
  },
}
