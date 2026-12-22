# Porting the beach into bevy under bad networks

Written 2026-12-22 from reading both trees. Nothing here was run, built or measured by the author.
Paths starting `bevy:` are relative to the AnEntrypoint/bevy checkout (HEAD 23866c5 when read, being edited by others).
Paths starting `beach:` are relative to this repo (uncommitted work in progress when read).

Tags: **[M]** a measurement recorded in a repo, cited. **[C]** computed here from code constants.
**[E]** estimate or judgement, not measured. **[U]** unverified claim or untested idea.

## 0. The one requirement

Network games must stay playable when the network is very bad (latency, jitter, loss, disconnects, low
bandwidth), while the world stays as alive and realistic as the GPU allows. Three rules follow:

1. **The environment never waits for the network.** Anything that can be a function of (seed, tick) is one.
2. **Send causes, never effects.** A dig is 12 bytes; the sand it moves is never sent.
3. **Late is normal.** Every effect can start late and catch up; nothing stalls, nothing snaps.

The target network is measured in [NETWORK.md](NETWORK.md) (`tools/net_bench.sh`): idle p50 0.26 to 0.43 s, saturated p50 1.75 s and p95 5 s, loss 3 to 9%, about 1 to 2 Mbit/s. Where a budget or test below assumes better, NETWORK.md wins. Do not remeasure unless the target changes.

## 1. What bevy does today (verified by reading, not by running)

### 1.1 Two separate programs
| | Environment | Multiplayer |
|---|---|---|
| Where | `bevy:wasm-viewer`, `src/planet_*` | `bevy:wasm-game`, `src/shell`, `crates/engine` |
| Renderer | `webgpu` + `webgl2` features (`wasm-viewer/Cargo.toml`) | `webgl2` only (`wasm-game/Cargo.toml`, `wasm-rts` forces `Backends::GL`) |
| Netcode | none | host-run orders over wireweave |
| Physics | Avian, 60 Hz, gated | integer 16.16 sim, 16 Hz, no Avian authority |

**The beach cannot run in the networked game as it is: WebGL2 has no compute shaders or storage buffers.**
Decided: the game moves to WebGPU, with the WebGL2 path kept as the fallback (section 9.1).

### 1.2 Transport, topology, authority
- WebRTC data channels, signalled through a Nostr relay (`web/shell/net.mjs`, `web/vendor/wireweave/src/data.js`).
- Every peer in a room connects to every other (mesh). "Host" is only a role chosen by `?role=host`.
- The game uses only the **reliable ordered** channel (`send`/`broadcast`). An unreliable unordered channel
  (`maxRetransmits: 0`) exists as `sendUnreliable` and is unused.
- `net.mjs` passes `iceServers: []`. `[] || ICE_SERVERS` keeps the empty list, so **no STUN and no TURN**:
  peers behind typical NATs cannot connect. [U] (not tried).
- Host: validates seat and ownership (`src/shell/rules.rs` `host_accept`), ticks, then each tick sends
  `Orders{tick}` (also when empty) and `Hash{tick}` (`src/shell/plugin.rs` `match_tick`).
- Client: ticks only when an `Orders` frame arrives, filling gaps with empty ticks. No input delay
  buffer, prediction, rollback or interpolation. A command shows after a round trip plus up to 62.5 ms.
- Hash mismatch only increments a counter. There is no repair.
- Frames: `[kind u8][tick u64][body]`, order 18 B (`src/net/frames.rs`). `Snapshot` and `Delta` kinds
  exist and the match loop ignores them. `web/bridge/interest.mjs` has radius interest and deltas; the
  wasm game does not use it.
- Wireweave fragments at 16000 B (`frame.js`); presence heartbeat 30 s, expiry 300 s; disconnect grace
  8 s; reconnect backoff 2..30 s, six attempts.

### 1.3 Defects that matter on bad networks (from code reading, all [U] at runtime)
1. A client applies `Orders` from **any** peer, and clients broadcast their own orders to the whole mesh.
   With two or more clients one client's request can be simulated by another as host truth.
2. `send` returns false on a closed channel and nothing retries. A lost `Orders` frame is later filled
   with an empty tick: silent divergence.
3. Late join and rejoin do not work: a joiner starts at tick 0 and fills history with empty ticks. No
   state serialisation was found in `crates/engine/src/{seam,replay}.rs`.
4. Identity is a new key each load (`auth.generateKey`) and `net.mjs` gives a reconnecting key a new
   peer number, so the seat is lost.
5. `PEER_GONE_TAG`/`PEER_BACK_TAG` are handled but no sender was found in Rust or the game page.
6. No host migration. Reliable ordered delivery stalls every later tick behind one lost packet.

### 1.4 Determinism
- Avian 0.8, `parry-f32`, `enhanced-determinism` (libm inside Avian only). State hash is FNV-1a over f32
  bits (`AGENTS.md`, `wasm-avian/src/lib.rs`).
- `det` compares two runs **in one process**; that is not a cross-platform proof.
- The moba sim is 16.16 fixed point with integer sqrt (`crates/engine/src/fixed.rs`) and a full-state
  FNV hash (`hash.rs`). This is the right model for world layers.
- Planet code uses platform `sin`/`cos` (`src/globe.rs`). Native and wasm libm may differ in bits [U].
- Tick rates differ: shell 16 Hz (`src/shell/plugin.rs`), planet viewer 60 Hz, Avian bench and witness 64 Hz.

### 1.5 Physics, space, time
- Sleeping and island sleeping are disabled in `bench.rs` and in witness configurations. The planet
  viewer keeps Avian's sleeping, skips the step when nothing can collide, and solves a single ball on
  ground directly (`src/planet_lod/physics_gate.rs`).
- Terrain colliders are heightfields (`planet_lod/collider.rs`). No collider was found in `src/planet_veg`:
  nothing collides with plants or rocks.
- Planet radius 63,600 m (`globe.rs` `DEFAULT_RADIUS`). Floating origin in f64 rebases every 1000 m
  (`planet_lod/origin.rs`). [C] f32 spacing at 63.6 km is about 4 mm.
- Ocean: `water.wgsl` driven by a per-client f32 clock summed from frame time (`planet_water/surface.rs`
  `tick_clock`), so two players see different waves. CPU `sea_height` exists only under `#[cfg(test)]`
  (`planet_water/waves.rs`): **no gameplay code can ask where the water is.**

### 1.6 Budgets and gates
| Item | Value | Source |
|---|---|---|
| Host tick, 10 clients | mean 4.57 ms, max 39.5 ms, p99 at most 28 ms, budget 62.5 ms | [M] `docs/BEVY_HOST_TICK_P99.md` |
| Bytes per client | 473-492 B/s, gate 1510 B/s | [M] same; gate `scripts/bridge-fanout-check.cjs` |
| Planet frame, 960x540 | p50 16.7-27 ms, p99 33-48 ms | [M] `docs/PLANET_FRAME_TIME.md` |
| Planet CPU budget | within 1 ms of idle p99, no frame over twice it (idle not measured) | `docs/planet-parity.md`, same |
| Wasm gzip budget | wasm 14.1 MB, trees 6.6, terrain 1.7 | `scripts/wasm-size-budget.json` |

The planet is already over a 60 fps frame at the tail. Beach effects must replace work or be tiered.
CI (`.github/workflows`): native check and tests, planet tests on lavapipe, wasm checks, game and Avian
browser witnesses, wasm size. New shaders must be in `src/planet_shader_keys.txt`
(`scripts/check-shader-keys.sh`). No source comments (`AGENTS.md`).

### 1.7 Where documents and code disagree
- `bevy:README.md` names lightyear 0.31 and leafwing, client prediction, rollback, `server` and `client`
  commands. No such dependency is in any manifest or `Cargo.lock`, and `src/main.rs` has no such commands.
- `scripts/verify.sh` still runs `server` and `client`.
- README describes a network scene with sleeping disabled; that scene is not in the tree.
- README says the wasm viewer omits Avian; `wasm-viewer/Cargo.toml` includes it.

## 2. The rule: which state is which

| Class | Definition | May come from GPU | Network cost |
|---|---|---|---|
| **K clock** | pure function of (world seed, tick, place) | yes, for drawing | 0 B |
| **A authoritative** | integer or fixed-point CPU state, changed only by ordered events, hashed | never | events |
| **B body** | Avian dynamic body, host owned | never | state of awake bodies |
| **C cosmetic** | anything else | yes | 0 B |

**The test for C:** delete it on one client; no other client's state, hash, event, hit test or collision
may change. A GPU readback never enters K, A or B. C may *read* K, A and B.

Consequences:
- K that gameplay samples (water height, wind) has a CPU form using the `libm` crate or integer tables,
  and a WGSL twin. CPU is truth; a test bounds the difference. GPU float only has to look right.
- A uses the engine's fixed point, iterates in a fixed order, uses no `HashMap` iteration, no
  `Time::delta`, no thread-order reduction.
- Authoritative positions are planet or chart coordinates (i32 fixed point), never floating-origin
  relative. A rebase is a C operation. Avian authority must run in a per-region frame independent of any
  camera, or two cameras give two sets of f32 bits. [U] check what frame `GlobeBody` simulates in today.

## 3. Network design that fits the requirement

Proposal. None of it exists yet unless section 1 says so.

**Owner decision, 2026-12-22: the network stack stays as wireweave already works.** Section 3.1's star through a host, host election and any transport change below wireweave are not to be done. What remains usable is game-layer only: packet budgets, redundancy of events, shared time, prediction, join and interest handling.

### 3.1 Topology and authority
- **Star for data, mesh for survival.** Game traffic goes only to and from the host (`send_to`); other
  links stay open with heartbeats so a new host is already connected. Fixes defect 1 together with
  "accept tick frames only from the current host id and epoch".
- Every peer runs the whole A simulation, so **any peer can become host** with no state transfer.
- Bodies (B): **host simulates and replicates state**; clients interpolate. Do not roll Avian back: no
  restore of its contact cache exists here. A and hero movement stay input-replayed and hashed.

### 3.2 Transport
- Ticks, events and body states on the **unreliable** channel. Snapshots and lobby on the reliable one.
- Every packet fits one datagram (at most about 1150 B; set wireweave `mtu`). With no retransmits a
  fragmented message needs every part: [C] 14 parts at 20% loss arrive 4% of the time.
- **Redundancy instead of retransmission.** Each packet carries all unacknowledged events, newest first,
  repeated at send numbers 0, 1, 3, 7 after creation, then every 8th until acked. Ids are (actor, seq),
  so duplicates are harmless.
- **Watermark:** "complete through tick T". Silence is information: below T, a tick with no event had none.
- Client uplink uses the same scheme. The host stamps each accepted event with an apply tick.
- ICE: supply STUN and own TURN servers. TURN over TCP brings stalls back; use it last. Use several relays.

### 3.3 Packet and byte budgets
Layout [E]: header 24 B (kind, epoch, tick u32, watermark, ack, 8 B hash), event 12 B (kind, actor, seq
u16, tick delta u8, x and z i24, param u8), body record 16 B (id, quantised position, quaternion
smallest-three, velocity). Datagram overhead taken as 85 B (IP, UDP, DTLS, SCTP) [E].

Downstream per client, [C] from that layout, room load of 20 events/s and 4 copies [E]:

| Profile | Send rate | Events | Awake bodies | Payload | On the wire |
|---|---|---|---|---|---|
| good | 16 Hz | 960 B/s | 16 at 16 Hz = 4.1 KB/s | 5.4 KB/s | 6.8 KB/s |
| lossy | 16 Hz | 960 B/s | 8 at 8 Hz = 1.0 KB/s | 2.4 KB/s | 3.7 KB/s |
| thin (16 kbit/s) | 6 Hz | 960 B/s | 4 at 3 Hz = 0.2 KB/s | 1.3 KB/s | 1.8 KB/s |
| idle world, asleep | 4 Hz | 0 | 0 | 0.1 KB/s | 0.4 KB/s |

Host upstream is that times the client count. The fan-out gate is 1510 B/s of payload: only thin and idle
pass it today, so the body budget needs its own gate. For comparison, today's empty tick is
[C] 28 B per 62.5 ms = 448 B/s payload, about 3 KB/s on the wire if not bundled [E].

**Degrade ladder**, driven by measured loss, RTT and send backlog (`bufferedAmount`, never read today):
body rate, then body interest radius, then send rate. Events and watermark are never dropped. The
environment (K) and cosmetics (C) are untouched: the world looks the same on a bad link.

### 3.4 Time
- One integer tick. World time = tick / Hz from a u64; shaders get it wrapped to a period every wave term
  divides, to keep f32 precision.
- Sync: ping and pong on the unreliable channel; keep the offset from the lowest-RTT sample of the last
  32; correct by running the clock at most 5% fast or slow; step only on first join.
- Client keeps two clocks: **confirmed** (A, stays behind by p95 jitter) and **predicted** (own hero, K,
  C). K draws at the predicted tick with sub-tick fraction. Replace `tick_clock`'s frame-time sum.
- Run A at 16 Hz (existing); interpolate visuals. Sand and fire may step every Nth tick.

### 3.5 Feedback without lies
- Act at once in C, confirm in A, correct by physics rather than by jumping.
- Dig: draw a **ghost delta** keyed (actor, seq) on top of authoritative sand. Confirm: fade into it
  over 200 ms. Refuse or timeout: the ghost slumps back.
- Chop: shake and chips now; the fall begins at the confirmed tick. Its pose is a function of
  (tick - cut tick), so a late client plays it faster until caught up, with nothing further sent.
- Ignite: sparks now, flame on confirmation, burn level from the event's age.
- Push: move a visual proxy now; blend to the host state with a critically damped spring.
- Own hero: predict with the same integer `move_unit` for that one unit, replay unconfirmed orders over
  the confirmed state, decay the visual error. Do not predict others; extrapolate 100 ms then hold. [U]

### 3.6 Join, rejoin, repair
- Persist the key so a seat survives reload.
- Snapshot = engine arrays plus sparse world layers (only non-default chunks and plants) plus body list,
  tagged with tick and hash; sent on the reliable channel in chunks with per-chunk hashes; resumable.
  [E] 500 changed plants at 8 B = 4 KB; a 32x32 i16 sand chunk 2 KB raw, far less run-length coded.
- While it downloads, the joiner already sees sea, sky, weather and terrain (K): no loading screen.
- Cheap first version: replay the host's recorded order frames. [E] at the measured 4.57 ms per tick a
  10-minute match takes about 44 s, so snapshots are needed eventually.
- Repair: hash **per chunk and per subsystem**, not one number. A mismatch re-sends that chunk only.

### 3.7 Disconnects and host loss
- Client offline: keep simulating K and C, freeze others, keep input queued for up to 2 s [E], then show
  it. On return apply missed events with their ages; fires are already at the right size.
- Host silent for 2 s [E]: peers choose the connected seat with the highest confirmed tick, tie by key,
  raise the **epoch**, clients resend unacked events. Bodies restart from the last received states.
- A network split can make two hosts. On healing the lower (tick, key) side rejoins by snapshot and its
  events are lost. Accept and say so to players. [U]

### 3.8 Interest on the planet
Lockstep needs every event that touches simulated state, so split by layer:
- Global, lockstep: heroes, orders, rules (small).
- **Per-chunk layers** (sand, fire, plants), keyed like `fire_stage_map.rs` (face, i, j): a client holds
  chunks within a radius, gets a snapshot on entry, then that chunk's events. Spread across a chunk edge
  is decided by the host and sent as an event, so no chunk needs its neighbours to stay deterministic.
- Bodies: by distance and by whether they can touch the player; rate falls with distance.
- Asleep bodies cost nothing: send one "rest" state, repeat until acked. Sleeping is fine for
  host-simulated bodies; it must be off or restored for any body that is ever rolled back.

### 3.9 Further ideas (all [U])
- **Gameplay water = analytic sea + integer flood layer.** A dug hole below the tide level that connects
  to the sea is flooded by a CPU flood fill on the sand grid. Players agree on moats and tide pools; the
  GPU water makes them beautiful.
- Splashes, wakes, footprints, trampled grass: derived locally from replicated hero and body positions.
- Wildlife and ambient events (gulls, rogue wave sets, gusts): K, with local-only reactions.
- A weather or story change is one event "from tick T use front F": a few bytes change the whole sky.
- Ash, stumps and craters persist as A, so a late joiner sees the history of the battle.
- XOR parity packet every 4th snapshot chunk to survive single losses without a round trip.
- Record (seed, event log) as the replay and the bug report; the same file drives the tests.

## 4. Beach features

Effort S, M, L is relative [E]. Recorded beach costs are few: CPU about 1 ms a frame, GPU is the limit,
`photo` and `traceSeaGW` cost most, `photo` compiles in about 19 s cold ([M] `beach:AGENTS.md`). **No
per-pass milliseconds are recorded in the repo**; measure with `?stats` before porting each row.

| # | Feature (beach file) | Class | Port | Synced | Risk | Cost known | Effort |
|---|---|---|---|---|---|---|---|
| 1 | Tick clock, seed, CPU sea, wind (`tide.js spectrumB`) | K | `spectrumB` to Rust with `libm`, integer wave-number hash for `diceLL`; WGSL twin fed the tick | seed, start tick | every client today has its own clock | per sample: not measured | M |
| 2 | Sky and atmosphere (`atmosphere.js`) **PENDING** | K sun, C pixels | bevy already has `planet_sky`; port differences only | time of day via tick | none | LUT asset 655 KB [C] | S |
| 3 | Planet curvature r=63.6 km **PENDING** | C | already native in bevy; do not port the screen-space bend | nothing | authority must use chart coords | n/a | S |
| 4 | Ocean look, optics, caustics (`look.js`) **PENDING** | C forced by K | replace `water.wgsl` shading by tier | nothing | frame budget | `traceSeaGW`, `photo` largest [M] | L |
| 5 | Shallow water, swash (`tide.js`, `swash.js`) | C | camera-local compute window, offshore edge forced by row 1 | nothing | **must never push bodies or wet A cells** | 384x384 cells at 1/12 m = 32 m; over 50 sim passes at 60/30 Hz [C] | L |
| 6 | Foam, bubbles, spray, ripples | C | after row 5 | nothing | none | included in 5 | M |
| 7 | Sand digging and slumping (`tideStep`) | A + C | integer heightfield of deltas (i16 mm) over analytic ground, integer repose rule in chunks; GPU sand reads it; waves may redraw wet sand only cosmetically | dig events | GPU sand today depends on float water and frame dt | CPU CA: not measured | L |
| 8 | Plants and wind sway (`bough.js`, `palmTree.js`) | K sway, C mesh | use bevy `planet_veg` placement; port bark, leaf, trace detail by tier | nothing | placement must come from CPU seed, not GPU | plant data quantised, 0.00% image change [M] | M |
| 9 | Cutting (`fell.js` `chop`) | A | per plant {strikes, cut tick, direction, height}; fall pose closed form or integer integration from cut tick | chop events | float `aim`, variable dt, GPU readback of tree transforms | none | M |
| 10 | Fire spread (`fell.js simulate`) | A + C | integer heat and burn per plant, fixed step, wind from row 1, sorted id order; flames stay GPU | ignite events | map iteration order, float, `Math.random` seeds (keep in C) | flame trace only while burning: not measured | M |
| 11 | Cloth and jelly (`soft.js`) | C | compute, reacting to replicated positions and K wind | nothing; a tear or unpin would be an event | must not block or carry players | indirect passes, sleep when quiet: not measured; layer buffer 34 MB [C] | M |
| 12 | Floating and grabbable bodies (`soft.js softNutGW`) | B if it matters, else C | Avian body, buoyancy from row 1 at sample points; visual bob offset from GPU water, at most 0.1 m | state while awake; grab events | **GPU float drives gameplay position today** | 32 rays or faces per body [E] | M |
| 13 | Walking and collision (`walk.js`) | A | integer capsule against chart heightfield plus sand deltas and simplified plant capsules from CPU data | move orders | see section 5 | CPU part of 1 ms frame [M] | M |
| 14 | Textures (KTX2) and generated bake (`basis.js`, `bake.js`) | C | bevy asset packs; keep hashed names | nothing | wasm size gate; generated differs, so never sample textures for A | 32.7 MB in `game/cdn` including unfetched inputs [C] | S |
| 15 | Quality tiers, resolution scaling (`options.js`, `scale.js`) | C | map to bevy settings | nothing | **tier must never change A, B, K**; today tier changes sim rate and grid | 5% difference accepted [M] | S |

Also: the sea and soft passes use features bevy must request: `softVisible` needs 9 storage buffers per
stage (`soft.js`), above the WebGPU default of 8; the water uses subgroups when present (`front.js`
variants). Both need a fallback path.

Verification per row:

| Rows | Check |
|---|---|
| 1 | golden table of (tick, place) heights identical native and wasm; CPU against WGSL within 2 cm [E target] |
| 2-6, 11, 14, 15 | screenshots at fixed tick on both GPUs, existing gates; toggle off changes no hash |
| 7, 9, 10 | replay one event log on native, wasm, two browsers: equal chunk hashes; shuffled arrival, same apply ticks, same hash |
| 8 | placement hash equal across tiers |
| 12, 13 | host against interpolating client under section 7 profiles; error and correction size logged |

## 5. Beach behaviour that would break bevy's constraints as written
1. `walk.js` `slide` collides with plant triangles whose transforms are **read back from the GPU**
   (`fell.js refresh`, `treeBoxGW`, every 9th frame). Authority from GPU floats.
2. Movement in `front.js step` integrates variable frame `dt` with `Math.sin` and `cos`.
3. The two floating bodies, the cloth and the jelly are simulated only on the GPU and are pushed by GPU
   water; the player can grab them. Two machines will disagree within seconds [E].
4. Digging exists only in a float GPU buffer, is altered by the water sim, and lives in a 32 m window
   (slots are reused as you walk, so distant digs are lost [U]).
5. `walk.js ground()` copies the analytic bed and ignores digging: players walk on undug ground.
6. Fire and felling are keyed by rounded float position, advance by frame time, iterate a `Map`, and are
   lost on reload.
7. The clock is per-page; bench mode, quality tier and frame pacing alter simulation steps.
8. No event log: input acts directly on state.

## 6. Order of work
1. Fix defects 1-4 and 6 of 1.3, add STUN and TURN, move game traffic to the unreliable channel. Nothing
   else is testable over a bad link before this.
2. Shared tick and seed; CPU sea and wind (row 1); planet water reads the tick.
3. The lossy transport test harness (section 7).
4. WebGPU decision (1.1), then event log, snapshot and chunk hashes with one layer: cutting (row 9).
5. Fire (10), then sand (7) and the flood layer.
6. Walking against the layers (13), then bodies with buoyancy (12) and prediction (3.5).
7. Cosmetics by visible value per millisecond: plants, water shading, swash and foam, cloth, jelly.
8. Sky and curvature deltas when the pending beach work lands.

## 7. Test plan with injected latency and loss (not run)

Start from the measured profile and emulation command in [NETWORK.md](NETWORK.md).

Two layers:
- **Deterministic, in CI:** a `Transport` wrapper over `Loopback` (`src/net/transport.rs`) with a seeded
  schedule of delay, jitter, loss, burst, duplicate, reorder and cut. Run host plus 9 clients headless.
- **Real stack:** the existing relay and browser witnesses, each peer in its own Linux network namespace
  with `tc netem` (needs root; loopback-wide netem would hit other jobs). Force TURN in one run.

| Profile | RTT | Jitter | Loss | Other |
|---|---|---|---|---|
| good | 40 ms | 5 ms | 0.1% | |
| lossy | 200 ms | 60 ms | 5% | reorder 2% |
| awful | 600 ms | 250 ms | 20% in bursts | duplicate 1% |
| thin | 300 ms | 100 ms | 3% | 16 kbit/s cap |
| flap | 200 ms | 40 ms | 2% | 10 s cut each minute |
| host kill | lossy | | | host tab closed, then returns |
| late join | lossy | | | join at minute 10 |

Pass criteria, targets [E] to be replaced by measurements:
- Zero unrepaired hash mismatches in every profile over 10 minutes.
- Environment frames never stall; frame time unchanged from offline.
- Own-input visible response under 100 ms in every profile (predicted).
- Confirmed-state lag at most RTT/2 + p95 jitter + one send interval.
- No correction moves anything more than 0.5 m in one frame.
- Join under 5 s on lossy, 30 s on thin. Host change under 5 s.
- Payload bytes per second within section 3.3.

## 8. Still pending or unverified
- Sky, curvature and rendering are being changed in the beach by others (`atmosphere.js` is uncommitted);
  rows 2-4 and every beach rendering cost must be re-read afterwards.
- All of 1.3 comes from reading; reproduce each with the harness before fixing.
- No beach GPU timing per pass, no cross-platform determinism run for planet code, no bad-network run.

## 9. Decisions and the beach multiplayer prototype (2026-12-22)

### 9.1 Renderer
- Owner decision: the game moves to WebGPU. The beach gets no WebGL fallback.
- bevy keeps its existing WebGL2 game path (`wasm-game`, plain environment) as the fallback, playing the same
  matches. This is realistic for the game as read: `crates/engine` is a CPU integer sim with no `wgpu`, compute or
  readback code, and `wasm-game` already builds `webgl2` only. A WebGPU build of that game does not exist yet.
- It stays realistic only while all authoritative state is CPU-side and no gameplay depends on a WebGPU-only
  result. The beach itself does not meet this and must not be ported as written: tree poses used for collision
  and aiming are read back from a compute pass (`treeBoxGW`), eye height comes from the GPU bed, and the dig
  cursor is picked on the GPU before it is sent. In bevy the first two need CPU forms; the third needs a CPU
  pick on the fallback client (it is player input, so peers only ever receive coordinates).

### 9.2 Physics: avian or a mimic
- The prototype mimics. Nothing in the beach needs shared contact solving yet: players collide only with static
  plant triangles (`walk.js`), and felled or broken pieces follow their own scripted motion (`fell.js`).
- A small wasm crate with `avian3d` is worth it once pieces must rest on each other, pile up or be pushed by
  several players. Its size is not measured; [E] 0.5 to 1.2 MB gzipped, 4 to 10 s at the target bandwidth. The
  only measured artifact, bevy's `web/wasm-avian` demo, is 33 MB uncompressed because it carries a whole bevy app.
- Either way bodies stay host owned and replicated by state (section 3.1), so the swap does not change events.

### 9.3 What the prototype does (`?room=name`)
- Transport: wireweave `DataSession.sendUnreliable` (`ordered:false, maxRetransmits:0`). No wireweave change is
  needed. Signalling is sealed with its `sessionSeal`, and the room name is hashed before it reaches a relay.
- Topology: full mesh with no host, unlike section 3.1. The world layer is a grow-only set of 21 B events
  (dig, reset, damage, ignite) keyed by (author, seq) and ordered by (room time, author, seq), so peers
  converge whatever the arrival order and any peer can relay or late-join any other. A reset hides older digs.
- Reliability: each packet (at most 1100 B) carries the sender's holdings and a 256-event window of selective
  acks. New events go in sends 0, 1 and 3, then after a round-trip timeout. Catch-up slows when delay rises.
- Clock: the oldest clock in the room wins (step forward), then 5% slew toward the lowest id. Sea time is that
  clock, wrapped every 4 hours.
- Players: own movement is local and never corrected. Others are played back behind the room clock by their
  measured transit and jitter, extrapolated at most 300 ms, and faded after 8 s of silence.
- Divergence: an order-free hash of the event set. Peers holding the same ids with different hashes rebuild.
  The hash does not cover GPU sand or water, which are cosmetic and differ between devices.
- Limits: at most 12 peers and 12000 events. Sand edits outside the 32 m simulation window are forgotten, as in
  single player. A late joiner's fires start when it receives them, not at their real age. Two players'
  near-simultaneous strikes on one tree apply in arrival order, so `fell.js` state can differ between them.
