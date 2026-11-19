import type { ContainerInput, Hit, Kind } from 'oldowan'
import { afterEach, describe, expect, it } from 'vitest'
import { Marks, marks } from './container'
import type { Container } from './container'
import { attachDelete, cancelDelete, confirmDelete, deleteInput, deleteState } from './delete'
import { registerContainer } from './instruments'

const NO_KINDS: readonly Kind[] = []

/** A container adapter that records the removals it receives, registered under `name`. */
const recording = (name: string) => {
  const removed: (readonly string[])[] = []
  const container: Container = { kinds: () => NO_KINDS, add: () => {}, remove: (ids) => removed.push(ids) }
  registerContainer(name, container)
  const on = (element?: string): Hit => ({
    container: name,
    kinds: NO_KINDS,
    element,
    place: { x: 0, y: 0, index: 0 },
  })
  return { on, removed }
}

const pointer = (kind: 'down' | 'move' | 'up', hit?: Hit): ContainerInput => ({ kind, hit, x: 500, y: 300 })

const feedAll = (inputs: readonly ContainerInput[]): void => inputs.forEach(deleteInput)

let detach: (() => void) | undefined

const pickedUp = () => {
  const rows = recording('rows')
  const points = recording('points')
  detach = attachDelete(new EventTarget())
  return { rows, points }
}

afterEach(() => {
  detach?.()
  detach = undefined
})

describe('Delete, run on oldowan', () => {
  it('marks the element under the pointer as hovered, and none once the pointer leaves it', () => {
    const { rows } = pickedUp()

    deleteInput(pointer('move', rows.on('1')))
    expect(marks.deref()).toEqual({ ...Marks.none, container: 'rows', hovered: '1' })

    deleteInput(pointer('move'))
    expect(marks.deref()).toBe(Marks.none)
  })

  it('holds the swept elements as pending, removes exactly them once on Confirm, and clears the marks', () => {
    const { rows, points } = pickedUp()

    feedAll([
      pointer('down', rows.on('1')),
      pointer('move', rows.on('2')),
      pointer('move', points.on('9')),
      pointer('move', rows.on('1')),
      pointer('up'),
    ])
    expect(marks.deref()).toEqual({ ...Marks.none, container: 'rows', pending: ['1', '2'] })
    expect(deleteState.deref()).toMatchObject({ phase: 'confirming', ids: ['1', '2'], x: 500, y: 300 })
    expect(rows.removed).toEqual([])

    confirmDelete()

    expect(rows.removed).toEqual([['1', '2']])
    expect(points.removed).toEqual([])
    expect(marks.deref()).toBe(Marks.none)
    expect(deleteState.deref()).toEqual({ phase: 'idle', hovered: undefined })
  })

  it('removes nothing on Cancel, nor for a confirmation sent after it', () => {
    const { rows } = pickedUp()
    feedAll([pointer('down', rows.on('1')), pointer('up')])

    cancelDelete()
    confirmDelete()

    expect(rows.removed).toEqual([])
    expect(marks.deref()).toBe(Marks.none)
  })

  it('calls nothing and resets the state and the marks when put down during a pending confirmation', () => {
    const { rows } = pickedUp()
    feedAll([pointer('down', rows.on('1')), pointer('up')])

    detach?.()
    detach = undefined
    confirmDelete()

    expect(rows.removed).toEqual([])
    expect(deleteState.deref()).toEqual({ phase: 'idle', hovered: undefined })
    expect(marks.deref()).toBe(Marks.none)
  })
})
