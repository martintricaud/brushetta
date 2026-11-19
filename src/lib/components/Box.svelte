<script module lang="ts">
  let count = 0
  const front = $state({ id: 0 })
</script>

<script lang="ts">
  import { untrack } from 'svelte'
  import type { Snippet } from 'svelte'
  import { placeWithin } from '../box'

  let { title, x, y, children }: { title: string; x: number; y: number; children: Snippet } =
    $props()

  const id = ++count
  let element = $state<HTMLElement>()
  let position = $state(untrack(() => ({ x, y })))

  // A negative `x` is a distance from the right edge, known once the box has a width.
  $effect(() => {
    if (element === undefined) return
    const size = { width: element.offsetWidth, height: element.offsetHeight }
    const start = untrack(() => ({ x: x < 0 ? window.innerWidth - size.width + x : x, y }))
    position = placeWithin(start, size, { width: window.innerWidth, height: window.innerHeight })
  })
  let grab: { x: number; y: number } | undefined

  const press = (event: PointerEvent & { currentTarget: HTMLElement }): void => {
    event.currentTarget.setPointerCapture(event.pointerId)
    grab = { x: event.clientX - position.x, y: event.clientY - position.y }
  }

  const drag = (event: PointerEvent): void => {
    if (grab === undefined || element === undefined) return
    position = placeWithin(
      { x: event.clientX - grab.x, y: event.clientY - grab.y },
      { width: element.offsetWidth, height: element.offsetHeight },
      { width: window.innerWidth, height: window.innerHeight },
    )
  }
</script>

<div
  class="box"
  bind:this={element}
  style:left="{position.x}px"
  style:top="{position.y}px"
  style:z-index={front.id === id ? 2 : 1}
  onpointerdowncapture={() => (front.id = id)}
>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class="box-title"
    onpointerdown={press}
    onpointermove={drag}
    onpointerup={() => (grab = undefined)}
    onpointercancel={() => (grab = undefined)}
  >
    {title}
  </div>
  {@render children()}
</div>

<style>
  .box {
    position: fixed;
  }

  .box-title {
    cursor: grab;
    touch-action: none;
    user-select: none;
  }
</style>
