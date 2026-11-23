import { reactive } from '@thi.ng/rstream'
import { KEEP_OPEN } from './streams'
import { placesView } from './container'
import type { Container, Placed, Written } from './container'
import type { Rect, View } from 'oldowan'
import { placeWithin } from './box'
import { addVertex, createGraph, removeVertices, setPosition, x, y } from './graph'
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

/** A negative `x` counts from the right edge, until the box is first placed. */
const box = (id: number, spec: { title: string; content: string; x: number; y: number }) => ({
  id,
  ...spec,
})

export type Box = ReturnType<typeof box>

/** Its coordinates are the viewport's. */
const interfaceLayer = (id: number, ordinal: number) => ({
  kind: 'interface' as const,
  id,
  label: `Interface ${ordinal}`,
  visible: true,
  // A later box is drawn above an earlier one.
  boxes: [] as Box[],
})

export type InterfaceLayer = ReturnType<typeof interfaceLayer>

export type Layer = RasterLayer | VectorLayer | InterfaceLayer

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

const drawingCount = (document: Document): number =>
  document.layers.filter((layer) => layer.kind !== 'interface').length

/** A drawing layer lands under every interface layer. */
const add = <L extends Layer>(document: Document, layer: L, index: number): L => {
  document.layers.splice(Math.min(index, drawingCount(document)), 0, layer)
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

/** The selection stays where it is. */
export const addInterfaceLayer = (document: Document): InterfaceLayer => {
  const layer = interfaceLayer(document.nextId++, ordinalOf(document, 'interface'))
  document.layers.push(layer)
  changed(document)
  return layer
}

export const interfaceLayers = (document: Document): readonly InterfaceLayer[] =>
  document.layers.filter((layer) => layer.kind === 'interface')

export const addBox = (
  document: Document,
  layerId: number,
  spec: Parameters<typeof box>[1],
): Box | undefined => {
  const layer = interfaceLayers(document).find((layer) => layer.id === layerId)
  if (layer === undefined) return undefined
  const added = box(document.nextId++, spec)
  layer.boxes.push(added)
  changed(document)
  return added
}

const holderOf = (document: Document, boxId: number): InterfaceLayer | undefined =>
  interfaceLayers(document).find((layer) => layer.boxes.some((box) => box.id === boxId))

export const boxOf = (document: Document, boxId: number): Box | undefined =>
  holderOf(document, boxId)?.boxes.find((box) => box.id === boxId)

type Size = Parameters<typeof placeWithin>[1]

export const moveBox = (
  document: Document,
  boxId: number,
  to: { readonly x: number; readonly y: number },
  size: Size,
  viewport: Size,
): void => {
  const moved = boxOf(document, boxId)
  if (moved === undefined) return
  const { x, y } = placeWithin(to, size, viewport)
  if (x === moved.x && y === moved.y) return
  moved.x = x
  moved.y = y
  changed(document)
}

export const raiseBox = (document: Document, boxId: number): void => {
  const layer = holderOf(document, boxId)
  if (layer === undefined || layer.boxes.at(-1)?.id === boxId) return
  layer.boxes.push(...layer.boxes.splice(layer.boxes.findIndex((box) => box.id === boxId), 1))
  changed(document)
}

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

/** An interface layer stays: nothing yet could bring it back. */
export const removeLayers = (document: Document, ids: readonly number[]): void => {
  const kept = document.layers.filter(
    (layer) => layer.kind === 'interface' || !ids.includes(layer.id),
  )
  if (kept.length === document.layers.length) return
  document.layers.splice(0, document.layers.length, ...kept)
  document.selectedIds = document.selectedIds.filter((id) => !ids.includes(id))
  if (activeLayer(document) === undefined) {
    const fallback = kept.findLast((layer) => layer.kind !== 'interface') ?? kept.at(-1)
    document.activeId = document.selectedIds.at(-1) ?? fallback?.id ?? 0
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

/** A written text is the layer's label. */
export const layersWritten = (document: Document): Written => ({
  write: (id, text) => {
    const layer = document.layers.find((layer) => String(layer.id) === id)
    if (layer === undefined || text.trim() === '') return false
    layer.label = text.trim()
    changed(document)
    return true
  },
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
export const verticesView = (document: Document, frame: () => Rect): View =>
  placesView('vertices', frame, () => {
    const layer = activeVector(document)
    if (layer === undefined) return []
    const { left, top } = frame()
    return Array.from({ length: layer.graph.vertexCount }, (_, vertex) => {
      const px = left + x(layer.graph, vertex)
      const py = top + y(layer.graph, vertex)
      return [
        String(vertex),
        { left: px - PICK_RADIUS, top: py - PICK_RADIUS, right: px + PICK_RADIUS, bottom: py + PICK_RADIUS },
      ]
    })
  })

export const verticesPlaced = (document: Document): Placed => {
  const vertexOf = (id: string) => {
    const layer = activeVector(document)
    const vertex = Number(id)
    return layer !== undefined && vertex >= 0 && vertex < layer.graph.vertexCount
      ? { graph: layer.graph, vertex }
      : undefined
  }
  return {
    position: (id) => {
      const found = vertexOf(id)
      return found && { x: x(found.graph, found.vertex), y: y(found.graph, found.vertex) }
    },
    move: (id, to) => {
      const found = vertexOf(id)
      if (found === undefined) return
      setPosition(found.graph, found.vertex, to.x, to.y)
      markDirty(document, wholeOf(document))
    },
  }
}

/** Only the page knows the sizes `room` gives. */
export const boxesPlaced = (
  document: Document,
  room: (boxId: number) => { size: Size; viewport: Size } | undefined,
): Placed => ({
  position: (id) => {
    const found = boxOf(document, Number(id))
    return found && { x: found.x, y: found.y }
  },
  // A box that is moved is drawn above the others.
  move: (id, to) => {
    const around = room(Number(id))
    if (around === undefined) return
    raiseBox(document, Number(id))
    moveBox(document, Number(id), to, around.size, around.viewport)
  },
})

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
