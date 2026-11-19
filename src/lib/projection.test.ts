import { Vec2 } from '@thi.ng/vectors/vec2'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { addVectorLayer, createDocument, selectLayer } from './document'
import { addEdge, addVertex, removeVertices, x, y } from './graph'
import type { Graph } from './graph'
import { attachProjection, createProjectionParams } from './projection'
import { frameClock } from './streams'
import { Region } from './surface'

vi.mock('./streams', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./streams')>()
  const { reactive } = await import('@thi.ng/rstream')
  const clock = reactive(0, actual.KEEP_OPEN)
  return { ...actual, frameClock: () => clock }
})

let frame = 0

const tick = (count = 1): void => {
  for (let i = 0; i < count; i++) frameClock().next(++frame)
}

const stubCanvas = (width: number, height: number): HTMLCanvasElement => {
  const createImageData = (): ImageData => ({
    colorSpace: 'srgb',
    data: new Uint8ClampedArray(width * height * 4),
    width,
    height,
  })
  return { width, height, getContext: () => ({ createImageData }) } as unknown as HTMLCanvasElement
}

let detach: (() => void) | undefined

afterEach(() => {
  detach?.()
  detach = undefined
})

/** A vector layer holding `vertices`, with the tool attached at the given radius and speed. */
const setup = (vertices: readonly number[][], radius: number, speed: number) => {
  const document = createDocument(stubCanvas)
  const { graph } = addVectorLayer(document)
  for (const [vx, vy] of vertices) addVertex(graph, vx, vy)
  const params = createProjectionParams()
  params.scale.next(radius)
  params.speed.next(speed)
  detach = attachProjection(document, params)
  const press = (px: number, py: number): void => {
    params.position.next(new Vec2([px, py]))
    params.engaged.next(true)
  }
  const moveTo = (px: number, py: number): void => params.position.next(new Vec2([px, py]))
  const release = (): void => params.engaged.next(false)
  return { document, graph, params, press, moveTo, release }
}

const at = (graph: Graph, vertex: number): number[] => [x(graph, vertex), y(graph, vertex)]

describe('attachProjection', () => {
  it('moves the vertices within the radius of the traced segment toward it, and no other', () => {
    const { graph, press, moveTo } = setup(
      [
        [10, 6],
        [50, -8],
        [30, 40],
        [120, 0],
      ],
      10,
      2,
    )

    press(0, 0)
    moveTo(100, 0)
    tick()

    expect(at(graph, 0)).toEqual([10, 4])
    expect(at(graph, 1)).toEqual([50, -6])
    expect(at(graph, 2)).toEqual([30, 40])
    expect(at(graph, 3)).toEqual([120, 0])
  })

  it('moves a vertex by the speed each frame until it lies on the segment', () => {
    const speed = 3
    const { graph, press, moveTo } = setup([[40, 10]], 20, speed)

    press(0, 0)
    moveTo(100, 0)

    for (let frames = 1; frames <= 6; frames++) {
      tick()
      expect(at(graph, 0)).toEqual([40, Math.max(0, 10 - frames * speed)])
    }
  })

  it('brings a vertex beyond the end of the segment to that end, along a straight line', () => {
    const { graph, press, moveTo } = setup([[103, 4]], 10, 1)

    press(0, 0)
    moveTo(100, 0)
    tick()
    expect(Math.hypot(x(graph, 0) - 103, y(graph, 0) - 4)).toBeCloseTo(1, 5)

    tick(10)
    expect(at(graph, 0)).toEqual([100, 0])
  })

  it('tests a vertex against the segments traced since the previous frame only', () => {
    const { graph, press, moveTo } = setup([[10, 5]], 10, 1)

    press(0, 0)
    moveTo(100, 0)
    tick(5)
    expect(at(graph, 0)).toEqual([10, 0])

    // Out of reach of the second segment, though still within reach of the first.
    graph.positions.set([10, 5])
    moveTo(100, 100)
    tick(5)

    expect(at(graph, 0)).toEqual([10, 5])
  })

  it('retargets a vertex to a later segment that passes nearer than its target', () => {
    const { graph, press, moveTo } = setup([[97, 6]], 10, 1)

    press(0, 0)
    moveTo(100, 0)
    tick(2)
    expect(at(graph, 0)).toEqual([97, 4])

    moveTo(100, 100)
    tick()
    expect(at(graph, 0)).toEqual([98, 4])

    tick(10)
    expect(at(graph, 0)).toEqual([100, 4])
  })

  it('keeps the target of a vertex a later segment reaches from farther away', () => {
    const { graph, press, moveTo } = setup([[95, 6]], 10, 1)

    press(0, 0)
    moveTo(100, 0)
    tick(2)
    moveTo(100, 100)
    tick(10)

    expect(at(graph, 0)).toEqual([95, 0])
  })

  it('finishes a move in progress after the pointer is released', () => {
    const { graph, press, moveTo, release } = setup([[40, 10]], 20, 2)

    press(0, 0)
    moveTo(100, 0)
    tick()
    release()
    tick(10)

    expect(at(graph, 0)).toEqual([40, 0])
  })

  it('captures nothing from a press that traces no segment', () => {
    const { graph, press, moveTo, release } = setup([[1, 1]], 10, 1)

    press(0, 0)
    moveTo(1, 0)
    release()
    tick(3)

    expect(at(graph, 0)).toEqual([1, 1])
  })

  it('moves nothing while a raster layer is active', () => {
    const { document, graph, press, moveTo } = setup([[40, 10]], 20, 2)
    selectLayer(document, document.layers[0].id)

    press(0, 0)
    moveTo(100, 0)
    tick(3)

    expect(at(graph, 0)).toEqual([40, 10])
    expect(document.dirty).toEqual(Region.empty)
  })

  it('marks dirty the moved vertex before and after, and the whole of each edge it carries', () => {
    const { document, graph, press, moveTo } = setup(
      [
        [40, 10],
        [200, 90],
      ],
      20,
      2,
    )
    addEdge(graph, 0, 1)

    press(0, 0)
    moveTo(100, 0)
    tick()

    const { x: left, y: top, width, height } = document.dirty
    expect(left).toBeLessThanOrEqual(40 - 2.5)
    expect(top).toBeLessThanOrEqual(8 - 2.5)
    expect(left + width).toBeGreaterThanOrEqual(200 + 2.5)
    expect(top + height).toBeGreaterThanOrEqual(90 + 2.5)
  })

  it('marks dirty both where a moved vertex was and where it now is', () => {
    const { document, press, moveTo } = setup([[40, 30]], 40, 10)

    press(0, 0)
    moveTo(100, 0)
    tick()

    const { y: top, height } = document.dirty
    expect(top).toBeLessThanOrEqual(20 - 2.5)
    expect(top + height).toBeGreaterThanOrEqual(30 + 2.5)
  })

  it('marks nothing dirty once every captured vertex has arrived', () => {
    const { document, press, moveTo } = setup([[40, 2]], 20, 2)

    press(0, 0)
    moveTo(100, 0)
    tick()
    document.dirty = Region.empty
    tick(3)

    expect(document.dirty).toEqual(Region.empty)
  })

  it('drops its targets when vertices are removed, since the indices it holds are renumbered', () => {
    const { graph, press, moveTo } = setup(
      [
        [20, 10],
        [40, 10],
        [300, 90],
      ],
      20,
      2,
    )
    press(0, 0)
    moveTo(100, 0)
    tick()
    expect(at(graph, 1)).toEqual([40, 8])

    // The far vertex takes index 1, which held a target until now.
    removeVertices(graph, [0, 1])
    tick(5)

    expect(graph.vertexCount).toBe(1)
    expect(at(graph, 0)).toEqual([300, 90])
  })
})
