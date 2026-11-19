import { reactive } from '@thi.ng/rstream'
import { KEEP_OPEN, mapStore } from './streams'
import type { Readable } from './streams'

/** A position in the widget and a rank among its elements. */
export type Place = { readonly x: number; readonly y: number; readonly index: number }

export interface Container {
  /** Empty when it can create nothing now. */
  kinds(): readonly { readonly id: string; readonly label: string }[]
  add(kind: string, place: Place): void
  remove(ids: readonly string[]): void
  elementAt?(x: number, y: number): string | undefined
}

export interface Marked {
  readonly dataset: { readonly [key: string]: string | undefined }
  readonly parentElement: Marked | null
  getBoundingClientRect(): { readonly left: number; readonly top: number; readonly bottom: number }
  querySelectorAll(selector: string): ArrayLike<Pick<Marked, 'getBoundingClientRect'>>
}

/** After every element whose centre is above the pointer. */
const indexAt = (widget: Marked, clientY: number): number =>
  Array.from(widget.querySelectorAll('[data-element]')).filter((node) => {
    const { top, bottom } = node.getBoundingClientRect()
    return (top + bottom) / 2 < clientY
  }).length

const registry = new Map<string, Container>()

export const registerContainer = (name: string, container: Container): (() => void) => {
  registry.set(name, container)
  return () => {
    if (registry.get(name) === container) registry.delete(name)
  }
}

export const resolveHit = (target: Marked, clientX: number, clientY: number) => {
  let rendered: string | undefined
  for (let node: Marked | null = target; node !== null; node = node.parentElement) {
    rendered ??= node.dataset.element
    const name = node.dataset.container
    if (name === undefined) continue
    const container = registry.get(name)
    if (container === undefined) return undefined
    const { left, top } = node.getBoundingClientRect()
    const x = clientX - left
    const y = clientY - top
    return {
      name,
      container,
      element: rendered ?? container.elementAt?.(x, y),
      x,
      y,
      index: indexAt(node, clientY),
    }
  }
  return undefined
}

export type Hit = NonNullable<ReturnType<typeof resolveHit>>

const pointerInput = (type: 'down' | 'move' | 'up', hit: Hit | undefined, x: number, y: number) => ({
  type,
  hit,
  x,
  y,
})

export type PointerInput = ReturnType<typeof pointerInput>

const TAKEN = { pointerdown: 'down', pointermove: 'move', pointerup: 'up' } as const

/** While attached, a container widget's own controls do not act. */
export const takePointer = (
  target: EventTarget,
  onInput: (input: PointerInput) => void,
): (() => void) => {
  const hitOf = (event: MouseEvent): Hit | undefined => {
    if (!(event.target instanceof HTMLElement)) return undefined
    const hit = resolveHit(event.target, event.clientX, event.clientY)
    if (hit !== undefined) {
      event.preventDefault()
      event.stopPropagation()
    }
    return hit
  }
  const listeners = [
    ...(['pointerdown', 'pointermove', 'pointerup'] as const).map(
      (type) =>
        [
          type,
          (event: Event) => {
            const pointer = event as PointerEvent
            onInput(pointerInput(TAKEN[type], hitOf(pointer), pointer.clientX, pointer.clientY))
          },
        ] as const,
    ),
    // A select opens on mousedown, a checkbox toggles on click.
    ...(['mousedown', 'click'] as const).map(
      (type) => [type, (event: Event) => void hitOf(event as MouseEvent)] as const,
    ),
  ]
  for (const [type, listener] of listeners) target.addEventListener(type, listener, true)
  return () => {
    for (const [type, listener] of listeners) target.removeEventListener(type, listener, true)
  }
}

const NO_MARKS = {
  container: undefined as string | undefined,
  hovered: undefined as string | undefined,
  pending: [] as readonly string[],
  // Where Add would add; drawn as a ghost.
  insertion: undefined as Place | undefined,
}

export type Marks = typeof NO_MARKS

export const Marks = { none: NO_MARKS }

export const marks = reactive<Marks>(NO_MARKS, KEEP_OPEN)

export const marksOf = (name: string): Readable<Marks> =>
  mapStore(marks, (current) => (current.container === name ? current : NO_MARKS))
