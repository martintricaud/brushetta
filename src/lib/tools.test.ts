import { reactive, stream } from '@thi.ng/rstream'
import { Vec2 } from '@thi.ng/vectors/vec2'
import { describe, expect, it } from 'vitest'
import type { Document } from './document'
import { KEEP_OPEN } from './streams'
import type { InputStreams } from './streams'
import { createParams, defineTool, sortilege } from './tool'
import type { Params, Tool } from './tool'
import { TOOLS, attachSelectedTool, none, optionsTool, selectTool, selectedTool } from './tools'

const syntheticInputs = () => {
  const position = stream<Vec2>(KEEP_OPEN)
  const inputs: InputStreams = {
    position,
    held: reactive(false, KEEP_OPEN),
    hovering: reactive(false, KEEP_OPEN),
    wheel: stream<number>(KEEP_OPEN),
    cmdWheel: stream<number>(KEEP_OPEN),
  }
  return { inputs, position }
}

/** Follows the pointer and records each document it is attached to and detached from. */
const testTool = (name: string) => {
  const params = createParams()
  const log: string[] = []
  const tool = defineTool({
    name,
    params,
    controls: [],
    wiring: [
      (inputs: InputStreams, params: Params) =>
        inputs.position.subscribe({ next: (position) => params.position.next(position) }),
    ],
    attach: () => {
      log.push('attach')
      return () => log.push('detach')
    },
  })
  return { tool, params, log }
}

const NO_DOCUMENT = {} as Document

describe('selectTool', () => {
  it('offers Displace among the tools, and selects it by name', () => {
    selectTool('Displace')

    expect(selectedTool.deref()?.name).toBe('Displace')
    expect(TOOLS.map(({ name }) => name)).toContain('Displace')
    selectTool(TOOLS[0].name)
  })

  it('offers the tool that acts on nothing last, and selects it by name', () => {
    selectTool('None')

    expect(selectedTool.deref()).toBe(none)
    expect(TOOLS.at(-1)).toBe(none)
    expect(none.controls).toEqual([])
    selectTool(TOOLS[0].name)
  })

  it('keeps the options of the last tool that has some', () => {
    selectTool('Fludge')
    selectTool('Type')

    expect(selectedTool.deref()?.name).toBe('Type')
    expect(optionsTool.deref()?.name).toBe('Fludge')
    selectTool(TOOLS[0].name)
    expect(optionsTool.deref()).toBe(TOOLS[0])
  })

  it('emits the tool of that name', () => {
    const seen: Tool[] = []
    const watching = selectedTool.subscribe({ next: (tool) => seen.push(tool) })

    selectTool(sortilege.name)
    watching.unsubscribe()

    expect(seen).toEqual([TOOLS[0], sortilege])
  })

  it('ignores a name no tool has', () => {
    const seen: Tool[] = []
    const watching = selectedTool.subscribe({ next: (tool) => seen.push(tool) })

    selectTool('No such tool')
    watching.unsubscribe()

    expect(seen.length).toBe(1)
  })
})

describe('attachSelectedTool', () => {
  it('routes input to the selected tool only, releasing the previous one on a change', () => {
    const { inputs, position } = syntheticInputs()
    const first = testTool('First')
    const second = testTool('Second')
    const selected = reactive<Tool>(first.tool, KEEP_OPEN)
    attachSelectedTool(selected, inputs, NO_DOCUMENT)

    position.next(new Vec2([1, 1]))
    expect(first.params.position.deref()).toEqual(new Vec2([1, 1]))
    expect(second.params.position.deref()).toEqual(new Vec2([0, 0]))

    selected.next(second.tool)
    position.next(new Vec2([2, 2]))

    expect(first.params.position.deref()).toEqual(new Vec2([1, 1]))
    expect(second.params.position.deref()).toEqual(new Vec2([2, 2]))
    expect(first.log).toEqual(['attach', 'detach'])
    expect(second.log).toEqual(['attach'])
  })

  it('releases the selected tool and stops following the selection when disposed', () => {
    const { inputs, position } = syntheticInputs()
    const first = testTool('First')
    const second = testTool('Second')
    const selected = reactive<Tool>(first.tool, KEEP_OPEN)
    const dispose = attachSelectedTool(selected, inputs, NO_DOCUMENT)

    dispose()
    selected.next(second.tool)
    position.next(new Vec2([3, 3]))

    expect(first.log).toEqual(['attach', 'detach'])
    expect(second.log).toEqual([])
    expect(first.params.position.deref()).toEqual(new Vec2([0, 0]))
    expect(second.params.position.deref()).toEqual(new Vec2([0, 0]))
  })
})
