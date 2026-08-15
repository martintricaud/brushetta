import type { ISubscribable } from '@thi.ng/rstream'

/**
 * Wraps an rstream source in Svelte's store contract, so that a component can
 * read it as `$store`. rstream ignores a bare callback passed to `subscribe`,
 * which is why the callback is wrapped in a `{ next }` subscriber; the
 * subscription it returns carries `unsubscribe()`, one of the two teardown
 * forms Svelte accepts.
 */
export const toStore = <T>(src: ISubscribable<T>) => ({
  subscribe: (run: (value: T) => void) => src.subscribe({ next: run }),
})
