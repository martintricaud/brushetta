import { frameClock } from './streams'
import { Region, context2d } from './surface'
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

export const composite = (display: HTMLCanvasElement, document: Document): void => {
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
  context.restore()
}

export const attachCompositor = (display: HTMLCanvasElement, document: Document): (() => void) => {
  const subscription = frameClock().subscribe({
    next: () => composite(display, document),
    error: (error: unknown): boolean => {
      console.error('the display failed to composite this frame', error)
      return true
    },
  })
  return () => {
    subscription.unsubscribe()
  }
}
