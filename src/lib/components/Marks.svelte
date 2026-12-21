<script lang="ts">
  import { correspondence } from 'oldowan'
  import type { Rect } from 'oldowan'
  import { marks } from '../container'
  import { PICK_RADIUS, views } from '../instruments'
  import { toStore } from '../streams'

  const marked = toStore(marks)

  const reach = (rect: Rect): Rect =>
    rect.left === rect.right && rect.top === rect.bottom
      ? {
          left: rect.left - PICK_RADIUS,
          top: rect.top - PICK_RADIUS,
          right: rect.right + PICK_RADIUS,
          bottom: rect.bottom + PICK_RADIUS,
        }
      : rect

  let hovered = $state<readonly Rect[]>([])
  let pending = $state<readonly Rect[]>([])

  // Each frame: a widget may move under its marks.
  $effect(() => {
    const { container, hovered: over, pending: held } = $marked
    if (container === undefined || (over === undefined && held.length === 0)) {
      hovered = []
      pending = []
      return
    }
    let frame = 0
    const place = (): void => {
      const view = views.get(container)
      const image = view === undefined ? () => [] : correspondence(view).image
      hovered = over === undefined ? [] : image([over]).map(reach)
      pending = image(held).map(reach)
      frame = requestAnimationFrame(place)
    }
    place()
    return () => cancelAnimationFrame(frame)
  })
</script>

{#snippet mark(rect: Rect, kind: string)}
  <div
    class={kind}
    style:left="{rect.left}px"
    style:top="{rect.top}px"
    style:width="{rect.right - rect.left}px"
    style:height="{rect.bottom - rect.top}px"
  ></div>
{/snippet}

{#each hovered as rect, index (index)}{@render mark(rect, 'hovered')}{/each}
{#each pending as rect, index (index)}{@render mark(rect, 'pending')}{/each}

<style>
  /* Over the boxes, under the prompts. */
  div {
    position: fixed;
    z-index: 3;
    box-sizing: border-box;
    border-radius: var(--radius);
    pointer-events: none;
  }

  .hovered {
    border: 1px dashed GrayText;
  }

  .pending {
    border: 2px solid red;
  }
</style>
