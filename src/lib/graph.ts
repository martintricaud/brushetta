import { Region } from './surface'

/** Mutated in place: moving a vertex allocates nothing. */
export const createGraph = (capacity = 64) => ({
  // x and y interleaved.
  positions: new Float32Array(capacity * 2),
  vertexCount: 0,
  edges: new Uint32Array(capacity * 2),
  edgeCount: 0,
  // Changes when vertices are renumbered: an index held across it is stale.
  revision: 0,
})

export type Graph = ReturnType<typeof createGraph>

const doubled = (length: number): number => Math.max(length * 2, 2)

export const addVertex = (graph: Graph, x: number, y: number): number => {
  const index = graph.vertexCount++
  if (graph.vertexCount * 2 > graph.positions.length) {
    const grown = new Float32Array(doubled(graph.positions.length))
    grown.set(graph.positions)
    graph.positions = grown
  }
  graph.positions[index * 2] = x
  graph.positions[index * 2 + 1] = y
  return index
}

export const addEdge = (graph: Graph, a: number, b: number): void => {
  const index = graph.edgeCount++
  if (graph.edgeCount * 2 > graph.edges.length) {
    const grown = new Uint32Array(doubled(graph.edges.length))
    grown.set(graph.edges)
    graph.edges = grown
  }
  graph.edges[index * 2] = a
  graph.edges[index * 2 + 1] = b
}

export const x = (graph: Graph, index: number): number => graph.positions[index * 2]

export const y = (graph: Graph, index: number): number => graph.positions[index * 2 + 1]

export const setPosition = (graph: Graph, index: number, px: number, py: number): void => {
  graph.positions[index * 2] = px
  graph.positions[index * 2 + 1] = py
}

export const removeVertices = (graph: Graph, indices: Iterable<number>): void => {
  const gone = new Set(indices)
  if (gone.size === 0) return
  const { positions, edges } = graph
  const renumbered = new Int32Array(graph.vertexCount)
  let vertices = 0
  for (let vertex = 0; vertex < graph.vertexCount; vertex++) {
    renumbered[vertex] = gone.has(vertex) ? -1 : vertices
    if (gone.has(vertex)) continue
    positions[vertices * 2] = positions[vertex * 2]
    positions[vertices * 2 + 1] = positions[vertex * 2 + 1]
    vertices++
  }
  let kept = 0
  for (let i = 0; i < graph.edgeCount * 2; i += 2) {
    const a = renumbered[edges[i]]
    const b = renumbered[edges[i + 1]]
    if (a < 0 || b < 0) continue
    edges[kept * 2] = a
    edges[kept * 2 + 1] = b
    kept++
  }
  graph.vertexCount = vertices
  graph.edgeCount = kept
  graph.revision++
}

export const vertexNear = (
  graph: Graph,
  px: number,
  py: number,
  radius: number,
): number | undefined => {
  let nearest: number | undefined
  let best = radius
  for (let vertex = 0; vertex < graph.vertexCount; vertex++) {
    const distance = Math.hypot(x(graph, vertex) - px, y(graph, vertex) - py)
    if (distance > best) continue
    best = distance
    nearest = vertex
  }
  return nearest
}

/** One vertex bounds a region of zero width and height. */
export const bounds = (graph: Graph, indices: Iterable<number>): Region => {
  let left = Infinity
  let top = Infinity
  let right = -Infinity
  let bottom = -Infinity
  for (const index of indices) {
    const px = x(graph, index)
    const py = y(graph, index)
    if (px < left) left = px
    if (px > right) right = px
    if (py < top) top = py
    if (py > bottom) bottom = py
  }
  if (left > right) return Region.empty
  return { x: left, y: top, width: right - left, height: bottom - top }
}
