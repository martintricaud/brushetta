import type { Stream } from '@thi.ng/rstream'
import { Vec2 } from '@thi.ng/vectors/vec2'
import { describe, expect, it } from 'vitest'
import { createInputStreams, toStore } from './streams'
import { SCALE_BOUNDS, SPEED_BOUNDS, applyWiring } from './wiring'
import { SHAPES, circle, square } from './shape'
import { coverage } from './render'
import { DENSITY_SIDE } from './density'
import { DEFAULTS, createParams, defaultWiring, sortilege } from './tool'
import type { ParamValues } from './tool'
import type { ChoiceControl } from './control'

/** Svelte ends a panel's subscription on destroy, which is the unsubscribe here. */
const panelCycle = <T>(
  param: Stream<T>,
  whileWatched: T,
  whileUnwatched: T,
  afterResubscribe: T,
) => {
  const store = toStore(param)

  const seenWhileMounted: T[] = []
  const mounted = store.subscribe((value) => seenWhileMounted.push(value))
  param.next(whileWatched)
  mounted.unsubscribe()

  param.next(whileUnwatched)

  const seenAfterRemount: T[] = []
  const remounted = store.subscribe((value) => seenAfterRemount.push(value))
  param.next(afterResubscribe)
  remounted.unsubscribe()

  return { seenWhileMounted, seenAfterRemount }
}

describe('DEFAULTS', () => {
  it('holds a position of its own rather than the shared Vec2.ZERO', () => {
    expect(DEFAULTS.position).not.toBe(Vec2.ZERO)
    expect(DEFAULTS.position).toEqual(Vec2.ZERO)
  })

  it('types each default by the set its parameter carries, not by the value it holds', () => {
    // The three assignments are the assertion: a literal type would reject them.
    const method: ParamValues['method'] = 'merge'
    const shape: ParamValues['shape'] = square
    const rank: ParamValues['rank'] = 'hue'
    expect([method, shape, rank]).toEqual(['merge', square, 'hue'])
  })

  it('starts on the circle the registry holds, not on a copy of it', () => {
    expect(DEFAULTS.shape).toBe(circle)
  })
})

describe('the Shape control', () => {
  const shapeControl = sortilege.controls.find(
    (control): control is ChoiceControl => control.kind === 'choice' && control.label === 'Shape',
  )!

  it('offers every registered shape under its own label', () => {
    expect(shapeControl.options).toEqual(SHAPES.map((shape) => [shape.id, shape.label]))
    expect(shapeControl.options).toContainEqual(['square', 'Square'])
  })

  it('puts the registered shape itself on the parameter, so a gather compares by identity', () => {
    shapeControl.choose('square')
    expect(sortilege.params.shape.deref()).toBe(square)

    shapeControl.choose('circle')
    expect(sortilege.params.shape.deref()).toBe(circle)
  })

  it('shows each shape by the pixels its mask covers', () => {
    const whole = DENSITY_SIDE * DENSITY_SIDE

    expect(shapeControl.pictures?.side).toBe(DENSITY_SIDE)
    expect(shapeControl.pictures?.of('square')?.filter((level) => level === 255).length).toBe(whole)
    expect(shapeControl.pictures?.of('circle')?.[0]).toBe(0)
  })

  it('reports the chosen shape by its id', () => {
    const seen: string[] = []
    const watching = shapeControl.value.subscribe((id) => seen.push(id))
    shapeControl.choose('square')
    watching.unsubscribe()

    expect(seen).toEqual(['circle', 'square'])
  })
})

describe('the number controls of Sortilege', () => {
  it('compare speed and scale by ratio', () => {
    const names = sortilege.controls.flatMap((control) =>
      control.kind === 'number' ? [control.domain.name] : [],
    )

    expect(names).toEqual(['ratios from 1 to 1000000', 'ratios from 2 to 512'])
  })
})

describe('the pictures of the Shape control', () => {
  const shapeControl = sortilege.controls.find(
    (control): control is ChoiceControl => control.kind === 'choice' && control.label === 'Shape',
  )!

  it('show the pixels the sort takes for the same shape, centre and scale', () => {
    const half = (DENSITY_SIDE - 1) / 2
    const covered = [...(shapeControl.pictures?.of('circle') ?? [])].flatMap((level, at) =>
      level > 0 ? [at] : [],
    )

    expect(covered).toEqual([
      ...coverage(
        circle,
        new Vec2([half, half]),
        half,
        { x: 0, y: 0, width: DENSITY_SIDE, height: DENSITY_SIDE },
        DENSITY_SIDE,
      ),
    ])
  })

  it('leave Sortilege with no separate picture of the mask', () => {
    expect(sortilege.controls.map(({ label }) => label)).not.toContain('Mask')
    expect(sortilege.controls.some((control) => control.kind === 'raster')).toBe(false)
  })
})

describe("the tool's parameters, read through the store adapter", () => {
  it('delivers the value it holds to the panel that subscribes to it', () => {
    const { seenWhileMounted } = panelCycle(sortilege.params.speed, 11, 22, 33)
    expect(seenWhileMounted).toEqual([DEFAULTS.speed, 11])
  })

  it('records values while no panel is subscribed and delivers them to the next one', () => {
    const speed = panelCycle(sortilege.params.speed, 110, 220, 330)
    expect(speed.seenAfterRemount).toEqual([220, 330])

    const scale = panelCycle(sortilege.params.scale, 12, 24, 36)
    expect(scale.seenAfterRemount).toEqual([24, 36])

    const method = panelCycle(sortilege.params.method, 'insertion', 'merge', 'bubble')
    expect(method.seenAfterRemount).toEqual(['merge', 'bubble'])

    const shape = panelCycle(sortilege.params.shape, square, circle, square)
    expect(shape.seenAfterRemount).toEqual([circle, square])
  })
})

const dispatch = <T extends object>(target: EventTarget, type: string, fields: T): void => {
  target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), fields))
}

const BIG_WHEEL_STEP = 1000

describe('defaultWiring', () => {
  it('routes every input to its own parameter', () => {
    const target = new EventTarget()
    const params = createParams()
    applyWiring(createInputStreams(target), params, defaultWiring)

    dispatch(target, 'pointermove', { offsetX: 20, offsetY: 30 })
    expect(params.position.deref()).toEqual(new Vec2([20, 30]))

    dispatch(target, 'pointerdown', { pointerId: 1 })
    expect(params.engaged.deref()).toBe(true)
    dispatch(target, 'pointerup', { pointerId: 1 })
    expect(params.engaged.deref()).toBe(false)

    dispatch(target, 'pointerenter', {})
    expect(params.hovering.deref()).toBe(true)
    expect(params.engaged.deref()).toBe(false)
    dispatch(target, 'pointerleave', {})
    expect(params.hovering.deref()).toBe(false)

    dispatch(target, 'wheel', { deltaY: -100, metaKey: false })
    expect(params.speed.deref()).toBeGreaterThan(DEFAULTS.speed)
    expect(params.scale.deref()).toBe(DEFAULTS.scale)

    const speedBeforeCmdWheel = params.speed.deref()
    dispatch(target, 'wheel', { deltaY: -100, metaKey: true })
    expect(params.scale.deref()).toBeGreaterThan(DEFAULTS.scale)
    expect(params.speed.deref()).toBe(speedBeforeCmdWheel)

    dispatch(target, 'wheel', { deltaY: 200, metaKey: false })
    expect(params.speed.deref()).toBeLessThan(DEFAULTS.speed)
    dispatch(target, 'wheel', { deltaY: 200, metaKey: true })
    expect(params.scale.deref()).toBeLessThan(DEFAULTS.scale)
  })

  it('clamps speed and scale at the bounds the wheel drives them within', () => {
    const target = new EventTarget()
    const params = createParams()
    applyWiring(createInputStreams(target), params, defaultWiring)

    const spin = (deltaY: number, metaKey: boolean) => {
      for (let i = 0; i < 20; i++) dispatch(target, 'wheel', { deltaY, metaKey })
    }

    spin(-BIG_WHEEL_STEP, false)
    expect(params.speed.deref()).toBe(SPEED_BOUNDS.max)
    spin(BIG_WHEEL_STEP, false)
    expect(params.speed.deref()).toBe(SPEED_BOUNDS.min)

    spin(-BIG_WHEEL_STEP, true)
    expect(params.scale.deref()).toBe(SCALE_BOUNDS.max)
    spin(BIG_WHEEL_STEP, true)
    expect(params.scale.deref()).toBe(SCALE_BOUNDS.min)
  })
})
