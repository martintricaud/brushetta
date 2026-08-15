<script lang="ts">
  import type { Stream } from '@thi.ng/rstream'
  import { toStore } from '../../streams/adapter'
  import type { ComparatorId, MaskShape, SortMethod } from '../types'
  import { SCALE_BOUNDS, SPEED_BOUNDS } from '../wiring'
  import type { Bounds } from '../wiring'
  import { sortilegeParams } from './params'

  interface Props {
    /** The element id the toolbar's button aims its `popovertarget` at. */
    id: string
  }

  let { id }: Props = $props()

  /**
   * The options a select offers, keyed by the parameter's own type: a key is the
   * value written back to the parameter and its entry is the text shown for it.
   * Keying the record by the type makes the list exhaustive, so adding a sort
   * method or a mask shape stops compiling until this panel offers it.
   */
  const METHODS: Record<SortMethod, string> = {
    bubble: 'Bubble',
    insertion: 'Insertion',
    merge: 'Merge',
  }
  const SHAPES: Record<MaskShape, string> = { circle: 'Circle', square: 'Square' }
  const COMPARATORS: Record<ComparatorId, string> = { brightness: 'Brightness' }

  /**
   * The parameters the panel displays, read through the store adapter: the
   * values shown are whatever the streams carry, so a wheel-driven change to
   * speed or scale shows here without the panel asking for it.
   */
  const method = toStore(sortilegeParams.method)
  const shape = toStore(sortilegeParams.shape)
  const comparator = toStore(sortilegeParams.comparator)
  const speed = toStore(sortilegeParams.speed)
  const scale = toStore(sortilegeParams.scale)

  /**
   * Writes the chosen option back into its parameter. A select reports its value
   * as a string, and the record of options is what says which strings the
   * parameter accepts, so a value this panel never offered is dropped instead of
   * being pushed into the tool.
   */
  const choose =
    <T extends string>(param: Stream<T>, options: Record<T, string>) =>
    (event: Event & { currentTarget: HTMLSelectElement }): void => {
      const chosen = event.currentTarget.value
      if (chosen in options) param.next(chosen as T)
    }

  /**
   * Writes a number field back into its parameter, ignoring a value outside the
   * bounds the field advertises: a number input reports whatever was typed and
   * `min`/`max` only mark the field invalid, while these bounds are the ones the
   * wheel clamps the same parameter to. An empty or unparsable field reports
   * `NaN`, which fails the same check.
   */
  const setNumber =
    (param: Stream<number>, bounds: Bounds) =>
    (event: Event & { currentTarget: HTMLInputElement }): void => {
      const value = event.currentTarget.valueAsNumber
      if (value >= bounds.min && value <= bounds.max) param.next(value)
    }
</script>

<!--
  The popover element itself, opened and closed by the toolbar button that names
  this id. It carries no CSS, so the browser shows it centred in the top layer
  and dismisses it on a click outside.
-->
<div {id} popover>
  <p>
    <label>
      Method
      <select value={$method} onchange={choose(sortilegeParams.method, METHODS)}>
        {#each Object.entries(METHODS) as [value, label] (value)}
          <option {value}>{label}</option>
        {/each}
      </select>
    </label>
  </p>
  <p>
    <label>
      Shape
      <select value={$shape} onchange={choose(sortilegeParams.shape, SHAPES)}>
        {#each Object.entries(SHAPES) as [value, label] (value)}
          <option {value}>{label}</option>
        {/each}
      </select>
    </label>
  </p>
  <p>
    <label>
      Comparator
      <select value={$comparator} onchange={choose(sortilegeParams.comparator, COMPARATORS)}>
        {#each Object.entries(COMPARATORS) as [value, label] (value)}
          <option {value}>{label}</option>
        {/each}
      </select>
    </label>
  </p>
  <p>
    <label>
      Speed (operations per frame)
      <input
        type="number"
        min={SPEED_BOUNDS.min}
        max={SPEED_BOUNDS.max}
        step="any"
        value={$speed}
        oninput={setNumber(sortilegeParams.speed, SPEED_BOUNDS)}
      />
    </label>
  </p>
  <p>
    <label>
      Scale (mask radius in pixels)
      <input
        type="number"
        min={SCALE_BOUNDS.min}
        max={SCALE_BOUNDS.max}
        step="any"
        value={$scale}
        oninput={setNumber(sortilegeParams.scale, SCALE_BOUNDS)}
      />
    </label>
  </p>
</div>
