import { describe, expect, it } from 'vitest'
import { addEdge, addVertex, bounds, createGraph, setPosition, x, y } from './graph'
import { Region } from './surface'

const edgesOf = (graph: ReturnType<typeof createGraph>): number[][] =>
  Array.from({ length: graph.edgeCount }, (_, i) => [graph.edges[i * 2], graph.edges[i * 2 + 1]])

describe('addVertex', () => {
  it('numbers vertices from zero and keeps every position past the initial capacity', () => {
    const graph = createGraph(2)

    const indices = Array.from({ length: 9 }, (_, i) => addVertex(graph, i * 10, i * 10 + 1))

    expect(indices).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8])
    expect(graph.vertexCount).toBe(9)
    for (const i of indices) expect([x(graph, i), y(graph, i)]).toEqual([i * 10, i * 10 + 1])
  })

  it('grows from a capacity of zero', () => {
    const graph = createGraph(0)

    addVertex(graph, 5, 6)

    expect([x(graph, 0), y(graph, 0)]).toEqual([5, 6])
  })
})

describe('addEdge', () => {
  it('keeps every edge past the initial capacity', () => {
    const graph = createGraph(1)
    for (let i = 0; i < 6; i++) addVertex(graph, i, 0)

    for (let i = 0; i < 5; i++) addEdge(graph, i, i + 1)

    expect(edgesOf(graph)).toEqual([
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
    ])
  })

  it('lets one vertex carry three edges beside a component it is not connected to', () => {
    const graph = createGraph()
    const hub = addVertex(graph, 0, 0)
    const spokes = [addVertex(graph, 1, 0), addVertex(graph, 0, 1), addVertex(graph, -1, 0)]
    for (const spoke of spokes) addEdge(graph, hub, spoke)
    const far = [addVertex(graph, 50, 50), addVertex(graph, 60, 50)]
    addEdge(graph, far[0], far[1])
    const isolated = addVertex(graph, 99, 99)

    const edges = edgesOf(graph)
    expect(edges.filter((edge) => edge.includes(hub)).length).toBe(3)
    const first = new Set([hub, ...spokes])
    expect(edges.some(([a, b]) => first.has(a) !== first.has(b))).toBe(false)
    expect(edges.some((edge) => edge.includes(isolated))).toBe(false)
    expect(graph.vertexCount).toBe(7)
    expect(graph.edgeCount).toBe(4)
  })
})

describe('setPosition', () => {
  it('moves one vertex and no other', () => {
    const graph = createGraph()
    addVertex(graph, 1, 2)
    addVertex(graph, 3, 4)

    setPosition(graph, 1, 30, 40)

    expect([x(graph, 0), y(graph, 0), x(graph, 1), y(graph, 1)]).toEqual([1, 2, 30, 40])
  })
})

describe('bounds', () => {
  it('is the smallest region holding the named vertices, ignoring the others', () => {
    const graph = createGraph()
    addVertex(graph, 10, 40)
    addVertex(graph, 30, 20)
    addVertex(graph, 500, 500)
    addVertex(graph, 20, 60)

    expect(bounds(graph, [0, 1, 3])).toEqual({ x: 10, y: 20, width: 20, height: 40 })
  })

  it('is the empty region for no vertex', () => {
    expect(bounds(createGraph(), [])).toEqual(Region.empty)
  })
})
