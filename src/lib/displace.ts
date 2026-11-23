import {
  containerCommandType,
  displace,
  displacementOnPlane,
  from,
  gripType,
  linearChart,
  marksOfDisplacement,
  offsetChart,
  pickUp,
} from 'oldowan'
import type { Chart, ContainerInput, Freedom, Hit, PlaneInput } from 'oldowan'
import { Marks, claimed, marks, placedIn } from './container'
import { listen, machine, targets, views } from './instruments'
import { createOutlineParams, defineTool } from './tool'

const instrument = displacementOnPlane(displace)

// While Displace is the tool selected, it takes every container whose elements have a position.
let selected = false

export const displaceTakes = (hit: Hit): boolean => {
  const reached = placedIn(hit.container)
  return reached !== undefined && !claimed(hit.container) && (reached.always || selected)
}

/** One pixel per unit. */
const freedom = (origin: number, extent: number, value: number): Freedom => ({
  chart: offsetChart(linearChart([0, Math.max(extent, 1)], [0, Math.max(extent, 1)]), origin),
  value,
})

const pressOn = (hit: Hit | undefined): PlaneInput => {
  const element = hit?.element
  const reached = hit === undefined ? undefined : placedIn(hit.container)?.placed
  const at = element === undefined ? undefined : reached?.position(element)
  const frame = hit === undefined ? undefined : views.get(hit.container)?.rect()
  if (hit === undefined || element === undefined || at === undefined || frame === undefined)
    return { kind: 'press', target: null }
  const own = reached?.charts?.(element)
  const along = (chart: Chart<number> | null, value: number): Freedom | null =>
    chart && { chart, value }
  return {
    kind: 'press',
    target: {
      container: hit.container,
      element,
      x: own ? along(own.x, at.x) : freedom(frame.left, frame.right - frame.left, at.x),
      y: own ? along(own.y, at.y) : freedom(frame.top, frame.bottom - frame.top, at.y),
    },
  }
}

/** A press comes after the move to its point. */
export const planeInputs = (input: ContainerInput): readonly PlaneInput[] => {
  if (input.kind !== 'down' && input.kind !== 'move' && input.kind !== 'up') return []
  if (input.kind === 'up') return [{ kind: 'release' }]
  const { hit } = input
  const over =
    hit?.element === undefined ? undefined : { container: hit.container, element: hit.element }
  const move: PlaneInput = { kind: 'move', p: { x: input.x, y: input.y }, over }
  return input.kind === 'move' ? [move] : [move, pressOn(hit)]
}

let feed: ((input: PlaneInput) => void) | undefined

export const displaceInput = (input: ContainerInput): void => planeInputs(input).forEach((each) => feed?.(each))

/** In hand from the start: the title of a box is moved whatever tool is selected. */
export const attachDisplace = (target: EventTarget): (() => void) => {
  const inputs = machine.pushChannel<PlaneInput>('displace:inputs')
  const held = pickUp(
    machine,
    'displace',
    instrument,
    gripType(containerCommandType),
    from(machine, inputs),
    targets(),
  )
  const unwatch = machine.output(held.attrsStream(), (attrs) => {
    if (selected) marks.next(marksOfDisplacement(attrs))
  })
  feed = inputs.push
  const release = listen(target, displaceInput, { accepts: displaceTakes, capture: true })
  return () => {
    release()
    feed = undefined
    unwatch()
    held.drop()
    inputs.close()
  }
}

export const displaceTool = defineTool({
  name: 'Displace',
  params: createOutlineParams(),
  controls: [],
  wiring: [],
  attach: () => {
    selected = true
    return () => {
      selected = false
      marks.next(Marks.none)
    }
  },
})
