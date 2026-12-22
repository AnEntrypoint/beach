# Glasswater

Sculpt a tropical shore and let the tide reshape it.

**Play:** https://anentrypoint.github.io/beach/

It needs a browser with WebGPU and a reasonably capable graphics card.

| Action | Keyboard and mouse | Touch |
| --- | --- | --- |
| Dig, Build, Look | 1, 2, 3 (E cycles) | buttons |
| Sculpt | drag on the sand, or hold Space for the centre | drag on the sand |
| Raise instead of dig | hold Left Shift | Build button |
| Look around | click and move in Look mode, arrow keys, right drag while sculpting | drag |
| Walk | W A S D | thumb stick |
| Reset the beach | R | Reset button |

A gamepad's sticks walk and look.

## Speed

The resolution drops by itself, down to 60%, when frames arrive late. Add these to the address:

| Address ending | Effect |
| --- | --- |
| `?quality=fast` | the lighter phone renderer |
| `?quality=sharp` | always full resolution |
| `?stats` | frame rate, resolution and GPU time per pass |

They combine, for example `?quality=sharp&stats`.

## Run it locally

It is plain static files. Serve the folder with any web server, for example `python3 -m http.server`, and open the page. Opening `index.html` from disk does not work.

## Origin

Glasswater was built on [Spawn](https://www.spawn.co/@lanmower/glasswater). This is a port to static pages: the game code is in `game/`, and `runtime/` replaces the parts of Spawn's engine that the game used. It is single player.
