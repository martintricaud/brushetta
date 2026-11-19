# Brushetta

Brushetta is a playground repository in which I explore and distort the concept of a brush in the context of digital painting.

## Toolchain

The package manager is pnpm. The interface chrome's reactivity uses Svelte 5 with runes; the store contract remains in use as an interop point for external reactive sources. The utility libraries are remeda for data manipulation and runed for rune-based helpers.

Several choices are still open (stream-based reactivity, image processing, creative-coding base, math). [ROADMAP.md](ROADMAP.md) lists the candidates under review for each.

## Dependency on oldowan

The Add and Delete instruments run on [oldowan](../oldowan), a library for instrumental interaction kept in a sibling folder. It is linked, not published: `package.json` declares `"oldowan": "link:../oldowan"`, so `pnpm install` requires that repository at `../oldowan`. oldowan defines the two instruments and the machine they run on. Brushetta supplies what belongs to its interface: it finds what is under the pointer from the `data-container` and `data-element` attributes of its widgets, adapts its document to the commands the instruments send, and draws their marks and prompts.

## Development

```sh
pnpm install
pnpm dev      # start the dev server
pnpm check    # type-check (svelte-check + tsc)
pnpm build    # production build
```
