# Improvement backlog

Only open items are listed; finished work is in git history. Owner constraints: visual differences under 5% are fine; nothing naive; no reduced-precision buffers; no sand grain particles; extremely bad networks (docs/NETWORK.md); portable to bevy (docs/PORTING.md).

## Open

- Not measured or checked on a real phone, integrated GPU, Safari or Firefox (needs hardware).
- Multiplayer and the sounds have only simulated or headless checks: not run in a browser, not listened to.
- A felled tree close up is too expensive for phones; ordering the damaged-plant hierarchy front to back is the main cost left.
- Fire and support use a constant wind; they should read the shared wind field.
- Cloth is held by one top height per cell, so it does not pass under an overhang it started above; one towel flap keeps creeping on the branching log.
- Falling poses are floats from `Math.sin` and friends: two browser engines are not proven bit-equal.
- Architecture, rewrite freely where better (owner allows any part): one module system instead of same-name declaration replacement and string patching, splitting the oversized shaders, replacing Spawn-era naming and globals.

## Ruled out

Hardware ray tracing (the browser does not offer it). WebGL2 fallback in the beach (bevy keeps its own). TURN relaying to hide peer addresses (needs a change to the network stack, which the owner ruled out).
