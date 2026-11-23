<script lang="ts">
  import { refused } from '../container'
  import { toStore } from '../streams'
  import { typeState } from '../type'

  const typed = toStore(typeState)
  const wrong = toStore(refused)
</script>

<div
  class="box"
  aria-invalid={$wrong}
  style:left="{$typed.x + 14}px"
  style:top="{$typed.y + 14}px"
>
  {#if $typed.text === ''}<span>Type</span>{:else}{$typed.text}{/if}
</div>

<style>
  /* Beside the pointer, above everything else; a press goes through it. */
  div {
    position: fixed;
    z-index: 5;
    padding: 2px 4px;
    white-space: pre;
    pointer-events: none;
  }

  span {
    color: GrayText;
  }
</style>
