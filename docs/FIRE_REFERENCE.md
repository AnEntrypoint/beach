# Fire reference: the owner's campfire (@lanmower/game-32@dev)

Observed 2026-12-22 from the running world. Particle definitions were read; the flame body's shader source was not, only its settings.

## What makes it read as fire
- One gust and flicker clock drives everything: flame lean, ember and soot rate, ember drift, smoke drift, light strength and halo. Built from several incommensurate sine clocks, sharpened and multiplied by a slower swell. When the fire dips, all of it dips together.
- Several narrow flames, one per burning stick plus a centre one, each with its own seed, leaning and tapering: not one blob.
- Flame body settings: height 1.3 to 2.4 m, half width 0.5 to 0.9 m, noise scale about 5 to 10, upward noise speed 6.5 to 10, taper 0.7, taper start 0.35, lean 0.28, root fade 0.8, floor fade 0.2, gain 1.4 to 2.

## Layers (per fire)
| Layer | Rate or count | Look |
|---|---|---|
| Coals | 10, size 0.08 to 0.18 m, flat on the fire bed | additive soft discs, deep orange to red, each flickering |
| Embers | 9 per second, 0.55 to 1 s, 1.4 to 2.2 m/s up with a 25 degree cone | stretched along velocity, 1 to 2.5 cm, curl noise, drag, per-particle heat 0.25 to 2.2; white-yellow to orange to dark red over life |
| Soot flakes | 7 per second, 0.7 to 1.3 s | near-black red, alpha blended, spinning, rising among the bright ones; the dark against bright contrast matters |
| Sparks | 5 to 9 per burst at a crackle point, 0.25 to 0.7 s | tiny, very bright, sharp flicker |
| Smoke | about 1.6 per second, 3 to 5 s, growing 1 to 4.5 times | orange-lit at birth, dark, then pale grey as it thins; alpha 0.16 to 0 |
| Glow and halo | one tight disc, one very large very faint | follow the same clock as the light; visible without bloom |

## Around the flame
- A shadow-casting firelight: the ring stones throw long moving shadows. This sells the fire as much as the flame does.
- The ground is lit warm near the bed and falls off quickly; logs keep bright end grain.
- Crackle loop sound, whoosh on ignition.
