import type { ContainerInput, Hit, Pt } from 'oldowan'
import { afterEach, describe, expect, it } from 'vitest'
import { reactive } from '@thi.ng/rstream'
import { interval, whole } from 'oldowan'
import { Marks, claim, enrolNumber, marks, numbersPlaced } from './container'
import { bounded } from './control'
import { KEEP_OPEN } from './streams'
import type { Placed } from './container'
import { attachDisplace, displaceInput, displaceTakes, displaceTool } from './displace'
import type { Document } from './document'
import { registerPlaced, registerView } from './instruments'

/** A container of positions that records its moves, shown in a widget whose corner is at (20, 30). */
const recording = (name: string, always: boolean) => {
  const places = new Map<string, Pt>([['7', { x: 100, y: 50 }]])
  const moves: [string, Pt][] = []
  const container: Placed = {
    position: (id) => places.get(id),
    move: (id, to) => {
      places.set(id, to)
      moves.push([id, to])
    },
  }
  registerPlaced(name, container, always)
  registerView({ name, rect: () => ({ left: 20, top: 30, right: 820, bottom: 630 }), graph: () => [] })
  const on = (element?: string): Hit => ({
    container: name,
    kinds: [],
    element,
    place: { x: 0, y: 0, index: undefined },
  })
  return { on, moves }
}

const pointer = (kind: 'down' | 'move' | 'up', x: number, y: number, hit?: Hit): ContainerInput => ({ kind, hit, x, y })

let release: (() => void)[] = []

const inHand = () => {
  const panels = recording('panels', true)
  const points = recording('points', false)
  release.push(attachDisplace(new EventTarget()))
  return { panels, points }
}

const select = (): void => void release.push(displaceTool.attach({} as Document))

afterEach(() => {
  release.reverse().forEach((each) => each())
  release = []
})

describe('Displace, run on oldowan', () => {
  it('moves the element pressed by the movement of the pointer, on both axes', () => {
    const { panels } = inHand()

    displaceInput(pointer('down', 125, 85, panels.on('7')))
    displaceInput(pointer('move', 135, 80, panels.on('7')))
    displaceInput(pointer('move', 300, 400))

    expect(panels.moves).toEqual([
      ['7', { x: 110, y: 45 }],
      ['7', { x: 275, y: 365 }],
    ])
  })

  it('moves nothing after the release, nor for a press on no element or on an element with no position', () => {
    const { panels } = inHand()

    displaceInput(pointer('down', 125, 85, panels.on('7')))
    displaceInput(pointer('up', 125, 85))
    displaceInput(pointer('move', 300, 400))
    displaceInput(pointer('down', 125, 85, panels.on()))
    displaceInput(pointer('move', 300, 400))
    displaceInput(pointer('up', 300, 400))
    displaceInput(pointer('down', 125, 85, panels.on('unknown')))
    displaceInput(pointer('move', 300, 400))

    expect(panels.moves).toEqual([])
  })

  it('takes a container marked always whatever tool is selected, and the others while it is selected', () => {
    const { panels, points } = inHand()
    expect([displaceTakes(panels.on('7')), displaceTakes(points.on('7'))]).toEqual([true, false])

    select()
    expect([displaceTakes(panels.on('7')), displaceTakes(points.on('7'))]).toEqual([true, true])
    expect(displaceTakes({ ...points.on('7'), container: 'elsewhere' })).toBe(false)
  })

  it('marks the element under the pointer only while it is the tool selected, and clears the mark when it is not', () => {
    const { panels } = inHand()

    displaceInput(pointer('move', 125, 85, panels.on('7')))
    expect(marks.deref()).toEqual(Marks.none)

    select()
    displaceInput(pointer('move', 126, 85, panels.on('7')))
    expect(marks.deref()).toEqual({ ...Marks.none, container: 'panels', hovered: '7' })

    release.pop()?.()
    expect(marks.deref()).toEqual(Marks.none)
  })
})

describe('Displace on a number', () => {
  const NUMBERS: Hit = { container: 'numbers', kinds: [], element: 'Level', place: { x: 0, y: 0, index: undefined } }

  const field = (domain: Parameters<typeof bounded>[2], start: number) => {
    const param = reactive(start, KEEP_OPEN)
    release.push(enrolNumber('Level', bounded('Level', param, domain)))
    release.push(registerPlaced('numbers', numbersPlaced, true))
    release.push(registerView({ name: 'numbers', rect: () => ({ left: 0, top: 0, right: 800, bottom: 600 }), graph: () => [] }))
    release.push(attachDisplace(new EventTarget()))
    return param
  }

  it('changes an interval by half over 100 pixels, and back', () => {
    const param = field(interval(0, 10), 2)

    displaceInput(pointer('down', 300, 200, NUMBERS))
    displaceInput(pointer('move', 400, 200, NUMBERS))
    expect(param.deref()).toBeCloseTo(7, 9)
    displaceInput(pointer('move', 300, 200))
    expect(param.deref()).toBeCloseTo(2, 9)
    displaceInput(pointer('up', 300, 200))
  })

  it('stops at the end of the domain, and gives whole numbers in a whole domain', () => {
    const param = field(whole(interval(1, 2000)), 100)

    displaceInput(pointer('down', 300, 200, NUMBERS))
    displaceInput(pointer('move', 300.37, 200, NUMBERS))
    expect(Number.isInteger(param.deref())).toBe(true)
    displaceInput(pointer('move', 303, 200, NUMBERS))
    expect(param.deref()).toBe(130)
    displaceInput(pointer('move', 900, 200))
    expect(param.deref()).toBe(2000)
    displaceInput(pointer('up', 900, 200))
  })

  it('ignores a vertical move', () => {
    const param = field(interval(0, 10), 2)

    displaceInput(pointer('down', 300, 200, NUMBERS))
    displaceInput(pointer('move', 300, 450, NUMBERS))
    displaceInput(pointer('up', 300, 450))

    expect(param.deref()).toBe(2)
  })

  it('leaves a number to the tool in hand that claims it', () => {
    field(interval(0, 10), 2)

    expect(displaceTakes(NUMBERS)).toBe(true)
    release.push(claim(['numbers']))
    expect(displaceTakes(NUMBERS)).toBe(false)
  })
})
