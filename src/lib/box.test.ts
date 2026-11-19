import { describe, expect, it } from 'vitest'
import { placeWithin } from './box'

const VIEWPORT = { width: 1000, height: 600 }
const SIZE = { width: 200, height: 100 }

describe('placeWithin', () => {
  it('keeps a position at which the box lies inside the viewport', () => {
    expect(placeWithin({ x: 300, y: 250 }, SIZE, VIEWPORT)).toEqual({ x: 300, y: 250 })
    expect(placeWithin({ x: 800, y: 500 }, SIZE, VIEWPORT)).toEqual({ x: 800, y: 500 })
  })

  it('brings a box past an edge back to that edge', () => {
    expect(placeWithin({ x: -50, y: 250 }, SIZE, VIEWPORT)).toEqual({ x: 0, y: 250 })
    expect(placeWithin({ x: 300, y: -50 }, SIZE, VIEWPORT)).toEqual({ x: 300, y: 0 })
    expect(placeWithin({ x: 950, y: 250 }, SIZE, VIEWPORT)).toEqual({ x: 800, y: 250 })
    expect(placeWithin({ x: 300, y: 590 }, SIZE, VIEWPORT)).toEqual({ x: 300, y: 500 })
  })

  it('keeps the corner of a box larger than the viewport inside it', () => {
    expect(placeWithin({ x: 40, y: 40 }, { width: 1200, height: 700 }, VIEWPORT)).toEqual({
      x: 0,
      y: 0,
    })
  })
})
