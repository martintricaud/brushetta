<script lang="ts">
  import type { Snippet } from 'svelte'

  type Size = { readonly width: number; readonly height: number }
  type Position = { readonly x: number; readonly y: number }

  let {
    title,
    x,
    y,
    order,
    onplace,
    onraise,
    children,
  }: {
    title: string
    x: number
    y: number
    order: number
    onplace: (to: Position, size: Size) => void
    onraise: () => void
    children: Snippet
  } = $props()

  let element = $state<HTMLElement>()

  const size = (box: HTMLElement): Size => ({ width: box.offsetWidth, height: box.offsetHeight })

  // A negative `x` is a distance from the right edge, known once the box has a width.
  $effect(() => {
    if (element === undefined) return
    const { width } = size(element)
    onplace({ x: x < 0 ? window.innerWidth - width + x : x, y }, size(element))
  })
  let grab: Position | undefined

  const press = (event: PointerEvent & { currentTarget: HTMLElement }): void => {
    event.currentTarget.setPointerCapture(event.pointerId)
    grab = { x: event.clientX - x, y: event.clientY - y }
  }

  const drag = (event: PointerEvent): void => {
    if (grab === undefined || element === undefined) return
    onplace({ x: event.clientX - grab.x, y: event.clientY - grab.y }, size(element))
  }
</script>

<div
  class="box"
  bind:this={element}
  style:left="{x}px"
  style:top="{y}px"
  style:z-index={order}
  onpointerdowncapture={onraise}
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
    pointer-events: auto;
  }

  .box-title {
    cursor: grab;
    touch-action: none;
    user-select: none;
  }
</style>
