import { describe, expect, it } from 'vitest'
import { pointRegion, viewViolations } from 'oldowan'
import { Marks, enrol, enrolPlaced, enrolled, holds, marks, marksOf, placedIn, placesView } from './container'
import type { Container, Placed } from './container'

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

describe('holds', () => {
  it('is true for a hit in a container that creates or removes, and false elsewhere', () => {
    const release = enrol('held', container())
    expect([holds({ container: 'held' }), holds({ container: 'nowhere' })]).toEqual([true, false])
    release()
  })
})

describe('enrolPlaced', () => {
  const positions = (): Placed => ({ position: () => undefined, move: () => {} })

  it('makes a container of positions reachable by name, with its flag, until disposed', () => {
    const always = positions()
    const release = enrolPlaced('panels', always, true)
    const other = positions()
    enrolPlaced('points', other)

    expect(placedIn('panels')).toEqual({ placed: always, always: true })
    expect(placedIn('points')).toEqual({ placed: other, always: false })

    release()
    expect(placedIn('panels')).toBeUndefined()
  })
})

describe('placesView', () => {
  const frame = { left: 0, top: 0, right: 100, bottom: 100 }
  const view = placesView('spots', () => frame, () => [
    ['a', { left: 10, top: 10, right: 20, bottom: 20 }],
    ['b', { left: 50, top: 50, right: 60, bottom: 60 }],
  ])

  it('names the element at a point, and gives the place of an element named', () => {
    expect(view.under(pointRegion(15, 15))).toEqual(['a'])
    expect(view.under(pointRegion(30, 30))).toEqual([])
    expect(view.whereShown(['b'])).toEqual([{ left: 50, top: 50, right: 60, bottom: 60 }])
  })

  it('agrees with itself in both directions on samples', () => {
    expect(viewViolations(view, [pointRegion(15, 15), pointRegion(55, 55), pointRegion(30, 30)], ['a', 'b'])).toEqual([])
  })
})
