import { displace } from 'oldowan'
import { Marks, marks } from './container'
import { PICK_RADIUS, host } from './instruments'
import { createOutlineParams, defineTool } from './tool'

const displacing = host.displacement('displace', displace, { radius: PICK_RADIUS })

export const displaceTakes = displacing.takes

export const displaceInput = displacing.input

/** In hand from the start: the title of a box is moved whatever tool is selected. */
export const attachDisplace = (target: EventTarget): (() => void) =>
  displacing.attach(target, (shown) => marks.next(shown))

export const displaceTool = defineTool({
  name: 'Displace',
  params: createOutlineParams(),
  controls: [],
  wiring: [],
  attach: () => {
    const deselect = displacing.select()
    return () => {
      deselect()
      marks.next(Marks.none)
    }
  },
})
