/** Unit space: the centre is the origin and the scale is one on each axis. */
export type Curve =
  | {
      readonly tag: 'ellipse'
      readonly cx: number
      readonly cy: number
      readonly rx: number
      readonly ry: number
    }
  | {
      readonly tag: 'rect'
      readonly x: number
      readonly y: number
      readonly width: number
      readonly height: number
    }

export type Form =
  | { readonly representation: 'parametric'; readonly curve: Curve }
  | { readonly representation: 'distance' }
  | { readonly representation: 'raster' }

export type Shape = {
  readonly id: string
  readonly label: string
  readonly forms: readonly Form[]
}

const parametric = (curve: Curve): Form => ({ representation: 'parametric', curve })

const emptyShape: Shape = { id: 'empty', label: 'Empty', forms: [] }

export const Shape = {
  empty: emptyShape,
  union: (a: Shape, b: Shape): Shape => {
    if (a.forms.length === 0) return b
    if (b.forms.length === 0) return a
    return {
      id: `${a.id}+${b.id}`,
      label: `${a.label} + ${b.label}`,
      forms: [...a.forms, ...b.forms],
    }
  },
}

export const circle: Shape = {
  id: 'circle',
  label: 'Circle',
  forms: [parametric({ tag: 'ellipse', cx: 0, cy: 0, rx: 1, ry: 1 })],
}

export const square: Shape = {
  id: 'square',
  label: 'Square',
  forms: [parametric({ tag: 'rect', x: -1, y: -1, width: 2, height: 2 })],
}

export const SHAPES: readonly Shape[] = [circle, square]
