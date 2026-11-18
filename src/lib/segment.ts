/** 0 at a, 1 at b; 0 when a and b coincide. */
const parameter = (
  ax: number,
  ay: number,
  bx: number,
  by: number,
  px: number,
  py: number,
): number => {
  const dx = bx - ax
  const dy = by - ay
  const lengthSquared = dx * dx + dy * dy
  if (lengthSquared === 0) return 0
  return Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / lengthSquared))
}

export const closestOnSegment = (
  ax: number,
  ay: number,
  bx: number,
  by: number,
  px: number,
  py: number,
): [number, number] => {
  const t = parameter(ax, ay, bx, by, px, py)
  return [ax + t * (bx - ax), ay + t * (by - ay)]
}

/** Allocates nothing: it runs per vertex per frame. */
export const distanceToSegment = (
  ax: number,
  ay: number,
  bx: number,
  by: number,
  px: number,
  py: number,
): number => {
  const t = parameter(ax, ay, bx, by, px, py)
  return Math.hypot(px - ax - t * (bx - ax), py - ay - t * (by - ay))
}
