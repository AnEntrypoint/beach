# Improvement backlog

Owner instruction, 2026-12-22: implement every item before further testing. Each line is open unless marked. Owner constraints: visual differences under 5% are fine; nothing naive; no reduced-precision buffers; no sand grain particles; extremely bad networks (docs/NETWORK.md); portable to bevy (docs/PORTING.md).

## Water, sand, foam (wave 1: water)
W1 DONE. Gas coverage is read with a quadratic B-spline (`gasSmoothGW`), which removes the scallops; photo +0.07 ms at 1280x720 tier 1. The dot lattice was a test-harness artifact (RGBA uploaded into the rg8 pore texture), not in the game. Wide renderer only. Phone foam now uses the same smooth gas read.
W2 DONE for beach rocks and logs: their footprints raise the wave-solver bed (`obstacleGW`), and water overtops them when deeper. Spray parcels now land on top of them (`splashTopGW`). The phone renderer reads the same solver buffers as the wide one, so it shows the raised water; not checked in a phone render near a flooded rock.
W3 DONE. Drift was faces leaving the window edge; over 2400 frames it is now 0.0005 m3 (was 0.025).
W4 DONE mostly: the far-field comb rows are gone; a few long coherent streaks remain near big waves. Offshore short waves now use a warped fetch and short-crested envelopes. The thin rows left in the mid field are in the simulated surface itself: they stay with all analytic ripples and the far swell switched off, and wider normal filtering or warping the slope lookup barely changes them.
W5 DONE. Submerged dug or piled sand creeps back slowly (0.01 m in a minute on a 0.45 m pit, on top of wave reshaping), deeper strata (shell hash, dark laminae, packed base) show in pits and hold steeper walls, and water launches off ledges and over rocks (`spillGW`). The natural beach has almost no such drop, so waterfalls show only where one is dug or flooded over. Water pouring over a steep ledge now draws as falling white cords (`cascadeGW`, wide renderer, within 60 m), checked in a test pit while it filled; a full pit is calm water.
W6 DONE, measured: 185 m3 lifted over 1100 ticks, imbalance 0.00001 m3, nothing created by the depth clamp.
W7 DONE. The low tier clamped its tick to 5 ms and ran at 90% speed; offshore surface RMS difference from tier 0 is now 0.002-0.007 m (was 0.017-0.149). Time-averaged offshore foam is within 10% across tiers.
W8 DONE: edge-adaptive upscale in `runtime/present.js`, output up to devicePixelRatio 2, render scale starts at 1 and climbs only while frames are on time. PSNR about the same as before (+0.1 dB at half size), edges sharper; the pass costs 0.39 ms against 0.07 at 1280x720. Not measured in a browser or on a phone.
W9 DONE: tiers 1 and 2 trace the sea hit at .707 per side again, with the edge-aware upsample; `traceSeaGW` 0.94 to 0.48 ms in the sand view, mean pixel difference under 1%.

## Planet and world (wave 1: planet)
P1 DONE. Hills behind the dune line (to 13.9 m, shared by bed() and walk ground() through game/terrain.js; CPU/GPU differ by at most 0.055 mm over 65536 points) and per-tile offsets for plants, scrub and driftwood.
P2 DONE as level of detail, no streaming: terrain, grass, forest and sea are procedural. Meshed plants near, ray-traced tree crowns beyond (game/cover.js), filtered analytic sea to the horizon. Land beyond 320 m is marched coarsely to 1100 m (`farLandGW`, about 0.15 ms of photo at 960x540); forest hides most of it. No mesh distance levels: the meshed-plant trace costs 1.1 ms at 960x540 inland and far crowns already stand behind the plant window.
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
B3 DONE. Charred wood reads black with alligator plates; seams glow only while hot.
B4 Burning palm falls after about 25 s, far too fast.
B5 DONE for notch walls: faceted blade cuts, straight fibres, depth and facing shading. Splinter shape not changed in this pass.
B6 DONE. The flame volume was replaced by stateless analytic flames: licking tongues per burning block, embers, soot flakes, crackle sparks, smoke puffs, coals, halo and flickering ground light with trunk shadows, all on one flicker clock and drawn for every cluster. Flame pass 1.6 ms (two bushes burning) and no simulation pass, against 2.0 ms trace plus 0.9 ms volume step for one cluster before (960x540, tier 1, Dawn).
B7 DONE for driftwood cut ends (warm fresh wood against the grey skin, readable at 4 m). Log strength and rock splitting not changed in this pass.
B8 Falling is hand-written rotation; late shader compile can delay effects after the first blow. The delay is DONE: Axe and Fire stay dimmed until the felled and fire passes are ready (about 9 s on a cold Dawn shader cache, 0.05 s warm), so no blow lands unseen.
B9 DONE. Damaged plants are traced by their own passes (`traceBrokenGW`, `cacheBrokenGW`); the grove shader only skips them. One notched palm: 6.6 ms `traceFelledGW` before, 2.7 ms extra pass now (calm grove about 3.2 ms). Felled palm close up: trace 11.0 ms before, 9.9 ms now including frond bending, so the close felled view is still expensive.
B10 DONE. Pieces collide with each other, with standing plants (soft stalks excepted) and with rocks. Fronds of a fallen crown droop and spring once on landing; lower fronds rest on the sand, upper ones still arch (cosmetic).

## Multiplayer and authority (wave 2, after breakage)
M1 DONE. Plant placement and transforms (game/placement.js), dug sand (game/sand.js, game/ground.js) and the dig cursor (game/cursor.js) are computed on the CPU and read back from nothing; drawing, walking, breakage and fire share them. No gameplay code reads water. Measured: 0.21 ms CPU a frame; 106 of 146 plants within 3.8 cm of the old GPU positions; the 40 understory plants were re-jittered once so their place no longer depends on the viewer; cursor within 6 cm of the drawn sand. Wave erosion and slumping stay cosmetic and do not move `ground()`.
M2 DONE: the authoritative core (game/world.js) steps at a fixed 60 Hz from shared room time and seeds breakage from the room name; arrival order and frame rate do not change its hash (tests/world.test.mjs). Falling poses are floats from `Math.sin` and friends: two different browser engines are not proven bit-equal.
M3 DONE: events apply in (time, author, sequence) order and carry the 16 strike bytes, so peers never re-aim; a late joiner replays a fire to its true age. The same replay work made fire about 45 times cheaper with identical state: 90 s with 18 burning plants 120-158 s to 2.9 s of CPU, longest step 1.8-3.2 s to 0.12 s.
M4 Half DONE: `?room` or `?room=new` makes a random 26-character link, the badge copies it, and names under 16 characters are flagged. Peers still see network addresses: that is inherent in a WebRTC mesh, and hiding it needs a TURN relay server and a change to the network stack, which the owner ruled out.
M5 DONE: the event list is saved in the browser (per room, up to 4000 events) and replayed on load, silently; `?fresh=1` starts over.
M6 DONE: vendored from wireweave 1fddcbb; vendor/xstate removed. Mesh, signalling, channels and formats unchanged.

## Soft bodies and sound (wave 2)
S7 DONE (`?props=1`). Towel self-collision: a dropped sheet ends with 145 edge-through-triangle crossings and no vertex pair under 1.5 cm, against 2450 and 380 without. Meshes: a top-height field (64x64 rays over the towel, rebuilt when it moves or every 30 ticks) holds cloth that lands on a plant, rock or log; after 15 s, 2 of 243 and 2 of 46 towel vertices over two meshes are more than 8 mm inside (worst 37 mm), against 128-142 of 143-157 and 33-37 of 33-37 before. It settles to a mean 0.05-0.07 m/s on the branching log (one flap keeps creeping) and 0.01 m/s on the other. It is one height per cell, so cloth does not pass under an overhang it started above. Props: driftwood rack with rope lashings and pegs, draped towel, fluted jelly on a sawn stump, two half-sunk coconuts.
S8 DONE. Cloth, jelly and coconuts push the wave solver, drive capillary ripples, leave a wake and lay splash and wake foam. Ripple height RMS around a floating coconut 2.8-4.3 mm, against 1.6-1.8 mm without. The bodies are cosmetic: nothing they do reaches authoritative state.
S9 DONE: synthesised flap, rustle, slap, wobble, knock on sand, wood and nut, roll and splash (`game/softVoices.js`, `game/softSound.js`), driven by a GPU readback that only feeds sound. Checked by waveform statistics and a mock audio context; not listened to and not run in a browser.

## Architecture (wave 2, after all current work)
A1 Partly DONE (the CPU authoritative simulation core, M1 and M2); the other candidates are open. Rewrite freely where better: the owner allows any part to be rewritten. Candidates: a CPU authoritative simulation core separate from cosmetic GPU rendering (M1, M2), one module system instead of same-name declaration replacement and string patching, splitting the oversized shaders, and replacing Spawn-era naming and globals.

## Not possible or ruled out
Hardware ray tracing (the browser does not offer it). WebGL2 fallback in the beach (not worth it; bevy keeps its own).
