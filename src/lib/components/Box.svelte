<script lang="ts">
  import type { Snippet } from 'svelte'

  type Size = { readonly width: number; readonly height: number }

  let {
    title,
    x,
    y,
    order,
    container,
    element: name,
    onplace,
    onraise,
    children,
  }: {
    title: string
    x: number
    y: number
    order: number
    container: string
    element: string
    onplace: (to: { readonly x: number; readonly y: number }, size: Size) => void
    onraise: () => void
    children: Snippet
  } = $props()

  let element = $state<HTMLElement>()

  // A negative `x` is a distance from the right edge, known once the box has a width.
  $effect(() => {
    if (element === undefined) return
    const size = { width: element.offsetWidth, height: element.offsetHeight }
    onplace({ x: x < 0 ? window.innerWidth - size.width + x : x, y }, size)
  })
</script>

<div
  class="box"
  bind:this={element}
  style:left="{x}px"
  style:top="{y}px"
  style:z-index={order}
  onpointerdowncapture={onraise}
>
  <div class="box-title" data-container={container} data-element={name}>{title}</div>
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
