import { frameClock } from './streams'
import { Region, context2d } from './surface'
import { Marks } from './container'
import { activeVector } from './document'
import type { Document } from './document'
import type { Graph } from './graph'

/** Each mark is drawn in both, widest first, so it shows on any pixel. */
const INKS = [
  { colour: 'white', line: 3, square: 5 },
  { colour: 'black', line: 1, square: 3 },
]

const MARGIN = Math.max(...INKS.flatMap(({ line, square }) => [line, square])) / 2

/** The region a mark at any point of `region` may ink, on whole pixels so a clip leaves no seam. */
export const inked = (region: Region): Region => {
  const x = Math.floor(region.x - MARGIN)
  const y = Math.floor(region.y - MARGIN)
  return {
    x,
    y,
    width: Math.ceil(region.x + region.width + MARGIN) - x,
    height: Math.ceil(region.y + region.height + MARGIN) - y,
  }
}

const drawGraph = (context: CanvasRenderingContext2D, graph: Graph): void => {
  const { positions, edges } = graph
  context.beginPath()
  for (let i = 0; i < graph.edgeCount * 2; i += 2) {
    context.moveTo(positions[edges[i] * 2], positions[edges[i] * 2 + 1])
    context.lineTo(positions[edges[i + 1] * 2], positions[edges[i + 1] * 2 + 1])
  }
  for (const { colour, line, square } of INKS) {
    context.strokeStyle = colour
    context.lineWidth = line
    context.stroke()
    context.fillStyle = colour
    for (let i = 0; i < graph.vertexCount * 2; i += 2)
      context.fillRect(positions[i] - square / 2, positions[i + 1] - square / 2, square, square)
  }
}

const MARK_SQUARE = 9

const drawMarks = (context: CanvasRenderingContext2D, graph: Graph, marked: Marks): void => {
  const square = (id: string, colour: string): void => {
    const vertex = Number(id)
    if (!(vertex < graph.vertexCount)) return
    context.fillStyle = colour
    context.fillRect(
      graph.positions[vertex * 2] - MARK_SQUARE / 2,
      graph.positions[vertex * 2 + 1] - MARK_SQUARE / 2,
      MARK_SQUARE,
      MARK_SQUARE,
    )
  }
  if (marked.insertion !== undefined) {
    // The vertex Add would add.
    context.globalAlpha = 0.5
    for (const { colour, square: side } of INKS) {
      context.fillStyle = colour
      context.fillRect(marked.insertion.x - side / 2, marked.insertion.y - side / 2, side, side)
    }
    context.globalAlpha = 1
  }
  if (marked.hovered !== undefined) square(marked.hovered, 'orange')
  for (const id of marked.pending) square(id, 'red')
}

/** `marked` names vertices of the active vector layer. */
export const composite = (
  display: HTMLCanvasElement,
  document: Document,
  marked: Marks = Marks.none,
): void => {
  if (display.width !== document.width || display.height !== document.height) {
    display.width = document.width
    display.height = document.height
  }
  const { x, y, width, height } = document.dirty
  if (width <= 0 || height <= 0) return
  document.dirty = Region.empty
  const context = context2d(display)
  // A hidden or transparent layer must uncover what lies under it.
  context.clearRect(x, y, width, height)
  for (const layer of document.layers)
    if (layer.visible && layer.kind === 'raster')
      context.drawImage(layer.surface.canvas, x, y, width, height, x, y, width, height)
  const graphs = document.layers.flatMap((layer) =>
    layer.visible && layer.kind === 'vector' ? [layer.graph] : [],
  )
  if (graphs.length === 0) return
  context.save()
  context.beginPath()
  context.rect(x, y, width, height)
  context.clip()
  for (const graph of graphs) drawGraph(context, graph)
  const active = activeVector(document)
  if (active?.visible) drawMarks(context, active.graph, marked)
  context.restore()
}

export const attachCompositor = (
  display: HTMLCanvasElement,
  document: Document,
  marked: () => Marks = () => Marks.none,
): (() => void) => {
  const subscription = frameClock().subscribe({
    next: () => composite(display, document, marked()),
    error: (error: unknown): boolean => {
      console.error('the display failed to composite this frame', error)
      return true
    },
  })
  return () => {
    subscription.unsubscribe()
  }
}
