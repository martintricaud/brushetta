import { reactive } from '@thi.ng/rstream'
import { describe, expect, it } from 'vitest'
import { KEEP_OPEN } from '../dataflow/streams'
import type { Bounds } from '../dataflow/wiring'
import { bounded, choice } from './field'

/** A parameter type with three members, standing in for a tool's own union. */
type Flavour = 'salt' | 'sugar' | 'vinegar'

const FLAVOURS: Record<Flavour, string> = {
  salt: 'Salt',
  sugar: 'Sugar',
  vinegar: 'Vinegar',
}

describe('choice', () => {
  it('offers one option per member of the parameter type, with its label', () => {
    const param = reactive<Flavour>('salt', KEEP_OPEN)
    const field = choice('Flavour', param, FLAVOURS)

    expect(field.kind).toBe('choice')
    expect(field.label).toBe('Flavour')
    expect(field.options).toEqual([
      ['salt', 'Salt'],
      ['sugar', 'Sugar'],
      ['vinegar', 'Vinegar'],
    ])
  })

  it('writes an option it offers into the parameter', () => {
    const param = reactive<Flavour>('salt', KEEP_OPEN)
    const field = choice('Flavour', param, FLAVOURS)

    field.choose('vinegar')
    expect(param.deref()).toBe('vinegar')
  })

  it('drops a value it never offered', () => {
    const param = reactive<Flavour>('salt', KEEP_OPEN)
    const field = choice('Flavour', param, FLAVOURS)

    field.choose('pepper')
    expect(param.deref()).toBe('salt')

    // A select reports its value as a string, and `Object.prototype` carries
    // names a naive membership test would accept.
    field.choose('toString')
    expect(param.deref()).toBe('salt')
  })

  it('delivers the parameter through the store contract', () => {
    const param = reactive<Flavour>('salt', KEEP_OPEN)
    const field = choice('Flavour', param, FLAVOURS)

    const seen: string[] = []
    const subscription = field.value.subscribe((value) => seen.push(value))
    param.next('sugar')
    subscription.unsubscribe()
    param.next('vinegar')

    expect(seen).toEqual(['salt', 'sugar'])
  })
})

const LOUDNESS: Bounds = { min: 2, max: 11 }

describe('bounded', () => {
  it('advertises the bounds it holds the parameter within', () => {
    const param = reactive(5, KEEP_OPEN)
    const field = bounded('Loudness', param, LOUDNESS)

    expect(field.kind).toBe('number')
    expect(field.label).toBe('Loudness')
    expect(field.min).toBe(LOUDNESS.min)
    expect(field.max).toBe(LOUDNESS.max)
  })

  it('writes a value inside the bounds into the parameter', () => {
    const param = reactive(5, KEEP_OPEN)
    const field = bounded('Loudness', param, LOUDNESS)

    field.set(7)
    expect(param.deref()).toBe(7)
    field.set(LOUDNESS.min)
    expect(param.deref()).toBe(LOUDNESS.min)
    field.set(LOUDNESS.max)
    expect(param.deref()).toBe(LOUDNESS.max)
  })

  it('leaves the parameter alone rather than writing a value outside the bounds', () => {
    const param = reactive(5, KEEP_OPEN)
    const field = bounded('Loudness', param, LOUDNESS)

    field.set(LOUDNESS.max + 1)
    expect(param.deref()).toBe(5)
    field.set(LOUDNESS.min - 1)
    expect(param.deref()).toBe(5)

    // An empty or unparsable number input reports `NaN`, which fails both
    // comparisons.
    field.set(Number.NaN)
    expect(param.deref()).toBe(5)
  })

  it('delivers the parameter through the store contract', () => {
    const param = reactive(5, KEEP_OPEN)
    const field = bounded('Loudness', param, LOUDNESS)

    const seen: number[] = []
    const subscription = field.value.subscribe((value) => seen.push(value))
    param.next(9)
    subscription.unsubscribe()
    param.next(3)

    expect(seen).toEqual([5, 9])
  })
})
