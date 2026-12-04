import { reactive } from '@thi.ng/rstream'
import type { Stream } from '@thi.ng/rstream'
import { keys } from 'remeda'
import { describe, expect, it } from 'vitest'
import { KEEP_OPEN } from './streams'
import { whole } from 'oldowan'
import { intervalOf } from './wiring'
import type { Bounds } from './wiring'
import { bounded, choice, file, graduations, raster } from './control'
import type { ChoiceControl } from './control'

/** Stands in for a tool's own union. */
type Flavour = 'salt' | 'sugar' | 'vinegar'

const FLAVOURS: Record<Flavour, string> = {
  salt: 'Salt',
  sugar: 'Sugar',
  vinegar: 'Vinegar',
}

const flavourControl = (param: Stream<Flavour>): ChoiceControl =>
  choice(
    'Flavour',
    param,
    keys(FLAVOURS),
    (flavour) => flavour,
    (flavour) => FLAVOURS[flavour],
  )

describe('choice over a closed set of names', () => {
  it('offers one option per member of the parameter type, with its label', () => {
    const param = reactive<Flavour>('salt', KEEP_OPEN)
    const field = flavourControl(param)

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
    const field = flavourControl(param)

    field.choose('vinegar')
    expect(param.deref()).toBe('vinegar')
  })

  it('drops a value it never offered', () => {
    const param = reactive<Flavour>('salt', KEEP_OPEN)
    const field = flavourControl(param)

    field.choose('pepper')
    expect(param.deref()).toBe('salt')

    // `Object.prototype` carries names a naive membership test would accept.
    field.choose('toString')
    expect(param.deref()).toBe('salt')
  })

  it('delivers the parameter through the store contract', () => {
    const param = reactive<Flavour>('salt', KEEP_OPEN)
    const field = flavourControl(param)

    const seen: string[] = []
    const subscription = field.value.subscribe((value) => seen.push(value))
    param.next('sugar')
    subscription.unsubscribe()
    param.next('vinegar')

    expect(seen).toEqual(['salt', 'sugar'])
  })
})

/** Stands in for a value a tool offers without naming it in a type. */
type Spice = { readonly id: string; readonly name: string }

const CUMIN: Spice = { id: 'cumin', name: 'Cumin' }
const CLOVE: Spice = { id: 'clove', name: 'Clove' }
const SPICES: readonly Spice[] = [CUMIN, CLOVE]

const spiceControl = (param: Stream<Spice>): ChoiceControl =>
  choice(
    'Spice',
    param,
    SPICES,
    (spice) => spice.id,
    (spice) => spice.name,
  )

describe('choice over values that are not their own option key', () => {
  it('offers the key projection and the label projection of each value', () => {
    const field = spiceControl(reactive(CUMIN, KEEP_OPEN))

    expect(field.options).toEqual([
      ['cumin', 'Cumin'],
      ['clove', 'Clove'],
    ])
  })

  it('reports the key of the parameter value rather than the value', () => {
    const param = reactive(CUMIN, KEEP_OPEN)
    const field = spiceControl(param)

    const seen: string[] = []
    const subscription = field.value.subscribe((key) => seen.push(key))
    param.next(CLOVE)
    subscription.unsubscribe()
    param.next(CUMIN)

    expect(seen).toEqual(['cumin', 'clove'])
  })

  it('writes the value whose key was chosen', () => {
    const param = reactive(CUMIN, KEEP_OPEN)
    const field = spiceControl(param)

    field.choose('clove')
    expect(param.deref()).toBe(CLOVE)

    field.choose('nutmeg')
    expect(param.deref()).toBe(CLOVE)
  })
})

const LOUDNESS: Bounds = { min: 2, max: 11 }

describe('bounded', () => {
  it('advertises the bounds it holds the parameter within', () => {
    const param = reactive(5, KEEP_OPEN)
    const field = bounded('Loudness', param, intervalOf(LOUDNESS))

    expect(field.kind).toBe('number')
    expect(field.label).toBe('Loudness')
    expect(field.min).toBe(LOUDNESS.min)
    expect(field.max).toBe(LOUDNESS.max)
  })

  it('writes a value inside the bounds into the parameter', () => {
    const param = reactive(5, KEEP_OPEN)
    const field = bounded('Loudness', param, intervalOf(LOUDNESS))

    field.set(7)
    expect(param.deref()).toBe(7)
    field.set(LOUDNESS.min)
    expect(param.deref()).toBe(LOUDNESS.min)
    field.set(LOUDNESS.max)
    expect(param.deref()).toBe(LOUDNESS.max)
  })

  it('leaves the parameter alone rather than writing a value outside the bounds', () => {
    const param = reactive(5, KEEP_OPEN)
    const field = bounded('Loudness', param, intervalOf(LOUDNESS))

    field.set(LOUDNESS.max + 1)
    expect(param.deref()).toBe(5)
    field.set(LOUDNESS.min - 1)
    expect(param.deref()).toBe(5)

    // An empty number input reports `NaN`, which fails both comparisons.
    field.set(Number.NaN)
    expect(param.deref()).toBe(5)
  })

  it('delivers the parameter through the store contract', () => {
    const param = reactive(5, KEEP_OPEN)
    const field = bounded('Loudness', param, intervalOf(LOUDNESS))

    const seen: number[] = []
    const subscription = field.value.subscribe((value) => seen.push(value))
    param.next(9)
    subscription.unsubscribe()
    param.next(3)

    expect(seen).toEqual([5, 9])
  })
})

describe('choice, with pictures', () => {
  const pictureOf = (spice: Spice): Uint8ClampedArray => Uint8ClampedArray.of(spice.name.length)

  it('has no picture unless some are given', () => {
    expect(spiceControl(reactive(CUMIN, KEEP_OPEN)).pictures).toBeUndefined()
  })

  it('gives the picture of each option, and none for an option it does not offer', () => {
    const field = choice(
      'Spice',
      reactive(CUMIN, KEEP_OPEN),
      SPICES,
      (spice) => spice.id,
      (spice) => spice.name,
      { side: 1, levels: pictureOf },
    )

    expect(field.pictures?.side).toBe(1)
    expect(field.pictures?.of('clove')).toEqual(Uint8ClampedArray.of(5))
    expect(field.pictures?.of('nutmeg')).toBeUndefined()
  })
})

describe('bounded, over a domain', () => {
  it('exposes its domain and reads the value of the parameter', () => {
    const param = reactive(5, KEEP_OPEN)
    const field = bounded('Loudness', param, intervalOf(LOUDNESS))

    expect(field.domain.name).toBe('reals from 2 to 11')
    param.next(7.5)
    expect(field.read()).toBe(7.5)
  })

  it('refuses a number that is not a member of the domain', () => {
    const param = reactive(5, KEEP_OPEN)
    const field = bounded('Count', param, whole(intervalOf({ min: 1, max: 2000 })))

    field.set(2.5)
    field.set(2001)
    expect(param.deref()).toBe(5)
    field.set(250)
    expect(param.deref()).toBe(250)
  })
})

describe('raster', () => {
  const diagonal = (length: number): Uint8ClampedArray =>
    Uint8ClampedArray.from({ length: 16 }, (_, at) => (at % 5 === 0 && at / 5 < length ? 255 : 0))

  it('advertises its label and the side of its picture', () => {
    const field = raster('Diagonal', reactive(2, KEEP_OPEN), 4, diagonal)

    expect(field.kind).toBe('raster')
    expect(field.label).toBe('Diagonal')
    expect(field.side).toBe(4)
  })

  it('delivers the levels of the parameter, at each change of the parameter', () => {
    const param = reactive(2, KEEP_OPEN)
    const field = raster('Diagonal', param, 4, diagonal)

    const seen: number[][] = []
    const subscription = field.value.subscribe((levels) =>
      seen.push([...levels].flatMap((level, at) => (level === 255 ? [at] : []))),
    )
    param.next(4)
    subscription.unsubscribe()
    param.next(1)

    expect(seen).toEqual([
      [0, 5],
      [0, 5, 10, 15],
    ])
  })
})

describe('file', () => {
  it('hands the picked file to its function', () => {
    const seen: Blob[] = []
    const field = file('Picture', (picked) => seen.push(picked))
    const picked = new Blob(['x'])

    field.load(picked)

    expect(field.kind).toBe('file')
    expect(seen).toEqual([picked])
  })
})

describe('graduations', () => {
  it('gives round values on both sides of 0, each with its place along the side', () => {
    expect(graduations(15)).toEqual([
      { at: 5 / 30, label: '-10' },
      { at: 0.5, label: '0' },
      { at: 25 / 30, label: '10' },
    ])
  })

  it('follows the reach: the same place stands for a larger value', () => {
    expect(graduations(150).map(({ label }) => label)).toEqual(['-100', '0', '100'])
    expect(graduations(40).map(({ label }) => label)).toEqual(['-40', '-20', '0', '20', '40'])
    expect(graduations(0.3).map(({ label }) => label)).toEqual(['-0.2', '0', '0.2'])
  })

  it('never gives more than the number asked, and none without a reach', () => {
    for (const reach of [0.7, 3, 15, 48, 99, 250, 512])
      expect(graduations(reach).length, `reach ${reach}`).toBeLessThanOrEqual(5)
    expect(graduations(0)).toEqual([])
  })
})

describe('raster, with a reach', () => {
  it('has no reach unless one is given', () => {
    const param = reactive(2, KEEP_OPEN)
    const plain = raster('Plain', param, 4, () => new Uint8ClampedArray(16))
    const scaled = raster('Scaled', param, 4, () => new Uint8ClampedArray(16), (value) => value * 10)
    const seen: number[] = []

    plain.reach.subscribe((reach) => seen.push(reach)).unsubscribe()
    scaled.reach.subscribe((reach) => seen.push(reach)).unsubscribe()

    expect(seen).toEqual([0, 20])
  })
})
