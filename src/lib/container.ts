import { reactive } from '@thi.ng/rstream'
import { NO_MARKS } from 'oldowan'
import type { Kind, Marks as InstrumentMarks, Place } from 'oldowan'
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

export type Marks = InstrumentMarks

export const Marks = { none: NO_MARKS }

export const marks = reactive<Marks>(NO_MARKS, KEEP_OPEN)

export const marksOf = (name: string): Readable<Marks> =>
  mapStore(marks, (current) => (current.container === name ? current : NO_MARKS))
