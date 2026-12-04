import { reactive, stream } from '@thi.ng/rstream'
import { Vec2 } from '@thi.ng/vectors/vec2'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { KEEP_OPEN, frameClock } from './streams'
import type { InputStreams } from './streams'
import { applyWiring } from './wiring'
import { addVectorLayer, createDocument } from './document'
import type { RasterLayer } from './document'
import { Region } from './surface'
import { DENSITIES, DENSITY_SIDE } from './density'
import { advance } from './flock'
import { attachFludge, createFludgeParams, fludge, fludgeControls, fludgeWiring, spawn } from './fludge'
import type { FludgeParams } from './fludge'
import type { Control } from './control'

/** Node has no `requestAnimationFrame`; this one steps a frame at a time. */
vi.mock('./streams', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./streams')>()
  const { reactive } = await import('@thi.ng/rstream')
  const clock = reactive(0, actual.KEEP_OPEN)
  return { ...actual, frameClock: () => clock }
})

/** The goal a frame gives the flock is otherwise invisible to a test. */
vi.mock('./flock', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./flock')>()
  return { ...actual, advance: vi.fn(actual.advance) }
})

const clock = frameClock()
let frame = 0
const tick = (count = 1): void => {
  for (let taken = 0; taken < count; taken++) clock.next(++frame)
}

const seeded = (seed: number) => (): number => {
  seed = (seed + 0x6d2b79f5) | 0
  let mixed = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
  return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
}

/** One raster layer of 300 by 150 pixels, each of a different colour. */
const stubDocument = () => {
  const context = {
    createImageData: (width: number, height: number) => ({
      colorSpace: 'srgb',
      data: new Uint8ClampedArray(width * height * 4),
      width,
      height,
    }),
    putImageData: (): void => {},
  }
  const document = createDocument(
    (width, height) => ({ width, height, getContext: () => context }) as unknown as HTMLCanvasElement,
  )
  const { words } = (document.layers[0] as RasterLayer).surface.pixels
  words.forEach((_, at) => (words[at] = (0xff000000 | (at * 2654435761)) >>> 0))
  document.dirty = Region.empty
  return { document, words, start: words.slice() }
}

const changed = (words: Uint32Array, start: Uint32Array): number =>
  words.reduce((count, word, at) => count + (word === start[at] ? 0 : 1), 0)

const press = (params: FludgeParams, x: number, y: number): void => {
  params.position.next(new Vec2([x, y]))
  params.engaged.next(true)
}

/** The controls of the options, with those that a field control holds beside its picture. */
const everyControl = (params: FludgeParams): Control[] =>
  fludgeControls(params).flatMap((control): Control[] =>
    control.kind === 'field' ? [control, ...control.parameters] : [control],
  )

let detach: (() => void) | undefined

afterEach(() => {
  detach?.()
  detach = undefined
  vi.mocked(advance).mockClear()
})

describe('the parameters of Fludge', () => {
  it('has a control for every parameter of the simulation and of the brush', () => {
    const params = createFludgeParams()
    const labels = everyControl(params).map(({ label }) => label)

    expect(labels.length).toBe(18)
    expect(new Set(labels).size).toBe(18)
    expect(labels.slice(0, 3)).toEqual([
      'Agents',
      'Initial probability density',
      'Density image',
    ])
  })

  it('refuses a number outside the bounds of its control', () => {
    const numbers = everyControl(createFludgeParams()).filter((control) => control.kind === 'number')

    expect(numbers.length).toBe(14)
    for (const control of numbers) {
      let value = Number.NaN
      const read = (): number => {
        control.value.subscribe((next) => (value = next)).unsubscribe()
        return value
      }
      const before = read()
      control.set(control.max + 1)
      control.set(control.min - 1)
      expect(read(), control.label).toBe(before)
      control.set(control.max)
      expect(read(), control.label).toBe(control.max)
    }
  })

  it('gives each number control the domain of its quantity', () => {
    const names = Object.fromEntries(
      everyControl(createFludgeParams()).flatMap((control) =>
        control.kind === 'number' ? [[control.label.split(' (')[0], control.domain.name]] : [],
      ),
    )

    expect(names).toMatchObject({
      Agents: 'whole reals from 1 to 2000',
      Scale: 'ratios from 2 to 512',
      Spacing: 'ratios from 2 to 200',
      Speed: 'ratios from 0.001 to 0.5',
      'Brush width': 'reals from 1 to 128',
      Attraction: 'reals from 0.1 to 20',
      'Goal velocity gain': 'reals from 0 to 10',
    })
  })

  it('is offered by the tool named Fludge', () => {
    expect(fludge.name).toBe('Fludge')
    expect(fludge.controls.length).toBe(10)
  })
})

describe('the picture of the field of one agent', () => {
  const picture = (params: FludgeParams) => {
    const controls = fludgeControls(params)
    const labels = controls.map(({ label }) => label)
    const field = controls.find(
      (control) => control.kind === 'field' && control.label === 'Field of one agent (pixels)',
    )
    if (field?.kind !== 'field') throw new Error('no picture of the field')
    return { field, labels }
  }

  it('holds the eight parameters it is drawn from, and comes before the gains of the goal', () => {
    const { field, labels } = picture(createFludgeParams())

    expect(field.parameters.map(({ label }) => label)).toEqual([
      'Spacing (pixels between neighbours)',
      'Range (in spacings)',
      'Softness of the distance',
      'Attraction',
      'Repulsion',
      'Plateau of the neighbour weight',
      'Spacing gain',
      'Alignment gain',
    ])
    expect(labels).not.toContain('Attraction')
    expect(labels).not.toContain('Alignment gain')
    expect(labels[labels.indexOf('Field of one agent (pixels)') + 1]).toBe('Goal position gain')
  })

  it('draws its grey levels again when one of the six parameters of the potential changes, and not for a gain', () => {
    const params = createFludgeParams()
    const { field } = picture(params)
    const seen: Uint8ClampedArray[] = []
    const watching = field.value.subscribe((levels) => seen.push(levels))
    const drawn = seen.length

    params.alignmentGain.next(3)
    expect(seen.length).toBe(drawn)
    params.rangeRatio.next(1.8)
    expect(seen.length).toBe(drawn + 1)
    expect(seen.at(-1)).not.toEqual(seen.at(-2))
    watching.unsubscribe()
  })

  it('draws its arrows again for the relative velocity and the two gains between agents, and for no goal gain', () => {
    const params = createFludgeParams()
    const { field } = picture(params)
    const seen: Float32Array[] = []
    const watching = field.arrows.subscribe((arrows) => seen.push(arrows))
    const drawn = seen.length

    params.goalPositionGain.next(4)
    params.goalVelocityGain.next(4)
    expect(seen.length).toBe(drawn)
    params.alignmentGain.next(3)
    params.spacingGain.next(3)
    params.plateau.next(0.5)
    expect(seen.length).toBe(drawn + 3)
    field.handle.set({ x: 20, y: 0 })
    expect(seen.length).toBe(drawn + 4)
    expect(seen.at(-1)).not.toEqual(seen.at(-2))
    watching.unsubscribe()
  })

  it('keeps the relative velocity between -24 and 24 on each axis', () => {
    const params = createFludgeParams()
    const { field } = picture(params)

    field.handle.set({ x: 90, y: -3 })

    expect(params.relative.deref()).toEqual({ x: 24, y: -3 })
    expect(field.handle.read()).toEqual({ x: 24, y: -3 })
  })

  it('reaches 1.25 ranges from the agent, so its graduations follow the spacing', () => {
    const params = createFludgeParams()
    const { field } = picture(params)
    const seen: number[] = []
    const watching = field.reach.subscribe((reach) => seen.push(reach))

    params.spacing.next(100)
    watching.unsubscribe()

    expect(seen[0]).toBeCloseTo(15, 9)
    expect(seen.at(-1)).toBeCloseTo(150, 9)
  })

  it('is delivered again to a panel that subscribes after another left', () => {
    const { field } = picture(createFludgeParams())
    field.value.subscribe(() => {}).unsubscribe()
    const seen: Uint8ClampedArray[] = []

    field.value.subscribe((levels) => seen.push(levels)).unsubscribe()

    expect(seen.length).toBeGreaterThan(0)
  })
})

describe('the Density image control', () => {
  it('loads the levels of the picked image into the entry Image, and selects it', async () => {
    const params = createFludgeParams()
    const levels = Uint8ClampedArray.from({ length: DENSITY_SIDE * DENSITY_SIDE }, (_, at) => at % 256)
    const controls = fludgeControls(params, () => Promise.resolve(levels))
    const choose = controls.find((control) => control.kind === 'choice')!
    const load = controls.find((control) => control.kind === 'file')!
    const chosen: string[] = []
    choose.value.subscribe((id) => chosen.push(id))

    expect(choose.options.at(-1)).toEqual(['image', 'Image'])
    load.load(new Blob())
    await Promise.resolve()
    await Promise.resolve()

    expect(chosen).toEqual(['circle', 'image'])
    expect(params.density.deref()?.levels).toEqual(levels)

    choose.choose('circle')
    choose.choose('image')
    expect(params.density.deref()?.levels).toEqual(levels)
    expect(choose.pictures?.of('image')).toEqual(levels)
    expect(choose.pictures?.of('gaussian')).toBe(DENSITIES[4].levels)
  })
})

describe('the wiring of Fludge', () => {
  const wired = () => {
    const params = createFludgeParams()
    const wheel = stream<number>(KEEP_OPEN)
    const cmdWheel = stream<number>(KEEP_OPEN)
    const inputs: InputStreams = {
      position: stream<Vec2>(KEEP_OPEN),
      held: reactive(false, KEEP_OPEN),
      hovering: reactive(false, KEEP_OPEN),
      wheel,
      cmdWheel,
    }
    applyWiring(inputs, params, fludgeWiring)
    const numbers = (): Record<string, number> =>
      Object.fromEntries(
        Object.entries(params).flatMap(([name, param]) => {
          const value: unknown = param.deref()
          return typeof value === 'number' ? [[name, value]] : []
        }),
      )
    return { params, wheel, cmdWheel, numbers }
  }

  it('changes the spacing, and nothing else, on a wheel notch', () => {
    const { wheel, numbers } = wired()
    const before = numbers()

    wheel.next(-100)

    const after = numbers()
    expect(after.spacing).toBeGreaterThan(before.spacing)
    expect({ ...after, spacing: before.spacing }).toEqual(before)
  })

  it('changes the scale, and nothing else, on a wheel notch with the command key', () => {
    const { cmdWheel, numbers } = wired()
    const before = numbers()

    cmdWheel.next(-100)

    const after = numbers()
    expect(after.scale).toBeGreaterThan(before.scale)
    expect({ ...after, scale: before.scale }).toEqual(before)
  })

  it('outlines the density chosen', () => {
    const { params } = wired()

    params.density.next(DENSITIES[1])

    expect(params.shape.deref()).toBe(DENSITIES[1].outline)
  })
})

describe('spawn', () => {
  it('places the number of agents set inside the square centred on the pointer', () => {
    const params = createFludgeParams()
    params.position.next(new Vec2([150, 75]))
    params.scale.next(30)
    params.count.next(250)

    const state = spawn(params, seeded(1))

    expect(state.count).toBe(250)
    for (let agent = 0; agent < 250; agent++) {
      expect(Math.abs(state.coordinates[agent * 2] - 150)).toBeLessThanOrEqual(30)
      expect(Math.abs(state.coordinates[agent * 2 + 1] - 75)).toBeLessThanOrEqual(30)
    }
  })
})

describe('attachFludge', () => {
  it('changes pixels each frame while the button is held, and none after the release', () => {
    const { document, words, start } = stubDocument()
    const params = createFludgeParams()
    detach = attachFludge(document, params, seeded(2))

    tick()
    expect(changed(words, start)).toBe(0)

    press(params, 100, 75)
    tick()
    for (let moved = 1; moved <= 10; moved++) {
      params.position.next(new Vec2([100 + moved * 4, 75]))
      tick()
    }
    const held = changed(words, start)
    expect(held).toBeGreaterThan(100)
    expect(document.dirty.width).toBeGreaterThan(0)

    params.engaged.next(false)
    const released = words.slice()
    tick(5)
    expect(words).toEqual(released)
  })

  it('gives the flock the pointer for its goal, and the move of the frame for the velocity of that goal', () => {
    const { document } = stubDocument()
    const params = createFludgeParams()
    detach = attachFludge(document, params, seeded(3))

    press(params, 100, 75)
    tick()
    params.position.next(new Vec2([106, 72]))
    tick()

    const [first, second] = vi.mocked(advance).mock.calls
    expect(first[2]).toEqual({ position: [100, 75], velocity: [0, 0] })
    expect(second[2].position).toEqual([106, 72])
    expect(second[2].velocity[0]).toBeCloseTo(6 / 0.05)
    expect(second[2].velocity[1]).toBeCloseTo(-3 / 0.05)
    expect(second[3]).toBe(0.05)
    expect(second[1]).toMatchObject({ spacing: 10, rangeRatio: 1.2, goalVelocityGain: 2 })
  })

  it('samples a new flock at each press', () => {
    const { document } = stubDocument()
    const params = createFludgeParams()
    detach = attachFludge(document, params, seeded(4))

    press(params, 100, 75)
    tick(2)
    params.engaged.next(false)
    tick()
    press(params, 200, 75)
    tick()

    const flocks = vi.mocked(advance).mock.calls.map(([state]) => state)
    expect(flocks[0]).toBe(flocks[1])
    expect(flocks[2]).not.toBe(flocks[0])
  })

  it('changes no pixel while a vector layer is active', () => {
    const { document, words, start } = stubDocument()
    const params = createFludgeParams()
    detach = attachFludge(document, params, seeded(5))
    addVectorLayer(document)

    press(params, 100, 75)
    tick(3)

    expect(changed(words, start)).toBe(0)
    expect(advance).not.toHaveBeenCalled()
  })

  it('stops when the tool is put down during a press', () => {
    const { document, words } = stubDocument()
    const params = createFludgeParams()
    const putDown = attachFludge(document, params, seeded(6))

    press(params, 100, 75)
    tick(2)
    putDown()
    const after = words.slice()
    params.position.next(new Vec2([140, 75]))
    tick(5)

    expect(words).toEqual(after)
  })
})
