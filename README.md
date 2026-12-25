# Brushetta

Brushetta is a playground repository in which I explore and distort the concept of a brush in the context of digital painting.

## Toolchain

The package manager is pnpm. The interface chrome's reactivity uses Svelte 5 with runes; the store contract remains in use as an interop point for external reactive sources. The utility libraries are remeda for data manipulation and runed for rune-based helpers.

Several choices are still open (stream-based reactivity, image processing, creative-coding base, math). [ROADMAP.md](ROADMAP.md) lists the candidates under review for each.

## Dependency on olduvai

The Add and Delete instruments run on [olduvai](../olduvai), a library for instrumental interaction kept in a sibling folder. It is linked, not published: `package.json` declares `"olduvai": "link:../olduvai"`, so `pnpm install` requires that repository at `../olduvai`. olduvai defines the two instruments and the machine they run on. Brushetta supplies what belongs to its interface: it finds what is under the pointer from the `data-container` and `data-element` attributes of its widgets, adapts its document to the commands the instruments send, and draws their marks and prompts.

Brushetta reads olduvai's build in `../olduvai/dist`, not its sources. olduvai must therefore be built with `pnpm build` in `../olduvai` before `pnpm check`, `pnpm test`, `pnpm build` or `pnpm dev` runs in brushetta; `pnpm install` in olduvai also builds it. While `pnpm dev` runs in olduvai, it rebuilds olduvai's code in `dist/` on every save. A change to a type that olduvai exports reaches brushetta's `pnpm check` only after `pnpm build` in olduvai.

## Development

```sh
pnpm install
pnpm dev      # start the dev server
pnpm check    # type-check (svelte-check + tsc)
pnpm build    # production build
```

## Starting picture

The application opens with a picture in its first raster layer, so that every tool has pixels to act on. The file is `public/great-wave.jpg`, 1920 by 1291 pixels: Katsushika Hokusai, "Under the Wave off Kanagawa", about 1830 to 1832, from the copy of the Metropolitan Museum of Art. The work and this reproduction are in the public domain. The file comes from Wikimedia Commons, "Tsunami by hokusai 19th century.jpg".
