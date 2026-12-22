# Glasswater, static port

Plain ES modules and WebGPU, served as files by GitHub Pages from the root of main. No build step, no dependencies.

## Layout

- `game/` is the game: WGSL lives in each module's `shader` string. `passes`, `buffers` and `textures` exports describe the frame.
- `runtime/link.js` assembles one WGSL module per pass from the declarations that pass reaches. `runtime/gpu.js` owns buffers, textures, pipelines and the frame. `runtime/input.js` owns keys, pointer, touch, gamepad and buttons.
- `runtime/main.js` runs input, game logic and audio on the page. `runtime/renderer.js` drives the GPU, inside `runtime/worker.js` when the browser allows, reached through `runtime/remote.js`. Workers ignore import maps, so game code imports by relative path.
- `runtime/basis.js` loads KTX2 textures and unpacks the plant model. `vendor/` holds the Basis transcoder. `tools/` rebuilds the small, KTX2 and packed plant assets; the `.glb` in `game/cdn` is its input and is not fetched.
- `runtime/settings.js` holds the tuning values the Spawn project kept in its `.yml` files.

## Contract the shaders rely on

- Declarations are shared by name across all shader strings; two different declarations of one name are an error.
- A pass whose `target` is a buffer calls `f(old, i, dt)` for every element, writing a second copy that then becomes current. Inside that pass `name_previous` is the current copy.
- A pass with `count` calls `f(i)`, or dispatches the function itself when it declares `@compute`.
- A pass whose `target` is a texture runs `f(Pixel)` over it. The `surface` target is the canvas and is sRGB encoded on the way out.
- Passes run in list order, then the frame layout from `wideFrame.js` (mouse) or `phoneFrame.js` (touch).
- Browsers validate WGSL more strictly than Spawn's compiler did: convert integer vector arguments explicitly, avoid reserved words (`from`, `active`, `self`, `ref`, `patch`, `pass`, `shared`), and parenthesise mixed `&&` and `||`.

## Simulation invariants

- Only the offshore boundary is forced; the bed steers the bore inland, and no crest is seeded on the beach.
- Exchanges between neighbouring columns are pairwise equal and opposite, so mass and momentum are conserved.
- A level lake stays still on a slope (hydrostatic reconstruction in `faceSW`).
- The near grid is world addressed: walking changes which cells are active, not their slots.
- Foam and bubbles keep their own material clock; never multiply absolute time by a changing rate.
- No stochastic alpha, dither or temporal history in the water shading.
- Scratch buffers are reused between stages in pass order, so reordering passes corrupts them.

## Checking a change

Serve the folder, open it in a WebGPU browser and watch the console: every shader error is reported with its pass name and source line. Then look at the sea for half a minute, dig, build, reset, and walk.

## Performance

- The GPU is the limit; the CPU takes about 1 ms a frame. `photo` and `traceSeaGW` cost the most.
- Quality tier: `tierGW()` in WGSL, `controls[11]` = tier, sim dt, air bank, small grid. 0 is the original picture and must stay pixel-identical; 1 is the default; 2 is low.
- Check tier 0 with a screenshot diff of `?bench=1`, `?bench=2` and `?bench=5` against the previous commit; two runs of one route are identical. Look at tiers 1 and 2 by eye.
- A pass may set `every` (per tier), `tiers`, `when`, `sim` or `indirect`. `sim` passes run on the fixed tick (60 Hz, 30 Hz on tier 2), and anything that alternates between frames has to follow that tick.
- `keepGW` holds -1 for "not sampled". `opticsSeenGW` holds the last run's wet flags and grid origin, which keeps skipped optics tiles zero. `listOpticsGW`, `markOpticsGW` and `wetOpticsGW` share one `every` cadence.
- Plant wind is stepped on tiers 1 and 2 and traced pixels are reused between steps. Anything new that changes the plant image must be added to `stampGroveGW`.
- The sea trace on tiers 1 and 2 starts from a coarse pass and the previous frame's distance. The latter is the one exception to "no temporal history": it only seeds the search.
- `photo` takes about 19 s to compile on a cold shader cache, so on desktop the phone renderer stands in (`standIn` passes) while the `late` passes compile. Bench mode waits for the real ones.
- `tierGW()` is replaced at link time by the page's tier.
- Timing mode splits every compute step into its own pass, so its total is a little higher than normal play.
- Tier 0 uses the original textures; tiers 1 and 2 use KTX2 where the GPU supports BC or ASTC. Textures with `later` show a flat stand-in until they arrive, except in bench mode.
- Asset names carry the sha256 of their bytes and `sw.js` caches them forever, so a changed asset needs a new name.
- A new module needs a `modulepreload` line in `index.html`.
- Not done, with reasons: separate sea, sand and sky passes (each pass clears its target, and branches already skip the work); quantised plant vertices and packed simulation buffers (both would change tier 0).

## Code rules

No comments in source. Put what the code cannot say in this file.
