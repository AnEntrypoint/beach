# Glasswater, static port

Plain ES modules and WebGPU, served as files by GitHub Pages from the root of main. No build step, no dependencies.

Porting into the bevy multiplayer game (constraints, state classes, bad-network design): read `docs/PORTING.md` first. The target network benchmark is `docs/NETWORK.md`.

## Layout

- `game/` is the game: WGSL lives in each module's `shader` string. `passes`, `buffers` and `textures` exports describe the frame.
- `runtime/link.js` assembles one WGSL module per pass from the declarations that pass reaches. `runtime/gpu.js` owns buffers, textures, pipelines and the frame. `runtime/input.js` owns keys, pointer, touch, gamepad and buttons.
- `runtime/main.js` runs input, game logic and audio on the page. `runtime/renderer.js` drives the GPU, inside `runtime/worker.js` when the browser allows, reached through `runtime/remote.js`. Workers ignore import maps, so game code imports by relative path.
- `runtime/basis.js` loads KTX2 textures and `runtime/plants.js` unpacks the plant model. `runtime/bake.js` generates the textures on the GPU (`?assets=generated`, which also builds the plants from their generators). `vendor/` holds the Basis transcoder. `tools/` rebuilds the small, KTX2 and packed plant assets; the `.glb` in `game/cdn` is its input and is not fetched.
- `runtime/settings.js` holds the tuning values the Spawn project kept in its `.yml` files.

## Contract the shaders rely on

- Declarations are shared by name across all shader strings; two different declarations of one name are an error.
- A pass whose `target` is a buffer calls `f(old, i, dt)` for every element, writing a second copy that then becomes current. Inside that pass `name_previous` is the current copy.
- A pass with `count` calls `f(i)`, or dispatches the function itself when it declares `@compute`.
- A pass whose `target` is a texture runs `f(Pixel)` over it. The `surface` target is the canvas and is sRGB encoded on the way out.
- Passes run in list order, then the frame layout from `wideFrame.js` (mouse) or `phoneFrame.js` (touch).
- Browsers validate WGSL more strictly than Spawn's compiler did: convert integer vector arguments explicitly, avoid reserved words (`from`, `active`, `self`, `ref`, `patch`, `pass`, `shared`), and parenthesise mixed `&&` and `||`.

## Wide renderer (`game/wide.js`)

- No ray march: `meshVertexGW` fills a camera-centred polar grid of `highB` heights, `meshVertGW` rasterises it (indexed, reversed depth) into `hitMapGW` (rgba32float; x = ray distance, 0 = sky; yz = slope, used only outside the simulation window) and `beachGW` shades it. Every consumer of `hitMapGW` must treat x <= 0 as a miss.
- The grid's azimuth step is snapped to the world so vertices do not swim when the camera turns. The projection must match `viewRay`; `bough.js` uses the same one.
- Static sand tone (canopy shade, ridge, ripple patch and bend, dune) is cached in `groundMapGW`, 512x512 at 8 texels a metre, toroidal and tagged with its world cell; only newly exposed cells are computed.
- Ripple slopes and foam lace are tiles generated in `game/paint.js` (a texture spec with `paint` and `extent` in `gpu.js`). The foam lace channel is rank-equalised so a threshold of 1 - fill covers a fraction fill of the area.
- Foam and ripples are one material with one velocity field: `carryFoamGW` keeps one velocity per 1.1 m node from the water velocity, pushed ahead where depth falls away along the flow (front and crest rules averaged along the shore and between neighbours, so the front does not change speed in patches), and integrates two offsets from it in `foamCarryGW`: ripples (slots 0..9215) and foam lace (`.zw` of slots 9216 up), which runs ahead at up to twice the speed going shoreward and below water speed on the backwash, relaxing harder where stretched. Dry nodes freeze, so stranded foam does not slide. Never add a second velocity, a second lace layer, a time-scrolled or timer-phased pattern, or a timer-driven ripple forcing: still water translates nothing.
- No large-scale or world-static noise may gate or multiply foam mass or coverage, or displace its mass lookup: moving foam passing through it pops in and out in big spots (removed: patchy lace threshold, patchy deposit, raft keep mask, eddy stir, mass lookup warp). Only the small lace warp in `foamLayGW`, which travels with the foam, is allowed; a warp that folds draws concentric contour lines. Residue stays put in thin retreating water so foam strands on sand.
- Only the swell phase (`sqrt(g k)`, true wave propagation) advances with the clock, on a whole number of turns per 14400 s.
- Water uses no dither or temporal history.

## Simulation invariants

- The curl (`?curl=1`) is no separate rip: near-vertical water in the height field is reinterpreted as a curl, one continuous skin in the wide sea mesh. Its amount is one smooth function of how tall and how steep the water is, in any direction, with no switches, timers or rise tests, and zero wherever the water it moves or lands on is too shallow (sand never moves). `curlBendGW` shifts a point along the fall direction by `A (e³ - .45 (1-e)² - .3 e (1-e))`, `e` its height between trough and crest: monotonic, so a steep face becomes a C (lip forward, hollow face) and water ahead is drawn back into it. Surface coordinates stay unshifted. The phone ray march has no curl.
- `meshRowPassGW` spaces mesh rows by surface steepness (and curl amount). Evenly spaced rows cut the lip with chords that shade as flat water: pale triangles on wave faces. The row density is smoothed along the ray and its cumulative form across columns (`meshRowSpreadPassGW`), and kept to about 1:12, because columns that differ in row placement give a wavy, stair-stepped wave face.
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

- The owner judged chopping and fire naive next to the references; they stay behind `?woodcraft=1` until rebuilt. Cloth, jelly and coconuts read as test props and stay behind `?props=1`.
- The owner saw foam advance look more gridlike after 16-bit and 10-bit buffer packing, and called separate sand grain particles naive. Both were removed; do not reintroduce either without the owner asking.
- Buffer sizes in `game/front.js` must hold the element type the shaders declare on every tier: an undersized buffer raises no error, the upper rows of the grid just stop simulating.
- Foam amount lookups are bent gently and at long wavelength (`raggedGW` in `look.js`) so the foam edge does not follow grid lines.
- The owner wants the low tier to look as close to high as possible.

- The GPU is the limit; the CPU takes about 1 ms a frame.
- Quality tier: `tierGW()` in WGSL, `controls[11]` = tier, sim dt, air bank, small grid. 0 is the original picture; 1 is the default; 2 is low.
- The owner accepts differences under 5%. Compare tier 0 screenshots of `?bench=1`, `?bench=2` and `?bench=5` against the previous commit; two runs of one route are identical. Look at tiers 1 and 2 by eye.
- A texture spec with `volume` is an atlas of `edge` square slices, each with a repeated border (`pitch`), copied into a 3D texture so one filtered sample replaces two.
- A buffer pass marked `inPlace:true` writes the current copy, so its buffer is not doubled; its function must never read its own target. `strandState` lives inside `drawnSeaGW`, which nothing reads between the first wave stage and its rewrite.
- Plant data is quantised on every tier; measured difference on tier 0 is 0.00%.
- Generated textures differ from the files by 6% on sand, so files are the default.
- A pass may set `every` (per tier), `tiers`, `when`, `sim` or `indirect`. `sim` passes run on the fixed tick (60 Hz, 30 Hz on tier 2), and anything that alternates between frames has to follow that tick.
- `keepGW` holds -1 for "not sampled". `opticsSeenGW` holds the last run's wet flags and grid origin, which keeps skipped optics tiles zero. `listOpticsGW`, `markOpticsGW` and `wetOpticsGW` share one `every` cadence.
- Breakage and fire (`docs/BREAKAGE.md`): the authoritative rules are `game/breakage.js` and `game/burning.js` over `game/materials.js`, and must stay a pure function of the ordered 16-byte strike events (`node --test tests/breakage.test.mjs`). `game/world.js` owns that state (see Authority below), `game/fell.js` is host glue and `game/tumble.js` moves broken pieces (not authoritative; `walk.js` and `breakView.js` must apply the same pose transform); surfaces, flames and sound are cosmetic. The fire grid follows the stem through `fireIndex`, which `fellBurnGW` in `breakView.js` must mirror.
- Cut and fire state lives on the CPU (`game/world.js`), is keyed by plant position and is rebuilt from the saved event list. `traceBrokenGW` and `cacheBrokenGW` in `breakView.js` draw broken pieces and only run while something is cut or burning, so a calm scene pays nothing; the plant raster skips those plants.
- `bedHeight` and the shader `bed()` are both in `game/terrain.js`: the shader functions are generated from the source text of the JS ones, so keep those to `const`, `return`, f32-safe arithmetic and the WGSL built-ins they already use. `game/ground.js` re-exports `bedHeight`. `ground()` in `walk.js` adds the dug layer of `game/sand.js`. Walking collides with the plant BVH triangles (wood, stone and driftwood, not leaves) and is clamped to 1000 m by 1000 m.
- The solver prints any periodic bed detail onto the surface as straight stationary rows, so fine periodic terms in `beachBedGW` must fade out offshore.
- `drawPairGW` varies the plunge rate along the crest to tear the breaker toe. It must depend only on the donor cell, so that feed and loss stay equal, and its mean must stay near 1 or the foam left behind the bore disappears.
- The wave solver sees driftwood and rocks through `obstacleGW` in `game/terrain.js`, which repeats their footprints from `anchorGW` and the yaw that `game/placement.js` gives the drawn plants; change them together. It raises the solver bed and spray lands on top of it (`splashTopGW` in `tide.js`). `shore.y` is the true solver depth; only `columnSumGW` writes the drawn depth over an obstacle into `coastView`, interpolated from the open water around it (`floodedGW`), so a film on top never renders as thickness. Renderers read `coastView`, not `shore`.
- Test harnesses must upload `rg8unorm` textures as two channels; writing RGBA into the pore texture draws a fake dot lattice in the foam.
- Plants are rasterised, not ray traced (about 200k triangles): `plantDrawsGW` in `bough.js` culls plants and writes indirect draw arguments, `plantSeenVertGW` writes plant and triangle ids and `traceGrove` shades them. The sun map is a second raster; `sunStampGW` decides when it is redrawn and copied into `coastView`, so anything new that moves a shadow must mark it changed. No pass may bind more than 10 storage buffers (Apple's limit). Raster pass variables are bound read only.
- A pass with `raster:{color,depth,args,offset,draws,fragment}` draws indirectly from `args`; `shader` names its vertex function.
- A texture spec with `levels` carries its own mips below level 0 in the same image (`tools/make_forest.mjs` keeps alpha coverage in them).
- `tierGW()` is replaced at link time by the page's tier.
- Timing mode splits every compute step into its own pass, so its total is a little higher than normal play.
- Desktop uses KTX2 where the GPU supports BC or ASTC for rock face, leaf, sand and sky; phones, rock relief and palm bark use the originals. Textures with `later` show a flat stand-in until they arrive, except in bench mode.
- Asset names carry the sha256 of their bytes and `sw.js` caches them forever, so a changed asset needs a new name.
- A new module needs a `modulepreload` line in `index.html`; `sw.js` reads those lines to precache the code for offline play.
- `sw.js` serves code network first and falls back to the cache after a failure or 8 s. `runtime/cache.js` stores the hashed assets and transcoder from the page or the render worker, so they are kept on the first visit, before the service worker controls the page.
- The NVIDIA driver unrolls constant-trip loops and `highB` is expensive to inline, so a loop that reaches `highB` ends at `N+opaqueZeroGW()`. That is an integer zero the compiler cannot prove. Writing `min(N, x)` does not work: the known maximum still unrolls it.
## Authority

- Gameplay never reads the GPU. `game/placement.js` is the CPU twin of `groveB`, `originalB` and `anchorGW` in `terrain.js` and uploads `plantPlacedGW`, which `bough.js` draws from; change them together. It snaps the inputs of its hashes so a plant does not depend on who is looking.
- `game/world.js` is the authoritative core: events apply in (time, author, sequence) order at 60 Hz, late ones by catching one plant up or by rebuilding a shadow world within a time budget and swapping it in. Its caches must be pure functions of the state, or peers diverge.
- Optimisations of fire and carving must keep `world.hash()` unchanged: compare before and after on a dense burning grove.
- `game/cursor.js` mirrors the cursor march in `tideStep`; `game/store.js` saves the event list in the browser (`?fresh=1` ignores it).
- Strike and fire passes are `late` or `when` passes; `machine.armed()` keeps Axe and Fire off until they exist.

## Passes

- `when` passes named in the `later` option of `createMachine` compile the first time their flag appears. Without `?woodcraft=1` or a room that is the fire and felled passes.
- `coastView` is packed with no gaps and addressed by literal offsets across several modules and `bough.js`: a harness that reads it back must use 1549500 elements or fewer.
- The far forest is hemi-octahedral impostors (4x4 views per tree, colour atlas of shade, normal x/z and alpha, plus a depth atlas for parallax) that `node tools/make_forest.mjs` bakes into `game/cdn` (two sizes; paste the printed names into `textures` and the printed boxes into `FOREST_BOX_GW` and `FOREST_TOP_GW` in `game/cover.js`). Both renderers draw it: `traceCanopyGW` on wide, `pocketCanopyGW` on phone and `?quality=fast`. Cut trees by horizontal distance, never ray length, or trunks are sliced off and crowns float.
- `phoneBakeGW` must run wherever the phone renderer draws, including `?quality=fast`, where `controls[10].z` is 0.
- Not done, with reasons: separate sea, sand and sky passes (each pass clears its target, and branches already skip the work).

## Land and far view

- `reliefGW` in `game/terrain.js` and its JS twin `relief` add the inland hills to `bed()` and to `bedHeight`. Change both together. Both use an integer hash so CPU and GPU agree. The CPU side reaches `relief` through `game/ground.js`.
- Ray marches must reach `skyClearGW(v)`, not a fixed height, or hills are cut off.
- The phone ray march grows its minimum step with the step count. A fixed step runs out of steps behind a near ridge and leaves a strip of sky.

## Planet look (`game/atmosphere.js`, off by default)

- `?sky=planet` and `?curve=1` work alone or together. A module's `options.<name>` replaces same-named WGSL declarations and adds textures when that look is on; the hooks in the module's plain `shader` are the off behaviour.
- Both looks are cosmetic and client side. Only render passes may call the hooks: simulation, cursor picking, walking and collisions stay flat. Check after a change that the sim buffers hash the same with both looks on and off.
- Planet radius 63600 m. The atmosphere tables are bevy's (6360/6500 km), so one world metre is 0.1 atmosphere km. The sun is fixed at the direction `look.js` uses.
- `tools/make_sky.mjs` bakes the sky and aerial tables (ozone, multiple scattering, marched aerial perspective) for the one sun direction. Rerun it after changing the sun; the file name changes with the bytes. `SKY_EXPOSURE_GW` and `SKY_GRADE_GW` are art choices, and clouds come from the painted sky.
- The wide mesh reaches about 1100 m; the phone march continues over land with `farLandGW` (`look.js`) to `WORLD_FAR_GW`, and `game/ocean.js` draws the open sea analytically to the curved horizon. Plant and rock traces are not curved (16 mm at 45 m, 0.2 m at 160 m).
- Offsets into `coastView` are the `cv...GW` constants in `tide.js`; do not write literal indices.
- Default off: the planet sky did not clearly beat the painted one and costs slightly more per pixel; curvature moves the horizon by only a few pixels.

## Multiplayer (`?room=name`, off by default)

- `net/protocol.js` is the whole protocol, pure and clock-injected; `net/transport.js` adapts wireweave;
  `net/room.js` joins it to the game; `game/figures.js` draws the others. None of it is loaded without `?room=`, so
  these files are deliberately not preloaded in `index.html`.
- The protocol is version 2: damage and ignite events carry their 16 strike bytes, and a saved session restores through `snapshot`/`restore`.
- `tide.js` declares `netIdleGW` and `netSandGW` stubs which the `room` look in `figures.js` replaces. Remote brushes
  travel in `controls[12..27]`, filled by `front.setRoom`.
- `globalThis.beachRoom` exists only in a room: `emit('damage'|'ignite', {x, z, yaw, tilt, power})` sends an event
  without applying it locally, and `on(type, (event, {age}) => …)` replaces the default remote handling, which
  hands the sender's bytes to `fell.ingest`.
- `?room` or `?room=new` is replaced by a random link before options are read.
- Peers are untrusted and anyone who knows a room name can join it and, as with any WebRTC link, see the
  addresses of the others.
- `?relay=ws://127.0.0.1:7777` with `node tools/relay.mjs <wireweave checkout>` keeps testing off public relays.
  Never test against public relays. Without `?relay` the wireweave default public relays and STUN are used.
- `node --test --test-force-exit tests/*.test.mjs` (needs `ws` from a wireweave checkout at `../wireweave` or
  `WIREWEAVE_DIR`).
- `vendor/wireweave` and `vendor/nostr-tools` are unmodified copies, comments included; see
  `vendor/PINS.md`.

## Soft bodies

- `softStirGW` and `softHearGW` in `game/soft.js` are cosmetic: the water stubs `softStir*GW` are replaced
  only by `options.props`, and `game/softSound.js` reads `softHearGW` back for sound only.
- The towel is kept off meshes by `softHeightGW`, which samples one top height per cell over the towel's box.

## Code rules

No comments in source. Put what the code cannot say in this file.
