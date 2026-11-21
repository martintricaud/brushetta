import { reactive } from '@thi.ng/rstream'
import { NO_MARKS, meets } from 'oldowan'
import type { Kind, Marks as InstrumentMarks, Place, Pt, Rect, View } from 'oldowan'
import { KEEP_OPEN, mapStore } from './streams'
import type { Readable } from './streams'

/** What an instrument's command reaches. */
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
