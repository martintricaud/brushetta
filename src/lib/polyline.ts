import type { Vec2 } from '@thi.ng/vectors/vec2'
import { inked } from './composite'
import { activeVector, markDirty } from './document'
import type { Document, VectorLayer } from './document'
import { addEdge, addVertex, bounds, x, y } from './graph'
import { createOutlineParams, defineTool, outlineWiring } from './tool'
import type { OutlineParams } from './tool'

/** A closer sample is dropped, so no edge is shorter than this many pixels. */
export const MIN_SPACING = 2

export const attachPolyline = (document: Document, params: OutlineParams): (() => void) => {
  let stroke: { layer: VectorLayer; last: number | undefined } | undefined

  const extend = (position: Vec2): void => {
    if (stroke === undefined) return
    const { graph } = stroke.layer
    const { last } = stroke
    if (
      last !== undefined &&
      Math.hypot(position.x - x(graph, last), position.y - y(graph, last)) < MIN_SPACING
    )
      return
    const vertex = addVertex(graph, position.x, position.y)
    if (last !== undefined) addEdge(graph, last, vertex)
    markDirty(document, inked(bounds(graph, last === undefined ? [vertex] : [last, vertex])))
    stroke.last = vertex
  }

  const engaged = params.engaged.subscribe({
    next: (held) => {
      const layer = held ? activeVector(document) : undefined
      stroke = layer === undefined ? undefined : { layer, last: undefined }
      extend(params.position.deref()!)
    },
  })
  const position = params.position.subscribe({ next: extend })

  return () => {
    engaged.unsubscribe()
    position.unsubscribe()
  }
}

export const polyline = defineTool({
  name: 'Polyline',
  params: createOutlineParams(),
  controls: [],
  wiring: outlineWiring,
  attach: attachPolyline,
})
