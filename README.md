# Brushetta

Brushetta is a playground repository in which I explore and distort the concept of a brush in the context of digital painting.

## Toolchain

The package manager is pnpm. The interface chrome's reactivity uses Svelte 5 with runes; the store contract remains in use as an interop point for external reactive sources. The utility libraries are remeda for data manipulation and runed for rune-based helpers.

Several choices are still open (stream-based reactivity, image processing, creative-coding base, math). [ROADMAP.md](ROADMAP.md) lists the candidates under review for each.

## Development

```sh
pnpm install
pnpm dev      # start the dev server
pnpm check    # type-check (svelte-check + tsc)
pnpm build    # production build
```
