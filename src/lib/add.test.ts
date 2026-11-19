import { afterEach, describe, expect, it } from 'vitest'
import { addState, attachAdd, cancelAdd, chooseKind, stepAdd } from './add'
import type { AddState } from './add'
import type { Container, Hit, PointerInput } from './container'

const IDLE: AddState = { phase: 'idle' }

/** Records each call to `add` as its arguments. */
const holding = (...kinds: string[]) => {
  const added: unknown[][] = []
  const container: Container = {
    kinds: () => kinds.map((id) => ({ id, label: id.toUpperCase() })),
    add: (...args) => added.push(args),
    remove: () => {},
  }
  const hit: Hit = { name: 'rows', container, element: undefined, x: 30, y: 10 }
  return { hit, added }
}

const press = (hit: Hit | undefined): PointerInput => ({ type: 'down', hit, x: 500, y: 300 })

afterEach(cancelAdd)

describe('stepAdd', () => {
  it('adds at once to a container that holds one kind, at the position in the widget', () => {
    const { hit, added } = holding('vertex')

    const { state, run } = stepAdd(IDLE, press(hit))
    expect(added).toEqual([])
    run?.()

    expect(state).toEqual(IDLE)
    expect(added).toEqual([['vertex', 30, 10]])
  })

  it('waits for a choice on a container that holds several kinds, at the page position', () => {
    const { hit, added } = holding('raster', 'vector')

    const { state, run } = stepAdd(IDLE, press(hit))

    expect(run).toBeUndefined()
    expect(added).toEqual([])
    expect(state).toMatchObject({ phase: 'choosing', x: 500, y: 300 })
    expect(state.phase === 'choosing' && state.kinds.map((kind) => kind.id)).toEqual([
      'raster',
      'vector',
    ])
  })

  it('does nothing on a container that holds no kind now', () => {
    const { hit, added } = holding()

    const { state, run } = stepAdd(IDLE, press(hit))

    expect([state, run, added]).toEqual([IDLE, undefined, []])
  })

  it('keeps a pending choice through a press outside every container, a move and a release', () => {
    const { hit } = holding('raster', 'vector')
    const { state: pending } = stepAdd(IDLE, press(hit))

    expect(stepAdd(pending, press(undefined)).state).toBe(pending)
    expect(stepAdd(pending, { ...press(hit), type: 'move' }).state).toBe(pending)
    expect(stepAdd(pending, { ...press(hit), type: 'up' }).state).toBe(pending)
  })

  it('replaces a pending choice by a press on another container', () => {
    const first = holding('raster', 'vector')
    const second = holding('a', 'b')
    const { state: pending } = stepAdd(IDLE, press(first.hit))

    const { state } = stepAdd(pending, press(second.hit))

    expect(state.phase === 'choosing' && state.hit).toBe(second.hit)
  })
})

describe('chooseKind and cancelAdd', () => {
  it('adds the chosen kind where the press was and returns to idle', () => {
    const { hit, added } = holding('raster', 'vector')
    addState.next(stepAdd(IDLE, press(hit)).state)

    chooseKind('vector')

    expect(added).toEqual([['vector', 30, 10]])
    expect(addState.deref()).toEqual(IDLE)
  })

  it('adds nothing on Cancel', () => {
    const { hit, added } = holding('raster', 'vector')
    addState.next(stepAdd(IDLE, press(hit)).state)

    cancelAdd()
    chooseKind('vector')

    expect(added).toEqual([])
    expect(addState.deref()).toEqual(IDLE)
  })
})

describe('attachAdd', () => {
  it('drops a pending choice when the instrument is put down', () => {
    const { hit } = holding('raster', 'vector')
    const detach = attachAdd(new EventTarget())
    addState.next(stepAdd(IDLE, press(hit)).state)

    detach()

    expect(addState.deref()).toEqual(IDLE)
  })
})
