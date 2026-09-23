import type { ISubscribable } from '@thi.ng/rstream'

// rstream ignores a bare callback.
export const toStore = <T>(src: ISubscribable<T>) => ({
  subscribe: (run: (value: T) => void) => src.subscribe({ next: run }),
})
