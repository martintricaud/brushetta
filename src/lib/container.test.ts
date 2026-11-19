import { describe, expect, it } from 'vitest'
import { Marks, marks, marksOf, registerContainer, resolveHit } from './container'
import type { Container, Marked } from './container'

const element = (
  dataset: Marked['dataset'],
  parentElement: Marked | null = null,
  at: { left: number; top: number; bottom?: number } = { left: 0, top: 0 },
  rows: readonly Marked[] = [],
): Marked => ({
  dataset,
  parentElement,
  getBoundingClientRect: () => ({ bottom: at.top, ...at }),
  querySelectorAll: () => rows,
})

const container = (extra: Partial<Container> = {}): Container => ({
  kinds: () => [],
  add: () => {},
  remove: () => {},
  ...extra,
})

describe('resolveHit', () => {
  it('finds the nearest element under the nearest container, in the widget coordinates', () => {
    const held = container()
    const release = registerContainer('rows', held)
    const widget = element({ container: 'rows' }, null, { left: 100, top: 40 })
    const row = element({ element: '7' }, widget)
    const inner = element({}, row)

    expect(resolveHit(inner, 130, 50)).toEqual({
      name: 'rows',
      container: held,
      element: '7',
      x: 30,
      y: 10,
      index: 0,
    })
    release()
  })

  it('names no element for a target on the widget itself', () => {
    const release = registerContainer('rows', container())
    const widget = element({ container: 'rows' })

    expect(resolveHit(element({}, widget), 5, 5)?.element).toBeUndefined()
    release()
  })

  it('asks a container that hit-tests itself, when no node names an element', () => {
    const release = registerContainer(
      'points',
      container({ elementAt: (x, y) => (x === 30 && y === 10 ? '3' : undefined) }),
    )
    const widget = element({ container: 'points' }, null, { left: 100, top: 40 })

    expect(resolveHit(widget, 130, 50)?.element).toBe('3')
    expect(resolveHit(widget, 131, 50)?.element).toBeUndefined()
    release()
  })

  it('resolves nothing outside every container', () => {
    expect(resolveHit(element({}, element({ element: '1' })), 0, 0)).toBeUndefined()
  })

  it('resolves nothing for a name no container is registered under, or no longer is', () => {
    const widget = element({ container: 'gone' })
    expect(resolveHit(widget, 0, 0)).toBeUndefined()

    const release = registerContainer('gone', container())
    expect(resolveHit(widget, 0, 0)).toBeDefined()
    release()
    expect(resolveHit(widget, 0, 0)).toBeUndefined()
  })
})

describe('the index of a hit', () => {
  it('counts the elements whose centre is above the pointer', () => {
    const release = registerContainer('rows', container())
    // Three rows 20 pixels high, stacked from y = 100.
    const rows = [100, 120, 140].map((top) => element({ element: 'r' }, null, { left: 0, top, bottom: top + 20 }))
    const widget = element({ container: 'rows' }, null, { left: 0, top: 100 }, rows)

    expect([90, 109, 111, 131, 149, 151, 400].map((y) => resolveHit(widget, 0, y)?.index)).toEqual([
      0, 0, 1, 2, 2, 3, 3,
    ])
    release()
  })

  it('is 0 in a widget that holds no element', () => {
    const release = registerContainer('rows', container())

    expect(resolveHit(element({ container: 'rows' }), 0, 50)?.index).toBe(0)
    release()
  })
})

describe('marksOf', () => {
  it('shows a widget the marks of its own container and none of another', () => {
    const seen: Marks[] = []
    const watching = marksOf('rows').subscribe((value) => seen.push(value))
    const onRows = { ...Marks.none, container: 'rows', hovered: '1' }

    marks.next(onRows)
    marks.next({ ...Marks.none, container: 'points', hovered: '2' })
    watching.unsubscribe()
    marks.next(Marks.none)

    expect(seen).toEqual([Marks.none, onRows, Marks.none])
  })
})
