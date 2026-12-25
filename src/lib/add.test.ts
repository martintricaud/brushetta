import type { ContainerInput, Hit, Kind, Place } from 'olduvai'
import { afterEach, describe, expect, it } from 'vitest'
import { addInput, addState, attachAdd, cancelAdd, chooseKind } from './add'
import { Marks, marks } from './container'
import type { Container } from './container'
import { registerContainer } from './instruments'

const TWO: readonly Kind[] = [
  { id: 'raster', label: 'Raster' },
  { id: 'vector', label: 'Vector' },
]
const ONE: readonly Kind[] = [{ id: 'vertex', label: 'Vertex' }]

/** A container adapter that records the calls it receives, registered under `name`. */
const recording = (name: string, kinds: readonly Kind[]) => {
  const added: [string, Place][] = []
  const removed: (readonly string[])[] = []
  const container: Container = {
    kinds: () => kinds,
    add: (kind, place) => added.push([kind, place]),
    remove: (ids) => removed.push(ids),
  }
  registerContainer(name, container)
  const on = (index: number): Hit => ({ container: name, kinds, element: undefined, place: { x: 30, y: 10, index } })
  return { on, added, removed }
}

const pointer = (kind: 'down' | 'move' | 'up', hit?: Hit): ContainerInput => ({ kind, hit, x: 500, y: 300 })

let detach: (() => void) | undefined

/** Registers the containers first: an instrument is bound to the targets that exist when it is picked up. */
const pickedUp = () => {
  const rows = recording('rows', TWO)
  const points = recording('points', ONE)
  detach = attachAdd(new EventTarget())
  return { rows, points }
}

afterEach(() => {
  detach?.()
  detach = undefined
})

describe('Add, run on olduvai', () => {
  it('adds at once, at the place of the press, to a container that declares one kind', () => {
    const { points } = pickedUp()

    addInput(pointer('down', points.on(0)))

    expect(points.added).toEqual([['vertex', { x: 30, y: 10, index: 0 }]])
  })

  it('waits for a choice on a container that declares two kinds, then adds the chosen one once', () => {
    const { rows } = pickedUp()

    addInput(pointer('down', rows.on(2)))
    expect(rows.added).toEqual([])
    expect(addState.deref()).toMatchObject({ phase: 'choosing', x: 500, y: 300, hit: { kinds: TWO } })

    chooseKind('vector')

    expect(rows.added).toEqual([['vector', { x: 30, y: 10, index: 2 }]])
    expect(addState.deref()).toEqual({ phase: 'idle', over: undefined })
  })

  it('adds nothing on Cancel, nor for a choice made after it', () => {
    const { rows } = pickedUp()
    addInput(pointer('down', rows.on(1)))

    cancelAdd()
    chooseKind('vector')

    expect(rows.added).toEqual([])
  })

  it('publishes the ghost while over a container, keeps it while choosing, and clears it after', () => {
    const { rows } = pickedUp()

    addInput(pointer('move', rows.on(1)))
    expect(marks.deref()).toEqual({ ...Marks.none, container: 'rows', insertion: { x: 30, y: 10, index: 1 } })

    addInput(pointer('down', rows.on(1)))
    addInput(pointer('move', rows.on(0)))
    expect(marks.deref()?.insertion?.index).toBe(1)

    chooseKind('raster')
    expect(marks.deref()).toBe(Marks.none)

    addInput(pointer('move'))
    expect(marks.deref()).toBe(Marks.none)
  })

  it('reaches the container registered last under a name', () => {
    pickedUp()
    const replaced = recording('points', ONE)

    addInput(pointer('down', replaced.on(0)))

    expect(replaced.added.length).toBe(1)
  })

  it('calls nothing and resets the state and the marks when put down during a pending choice', () => {
    const { rows } = pickedUp()
    addInput(pointer('down', rows.on(1)))

    detach?.()
    detach = undefined
    chooseKind('vector')
    addInput(pointer('down', rows.on(1)))

    expect(rows.added).toEqual([])
    expect(addState.deref()).toEqual({ phase: 'idle', over: undefined })
    expect(marks.deref()).toBe(Marks.none)
  })

  it('starts from the initial state when picked up again', () => {
    const { rows } = pickedUp()
    addInput(pointer('down', rows.on(1)))
    detach?.()

    detach = attachAdd(new EventTarget())
    chooseKind('vector')
    expect(rows.added).toEqual([])

    addInput(pointer('down', rows.on(0)))
    chooseKind('raster')
    expect(rows.added).toEqual([['raster', { x: 30, y: 10, index: 0 }]])
  })
})
