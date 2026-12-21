import { reactive } from '@thi.ng/rstream'
import { NO_MARKS, meets, member } from 'oldowan'
import type { Marks as InstrumentMarks, Placed, Rect, View, Written } from 'oldowan'
import type { Handle, NumberControl } from './control'
import { host } from './instruments'
import { KEEP_OPEN, mapStore } from './streams'
import type { Readable } from './streams'

export type { Container, Placed, Written } from 'oldowan'

export const {
  enrol,
  enrolled,
  holds,
  enrolPlaced,
  placedIn,
  claim,
  claimed,
  enrolWritten,
  writtenIn,
  writtenNames,
} = host

export { refused } from './instruments'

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
