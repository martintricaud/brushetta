import { describe, expect, it } from 'vitest'
import { Palette } from './palette'

const KEY = { repeat: false, typing: false }
const VIEWPORT = { width: 800, height: 600 }
const SIZE = { width: 100, height: 120 }

const at = (x: number, y: number, pressing = false) =>
  Palette.pointed(Palette.closed, { x, y }, pressing)

describe('Palette', () => {
  it('is closed until Space is held', () => {
    expect(Palette.closed.at).toBeUndefined()
    expect(Palette.placed(at(40, 50), SIZE, VIEWPORT)).toBeUndefined()
  })

  it('opens where the pointer is when Space goes down', () => {
    expect(Palette.held(at(40, 50), KEY).at).toEqual({ x: 40, y: 50 })
  })

  it('stays where it opened while the pointer moves', () => {
    const open = Palette.held(at(40, 50), KEY)

    expect(Palette.pointed(open, { x: 90, y: 95 }, false).at).toEqual({ x: 40, y: 50 })
  })

  it('does not move when the key repeats', () => {
    const moved = Palette.pointed(Palette.held(at(40, 50), KEY), { x: 90, y: 95 }, false)

    expect(Palette.held(moved, { ...KEY, repeat: true }).at).toEqual({ x: 40, y: 50 })
  })

  it('stays closed when the key repeats, when a field takes the key, and during a press', () => {
    expect(Palette.held(at(40, 50), { ...KEY, repeat: true }).at).toBeUndefined()
    expect(Palette.held(at(40, 50), { ...KEY, typing: true }).at).toBeUndefined()
    expect(Palette.held(at(40, 50, true), KEY).at).toBeUndefined()
  })

  it('closes when Space is released, and keeps the pointer', () => {
    const closed = Palette.released(Palette.held(at(40, 50), KEY))

    expect(closed.at).toBeUndefined()
    expect(closed.pointer).toEqual({ x: 40, y: 50 })
  })

  it('is placed beside the pointer', () => {
    expect(Palette.placed(Palette.held(at(40, 50), KEY), SIZE, VIEWPORT)).toEqual({ x: 48, y: 58 })
  })

  it('is placed inside the viewport when the pointer is near its far corner', () => {
    expect(Palette.placed(Palette.held(at(790, 590), KEY), SIZE, VIEWPORT)).toEqual({
      x: 700,
      y: 480,
    })
  })
})
