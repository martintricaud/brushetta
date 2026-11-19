import { reactive } from '@thi.ng/rstream'
import { KEEP_OPEN } from './streams'
import type { Container } from './container'
import { meets } from 'oldowan'
import type { Rect, View } from 'oldowan'
import { addVertex, createGraph, removeVertices } from './graph'
import { Region, createSurface, drawImage, resizeSurface } from './surface'

/** The size an HTML canvas has before anything sets it. */
const INITIAL_SIZE = { width: 300, height: 150 }

const rasterLayer = (id: number, ordinal: number, canvas: HTMLCanvasElement) => ({
  kind: 'raster' as const,
  id,
  label: `Raster ${ordinal}`,
  visible: true,
  surface: createSurface(canvas),
})

export type RasterLayer = ReturnType<typeof rasterLayer>

const vectorLayer = (id: number, ordinal: number) => ({
  kind: 'vector' as const,
  id,
  label: `Vector ${ordinal}`,
  visible: true,
  graph: createGraph(),
})

export type VectorLayer = ReturnType<typeof vectorLayer>

export type Layer = RasterLayer | VectorLayer

const emptyDocument = (createCanvas: (width: number, height: number) => HTMLCanvasElement) => ({
  ...INITIAL_SIZE,
  layers: [] as Layer[],
  // The layer selected last, which the tools act on.
  activeId: 0,
  selectedIds: [] as number[],
  nextId: 1,
  dirty: Region.empty,
  createCanvas,
  changes: reactive(0, KEEP_OPEN),
})

export type Document = ReturnType<typeof emptyDocument>

const changed = (document: Document): void => document.changes.next(document.changes.deref()! + 1)

const wholeOf = (document: Document): Region => ({
  x: 0,
  y: 0,
  width: document.width,
  height: document.height,
})

/** Emits on a change of structure, never on a change of pixels. */
export const documentChanges = (document: Document) => document.changes

export const markDirty = (document: Document, region: Region): void => {
  document.dirty = Region.union(document.dirty, region)
}

const ordinalOf = (document: Document, kind: Layer['kind']): number =>
  document.layers.filter((layer) => layer.kind === kind).length + 1

const add = <L extends Layer>(document: Document, layer: L, index: number): L => {
  document.layers.splice(index, 0, layer)
  document.activeId = layer.id
  document.selectedIds = [layer.id]
  changed(document)
  return layer
}

export const addRasterLayer = (document: Document, index = document.layers.length): RasterLayer =>
  add(
    document,
    rasterLayer(
      document.nextId++,
      ordinalOf(document, 'raster'),
      document.createCanvas(document.width, document.height),
    ),
    index,
  )

export const addVectorLayer = (document: Document, index = document.layers.length): VectorLayer =>
  add(document, vectorLayer(document.nextId++, ordinalOf(document, 'vector')), index)

export const createDocument = (
  createCanvas: (width: number, height: number) => HTMLCanvasElement,
): Document => {
  const document = emptyDocument(createCanvas)
  addRasterLayer(document)
  return document
}

export const activeLayer = (document: Document): Layer | undefined =>
  document.layers.find((layer) => layer.id === document.activeId)

export const activeRaster = (document: Document): RasterLayer | undefined => {
  const layer = activeLayer(document)
  return layer?.kind === 'raster' ? layer : undefined
}

export const activeVector = (document: Document): VectorLayer | undefined => {
  const layer = activeLayer(document)
  return layer?.kind === 'vector' ? layer : undefined
}

/** `toggle` adds or removes one layer; `range` extends from the active layer to this one. */
export const selectLayer = (
  document: Document,
  id: number,
  mode: 'replace' | 'toggle' | 'range' = 'replace',
): void => {
  const ids = document.layers.map((layer) => layer.id)
  const at = ids.indexOf(id)
  if (at < 0) return
  const selected = document.selectedIds
  if (mode === 'toggle' && selected.includes(id)) {
    document.selectedIds = selected.filter((other) => other !== id)
    document.activeId = document.selectedIds.at(-1) ?? 0
  } else {
    const from = ids.indexOf(document.activeId)
    document.selectedIds =
      mode === 'toggle'
        ? [...selected, id]
        : mode === 'range' && from >= 0
          ? ids.slice(Math.min(from, at), Math.max(from, at) + 1)
          : [id]
    document.activeId = id
  }
  changed(document)
}

export const removeLayers = (document: Document, ids: readonly number[]): void => {
  const kept = document.layers.filter((layer) => !ids.includes(layer.id))
  if (kept.length === document.layers.length) return
  document.layers.splice(0, document.layers.length, ...kept)
  document.selectedIds = document.selectedIds.filter((id) => !ids.includes(id))
  if (activeLayer(document) === undefined) {
    document.activeId = document.selectedIds.at(-1) ?? kept.at(-1)?.id ?? 0
    if (document.selectedIds.length === 0 && kept.length > 0)
      document.selectedIds = [document.activeId]
  }
  markDirty(document, wholeOf(document))
  changed(document)
}

const LAYER_KINDS = [
  { id: 'raster', label: 'Raster' },
  { id: 'vector', label: 'Vector' },
]

export const layersContainer = (document: Document): Container => ({
  kinds: () => LAYER_KINDS,
  add: (kind, { index }) => {
    if (kind === 'raster') addRasterLayer(document, index)
    if (kind === 'vector') addVectorLayer(document, index)
  },
  remove: (ids) => removeLayers(document, ids.map(Number)),
})

const VERTEX_KINDS = [{ id: 'vertex', label: 'Vertex' }]

/** How near the pointer must be to a vertex to name it, in pixels. */
const PICK_RADIUS = 6

/** The vertices of whichever vector layer is active; nothing while none is. */
export const verticesContainer = (document: Document): Container => ({
  kinds: () => (activeVector(document) === undefined ? [] : VERTEX_KINDS),
  add: (_kind, { x, y }) => {
    const layer = activeVector(document)
    if (layer === undefined) return
    addVertex(layer.graph, x, y)
    markDirty(document, wholeOf(document))
  },
  remove: (ids) => {
    const layer = activeVector(document)
    if (layer === undefined) return
    removeVertices(layer.graph, ids.map(Number))
    markDirty(document, wholeOf(document))
  },
})

/** A vertex is shown in a square around it, so the pointer names it from a few pixels away. */
export const verticesView = (document: Document, frame: () => Rect): View => {
  const shown = (): readonly (readonly [string, Rect])[] => {
    const layer = activeVector(document)
    if (layer === undefined) return []
    const { left, top } = frame()
    return Array.from({ length: layer.graph.vertexCount }, (_, vertex) => {
      const x = left + layer.graph.positions[vertex * 2]
      const y = top + layer.graph.positions[vertex * 2 + 1]
      return [
        String(vertex),
        { left: x - PICK_RADIUS, top: y - PICK_RADIUS, right: x + PICK_RADIUS, bottom: y + PICK_RADIUS },
      ]
    })
  }
  return {
    name: 'vertices',
    rect: frame,
    ordered: false,
    axis: 'y',
    under: (region) => shown().flatMap(([id, rect]) => (meets(region, rect) ? [id] : [])),
    whereShown: (ids) => shown().flatMap(([id, rect]) => (ids.includes(id) ? [rect] : [])),
  }
}

/** Never shrinks, so no resize discards pixels. */
export const growTo = (document: Document, width: number, height: number): void => {
  if (width <= document.width && height <= document.height) return
  document.width = Math.max(document.width, width)
  document.height = Math.max(document.height, height)
  for (const layer of document.layers)
    if (layer.kind === 'raster') resizeSurface(layer.surface, document.width, document.height)
  markDirty(document, wholeOf(document))
  changed(document)
}

export const loadImage = async (file: Blob, document: Document): Promise<void> => {
  const bitmap = await createImageBitmap(file)
  try {
    const layer = activeRaster(document)
    if (layer === undefined) return
    drawImage(bitmap, layer.surface)
    markDirty(document, wholeOf(document))
  } finally {
    bitmap.close()
  }
}
