import { describe, expect, it } from 'vitest'
import { gatherMask } from '../tools/sortilege/mask'
import type { MaskShape } from '../tools/types'
import { outlineGeometry } from './outline'
import type { OutlineGeometry } from './outline'

/** A canvas large enough to hold every mask the invariant below gathers, unclipped. */
const CANVAS = { width: 100, height: 100 }

/** The centres the invariant sweeps, on both axes, in canvas pixels. */
const CENTRES = [20, 33.5, 50]

/** The half-extents the invariant sweeps, in canvas pixels. */
const SCALES = [2, 5.5, 12]

/** The outline's bounding box, whichever of the two shapes it is. */
const extent = (geometry: OutlineGeometry) =>
  geometry.shape === 'circle'
    ? {
        left: geometry.cx - geometry.r,
        top: geometry.cy - geometry.r,
        right: geometry.cx + geometry.r,
        bottom: geometry.cy + geometry.r,
      }
    : {
        left: geometry.x,
        top: geometry.y,
        right: geometry.x + geometry.size,
        bottom: geometry.y + geometry.size,
      }

describe('outlineGeometry', () => {
  it('draws a circle of the given radius on the given centre', () => {
    expect(outlineGeometry('circle', { x: 40, y: 25 }, 12)).toEqual({
      shape: 'circle',
      cx: 40,
      cy: 25,
      r: 12,
    })
  })

  it('draws a square of twice the scale, centred on the given centre', () => {
    expect(outlineGeometry('square', { x: 40, y: 25 }, 12)).toEqual({
      shape: 'square',
      x: 28,
      y: 13,
      size: 24,
    })
  })

  it('contains every pixel gatherMask collects for the same shape, centre and scale', () => {
    const shapes: MaskShape[] = ['circle', 'square']
    for (const shape of shapes) {
      for (const x of CENTRES) {
        for (const y of CENTRES) {
          for (const scale of SCALES) {
            const centre = { x, y }
            const box = extent(outlineGeometry(shape, centre, scale))
            const mask = gatherMask(shape, centre, scale, CANVAS)

            // Clipping can only shrink the rect, so the invariant tests the
            // geometry only while the whole mask lies inside the canvas.
            expect(box.left).toBeGreaterThanOrEqual(0)
            expect(box.top).toBeGreaterThanOrEqual(0)
            expect(box.right).toBeLessThanOrEqual(CANVAS.width - 1)
            expect(box.bottom).toBeLessThanOrEqual(CANVAS.height - 1)
            expect(mask.offsets.length).toBeGreaterThan(0)

            // `gatherMask` measures a pixel from its own integer coordinate, so
            // the rect covers the coordinates `rect.x` to `rect.x + width - 1`,
            // and every one of them must fall inside the outline's box.
            expect(mask.rect.x).toBeGreaterThanOrEqual(box.left)
            expect(mask.rect.y).toBeGreaterThanOrEqual(box.top)
            expect(mask.rect.x + mask.rect.width - 1).toBeLessThanOrEqual(box.right)
            expect(mask.rect.y + mask.rect.height - 1).toBeLessThanOrEqual(box.bottom)
          }
        }
      }
    }
  })
})
