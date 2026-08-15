import type { Stream } from '@thi.ng/rstream'
import { describe, expect, it } from 'vitest'
import { toStore } from '../../streams/adapter'
import { SORTILEGE_DEFAULTS, sortilegeParams } from './params'

/**
 * Runs the cycle a mounted, unmounted and remounted configuration panel puts a
 * parameter through, reading it the way the panel does: through `toStore`, whose
 * subscription Svelte ends with `unsubscribe()` when the component is destroyed.
 *
 * It reports what each of the two subscribers saw. `whileWatched` is pushed
 * while the first subscriber is attached, `whileUnwatched` while the parameter
 * has no subscriber at all, and `afterResubscribe` while the second one is
 * attached.
 */
const panelCycle = <T>(
  param: Stream<T>,
  whileWatched: T,
  whileUnwatched: T,
  afterResubscribe: T,
) => {
  const store = toStore(param)

  const seenWhileMounted: T[] = []
  const mounted = store.subscribe((value) => seenWhileMounted.push(value))
  param.next(whileWatched)
  mounted.unsubscribe()

  param.next(whileUnwatched)

  const seenAfterRemount: T[] = []
  const remounted = store.subscribe((value) => seenAfterRemount.push(value))
  param.next(afterResubscribe)
  remounted.unsubscribe()

  return { seenWhileMounted, seenAfterRemount }
}

/**
 * The panel is the first thing to unsubscribe a parameter stream, so it is the
 * first thing that would close one: under rstream's default close mode a stream
 * closes when its last subscriber leaves, and the closed stream would drop every
 * later value, leaving the tool deaf to the wiring. The bundle is built with
 * `closeOut: "never"` against exactly that, and these are the tests that hold it
 * in place.
 */
describe('the shared sortilege parameters, read through the store adapter', () => {
  it('delivers the value it holds to the panel that subscribes to it', () => {
    const { seenWhileMounted } = panelCycle(sortilegeParams.speed, 11, 22, 33)
    expect(seenWhileMounted).toEqual([SORTILEGE_DEFAULTS.speed, 11])
  })

  it('records values while no panel is subscribed and delivers them to the next one', () => {
    const speed = panelCycle(sortilegeParams.speed, 110, 220, 330)
    expect(speed.seenAfterRemount).toEqual([220, 330])

    const scale = panelCycle(sortilegeParams.scale, 12, 24, 36)
    expect(scale.seenAfterRemount).toEqual([24, 36])

    const method = panelCycle(sortilegeParams.method, 'insertion', 'merge', 'bubble')
    expect(method.seenAfterRemount).toEqual(['merge', 'bubble'])

    const shape = panelCycle(sortilegeParams.shape, 'square', 'circle', 'square')
    expect(shape.seenAfterRemount).toEqual(['circle', 'square'])
  })
})
