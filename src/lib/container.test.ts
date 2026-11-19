import { describe, expect, it } from 'vitest'
import { Marks, enrol, enrolled, marks, marksOf } from './container'
import type { Container } from './container'

const container = (): Container => ({ kinds: () => [], add: () => {}, remove: () => {} })

describe('enrol', () => {
  it('makes a container reachable by name until its registration is disposed', () => {
    const held = container()
    const release = enrol('rows', held)
    expect(enrolled('rows')).toBe(held)

    release()

    expect(enrolled('rows')).toBeUndefined()
  })

  it('keeps the container registered last when an earlier registration is disposed', () => {
    const release = enrol('rows', container())
    const later = container()
    enrol('rows', later)

    release()

    expect(enrolled('rows')).toBe(later)
  })
})

describe('marksOf', () => {
  it('shows a widget the marks of its own container and none of another', () => {
    const seen: Marks[] = []
    const watching = marksOf('rows').subscribe((value) => seen.push(value))
    const onRows = { ...Marks.none, container: 'rows', hovered: '1' }

    marks.next(onRows)
    marks.next({ ...Marks.none, container: 'points', hovered: '2' })
    watching.unsubscribe()
    marks.next(Marks.none)

    expect(seen).toEqual([Marks.none, onRows, Marks.none])
  })
})
