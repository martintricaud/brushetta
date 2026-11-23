import { describe, expect, it } from 'vitest'
import { reactive } from '@thi.ng/rstream'
import { interval, pointRegion, viewViolations, whole } from 'oldowan'
import type { Domain } from 'oldowan'
import {
  Marks,
  claim,
  claimed,
  enrol,
  enrolNumber,
  enrolPlaced,
  enrolled,
  holds,
  marks,
  marksOf,
  numbersPlaced,
  numbersWritten,
  placedIn,
  placesView,
  vectorsPlaced,
  enrolVector,
} from './container'
import { bounded, handle } from './control'
import { KEEP_OPEN } from './streams'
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

describe('numbersPlaced', () => {
  const field = (domain: Domain, start: number) => {
    const param = reactive(start, KEEP_OPEN)
    return { param, leave: enrolNumber('Level', bounded('Level', param, domain)) }
  }

  it('gives a number one axis, laid out by the chart of its domain', () => {
    const domain = interval(0, 10)
    const { leave } = field(domain, 2)

    expect(numbersPlaced.position('Level')).toEqual({ x: 2, y: 0 })
    expect(numbersPlaced.charts?.('Level')).toEqual({ x: domain.chart, y: null })
    leave()
    expect(numbersPlaced.position('Level')).toBeUndefined()
    expect(numbersPlaced.charts?.('Level')).toBeUndefined()
  })

  it('brings a moved value into the domain before it writes it', () => {
    const { param, leave } = field(whole(interval(1, 2000)), 100)

    numbersPlaced.move('Level', { x: 130.4, y: 55 })
    expect(param.deref()).toBe(130)
    numbersPlaced.move('Level', { x: 5000, y: 0 })
    expect(param.deref()).toBe(2000)
    leave()
  })
})

describe('claim', () => {
  it('marks containers as taken by the tool in hand until it is released', () => {
    const release = claim(['numbers', 'layers'])

    expect([claimed('numbers'), claimed('layers'), claimed('boxes')]).toEqual([true, true, false])
    release()
    expect(claimed('numbers')).toBe(false)
  })
})

describe('numbersWritten', () => {
  const field = (domain: Domain, start: number) => {
    const param = reactive(start, KEEP_OPEN)
    return { param, leave: enrolNumber('Level', bounded('Level', param, domain)) }
  }

  it('writes a text that reads as a member of the domain', () => {
    const { param, leave } = field(whole(interval(1, 2000)), 100)

    expect(numbersWritten.write('Level', '250')).toBe(true)
    expect(param.deref()).toBe(250)
    leave()
  })

  it('refuses a text that is no number, no member, or empty', () => {
    const { param, leave } = field(whole(interval(1, 2000)), 100)

    for (const text of ['2.5', '2001', 'abc', '', ' '])
      expect(numbersWritten.write('Level', text), text).toBe(false)
    expect(numbersWritten.write('Other', '5')).toBe(false)
    expect(param.deref()).toBe(100)
    leave()
  })

  it('reads a comma for a decimal point', () => {
    const { param, leave } = field(interval(0, 1), 0.5)

    expect(numbersWritten.write('Level', ' 0,3 ')).toBe(true)
    expect(param.deref()).toBe(0.3)
    leave()
  })
})

describe('vectorsPlaced', () => {
  it('gives a handle two axes, and keeps each inside its domain', () => {
    const param = reactive({ x: 0, y: 0 }, KEEP_OPEN)
    const domain = interval(-24, 24, 96)
    const leave = enrolVector('Velocity', handle(param, domain))

    expect(vectorsPlaced.position('Velocity')).toEqual({ x: 0, y: 0 })
    expect(vectorsPlaced.charts?.('Velocity')).toEqual({ x: domain.chart, y: domain.chart })
    vectorsPlaced.move('Velocity', { x: 12, y: -3 })
    expect(param.deref()).toEqual({ x: 12, y: -3 })
    vectorsPlaced.move('Velocity', { x: 90, y: -90 })
    expect(param.deref()).toEqual({ x: 24, y: -24 })
    leave()
    expect(vectorsPlaced.position('Velocity')).toBeUndefined()
  })
})
