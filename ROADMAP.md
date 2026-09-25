# ROADMAP

This file records Brushetta's toolchain choices: first the settled ones, then the canvas model that constrains the rest, then one section per library choice, each marked settled or open, with its candidates. All versions and maintenance claims are current as of August 2026.

## Settled choices

pnpm is the package manager. Svelte 5 with runes handles the interface chrome's reactivity; the store contract remains a supported interop point, since Svelte subscribes to any object whose `subscribe` method returns an unsubscribe function or an object with an `unsubscribe` method, and `svelte/store` exports `fromStore` and `toStore` to bridge such objects into runes. The utility libraries are remeda for data manipulation and runed for rune-based helpers. The math layer is settled on `@thi.ng/vectors` and `@thi.ng/matrices`; the Math and matrices section records the evidence. The stream layer is settled on `@thi.ng/rstream` with `@thi.ng/transducers`; the Stream reactivity section records the evidence. Outline tracing for shapes that have no parametric outline is settled on `@thi.ng/geom-isoline`; the Contour tracing section records the evidence. All eight packages are installed.

## Canvas model

The canvas will be a process stepped in time: the image keeps evolving during and after a stroke. The update rules will be invented freely; simulating physical media (fluid dynamics, pigment diffusion) is out of scope for now. Two constraints on the choices below follow from this model. First, whatever transforms the canvas must run every frame over the full pixel field, so per-frame throughput matters more than operation breadth. Second, a brush's effect must depend only on a bounded window of recent input, never on the whole stroke history, so that per-frame cost stays constant as a stroke grows.

## Stream reactivity

This choice is settled on `@thi.ng/rstream`, with `@thi.ng/transducers` supplying its operators. Both packages are installed. Pointer input and the frame clock are values over time, and composing them calls for a stream library. The requirements were FP-style composition, Svelte 5 interop, and active maintenance. Sizes below are measured on a representative import set of each library, minified and gzipped.

| Library | Last release | Composition style | Size | Svelte interop |
|---|---|---|---|---|
| RxJS 7 | 7.8.2, Feb 2025 (9.0 beta Aug 2026) | pipe with free-function operators | 6.2 KB | store contract satisfied directly |
| @thi.ng/rstream | 9.5.12, Jul 2026 | free constructors, transducer operators | 4.3 KB | one-line adapter (`subscribe` requires a `{ next }` object) |
| Effect (Stream module) | 3.22.1, Jul 2026 | pipe with curried combinators, on the Effect fiber runtime | 103.5 KB | no store contract; a bridge must run fibers and push into rune state or a store |

Three candidates were reviewed. @thi.ng/rstream was chosen on three grounds: its transducers share the free-function idiom of the settled math layer and run outside streams too; its dataflow graph is explicit (named nodes, dynamic `sync` joins), which suits a brush engine whose wiring is a designed artifact; and its cached-last-value semantics match the store contract's shape. Its `fromRAF` and `sync` (synchronized joins over several inputs) map directly onto a time-stepped canvas, and with the math layer already settled on thi.ng (Settled choices above) it keeps one idiom, free functions and transducers, across both layers.

RxJS was the lowest-friction candidate: it is the only one whose observables satisfy the store contract with no adapter, its `fromEvent`, `animationFrames` and `switchMap` cover pointer capture and frame stepping directly, and the v9 beta (rebuilt on the WICG native Observable) shows the project has a future. One interop nuance would have applied: a plain Observable feeds `undefined` until its first emission, while a BehaviorSubject emits synchronously. Effect was the heaviest and most powerful candidate: typed errors, resource safety and structured concurrency alongside its Stream module, at a measured cost of roughly 100 KB gzipped for a minimal pipeline. Adopting Effect would decide the app's architecture, not only its stream library, since it would own application state and logic with Svelte reduced to rendering runes that mirror the runtime; that architecture question stays open and settling the stream layer does not close it. The review also set aside wonka (maintained and under 1 KB, but too few operators), and most/core, kefir, xstream and the callbag ecosystem (no release since 2020-2022).

A local probe against version 9.5.12 (Node, August 2026) confirmed the behaviors the app depends on before any code was written. `stream`, `reactive`, `sync`, `fromRAF`, `fromEvent` and `fromDOMEvent` exist and behave as assumed, `sync` joins named inputs and accepts inputs added and removed at runtime, a subscription is an object carrying `unsubscribe()`, and transducer composition works through `.transform()`. Two usage rules follow. Every subscriber must be an object with a `next` method, because rstream silently ignores a bare callback. Every long-lived stream must be created with `closeOut: "never"`, because the default mode closes a stream once its last subscriber leaves, which would kill the input streams the first time the wiring is swapped.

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

Backend selection per client is automatic: `navigator.gpu` plus a successful `requestAdapter()` call at startup decides whether the client has WebGPU, and Pixi v8 ships exactly this switch. Detection does not produce the second implementation, though: each update rule needs WGSL for WebGPU and GLSL for WebGL, either hand-written twice or compiled from one source (three.js's TSL node language targets both; naga and tint transpile WGSL to GLSL at build time). The current lean is to target WebGPU only and keep pass composition backend-agnostic, meaning each pass is a pure step from input textures to output textures and the composition lives in app code, so that a later WebGL port stays a bounded job. This sub-choice remains open.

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

This choice is settled on `@thi.ng/vectors` and `@thi.ng/matrices`. The requirement was FP-style composability: free functions over plain arrays or typed arrays, no method chaining as the primary API. thi.ng matches it most closely (roughly 900 free functions over anything array-like, an out-parameter convention that permits both in-place and immutable-style use, strided-vector support, about 15 KB gzipped with per-function tree-shaking), and a local benchmark (Node 24, Apple M1 Pro, August 2026) against gl-matrix, wgpu-matrix and hand-written loops confirmed the performance is acceptable. The caveat that remains is the single primary maintainer.

| Library | Last release | API style | Maintenance |
|---|---|---|---|
| @thi.ng/vectors, @thi.ng/matrices | Jul 2026 | free functions, out-parameter first, strided support | active, weekly releases, single primary maintainer |
| wgpu-matrix | 3.4.2, Feb 2026 | free functions, optional destination last | active |
| gl-matrix | 3.4.4, Aug 2025 | namespaced free functions, out-parameter first | stable, frozen; the v4 beta has stalled since 2024 |
| ndarray, ndarray-ops | 2020 | strided views, free whole-buffer operations | unmaintained |

The benchmark's numbers: on the brush-local hot path thi.ng runs at 1.0 to 1.24 times gl-matrix's cost for add, dot and multiply-add, 2.6 to 4.3 times for normalize and matrix-vector transforms, and 7.1 times for mat4 by mat4 (153 ns against 22 ns); at brush-event volumes (hundreds to tens of thousands of calls per frame) every measured operation fits the frame budget with a large margin. Zero-copy use is verified: the same functions accept plain arrays, typed arrays and subarray views over a shared backing buffer, and write in place; plain JS arrays are slightly faster than Float32Array inside the small ops.

Three usage rules follow from the measurements. Small-vector calls must stay out of per-pixel loops. A CPU full-field pass must use either a flat hand-written loop or the strided function family (`maddS4` and relatives, measured at 1.2 times a flat loop), never per-pixel subarray views (15 times) or the generic whole-buffer ops (20 times). If a mat4 chain ever turns hot, that one operation should be hand-rolled or borrowed from gl-matrix, which stays the fallback for single hot operations. Immutable style (a fresh output array per call) costs about 13 ns per operation: affordable per brush event, too expensive per pixel.

`@thi.ng/pixel` (7.5.37, active) is a candidate container layer between CPU buffers and GPU textures: typed pixel buffers over flat typed arrays, a format system with conversions, blitting, and ImageData/canvas interop in both directions. A `FloatBuffer`'s `.data` feeds `writeTexture` directly and is a valid target for the vector ops above; its own per-pixel iteration measured about 9 times a flat loop, so it must serve as container and conversion, never as the compute path. It is not installed; it becomes relevant when the CPU-side buffer work starts.

Of the rejected candidates: wgpu-matrix is a modernized gl-matrix with current maintenance, ndarray with ndarray-ops has the right shape but has been unmaintained for years, mathjs fails the fit on runtime dispatch overhead and weight, and vectorious is class-centric and dormant.

## Contour tracing

This choice is settled on `@thi.ng/geom-isoline`, installed at 2.1.233. A shape defined by a distance field or by a raster carries no parametric outline, so its outline must be traced: sample the shape over a grid, then extract the contour at the zero threshold. The package supplies exactly that. `isolines(src, w, h, iso, scale?)` is a generator yielding one point array per contour, and `setBorder(src, w, h, val)` writes a value into the grid's border cells. Both were verified by unpacking the published tarball and running them, not read from documentation. The package adds no new name to the dependency tree below itself: its three dependencies, `@thi.ng/api`, `@thi.ng/transducers` and `@thi.ng/vectors`, were already installed. `@thi.ng/geom` was considered for the same job and rejected, because a shape that carries its own traced rings leaves it nothing to do.

Measurements, on Node 24 and an Apple M1 Pro class machine in September 2026:

| What was measured | Cost |
|---|---|
| Tracing a 256 x 256 field into one ring of about 1000 points | 6.5 ms, paid once when the shape value is built |
| Rebuilding that ring's `points` attribute, a string of about 40 000 characters | 102.5 µs per render |
| Emitting the same string unchanged and rewriting only the `transform` attribute | 0.1 µs per render |

Three usage rules follow from the measurements and from the tracing itself.

A ring must be traced once in unit space and placed by an SVG transform, never rebuilt per frame. Rebuilding costs a thousand times what emitting the constant string costs, and the browser must additionally diff and reparse the 40 000 characters every frame. The placement therefore lives in one short attribute, `translate(cx cy) scale(s)`.

A traced outline element must carry `vector-effect="non-scaling-stroke"`, because that same transform would otherwise scale the stroke with the geometry. This was verified by hit-testing in the running app: under `scale(150)` a 3-pixel stroke renders 450 pixels wide without the attribute, and a point 50 pixels inside the geometric edge still hits the element.

Two properties of the returned coordinates bind the caller. First, `setBorder` forces the grid's border cells outside so that every contour closes inside the grid, which pulls a shape reaching the edge of unit space inward by half a grid cell: at resolution 256 a shape touching `|x| = 1` traces to 0.996. That half cell is 0.004 of unit space, which is 0.8 pixels at scale 200 and 2 pixels at the maximum scale of 512; raising the resolution is the lever, and it costs load time rather than frame time. Second, `isolines` returns each vertex offset by half a cell, in the range `[0.5, res - 0.5]`; the mapping back to unit space subtracts that offset, because keeping it would translate every ring by half a cell on both axes instead of shrinking it. A contour that stays clear of the border is otherwise accurate: a circle of radius 0.5 traced at resolution 128 comes back within 0.0002 of its radius.
