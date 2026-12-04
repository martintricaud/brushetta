<script lang="ts">
  import { enrolVector } from '../container'
  import type { FieldControl } from '../control'
  import NumberControl from './NumberControl.svelte'
  import RasterControl from './RasterControl.svelte'

  let { control }: { control: FieldControl } = $props()

  const arrows = $derived(control.arrows)
  const velocity = $derived(control.handle.value)

  $effect(() => enrolVector(control.label, control.handle))

  const HEAD = 2.5

  // A shaft from tail to tip, and two strokes back from the tip.
  const arrow = (x: number, y: number, dx: number, dy: number): string => {
    const length = Math.hypot(dx, dy)
    if (length < 0.5) return ''
    const [ux, uy] = [dx / length, dy / length]
    const [tipX, tipY] = [x + dx / 2, y + dy / 2]
    const head = Math.min(HEAD, length / 2)
    const back = (turn: number): string =>
      `M${tipX} ${tipY}l${(-ux - turn * uy) * head} ${(-uy + turn * ux) * head}`
    return `M${x - dx / 2} ${y - dy / 2}L${tipX} ${tipY}${back(0.6)}${back(-0.6)}`
  }

  const drawn = $derived(
    Array.from({ length: $arrows.length / 4 }, (_, index) =>
      arrow($arrows[index * 4], $arrows[index * 4 + 1], $arrows[index * 4 + 2], $arrows[index * 4 + 3]),
    ).join(''),
  )

  const centre = $derived(control.side / 2)
  const tip = $derived({
    x: centre + control.handle.domain.chart.toPixel($velocity.x),
    y: centre + control.handle.domain.chart.toPixel($velocity.y),
  })
  const shown = (held: number): number => Number(held.toPrecision(3))
</script>

<!-- The picture, and to its right the parameters it is drawn from. -->
<div class="field">
  <div class="shown">
    <RasterControl {control} note="Relative velocity ({shown($velocity.x)}, {shown($velocity.y)})">
      {#snippet over(left: number, top: number)}
        <g transform="translate({left} {top})">
          <path class="arrow-halo" d={drawn} />
          <path class="arrow" d={drawn} />
          <path class="arrow-halo" d={arrow((centre + tip.x) / 2, (centre + tip.y) / 2, tip.x - centre, tip.y - centre)} />
          <path class="handle" d={arrow((centre + tip.x) / 2, (centre + tip.y) / 2, tip.x - centre, tip.y - centre)} />
          <circle
            class="handle"
            data-container="vectors"
            data-element={control.label}
            cx={tip.x}
            cy={tip.y}
            r="5"
          />
        </g>
      {/snippet}
    </RasterControl>
  </div>
  <div class="controls">
    {#each control.parameters as parameter (parameter.label)}
      <NumberControl control={parameter} />
    {/each}
  </div>
</div>

<style>
  .field {
    grid-column: 1 / -1;
    display: flex;
    gap: 1em;
    align-items: start;
  }

  .shown {
    display: flex;
    flex-direction: column;
    gap: 0.25em;
  }
</style>
