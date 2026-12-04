<script lang="ts">
  import type { ChoiceControl } from '../control'
  import { paintLevels } from '../surface'

  let { control }: { control: ChoiceControl } = $props()

  const value = $derived(control.value)
  const pictures = $derived(control.pictures)
  const text = $derived(control.options.find(([option]) => option === $value)?.[1] ?? '')

  let button = $state<HTMLButtonElement>()
  let list = $state<HTMLElement>()
  let chosen = $state<HTMLCanvasElement>()
  let open = $state(false)

  // At each emission: a picture can change while its option stays chosen.
  $effect(() => {
    const shown = chosen
    const all = pictures
    if (shown === undefined || all === undefined) return
    const watching = control.value.subscribe((option) => {
      const levels = all.of(option)
      if (levels !== undefined) paintLevels(shown, levels)
    })
    return () => void watching.unsubscribe()
  })

  // Before it shows.
  const place = (event: ToggleEvent): void => {
    open = event.newState === 'open'
    const from = button?.getBoundingClientRect()
    if (!open || from === undefined || list === undefined) return
    list.style.left = `${from.left}px`
    list.style.top = `${from.bottom + 2}px`
  }

  const pick = (option: string): void => {
    control.choose(option)
    list?.hidePopover()
  }

  const thumbnail = (canvas: HTMLCanvasElement, option: string): void => {
    const levels = pictures?.of(option)
    if (levels !== undefined) paintLevels(canvas, levels)
  }
</script>

<!-- No native select: each browser draws that list its own way. -->
<div class="row">
  {control.label}
  <button
    type="button"
    class="chosen"
    bind:this={button}
    aria-haspopup="listbox"
    aria-expanded={open}
    onclick={() => list?.togglePopover()}
  >
    <!-- A button is not a reliable flex container in every browser. -->
    <span class="item">
      {#if pictures}
        <canvas bind:this={chosen} class="picture" width={pictures.side} height={pictures.side}
        ></canvas>
      {/if}
      <span>{text}</span>
      <span aria-hidden="true">▾</span>
    </span>
  </button>
  <div
    class="box options"
    class:pictured={pictures !== undefined}
    role="listbox"
    aria-label={control.label}
    popover="auto"
    bind:this={list}
    onbeforetoggle={place}
  >
    {#if open}
      {#each control.options as [option, label] (option)}
        <button
          type="button"
          role="option"
          aria-selected={option === $value}
          onclick={() => pick(option)}
        >
          <span class="item">
            {#if pictures}
              <canvas
                class="picture"
                width={pictures.side}
                height={pictures.side}
                use:thumbnail={option}
              ></canvas>
            {/if}
            <span>{label}</span>
          </span>
        </button>
      {/each}
    {/if}
  </div>
</div>

<style>
  .row {
    display: contents;
  }

  .chosen {
    justify-self: start;
  }

  .item {
    display: flex;
    align-items: center;
    gap: 0.5em;
  }

  canvas {
    display: block;
    flex: none;
    width: 48px;
    height: 48px;
  }

  /* Every size is stated. */
  .options {
    position: fixed;
    inset: auto;
    margin: 0;
    box-sizing: border-box;
    width: 12em;
    height: auto;
    overflow: visible;
    grid-template-columns: 100%;
    gap: 0.1em;
  }

  .options.pictured {
    width: calc(3 * 7em + 2 * 0.25em + 2 * var(--pad) + 2px);
    grid-template-columns: repeat(3, 7em);
    gap: 0.25em;
  }

  .options:popover-open {
    display: grid;
  }

  .options button {
    box-sizing: border-box;
    width: 100%;
  }

  .pictured .item {
    flex-direction: column;
    gap: 0.1em;
  }
</style>
