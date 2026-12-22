# Breakage and fire

Opt in with `?woodcraft=1`. Off by default. One material table drives chopping, splitting, falling and burning for plants, rock and driftwood.

## Files

| File | Holds | Kind |
|---|---|---|
| `game/materials.js` | the material table | data, authoritative |
| `game/breakage.js` | damage grid, strikes, cracks, splits, support, 16-byte strike event, state hash | authoritative, ports to Rust |
| `game/burning.js` | fire grid: heat, fuel, moisture, char | authoritative, ports to Rust |
| `game/fell.js` | aiming, events in, launching pieces, spread between plants, upload | host glue |
| `game/tumble.js` | rigid bodies for broken pieces: hinge, stump, ground impulses, sleep | host physics (Avian in bevy) |
| `game/breakView.js` | fracture surfaces, interior shading, char | cosmetic WGSL |
| `game/fireView.js` | analytic flames, embers, soot, sparks, smoke, coals, firelight, chips | cosmetic WGSL |
| `game/breakSound.js` | generated strike, break, crash and crackle sounds | cosmetic |
| `tests/breakage.test.mjs`, `tests/tumble.test.mjs` | two runs of one event list give one hash; a felled trunk comes to rest (`node --test`) | test |

## Model

A body is a source mesh, a grid of damage and a set of pieces.

- **Grid.** Each cell stores two integers in millimetres: how far inside the original shape it is, and how far it has been cut away. A trunk grid is 24 x 48 x 24 cells around the blow and leans with the trunk (about 14 mm across, 38 mm along). Rock has a coarse grid over the whole boulder and a fine one around the first blow. At most two grids per body. A body lying down (wider than twice its height, so driftwood) is treated like rock for gridding and support, keeps its wood grain along the log, and bucks into two when repeated blows cut deep enough.
- **Pieces.** A piece is the source shape kept on one side of up to three split planes. Pieces share the grid, so a piece is breakable by the same rules as its source. At most four per body.
- **Blow.** An event gives point, direction and energy. Depth follows energy over toughness, adjusted for moisture and for striking along or across the grain.
  - Fibrous materials take a wedge: flat V faces that deepen where you actually strike. A blow along the grain also opens a crack in the grain plane. A lying or fallen log is instead cracked across the grain until it bucks, at a rate set by `across` blows and `along` strength.
  - Other materials take a rounded scoop and grow a crack. The plane comes from the blow, a seeded lean and the material's cleavage. When a conchoidal body splits, the larger part is split again on a second seeded plane, so rock gives three fragments.
- **Support.** After each blow, and every second while burning, each horizontal slice of the rooted piece is checked: remaining section modulus and area against the material's holding fraction, raised by wind toward the weak side and lowered by char. The weakest failing slice splits the piece. It falls toward the missing side. A trunk that burns without ever being struck gets its grid at the most charred height once that level is almost fully charred.
- **Fracture surface.** Seed plus event. Splinters (fibrous, across grain), ripples round the impact (brittle), streaks (split along grain). Displacement is evaluated on the GPU only; both pieces use the same function, so they fit.

### Material table

`density, toughness, along, across, brittle, fibrous, moisture, flammability, ignition, fuel, hold` plus colours, ring spacing, rays, palm fibre bundles and cleavage grain. Entries: coconut palm, sea almond hardwood, pine, soft stalk, driftwood, granite, basalt, glass or shell. `materialOf(variant)` assigns them to what grows on this beach: pine, basalt and glass are in the table but nothing on the beach uses them, so they are exercised only by the test (pine, glass) or not at all (basalt).

Every physical field is read: `density` paces charring and sets how far a piece sinks into sand, `along` sets how fast a log bucks, `fuel` sets how long a cell burns, `brittle` and `fibrous` also set bounce and ground friction.

The holding fraction is a game calibration, not a stress calculation. No newtons or pascals are computed.

## Fire

Each plant gets an 8 x 16 x 8 fire grid that follows its stem (a curve fitted through three heights) with columns narrow at the stem and wide out in the crown. Fuel comes from where triangles are; leaf cells are dry, light and quick. Every 200 ms, in integers: heat moves to neighbours (mostly up, then downwind), wet cells spend heat drying first, dry cells above ignition burn fuel, make heat and add char, everything cools. Char darkens the surface, removes leaves and weakens the section. Burning blocks radiate to neighbouring plants downwind.

Burn times are set for play: a lit palm cell is visibly black after about half a minute, and a palm falls after a little over two minutes.

The picture is separate and has no simulation: `traceFlameGW` draws, from the burning blocks and their clusters, leaning tapering flame tongues torn by rising noise, velocity-stretched embers with their own heat, dark spinning soot flakes, spark bursts, smoke puffs that start fire-lit and fade to pale grey, coals, a halo and a warm ground light that trunks shadow. One flicker clock (`flickerAt` in `fell.js`) drives flames, embers, light and crackle. `docs/FIRE_REFERENCE.md` was used as inspiration. A ray-marched volume was compared in frame sequences and dropped: it merged the flames into one bright wall and cost a simulation pass.

## Broken pieces

Each piece is a rigid body over points from its own mesh. A felled trunk turns about a hinge at the edge of the break until it has tipped about 34 degrees, then lets go; the stump pushes it away, the sand stops it with friction and a little bounce, and it sleeps when still. Rock and bucked halves are kicked apart. Buried parts of a boulder keep their starting depth. Pieces collide as capsules with each other, with standing plants (soft stalks excepted) and with rocks, so a trunk can rest leaning on a neighbour. A fallen crown bends its fronds: the trace moves leaf vertices so they droop, stop at the sand and spring once after landing. In bevy these become Avian bodies; this file is not part of the authoritative core.

## Authoritative and cosmetic

| Authoritative | Cosmetic |
|---|---|
| material table, strike events, grid, cracks, split planes, fire grid | surface displacement and shading, chips, flames, smoke, embers, light, frond bending, sound |

A strike is 16 bytes: body id u32, point 3 x i16 mm, direction 3 x i8, energy u8, tick u16. The beach applies every strike through this encoding (`aimStrike`, then `world.apply` in `game/world.js`). A lost or late event only needs resending; damage is a pure function of the ordered event list for one body.

Bodies in motion should not be lockstep: in the bevy game the host simulates them with Avian and sends state, as `docs/PORTING.md` class B. The split event carries what a client needs to build the same two colliders.

### Not yet safe for lockstep

- The source triangles are floats quantised to millimetres. They come from a generator that uses float maths. A port must ship or generate the integer mesh identically.
- `spans` uses float division, and square roots go through `Math.sqrt`. Both are IEEE exact on one build; a Rust port must do the same operations in the same order, or switch to integer versions.
- Fire cell world positions are derived from float transforms and from the falling pose.
- Spread between plants goes in sorted id order; the cap of 24 damaged or heated plants is first come, first kept, in that order.
- Falling poses are floats and decide where later fire and strikes land on a fallen piece. A network game must send the pose with the split, as class B state.
- Wind is a constant. It should come from the shared wind field.
- Late join: replay the event list, or send grids (110 KB raw per grid, mostly unchanged cells; compression not measured).

## Cost

Calm scene: no extra passes run. While something is damaged or burning, `traceBrokenGW` and `cacheBrokenGW` trace only the damaged plants (their own list of piece boxes, then each plant's hierarchy, skipping nodes cut away by the piece planes) and `traceGrove` skips them and starts at their depth. Until those two pipelines have run once, damaged plants keep their undamaged look.

Measured on an RTX 3060 Laptop through Dawn, 960 x 540, tier 1, with other GPU jobs running on the machine, so treat every figure as an upper bound:

| What | Figure |
|---|---|
| `traceBrokenGW`, one notched trunk / felled tree close up (frond bending on) | 2.7 / 5.7 ms |
| `cacheBrokenGW` | 0.3 to 0.7 ms |
| flame pass, two bushes burning | 1.6 ms |
| cold shader compile of the damaged-plant passes | not measured since the split |
| strike, CPU, median on a synthetic palm (measured before the latest rule changes) | under 1 ms |
| memory | 1.0 MB breakage buffer, one full-size rgba16float depth and colour texture |

The first strike on a body voxelises its mesh and can hitch for tens of milliseconds. A felled tree close up is still too expensive for phones.

## Unproven or naive

- No browser or phone run. Verified only through Dawn headless. Sounds were never listened to.
- The damaged-plant and flame shaders compile in the background after start; Axe and Fire stay dimmed until they are ready.
- Notch faces are flat-lit compared with real cut wood when seen straight on; facets are shading, not geometry.
- Flame tongues are thin against a bright sky, and firelight on sand is faint in daylight.
- Rock breaks on two planes into three parts at most. There is no shatter into many small fragments, and a thin middle slab can result.
- Capsule collision is coarse: leaves and spreading branches are not solid, and a sleeping piece does not wake when its support leaves.
- Crowns have no structure: branches do not break on their own.
- Walking collision ignores notch detail below triangle size.

## Sources looked at

Read, or read in part: Müller, Chentanez, Kim 2013, real-time dynamic fracture with VACD (pattern at impact, flood fill for islands), matthias-research.github.io/pages/publications/fractureSG2013.pdf. Li et al. 2025, strand-based branch breaking (splinters from fibres), cs.purdue.edu/homes/bbenes/papers/Li25Sigg.pdf. Liu et al. 2024, FlameForge (voxel pyrolysis, char insulation; offline, 1.1 s a frame at 30³), arxiv.org/html/2412.16735v1. Gustafsson 2026, Teardown multiplayer (fixed-point destruction as reliable ordered commands, transforms unreliable), blog.voxagon.se/2026/03/13/teardown-multiplayer.html.

Abstract only: Hädrich et al. 2020, interactive wood fracture; Pirk et al. 2017, interactive wood combustion; Hädrich et al. 2021, Fire in Paradise.

No source found for making conchoidal surfaces; the ripple function here is our own and unvalidated.

## Next steps that cross areas

1. Order the damaged-plant hierarchy front to back; it is the main cost left in the felled close-up.
2. One shared wind from the world code for fire and support.
3. Integer mesh source for plants and rocks, shared by walking, breaking and rendering.
