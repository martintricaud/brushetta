import { merge, reactive } from '@thi.ng/rstream'
import { interval, whole } from 'oldowan'
import { keys, mapValues } from 'remeda'
import { KEEP_OPEN, frameClock } from './streams'
import type { InputStreams } from './streams'
import { SCALE_BOUNDS, intervalOf, ratioOf, scaleByWheel } from './wiring'
import { activeRaster, markDirty } from './document'
import type { Document, RasterLayer } from './document'
import { blitRegion } from './surface'
import { bounded, choice, field, file, handle, raster } from './control'
import type { Control } from './control'
import { DENSITIES, DENSITY_SIDE, imageDensity, levelsOfFile, sample } from './density'
import {
  FLOCK_BOUNDS,
  FLOCK_DEFAULTS,
  advance,
  fieldArrows,
  fieldLevels,
  fieldReach,
  flock,
  goal,
} from './flock'
import type { FlockParams } from './flock'
import { smudge, smudger } from './smudge'
import { createOutlineParams, defineTool, outlineWiring } from './tool'

/** What each agent does to the layer along its move of one frame. */
export const BRUSHES = [{ id: 'smudge', label: 'Smudge', apply: smudge }]

export const FLUDGE_DEFAULTS = {
  count: 100,
  // Simulated seconds per frame.
  speed: 0.05,
  width: 10,
}

export const FLUDGE_BOUNDS = {
  count: { min: 1, max: 2000 },
  speed: { min: 0.001, max: 0.5 },
  width: { min: 1, max: 128 },
}

export const createFludgeParams = () => ({
  ...createOutlineParams(),
  ...mapValues(FLOCK_DEFAULTS, (value) => reactive(value, KEEP_OPEN)),
  ...mapValues(FLUDGE_DEFAULTS, (value) => reactive(value, KEEP_OPEN)),
  density: reactive(DENSITIES[0], KEEP_OPEN),
  // Of a neighbour, relative to the agent. Only the picture reads it.
  relative: reactive({ x: 0, y: 0 }, KEEP_OPEN),
  brush: reactive(BRUSHES[0], KEEP_OPEN),
})

export type FludgeParams = ReturnType<typeof createFludgeParams>

const FLOCK_LABELS: Readonly<Record<keyof FlockParams, string>> = {
  spacing: 'Spacing (pixels between neighbours)',
  rangeRatio: 'Range (in spacings)',
  softness: 'Softness of the distance',
  attraction: 'Attraction',
  repulsion: 'Repulsion',
  plateau: 'Plateau of the neighbour weight',
  spacingGain: 'Spacing gain',
  alignmentGain: 'Alignment gain',
  goalPositionGain: 'Goal position gain',
  goalVelocityGain: 'Goal velocity gain',
}

/** The parameters that define the field of one agent. */
const FIELD: readonly (keyof FlockParams)[] = [
  'spacing',
  'rangeRatio',
  'softness',
  'attraction',
  'repulsion',
  'plateau',
]

const ARROWS_PER_SIDE = 8

// As tall, with its text, as the rows beside it.
const FIELD_SIDE = 158

// Pixels per simulated second.
const RELATIVE_SPEEDS = interval(-24, 24, FIELD_SIDE)

const DRAWN: readonly (keyof FlockParams)[] = [...FIELD, 'spacingGain', 'alignmentGain']

const flockParams = (params: FludgeParams): FlockParams =>
  mapValues(FLOCK_DEFAULTS, (_, name) => params[name].deref()!)

export const fludgeControls = (
  params: FludgeParams,
  read: (picked: Blob) => Promise<Uint8ClampedArray> = levelsOfFile,
): readonly Control[] => {
  // The last image loaded: each load overwrites its levels.
  const image = imageDensity()
  const load = async (picked: Blob): Promise<void> => {
    image.levels.set(await read(picked))
    params.density.next(image)
  }
  const shape = merge<number, number>({ src: FIELD.map((name) => params[name]), ...KEEP_OPEN })
  const flockControl = (name: keyof FlockParams) =>
    bounded(
      FLOCK_LABELS[name],
      params[name],
      (name === 'spacing' ? ratioOf : intervalOf)(FLOCK_BOUNDS[name]),
    )
  return [
    bounded('Agents', params.count, whole(intervalOf(FLUDGE_BOUNDS.count))),
    choice(
      'Initial probability density',
      params.density,
      [...DENSITIES, image],
      ({ id }) => id,
      ({ label }) => label,
      { side: DENSITY_SIDE, levels: ({ levels }) => levels },
    ),
    file('Density image', (picked) => void load(picked)),
    bounded('Scale (half-side of the start square in pixels)', params.scale, ratioOf(SCALE_BOUNDS)),
    field(
      raster(
        'Field of one agent (pixels)',
        shape,
        FIELD_SIDE,
        () => fieldLevels(flockParams(params), FIELD_SIDE),
        () => fieldReach(flockParams(params)),
      ),
      merge<number, number>({
        src: [
          shape,
          params.spacingGain,
          params.alignmentGain,
          params.relative.map(({ x }) => x, KEEP_OPEN),
        ],
        ...KEEP_OPEN,
      }),
      () => {
        const { x, y } = params.relative.deref()!
        return fieldArrows(flockParams(params), x, y, FIELD_SIDE, ARROWS_PER_SIDE)
      },
      handle(params.relative, RELATIVE_SPEEDS),
      DRAWN.map(flockControl),
    ),
    ...keys(FLOCK_LABELS)
      .filter((name) => !DRAWN.includes(name))
      .map(flockControl),
    bounded('Speed (simulated seconds per frame)', params.speed, ratioOf(FLUDGE_BOUNDS.speed)),
    choice(
      'Brush',
      params.brush,
      BRUSHES,
      ({ id }) => id,
      ({ label }) => label,
    ),
    bounded('Brush width (pixels)', params.width, intervalOf(FLUDGE_BOUNDS.width)),
  ]
}

export const fludgeWiring = [
  ...outlineWiring,
  (inputs: InputStreams, params: FludgeParams) =>
    inputs.wheel.subscribe({
      next: (deltaY) =>
        scaleByWheel(params.spacing, FLOCK_DEFAULTS.spacing, FLOCK_BOUNDS.spacing, deltaY),
    }),
  // The outline before the press is that of the density.
  (_inputs: InputStreams, params: FludgeParams) =>
    params.density.subscribe({
      next: ({ outline }) => params.shape.next(outline),
    }),
]

/** A flock sampled from the density, in the square around the pointer. */
export const spawn = (params: FludgeParams, random: () => number) => {
  const at = params.position.deref()!
  const scale = params.scale.deref()!
  const coordinates = sample(params.density.deref()!, Math.round(params.count.deref()!), random)
  for (let index = 0; index < coordinates.length; index += 2) {
    coordinates[index] = at.x + coordinates[index] * scale
    coordinates[index + 1] = at.y + coordinates[index + 1] * scale
  }
  return flock(2, coordinates)
}

const begin = (layer: RasterLayer, params: FludgeParams, random: () => number) => {
  const state = spawn(params, random)
  const { x, y } = params.position.deref()!
  return {
    layer: layer.id,
    state,
    before: new Float32Array(state.coordinates.length),
    marks: smudger(layer.surface.image.width, layer.surface.image.height),
    x,
    y,
  }
}

/** While the button is held: a flock follows the pointer and each agent applies the brush. */
export const attachFludge = (
  document: Document,
  params: FludgeParams,
  random: () => number = Math.random,
): (() => void) => {
  let run: ReturnType<typeof begin> | undefined

  const onFrame = (): void => {
    const layer = activeRaster(document)
    if (!params.engaged.deref() || layer === undefined) {
      run = undefined
      return
    }
    const { width, height } = layer.surface.image
    if (run?.layer !== layer.id || run.marks.width !== width || run.marks.height !== height)
      run = begin(layer, params, random)
    const { x, y } = params.position.deref()!
    const speed = params.speed.deref()!
    const { state, before, marks } = run
    before.set(state.coordinates)
    // The goal is the pointer, and its velocity the pointer's move of this frame.
    advance(
      state,
      flockParams(params),
      goal([x, y], [(x - run.x) / speed, (y - run.y) / speed]),
      speed,
    )
    run.x = x
    run.y = y
    const changed = params.brush
      .deref()!
      .apply(marks, layer.surface.pixels.words, before, state.coordinates, 2, params.width.deref()!)
    if (changed.width === 0) return
    blitRegion(layer.surface, changed)
    markDirty(document, changed)
  }

  const subscription = frameClock().subscribe({
    next: onFrame,
    error: (error: unknown): boolean => {
      console.error('the flock failed on this frame', error)
      return true
    },
  })

  return () => {
    subscription.unsubscribe()
    run = undefined
  }
}

const params = createFludgeParams()

export const fludge = defineTool({
  name: 'Fludge',
  params,
  controls: fludgeControls(params),
  wiring: fludgeWiring,
  attach: attachFludge,
})
