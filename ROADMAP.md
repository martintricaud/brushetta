# ROADMAP

This file records Brushetta's toolchain choices: first the settled ones, then the canvas model that constrains the rest, then one section per open choice with its candidates. All versions and maintenance claims are current as of August 2026.

## Settled choices

pnpm is the package manager. Svelte 5 with runes handles the interface chrome's reactivity; the store contract remains a supported interop point, since Svelte subscribes to any object whose `subscribe` method returns an unsubscribe function or an object with an `unsubscribe` method, and `svelte/store` exports `fromStore` and `toStore` to bridge such objects into runes. The utility libraries are remeda for data manipulation and runed for rune-based helpers; both are installed.

## Canvas model

The canvas will be a process stepped in time: the image keeps evolving during and after a stroke. The update rules will be invented freely; simulating physical media (fluid dynamics, pigment diffusion) is out of scope for now. Two constraints on the choices below follow from this model. First, whatever transforms the canvas must run every frame over the full pixel field, so per-frame throughput matters more than operation breadth. Second, a brush's effect must depend only on a bounded window of recent input, never on the whole stroke history, so that per-frame cost stays constant as a stroke grows.

## Stream reactivity

This choice is currently open. Pointer input and the frame clock are values over time; composing them calls for a stream library. The requirements are FP-style composition, Svelte 5 interop, and active maintenance. Sizes below are measured on a representative import set of each library, minified and gzipped.

| Library | Last release | Composition style | Size | Svelte interop |
|---|---|---|---|---|
| RxJS 7 | 7.8.2, Feb 2025 (9.0 beta Aug 2026) | pipe with free-function operators | 6.2 KB | store contract satisfied directly |
| @thi.ng/rstream | 9.5.12, Jul 2026 | free constructors, transducer operators | 4.3 KB | one-line adapter (`subscribe` requires a `{ next }` object) |
| wonka | 6.3.6, Mar 2026 | curried free functions with pipe | 0.9 KB | small adapter; no built-in frame or pointer sources |

RxJS is the safe pick: it is the only candidate whose observables satisfy the store contract with no adapter, its `fromEvent`, `animationFrames` and `switchMap` cover pointer capture and frame stepping directly, and the v9 beta (rebuilt on the WICG native Observable) shows the project has a future. One interop nuance: a plain Observable feeds `undefined` until its first emission, while a BehaviorSubject emits synchronously. @thi.ng/rstream is the strongest alternative: its `fromRAF` and `sync` (synchronized joins over several inputs) map directly onto a time-stepped canvas, and its transducers compose outside streams too. wonka wins only if minimalism outranks operator breadth. most/core, kefir, xstream and the callbag ecosystem have had no release since 2020-2022 and are excluded on maintenance alone. Effect's Stream module is maintained and thoroughly FP but carries a runtime of roughly 100 KB gzipped, which pays off only if the whole app adopts Effect.

## Image processing

This choice is currently open. The canvas model requires transforming the full pixel field every frame: a 2048 x 2048 RGBA buffer is about 17 MB, and 60 fps leaves about 16 ms per frame. Against that budget the surveyed options split cleanly.

| Option | Runs on | Last release | API style | Per-frame capable at 1-2k | Payload (gzip) |
|---|---|---|---|---|---|
| photon (`@silvia-odwyer/photon`) | CPU WASM | 0.3.3, May 2025 | free functions over an image value (mutating) | no | 0.67 MB |
| wasm-vips | CPU WASM, threads and SIMD | 0.0.18, Jun 2026 | chained immutable pipeline, batch evaluation | no | 1.98 MB |
| @imagemagick/magick-wasm | CPU WASM | 0.0.42, Aug 2026 | imperative read-transform-write | no | 5.12 MB |
| OpenCV.js | CPU WASM | 5.0.0 repack, Jun 2026 | imperative Mat objects, manual memory | no at this resolution | roughly 13 MB |
| WebGL fragment passes | GPU | browser API | shader pass per step | yes, proven | none (regl wrapper adds 87 KB) |
| WebGPU compute passes | GPU | browser API | compute pass per step | yes, best fit | none (TypeGPU adds roughly 100 KB) |

Every WASM image library surveyed is architected for one-shot decode-transform-encode work, and each frame would additionally pay a copy into and out of WASM memory. Per-frame full-canvas processing therefore belongs on the GPU, where the standard architecture steps the field by rendering between two textures that swap roles each pass. This is compatible with the FP preference: a shader pass is a pure function from input textures to output textures, and wrappers make pass composition data-driven (regl for WebGL, in maintenance mode; TypeGPU for WebGPU, active, 0.12.0 in Aug 2026). WebGPU is the better target for arbitrary update rules, because compute passes read and write arbitrary texels, but covered roughly 70% of browsers as of January 2026; WebGL runs everywhere and its two-texture architecture is proven at interactive rates. photon keeps a side role as the one library with the right API shape, usable for one-shot whole-image effects such as an export filter. A custom Rust-to-WASM kernel remains an option for brush-local CPU logic beside the GPU field processing.

## Creative-coding base

This choice is currently open. The question is whether a sketch or rendering library should sit under the canvas, or whether the app should drive the browser APIs directly with the math layer underneath.

| Library | Last release | Rendering | Loop control |
|---|---|---|---|
| p5.js 2.x | 2.3.2, Jul 2026 | Canvas2D, WebGL; WebGPU as experimental add-on | owns the loop; `noLoop()` and `redraw()` allow external driving |
| q5.js | 4.7.5, Jul 2026 | Canvas2D or WebGPU | same sketch model as p5 |
| Pixi.js v8 | 8.19.0, Jun 2026 | WebGL and WebGPU | ticker optional; `render()` callable from an external loop |
| paper.js | 0.12.18, Jul 2024 | Canvas2D vector scene graph | `view.update()` callable externally |
| pts, two.js | 2024-2025 | Canvas2D/SVG vector models | manual update possible |

p5.js 2.x is in good health (ES modules, `async setup`, shaders written in JS, experimental WebGPU add-on) but it is a sketch framework: it wants the loop, the input events and the asset lifecycle that the Svelte shell already owns, and its pixel access copies the full canvas through `ImageData`. q5.js delivers the same model at a seventh of the size with WebGPU as its default renderer, but it has a single maintainer and an LGPLv3 license. Pixi.js v8 is the one surveyed library that behaves as an engine: the app hands it a canvas, the ticker is optional, and its texture pipeline can receive a simulation buffer. paper.js has been unmaintained since mid-2024; pts and two.js are vector-scene models without a pixel pipeline. The realistic shortlist is Pixi v8 as the GPU engine, or no base library at all with rendering done directly against Canvas2D or WebGPU. This choice couples to the image-processing one: if the canvas lives in GPU textures, the base must either be that GPU pipeline or stay out of its way.

## Math and matrices

This choice is currently open. The requirement is FP-style composability: free functions over plain arrays or typed arrays, no method chaining as the primary API.

| Library | Last release | API style | Maintenance |
|---|---|---|---|
| @thi.ng/vectors, @thi.ng/matrices | Jul 2026 | free functions, out-parameter first, strided support | active, weekly releases, single primary maintainer |
| wgpu-matrix | 3.4.2, Feb 2026 | free functions, optional destination last | active |
| gl-matrix | 3.4.4, Aug 2025 | namespaced free functions, out-parameter first | stable, frozen; the v4 beta has stalled since 2024 |
| ndarray, ndarray-ops | 2020 | strided views, free whole-buffer operations | unmaintained |

@thi.ng/vectors and @thi.ng/matrices match the requirement most closely: roughly 900 free functions over anything array-like, an out-parameter convention that permits both in-place and immutable-style use, strided-vector support that maps directly onto pixel and particle buffers, and about 15 KB gzipped with per-function tree-shaking. The caveat is the single primary maintainer. Choosing thi.ng here and @thi.ng/rstream for streams would keep one idiom, transducers and free functions, across both layers. wgpu-matrix is a modernized gl-matrix with current maintenance and WebGPU conventions, a good middle pick if thi.ng's breadth is unneeded. gl-matrix v3 is stable but limited to fixed 2 to 4 dimensional graphics math. ndarray with ndarray-ops has exactly the right shape for whole-buffer operations over an `ImageData` view but has been unmaintained for years, so it can serve as frozen infrastructure at most. mathjs fails the fit on runtime dispatch overhead, a nested-array data model and weight (roughly 630 KB minified); vectorious is class-centric and dormant.
