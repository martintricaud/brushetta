import { reactive } from '@thi.ng/rstream'
import { interval, whole } from 'oldowan'
import type { Hit } from 'oldowan'
import { afterEach, describe, expect, it } from 'vitest'
import { enrolNumber, marks, numbersPlaced, numbersWritten, refused } from './container'
import type { Written } from './container'
import { bounded } from './control'
import { displaceTakes } from './displace'
import { registerPlaced, registerWritten } from './instruments'
import { KEEP_OPEN } from './streams'
import { attachType, keyInput, typeInput, typeState, typeTool } from './type'

const on = (container: string, element?: string): Hit => ({
  container,
  kinds: [],
  element,
  place: { x: 0, y: 0, index: undefined },
})

const type = (text: string): void => {
  for (const of of text) typeInput({ kind: 'character', of })
}

const click = (hit: Hit | undefined): void => typeInput({ kind: 'down', hit, x: 10, y: 20 })

let release: (() => void)[] = []

afterEach(() => {
  release.reverse().forEach((each) => each())
  release = []
})

/** A count and a level among the numbers, a list of names, and Type in hand. */
const inHand = () => {
  const count = reactive(100, KEEP_OPEN)
  const level = reactive(0.5, KEEP_OPEN)
  const names = new Map([['3', 'Raster 1']])
  const rows: Written = { write: (id, text) => names.has(id) && text !== '' && names.set(id, text) !== undefined }
  release.push(enrolNumber('Agents', bounded('Agents', count, whole(interval(1, 2000)))))
  release.push(enrolNumber('Level', bounded('Level', level, interval(0, 1))))
  release.push(registerPlaced('numbers', numbersPlaced, true))
  release.push(registerWritten('numbers', numbersWritten))
  release.push(registerWritten('rows', rows))
  const target = new EventTarget()
  release.push(attachType(target))
  return { count, level, names, target }
}

describe('keyInput', () => {
  const key = (name: string, command = false) => keyInput({ key: name, metaKey: command, ctrlKey: false })

  it('reads a character key, the space included, for its character', () => {
    expect(key('a')).toEqual({ kind: 'character', of: 'a' })
    expect(key(' ')).toEqual({ kind: 'character', of: ' ' })
    expect(key(',')).toEqual({ kind: 'character', of: ',' })
  })

  it('erases one character on Backspace, and all of them with the command key', () => {
    expect(key('Backspace')).toEqual({ kind: 'erase' })
    expect(key('Backspace', true)).toEqual({ kind: 'clear' })
    expect(keyInput({ key: 'Backspace', metaKey: false, ctrlKey: true })).toEqual({ kind: 'clear' })
  })

  it('leaves a shortcut and a key that is no character alone', () => {
    expect(key('p', true)).toBeUndefined()
    expect(key('Shift')).toBeUndefined()
    expect(key('Escape')).toBeUndefined()
    expect(key('Enter')).toBeUndefined()
  })
})

describe('Type, run on oldowan', () => {
  it('writes the typed number to the field clicked', () => {
    const { count } = inHand()

    type('250')
    click(on('numbers', 'Agents'))

    expect(count.deref()).toBe(250)
    expect(refused.deref()).toBe(false)
    expect(typeState.deref()?.text).toBe('250')
  })

  it('leaves a field that refuses the text unchanged, and reports the refusal until the next key', () => {
    const { count, target } = inHand()

    type('2.5')
    click(on('numbers', 'Agents'))
    expect(count.deref()).toBe(100)
    expect(refused.deref()).toBe(true)

    target.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { key: '7', metaKey: false, ctrlKey: false }))
    expect(refused.deref()).toBe(false)
    expect(typeState.deref()?.text).toBe('7')
  })

  it('writes the same text to two fields in a row, and reads a comma for a decimal point', () => {
    const { count, level } = inHand()

    type('0,3')
    click(on('numbers', 'Level'))
    click(on('numbers', 'Agents'))

    expect(level.deref()).toBe(0.3)
    expect(count.deref()).toBe(100)
    expect(refused.deref()).toBe(true)
  })

  it('renames an element of a container of names', () => {
    const { names } = inHand()

    type('Sky')
    click(on('rows', '3'))

    expect(names.get('3')).toBe('Sky')
  })

  it('reads the keys of its target, and removes every character with the command key and Backspace', () => {
    const { target } = inHand()
    const press = (key: string, metaKey = false): boolean =>
      target.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { key, metaKey, ctrlKey: false }))

    expect(press('1')).toBe(false)
    press(' ')
    press('2')
    expect(typeState.deref()?.text).toBe('1 2')
    expect(press('p', true)).toBe(true)
    press('Backspace')
    expect(typeState.deref()?.text).toBe('1 ')
    press('Backspace', true)
    expect(typeState.deref()?.text).toBe('')
  })

  it('follows the pointer and marks the element it would write to', () => {
    inHand()

    typeInput({ kind: 'move', hit: on('numbers', 'Level'), x: 33, y: 44 })

    expect([typeState.deref()?.x, typeState.deref()?.y]).toEqual([33, 44])
    expect(marks.deref()).toMatchObject({ container: 'numbers', hovered: 'Level' })
  })

  it('keeps Displace off the fields while it is in hand, and gives them back when put down', () => {
    inHand()
    type('12')

    expect(displaceTakes(on('numbers', 'Level'))).toBe(false)
    release.pop()?.()
    expect(displaceTakes(on('numbers', 'Level'))).toBe(true)
    expect(typeState.deref()?.text).toBe('')
    expect(marks.deref()?.container).toBeUndefined()
  })

  it('is offered under the name Type, with no option', () => {
    expect(typeTool.name).toBe('Type')
    expect(typeTool.controls).toEqual([])
  })
})
