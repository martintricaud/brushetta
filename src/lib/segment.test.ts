import { describe, expect, it } from 'vitest'
import { closestOnSegment, distanceToSegment } from './segment'

describe('closestOnSegment', () => {
  it('is the orthogonal projection when that falls between the endpoints', () => {
    expect(closestOnSegment(0, 0, 10, 0, 4, 3)).toEqual([4, 0])
    expect(closestOnSegment(0, 0, 10, 10, 10, 0)).toEqual([5, 5])
  })

  it('is the nearer endpoint when the projection falls outside the segment', () => {
    expect(closestOnSegment(0, 0, 10, 0, -5, 3)).toEqual([0, 0])
    expect(closestOnSegment(0, 0, 10, 0, 14, 3)).toEqual([10, 0])
  })

  it('is the point itself when it lies on the segment', () => {
    expect(closestOnSegment(0, 0, 10, 0, 7, 0)).toEqual([7, 0])
  })

  it('is the single point of a segment whose endpoints coincide', () => {
    expect(closestOnSegment(2, 3, 2, 3, 9, 9)).toEqual([2, 3])
  })
})

describe('distanceToSegment', () => {
  it('is the length of the perpendicular when its foot falls between the endpoints', () => {
    expect(distanceToSegment(0, 0, 10, 0, 4, 3)).toBe(3)
  })

  it('is the distance to the nearer endpoint otherwise', () => {
    expect(distanceToSegment(0, 0, 10, 0, 14, 3)).toBe(5)
    expect(distanceToSegment(0, 0, 10, 0, -3, -4)).toBe(5)
  })

  it('is zero on the segment', () => {
    expect(distanceToSegment(0, 0, 10, 10, 5, 5)).toBe(0)
  })

  it('is the distance to the single point of a segment whose endpoints coincide', () => {
    expect(distanceToSegment(2, 3, 2, 3, 5, 7)).toBe(5)
  })
})
