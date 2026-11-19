import { reactive } from '@thi.ng/rstream'
import { NO_MARKS } from 'oldowan'
import type { ContainerInput, Hit, Kind, Marks as InstrumentMarks, Place } from 'oldowan'
import { KEEP_OPEN, mapStore } from './streams'
import type { Readable } from './streams'

/** The adapter of a widget's substrate. */
export interface Container {
  /** Empty when it can create nothing now. */
  kinds(): readonly Kind[]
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

export const enrol = (name: string, container: Container): (() => void) => {
  registry.set(name, container)
  return () => {
    if (registry.get(name) === container) registry.delete(name)
  }
}

export const enrolled = (name: string): Container | undefined => registry.get(name)

/** What is under the pointer, read from the DOM. */
export const resolveHit = (target: Marked, clientX: number, clientY: number): Hit | undefined => {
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
      container: name,
      kinds: container.kinds(),
      element: rendered ?? container.elementAt?.(x, y),
      place: { x, y, index: indexAt(node, clientY) },
    }
  }
  return undefined
}

const TAKEN = { pointerdown: 'down', pointermove: 'move', pointerup: 'up' } as const

/** While attached, a container widget's own controls do not act. */
export const takePointer = (
  target: EventTarget,
  onInput: (input: ContainerInput) => void,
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
            onInput({ kind: TAKEN[type], hit: hitOf(pointer), x: pointer.clientX, y: pointer.clientY })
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

export type Marks = InstrumentMarks

export const Marks = { none: NO_MARKS }

export const marks = reactive<Marks>(NO_MARKS, KEEP_OPEN)

export const marksOf = (name: string): Readable<Marks> =>
  mapStore(marks, (current) => (current.container === name ? current : NO_MARKS))
