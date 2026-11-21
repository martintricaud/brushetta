import type { ContainerInput, Hit, Pt } from 'oldowan'
import { afterEach, describe, expect, it } from 'vitest'
import { Marks, marks, placesView } from './container'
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
  registerView(placesView(name, () => ({ left: 20, top: 30, right: 820, bottom: 630 }), () => []))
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
