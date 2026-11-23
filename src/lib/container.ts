import { reactive } from '@thi.ng/rstream'
import { NO_MARKS, meets } from 'oldowan'
import type { Chart, Kind, Marks as InstrumentMarks, Place, Pt, Rect, View } from 'oldowan'
import type { NumberControl } from './control'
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

type Axes = { readonly x: Chart<number> | null; readonly y: Chart<number> | null }

export interface Placed {
  position(id: string): Pt | undefined
  move(id: string, to: Pt): void
  /** Without it, both axes are in pixels of the view. */
  charts?(id: string): Axes | undefined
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
