import { afterEach, describe, expect, it } from 'vitest'
import { Marks, marks } from './container'
import type { Container, Hit, PointerInput } from './container'
import {
  attachDelete,
  cancelDelete,
  confirmDelete,
  deleteState,
  marksFor,
  stepDelete,
} from './delete'
import type { DeleteState } from './delete'

const IDLE: DeleteState = { phase: 'idle', hovered: undefined }

/** Records each call to `remove` as the ids it was given. */
const holding = (name: string) => {
  const removed: (readonly string[])[] = []
  const container: Container = {
    kinds: () => [],
    add: () => {},
    remove: (ids) => removed.push(ids),
  }
  const on = (element?: string): Hit => ({ name, container, element, x: 0, y: 0, index: 0 })
  return { on, removed }
}

const input = (type: PointerInput['type'], hit?: Hit): PointerInput => ({
  type,
  hit,
  x: 500,
  y: 300,
})

const through = (state: DeleteState, inputs: readonly PointerInput[]): DeleteState =>
  inputs.reduce(stepDelete, state)

afterEach(cancelDelete)

describe('stepDelete', () => {
  it('marks the element under the pointer as hovered, and none once the pointer leaves it', () => {
    const rows = holding('rows')

    const over = stepDelete(IDLE, input('move', rows.on('1')))
    expect(marksFor(over)).toEqual({ container: 'rows', hovered: '1', pending: [] })

    expect(marksFor(stepDelete(over, input('move', rows.on())))).toEqual(Marks.none)
    expect(marksFor(stepDelete(over, input('move')))).toEqual(Marks.none)
  })

  it('collects each element swept while pressed once, in the order met', () => {
    const rows = holding('rows')

    const swept = through(IDLE, [
      input('down', rows.on('1')),
      input('move', rows.on('2')),
      input('move', rows.on()),
      input('move', rows.on('1')),
      input('move', rows.on('3')),
    ])

    expect(marksFor(swept)).toEqual({ container: 'rows', hovered: undefined, pending: ['1', '2', '3'] })
  })

  it('ignores the elements of another container met during a sweep', () => {
    const rows = holding('rows')
    const points = holding('points')

    const swept = through(IDLE, [
      input('down', rows.on('1')),
      input('move', points.on('9')),
      input('move', rows.on('2')),
    ])

    expect(marksFor(swept).pending).toEqual(['1', '2'])
  })

  it('asks for confirmation at the page position of the release, wherever that is', () => {
    const rows = holding('rows')

    const released = through(IDLE, [input('down', rows.on('1')), input('up')])

    expect(released).toMatchObject({ phase: 'confirming', ids: ['1'], x: 500, y: 300 })
    expect(marksFor(released).pending).toEqual(['1'])
  })

  it('returns to idle when a press and release collected nothing', () => {
    const rows = holding('rows')

    expect(through(IDLE, [input('down', rows.on()), input('up')])).toEqual(IDLE)
  })

  it('does not start on a press outside every container', () => {
    expect(stepDelete(IDLE, input('down'))).toBe(IDLE)
  })

  it('keeps a pending confirmation through a move, and replaces it by a new press', () => {
    const rows = holding('rows')
    const pending = through(IDLE, [input('down', rows.on('1')), input('up')])

    expect(stepDelete(pending, input('move', rows.on('2')))).toBe(pending)
    expect(marksFor(stepDelete(pending, input('down', rows.on('2')))).pending).toEqual(['2'])
  })
})

describe('confirmDelete and cancelDelete', () => {
  const sweep = (rows: ReturnType<typeof holding>): void => {
    deleteState.next(
      through(IDLE, [input('down', rows.on('1')), input('move', rows.on('2')), input('up')]),
    )
    marks.next(marksFor(deleteState.deref()!))
  }

  it('removes exactly the collected elements on Confirm, and clears the marks', () => {
    const rows = holding('rows')
    sweep(rows)

    confirmDelete()

    expect(rows.removed).toEqual([['1', '2']])
    expect(deleteState.deref()).toEqual(IDLE)
    expect(marks.deref()).toEqual(Marks.none)
  })

  it('removes nothing on Cancel, and clears the marks', () => {
    const rows = holding('rows')
    sweep(rows)

    cancelDelete()
    confirmDelete()

    expect(rows.removed).toEqual([])
    expect(marks.deref()).toEqual(Marks.none)
  })
})

describe('attachDelete', () => {
  it('drops a pending confirmation and its marks when the instrument is put down', () => {
    const rows = holding('rows')
    const detach = attachDelete(new EventTarget())
    const pending = through(IDLE, [input('down', rows.on('1')), input('up')])
    deleteState.next(pending)
    marks.next(marksFor(pending))

    detach()
    confirmDelete()

    expect(rows.removed).toEqual([])
    expect(deleteState.deref()).toEqual(IDLE)
    expect(marks.deref()).toEqual(Marks.none)
  })
})
