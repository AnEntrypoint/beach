# Improvement backlog

Owner instruction, 2026-12-22: implement every item before further testing. Each line is open unless marked. Owner constraints: visual differences under 5% are fine; nothing naive; no reduced-precision buffers; no sand grain particles; extremely bad networks (docs/NETWORK.md); portable to bevy (docs/PORTING.md).

## Water, sand, foam (wave 1: water)
W1 DONE. Gas coverage is read with a quadratic B-spline (`gasSmoothGW`), which removes the scallops; photo +0.07 ms at 1280x720 tier 1. The dot lattice was a test-harness artifact (RGBA uploaded into the rg8 pore texture), not in the game. Wide renderer only.
W2 DONE for beach rocks and logs: their footprints raise the wave-solver bed (`obstacleGW`), and water overtops them when deeper. Spray parcels and the phone renderer still ignore them.
W3 DONE. Drift was faces leaving the window edge; over 2400 frames it is now 0.0005 m3 (was 0.025).
W4 DONE mostly: the far-field comb rows are gone; a few long coherent streaks remain near big waves.
W5 DONE. Submerged dug or piled sand creeps back slowly (0.01 m in a minute on a 0.45 m pit, on top of wave reshaping), deeper strata (shell hash, dark laminae, packed base) show in pits and hold steeper walls, and water launches off ledges and over rocks (`spillGW`). The natural beach has almost no such drop, so waterfalls show only where one is dug or flooded over.
W6 DONE, measured: 185 m3 lifted over 1100 ticks, imbalance 0.00001 m3, nothing created by the depth clamp.
W7 DONE. The low tier clamped its tick to 5 ms and ran at 90% speed; offshore surface RMS difference from tier 0 is now 0.002-0.007 m (was 0.017-0.149). Time-averaged offshore foam is within 10% across tiers.
W8 DONE: edge-adaptive upscale in `runtime/present.js`, output up to devicePixelRatio 2, render scale starts at 1 and climbs only while frames are on time. PSNR about the same as before (+0.1 dB at half size), edges sharper; the pass costs 0.39 ms against 0.07 at 1280x720. Not measured in a browser or on a phone.
W9 DONE: tiers 1 and 2 trace the sea hit at .707 per side again, with the edge-aware upsample; `traceSeaGW` 0.94 to 0.48 ms in the sand view, mean pixel difference under 1%.

## Planet and world (wave 1: planet)
P1 DONE. Hills behind the dune line (to 13.9 m, shared by bed() and walk ground() through game/terrain.js; CPU/GPU differ by at most 0.055 mm over 65536 points) and per-tile offsets for plants, scrub and driftwood.
P2 DONE as level of detail, no streaming: terrain, grass, forest and sea are procedural. Meshed plants near, ray-traced tree crowns beyond (game/cover.js), filtered analytic sea to the horizon. Land is marched to 320 m, so hills farther than that do not show.
P3 DONE in ?sky=planet (still off by default): tools/make_sky.mjs bakes ozone, multiple scattering and marched aerial perspective; adds 0.1 to 0.35 ms to photo at 1280x720 on an RTX 3060 laptop.
P4 DONE for the sea and far forest (analytic curved sea past the march; crowns bent). Plant and rock traces skipped: the drop is 1.6 cm at 45 m and 20 cm at 160 m, at most about 1.3 px at 1080p, and tracing it would bend every mesh intersection.
P5 DONE. game/ocean.js: swell octaves filtered by pixel footprint, sky reflection, sun glint, whitecaps, blended from the simulated window.
P6 DONE on the wide renderer (grass plus far crowns in forest: 2.1 ms at tier 1, 4.7 ms at tier 0, 1280x720, RTX 3060 laptop; crowns are traced at lower size and depth-tested at full size). Skipped on the phone renderer: it gets the ground materials but no blades or crowns, as the pass is too costly there.
P7 DONE. Sand, grass, soil with leaf litter and rock on steep slopes from bevy textures, on both renderers.

## Speed, loading, code (wave 1: speed)
S1 Done: `photo` compile 44 to 29 s and 30 to 18 s in two paired runs on a loaded machine (Dawn, RTX 3060, no shader cache; pixel output matches), fire and felled passes compile only when needed, textures download while shaders compile. Not measured in a browser.
S2 Done: coastView compacted by 3,392,128 bytes (12%), simulation state and pixels identical. The other large buffers match their highest index at full precision.
S3 Done: textures load alongside compilation, assets are cached from the first visit with retries, code is precached and served offline. Checked with a mocked service worker, not in a browser.
S4 Done: unused WGSL functions removed. Kept the .glb, which is the input of `tools/pack_plants.py`.
S5 Done: the phone bake returned a flat level 0 without touch, so the desktop stand-in and `?quality=fast` lost the terrain and waves. Touch phone output was already correct.
S6 Never measured on a real phone, integrated GPU, Safari or Firefox (needs hardware).

## Breakage and fire (running)
B1 Material-driven breakage for wood species, rock and others (docs/BREAKAGE.md).
B2 Fire by fuel, moisture and wind with convincing flames and smoke.

Still naive after the first pass (running):
B3 Charred wood never reads black.
B4 Burning palm falls after about 25 s, far too fast.
B5 Notch walls flat and blotchy; splinters a uniform comb.
B6 Flames are soft puffs close up.
B7 Driftwood ends dark and small, log breaks too easily; rock splits on one plane.
B8 Falling is hand-written rotation; late shader compile can delay effects after the first blow.

## Multiplayer and authority (wave 2, after breakage)
M1 Authoritative state on the CPU: plant transforms, sand edits, water gameplay reads; no GPU readback for gameplay.
M2 Fixed shared tick and seed; quality tier and frame time never change simulation.
M3 Late-join fires start at the wrong age; simultaneous strikes apply in arrival order.
M4 Room names are guessable; peers see network addresses.
M5 Cut and burn state is lost on reload.
M6 Replace vendored wireweave and drop xstate once the wireweave change lands.

## Soft bodies and sound (wave 2)
S7 Towel has no self-collision and sinks into meshes; props are placed like test objects.
S8 Soft bodies do not disturb the water.
S9 No generated sound for cloth, jelly, coconuts.

## Architecture (wave 2, after all current work)
A1 Rewrite freely where better: the owner allows any part to be rewritten. Candidates: a CPU authoritative simulation core separate from cosmetic GPU rendering (M1, M2), one module system instead of same-name declaration replacement and string patching, splitting the oversized shaders, and replacing Spawn-era naming and globals.

## Not possible or ruled out
Hardware ray tracing (the browser does not offer it). WebGL2 fallback in the beach (not worth it; bevy keeps its own).
