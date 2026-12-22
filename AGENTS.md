# Glasswater, static port

Plain ES modules and WebGPU, served as files by GitHub Pages from the root of main. No build step, no dependencies.

## Layout

- `game/` is the game: WGSL lives in each module's `shader` string. `passes`, `buffers` and `textures` exports describe the frame.
- `runtime/link.js` assembles one WGSL module per pass from the declarations that pass reaches. `runtime/gpu.js` owns buffers, textures, pipelines and the frame. `runtime/input.js` owns keys, pointer, touch, gamepad and buttons.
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
- Compare changes with `?quality=sharp&stats`, which holds the resolution still. Timing mode splits every compute step into its own pass, so its total is a little higher than normal play.
- `storeWaveGW` only records replay audits and is skipped. `bedStampGW` must keep running.
- Textures are lossless. Asset names carry the sha256 of their bytes and `sw.js` caches them forever, so a changed asset needs a new name.
- A new module needs a `modulepreload` line in `index.html`.

## Code rules

No comments in source. Put what the code cannot say in this file.
