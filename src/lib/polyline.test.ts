import { Vec2 } from '@thi.ng/vectors/vec2'
import { describe, expect, it } from 'vitest'
import { addVectorLayer, createDocument, selectLayer } from './document'
import type { Document } from './document'
import { x, y } from './graph'
import type { Graph } from './graph'
import { MIN_SPACING, attachPolyline } from './polyline'
import { Region } from './surface'
import { createOutlineParams } from './tool'
import type { OutlineParams } from './tool'

const stubCanvas = (width: number, height: number): HTMLCanvasElement => {
  const createImageData = (): ImageData => ({
    colorSpace: 'srgb',
    data: new Uint8ClampedArray(width * height * 4),
    width,
    height,
  })
  return { width, height, getContext: () => ({ createImageData }) } as unknown as HTMLCanvasElement
}

/** Presses at the first point, moves through the others, and releases. */
const strokeThrough = (params: OutlineParams, points: readonly number[][]) => {
  const [first, ...rest] = points
  params.position.next(new Vec2(first))
  params.engaged.next(true)
  for (const point of rest) params.position.next(new Vec2(point))
  params.engaged.next(false)
}

const verticesOf = (graph: Graph): number[][] =>
  Array.from({ length: graph.vertexCount }, (_, i) => [x(graph, i), y(graph, i)])

const edgesOf = (graph: Graph): number[][] =>
  Array.from({ length: graph.edgeCount }, (_, i) => [graph.edges[i * 2], graph.edges[i * 2 + 1]])

const vectorDocument = (): { document: Document; graph: Graph; params: OutlineParams } => {
  const document = createDocument(stubCanvas)
  const { graph } = addVectorLayer(document)
  const params = createOutlineParams()
  attachPolyline(document, params)
  return { document, graph, params }
}

describe('attachPolyline', () => {
  it('adds a vertex per sample kept and an edge to the one before, dropping close samples', () => {
    const { graph, params } = vectorDocument()

    strokeThrough(params, [
      [10, 10],
      [11, 10],
      [20, 10],
      [20, 10 + MIN_SPACING - 0.5],
      [20, 30],
    ])

    expect(verticesOf(graph)).toEqual([
      [10, 10],
      [20, 10],
      [20, 30],
    ])
    expect(edgesOf(graph)).toEqual([
      [0, 1],
      [1, 2],
    ])
  })

  it('keeps a sample exactly the minimum spacing away', () => {
    const { graph, params } = vectorDocument()

    strokeThrough(params, [
      [10, 10],
      [10 + MIN_SPACING, 10],
    ])

    expect(graph.vertexCount).toBe(2)
  })

  it('draws each stroke as a component of its own', () => {
    const { graph, params } = vectorDocument()

    strokeThrough(params, [
      [10, 10],
      [20, 10],
      [30, 10],
    ])
    strokeThrough(params, [
      [30, 12],
      [40, 50],
    ])

    expect(graph.vertexCount).toBe(5)
    expect(graph.edgeCount).toBe(graph.vertexCount - 2)
    expect(edgesOf(graph)).toEqual([
      [0, 1],
      [1, 2],
      [3, 4],
    ])
  })

  it('adds nothing while the pointer is not held', () => {
    const { graph, params } = vectorDocument()

    params.position.next(new Vec2([10, 10]))
    params.position.next(new Vec2([50, 50]))

    expect(graph.vertexCount).toBe(0)
  })

  it('adds nothing to any layer while a raster layer is active', () => {
    const { document, graph, params } = vectorDocument()
    selectLayer(document, document.layers[0].id)

    strokeThrough(params, [
      [10, 10],
      [20, 10],
    ])

    expect([graph.vertexCount, graph.edgeCount]).toEqual([0, 0])
    expect(document.dirty).toEqual(Region.empty)
  })

  it('marks dirty the pixels the new vertex and edge are drawn on', () => {
    const { document, params } = vectorDocument()

    strokeThrough(params, [
      [10, 10],
      [20, 30],
    ])

    const { x: left, y: top, width, height } = document.dirty
    expect(left).toBeLessThanOrEqual(10 - 2.5)
    expect(top).toBeLessThanOrEqual(10 - 2.5)
    expect(left + width).toBeGreaterThanOrEqual(20 + 2.5)
    expect(top + height).toBeGreaterThanOrEqual(30 + 2.5)
    expect([left, top, width, height].every(Number.isInteger)).toBe(true)
  })

  it('adds nothing once detached', () => {
    const document = createDocument(stubCanvas)
    const { graph } = addVectorLayer(document)
    const params = createOutlineParams()
    const detach = attachPolyline(document, params)

    detach()
    strokeThrough(params, [
      [10, 10],
      [20, 10],
    ])

    expect(graph.vertexCount).toBe(0)
  })
})
