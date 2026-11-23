<script lang="ts">
  import { Palette } from '../palette'

  let {
    entries,
    current,
    onequip,
  }: {
    entries: readonly string[]
    current: string
    onequip: (name: string) => void
  } = $props()

  let held = $state.raw(Palette.closed)
  let width = $state(0)
  let height = $state(0)

  const place = $derived(
    Palette.placed(held, { width, height }, { width: window.innerWidth, height: window.innerHeight }),
  )

  const point = (event: PointerEvent): void => {
    held = Palette.pointed(held, { x: event.clientX, y: event.clientY }, event.buttons !== 0)
  }

  // Not through Svelte, which skips a handler of a stopped event.
  $effect(() => {
    const types = ['pointermove', 'pointerdown', 'pointerup'] as const
    for (const type of types) window.addEventListener(type, point, true)
    return () => {
      for (const type of types) window.removeEventListener(type, point, true)
    }
  })

  const shortcut = (event: KeyboardEvent): boolean =>
    event.key.toLowerCase() === 'p' && (event.metaKey || event.ctrlKey)

  // Prevented, or the print dialog opens.
  const open = (event: KeyboardEvent): void => {
    if (!shortcut(event)) return
    event.preventDefault()
    held = Palette.held(held, { repeat: event.repeat })
  }

  // macOS reports no key release while Command is down.
  const close = (event: KeyboardEvent): void => {
    if (['p', 'P', 'Meta', 'Control'].includes(event.key)) held = Palette.released(held)
  }
</script>

<svelte:window
  onkeydown={open}
  onkeyup={close}
  onblur={() => (held = Palette.released(held))}
/>

{#if place}
  <ul
    class="box"
    role="listbox"
    aria-label="Tools"
    bind:offsetWidth={width}
    bind:offsetHeight={height}
    style:left="{place.x}px"
    style:top="{place.y}px"
  >
    {#each entries as name (name)}
      <li role="option" aria-selected={name === current} onpointermove={() => onequip(name)}>
        {name}
      </li>
    {/each}
  </ul>
{/if}

<style>
  ul {
    position: fixed;
    z-index: 5;
    min-width: 8em;
  }
</style>
