import type { Vec2 } from '@thi.ng/vectors/vec2'
import { clamp } from 'remeda'
import { Region } from '../surface/surface'
import { coverage } from './render'
import type { Shape } from './shape'

export const clippedBounds = (centre: Vec2, scale: number, extent: Region): Region => {
  const size = scale * 2
  const x = centre.x - scale
  const y = centre.y - scale
  // Clipping precedes rounding: remeda's clamp returns -0 where Math.max returns 0.
  const left = Math.ceil(clamp(x, { min: extent.x }))
  const right = Math.floor(clamp(x + size, { max: extent.x + extent.width - 1 }))
  const top = Math.ceil(clamp(y, { min: extent.y }))
  const bottom = Math.floor(clamp(y + size, { max: extent.y + extent.height - 1 }))
  if (right < left || bottom < top) return Region.empty
  return { x: left, y: top, width: right - left + 1, height: bottom - top + 1 }
}

export const coveredPositions = (
  shape: Shape,
  centre: Vec2,
  scale: number,
  region: Region,
  stride: number,
): Int32Array => coverage(shape, centre, scale, region, stride)
