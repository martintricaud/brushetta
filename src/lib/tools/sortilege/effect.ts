import { sync } from '@thi.ng/rstream'
import { pixelsOf, readRegion, writeRegion } from '../../field/field'
import type { Pixels } from '../../field/field'
import { frameClock } from '../../streams/raf'
import { comparatorFor } from './comparators'
import { createRun, createSortMachine, loadRun, storeRun } from './machines'
import type { SortMachine } from './machines'
import { gatherMask } from './mask'
import type { Mask } from './mask'
import { sortilegeParams } from './params'
import type { SortilegeValues } from './params'

/**
 * One emission of the join: every parameter the sort reads, plus the frame that
 * carried it. `hovering` is left out because the join below does not carry it.
 * That parameter drives the mask outline and nothing else, so joining it here
 * would re-emit the tuple on every pointer entry and exit for no gain; leaving
 * it in this type without joining it would declare a `boolean` field that reads
 * as `undefined`.
 */
interface FrameState extends Omit<SortilegeValues, 'hovering'> {
  readonly frame: number
}

/**
 * The parameters that decide which pixels are gathered and how they are ordered.
 * A change to any of them re-gathers the mask and restarts the sort, which is
 * what makes a held pointer smear rather than continue one sort across moves.
 * `speed` and `engaged` are absent: they change what a frame does, not what the
 * frame works on.
 */
interface GatherState {
  readonly x: number
  readonly y: number
  readonly scale: number
  readonly shape: SortilegeValues['shape']
  readonly method: SortilegeValues['method']
  readonly comparator: SortilegeValues['comparator']
}

/** Everything one gather produced, held together so that no half-gathered state exists. */
interface Gathered {
  readonly state: GatherState
  readonly mask: Mask
  /** The pixels of the mask's bounding region, read once and written back each frame. */
  readonly image: ImageData
  readonly pixels: Pixels
  readonly machine: SortMachine
}

const gatherStateOf = (state: FrameState): GatherState => ({
  x: state.position.x,
  y: state.position.y,
  scale: state.scale,
  shape: state.shape,
  method: state.method,
  comparator: state.comparator,
})

/**
 * Whether `gathered` was made for the parameters `state` now carries. It
 * compares field by field rather than by identity, because the position stream
 * emits a fresh object on every pointer event, including ones that report the
 * pixel the mask is already centred on.
 */
const stillMatches = (gathered: GatherState, state: FrameState): boolean =>
  gathered.x === state.position.x &&
  gathered.y === state.position.y &&
  gathered.scale === state.scale &&
  gathered.shape === state.shape &&
  gathered.method === state.method &&
  gathered.comparator === state.comparator

/**
 * Runs the sortilege tool on `canvas`: while the tool is engaged, each frame
 * advances the sort of the pixels under the mask and writes the mask's bounding
 * rect back to the canvas, so the sorting is watched as it happens. The
 * transformation is destructive; reloading the image is the way back to the
 * original pixels.
 *
 * The join emits on every parameter change as well as on every frame, so the
 * handler acts only when the frame counter has moved and lets the other
 * emissions do nothing but refresh the tuple. Sorting speed is therefore
 * operations per frame, whatever rate the pointer events arrive at.
 *
 * The returned disposer detaches this subscription. It does not stop the frame
 * clock, which is an app-lifetime resource (see `streams/raf.ts`), and it leaves
 * the join attached to the parameter streams, because the join is created with
 * `closeOut: "never"` for the reason `streams/input.ts` records.
 */
export const attachSortilegeEffect = (canvas: HTMLCanvasElement): (() => void) => {
  const params = sortilegeParams
  const run = createRun()
  let current: Gathered | undefined
  let lastFrame = -1

  const gather = (state: FrameState): Gathered | undefined => {
    const mask = gatherMask(state.shape, state.position, state.scale, canvas)
    if (mask.offsets.length === 0) return undefined
    const image = readRegion(canvas, mask.rect)
    const pixels = pixelsOf(image.data)
    loadRun(run, mask.offsets, pixels, comparatorFor(state.comparator))
    return {
      state: gatherStateOf(state),
      mask,
      image,
      pixels,
      machine: createSortMachine(state.method, run),
    }
  }

  const onFrame = (state: FrameState): void => {
    if (state.frame === lastFrame) return
    lastFrame = state.frame
    if (!state.engaged) {
      // Dropping the gather makes the next engagement read the canvas as this
      // one left it, rather than resume over pixels that have since moved.
      current = undefined
      return
    }
    if (current === undefined || !stillMatches(current.state, state)) current = gather(state)
    if (current === undefined || current.machine.done) return
    current.machine.step(state.speed)
    storeRun(run, current.mask.offsets, current.pixels)
    writeRegion(canvas, current.mask.rect, current.image)
  }

  const join = sync({
    src: {
      position: params.position,
      scale: params.scale,
      speed: params.speed,
      method: params.method,
      shape: params.shape,
      comparator: params.comparator,
      engaged: params.engaged,
      frame: frameClock(),
    },
    closeOut: 'never',
  })

  const subscription = join.subscribe({
    next: onFrame,
    // Without this handler an exception in `next` unsubscribes the effect for
    // good, leaving only a console warning: `getImageData` throws on a canvas
    // tainted by a cross-origin image. Returning true keeps the subscription
    // alive, so the next frame tries again.
    error: (error: unknown): boolean => {
      console.error('sortilege effect failed on this frame', error)
      return true
    },
  })

  return () => {
    subscription.unsubscribe()
  }
}
