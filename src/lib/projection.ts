import { reactive } from '@thi.ng/rstream'
import type { Vec2 } from '@thi.ng/vectors/vec2'
import { inked } from './composite'
import { bounded } from './control'
import { activeVector, markDirty } from './document'
import type { Document, VectorLayer } from './document'
import { bounds, setPosition, x, y } from './graph'
import { MIN_SPACING } from './polyline'
import { closestOnSegment, distanceToSegment } from './segment'
import { KEEP_OPEN, frameClock } from './streams'
import type { InputStreams } from './streams'
import { Region } from './surface'
import { createOutlineParams, defineTool, outlineWiring } from './tool'
import { SCALE_BOUNDS, ratioOf, scaleByWheel } from './wiring'
import type { Bounds } from './wiring'

export const SPEED_BOUNDS: Bounds = { min: 0.1, max: 100 }

/** Pixels a captured vertex moves toward its target per frame. */
const DEFAULT_SPEED = 2

export const createProjectionParams = () => ({
  ...createOutlineParams(),
  speed: reactive(DEFAULT_SPEED, KEEP_OPEN),
})

type ProjectionParams = ReturnType<typeof createProjectionParams>

export const attachProjection = (document: Document, params: ProjectionParams): (() => void) => {
  // Samples not yet tested, led by the last one tested.
  let stroke: { layer: VectorLayer; path: number[] } | undefined
  // Outlives the stroke: a move finishes after release.
  const migrations = new Map<VectorLayer, Map<number, [number, number]>>()
  const revisions = new Map<VectorLayer, number>()

  // A removal renumbers the vertices, so the targets held name the wrong ones.
  const dropStale = (): void => {
    for (const [layer, targets] of migrations) {
      if (revisions.get(layer) !== layer.graph.revision) targets.clear()
      revisions.set(layer, layer.graph.revision)
    }
  }

  const sample = (position: Vec2): void => {
    if (stroke === undefined) return
    const { path } = stroke
    const last = path.length - 2
    if (last >= 0 && Math.hypot(position.x - path[last], position.y - path[last + 1]) < MIN_SPACING)
      return
    path.push(position.x, position.y)
  }

  const capture = (): void => {
    if (stroke === undefined) return
    const { layer, path } = stroke
    const { graph } = layer
    const radius = params.scale.deref()!
    const targets = migrations.get(layer) ?? new Map<number, [number, number]>()
    migrations.set(layer, targets)
    revisions.set(layer, graph.revision)
    for (let i = 0; i + 3 < path.length; i += 2) {
      const [ax, ay, bx, by] = [path[i], path[i + 1], path[i + 2], path[i + 3]]
      for (let vertex = 0; vertex < graph.vertexCount; vertex++) {
        const px = x(graph, vertex)
        const py = y(graph, vertex)
        const distance = distanceToSegment(ax, ay, bx, by, px, py)
        if (distance > radius) continue
        // Else the latest segment drags the vertex along the path.
        const held = targets.get(vertex)
        if (held === undefined || distance < Math.hypot(held[0] - px, held[1] - py))
          targets.set(vertex, closestOnSegment(ax, ay, bx, by, px, py))
      }
    }
    path.splice(0, path.length - 2)
  }

  const migrate = (): void => {
    const speed = params.speed.deref()!
    for (const [{ graph }, targets] of migrations) {
      if (targets.size === 0) continue
      // An edge is redrawn along its whole length when either end moves.
      const redrawn = new Set(targets.keys())
      for (let i = 0; i < graph.edgeCount * 2; i += 2) {
        if (targets.has(graph.edges[i])) redrawn.add(graph.edges[i + 1])
        if (targets.has(graph.edges[i + 1])) redrawn.add(graph.edges[i])
      }
      const before = inked(bounds(graph, redrawn))
      for (const [vertex, [tx, ty]] of targets) {
        const dx = tx - x(graph, vertex)
        const dy = ty - y(graph, vertex)
        const distance = Math.hypot(dx, dy)
        if (distance <= speed) {
          setPosition(graph, vertex, tx, ty)
          targets.delete(vertex)
        } else {
          const step = speed / distance
          setPosition(graph, vertex, x(graph, vertex) + dx * step, y(graph, vertex) + dy * step)
        }
      }
      markDirty(document, Region.union(before, inked(bounds(graph, redrawn))))
    }
  }

  const engaged = params.engaged.subscribe({
    next: (held) => {
      const layer = held ? activeVector(document) : undefined
      stroke = layer === undefined ? undefined : { layer, path: [] }
      sample(params.position.deref()!)
    },
  })
  const position = params.position.subscribe({ next: sample })
  const frames = frameClock().subscribe({
    next: () => {
      dropStale()
      capture()
      migrate()
    },
    error: (error: unknown): boolean => {
      console.error('the projection failed on this frame', error)
      return true
    },
  })

  return () => {
    engaged.unsubscribe()
    position.unsubscribe()
    frames.unsubscribe()
  }
}

const params = createProjectionParams()

export const projection = defineTool({
  name: 'Projection',
  params,
  controls: [
    bounded('Speed (pixels per frame)', params.speed, ratioOf(SPEED_BOUNDS)),
    bounded('Scale (capture radius in pixels)', params.scale, ratioOf(SCALE_BOUNDS)),
  ],
  wiring: [
    ...outlineWiring,
    (inputs: InputStreams, params: ProjectionParams) =>
      inputs.wheel.subscribe({
        next: (deltaY) => scaleByWheel(params.speed, DEFAULT_SPEED, SPEED_BOUNDS, deltaY),
      }),
  ],
  attach: attachProjection,
})
