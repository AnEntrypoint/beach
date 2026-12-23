# Brief for implementing this work in bevy

For the agent orchestrating bevy. Paths are relative to the workspace folder: this codebase is `../beach` (AnEntrypoint/beach, live at https://anentrypoint.github.io/beach/). `../game-71` is the original Spawn clone it was ported from. Networking is `../wireweave`.

## Goal
Make bevy's planet environment as beautiful, interactive and performant as can be achieved, and keep it playable on extremely bad networks. All four are load bearing.

## Read first, in this order
1. `docs/NETWORK.md`: the measured target connection. Do not remeasure.
2. `docs/PORTING.md`: bevy's constraints, the state classes, the network design, per-feature porting, order of work, test plan.
3. `docs/BACKLOG.md`: what the beach itself still lacks.
4. `docs/BREAKAGE.md`: material-driven breakage and fire.
5. `AGENTS.md`: invariants and decisions with their reasons.

## Owner decisions
- The game moves to WebGPU. Keep the existing WebGL2 game path as a plain fallback in the same matches.
- Networking is added to the environment with wireweave. Physics stays avian.
- Do not change the network stack from how wireweave already works: its mesh, signalling, channels, wire formats and storage keys stay. Adapt the game to it, using the options it already has. Where PORTING.md section 3 proposes otherwise (star through a host, host election, new transport scheme), ignore it.
- All bevy material was made by the owner and may be copied either way.
- Visual differences under 5% are acceptable. Low quality must look as close to high as possible.
- Reject anything naive-looking. Rejected so far: particle sand grains, first tree chopping and fire, cloth and jelly placed as test props.
- Do not reduce buffer precision for water or foam: the owner saw foam advance turn gridlike.
- Destruction must be general across materials and tree species, not a tree effect.

## Water (settled design)

- There is no separate rip curl geometry. Near-vertical water is reinterpreted as a curl, scaled continuously by height and verticality.
- Surface textures (ripples, foam) follow the simulated water motion.

## What must be done in bevy, in order
1. Network first, in bevy's own code and on wireweave as it is: fix the game-level defects in PORTING.md 1.3 (orders accepted from any peer, lost order frame read as empty tick, no late join or rejoin), and send time-sensitive game traffic with the unreliable send wireweave already provides, repeating events in the game layer.
2. Shared seed and tick. Waves, wind, tide, weather and sway are pure functions of them, with a CPU form that gameplay reads and a WGSL twin for drawing.
3. Lossy transport test harness using the NETWORK.md profile (PORTING.md 7).
4. WebGPU build of the game. Then the ordered event log, snapshot and per-chunk state hashes, proven with cutting.
5. Breakage and fire as authoritative integer state; chips, smoke, flames and sound cosmetic.
6. Digging as an authoritative integer layer that walking also reads.
7. Walking and collision against those layers; floating and pushed bodies as host-owned avian bodies.
8. Visuals by value per millisecond: plants, water shading, swash and foam, cloth, jelly, then sky and curvature.

## Rules that must not break
- Authoritative state is CPU, integer or fixed point, fixed iteration order, changed only by ordered events. No GPU readback ever feeds it.
- Cosmetic GPU state can be deleted on one client without changing any other client's state, hit test or collision.
- The simulation never depends on quality tier, frame time or camera. Floating-origin rebasing is cosmetic only.
- The shallow-water sim assumes a flat plane and one straight coast. On the planet it is a small local window blended into the far ocean; that seam is the hard part.

## Traps already hit in the beach
- An undersized GPU buffer raises no error; the upper rows of the grid silently stop simulating.
- A module that touches page globals at import time fails if imported before they exist.
- Measure visuals in a real browser; headless harnesses missed both of the above.

## State of the work

Gameplay in the beach reads nothing back from the GPU: plant placement, dug sand and the dig cursor have CPU forms, and `game/world.js` is the authoritative core. Multiplayer (`?room=`) passes simulated tests only and has not run in a browser. Check `git log` and `docs/BACKLOG.md` for current status.

Check `git status` in `../bevy` first: other sessions work there.
