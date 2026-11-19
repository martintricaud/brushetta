type Size = { readonly width: number; readonly height: number }

/** The nearest position at which the box lies inside the viewport; its corner, if it cannot. */
export const placeWithin = (
  position: { readonly x: number; readonly y: number },
  size: Size,
  viewport: Size,
) => ({
  x: Math.max(0, Math.min(position.x, viewport.width - size.width)),
  y: Math.max(0, Math.min(position.y, viewport.height - size.height)),
})
