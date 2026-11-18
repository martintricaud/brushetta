import { frameClock } from './streams'
import { Region, context2d } from './surface'
import type { Document } from './document'

export const composite = (display: HTMLCanvasElement, document: Document): void => {
  if (display.width !== document.width || display.height !== document.height) {
    display.width = document.width
    display.height = document.height
  }
  const { x, y, width, height } = document.dirty
  if (width <= 0 || height <= 0) return
  document.dirty = Region.empty
  const context = context2d(display)
  // A hidden or transparent layer must uncover what lies under it.
  context.clearRect(x, y, width, height)
  for (const layer of document.layers)
    if (layer.visible) context.drawImage(layer.surface.canvas, x, y, width, height, x, y, width, height)
}

export const attachCompositor = (display: HTMLCanvasElement, document: Document): (() => void) => {
  const subscription = frameClock().subscribe({
    next: () => composite(display, document),
    error: (error: unknown): boolean => {
      console.error('the display failed to composite this frame', error)
      return true
    },
  })
  return () => {
    subscription.unsubscribe()
  }
}
