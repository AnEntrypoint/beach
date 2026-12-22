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

The resolution drops by itself, down to 60%, when frames arrive late, and the picture is sharpened back up to the window size. Add these to the address:

| Address ending | Effect |
| --- | --- |
| `?quality=balanced` | the default: close to the original look, much cheaper |
| `?quality=high` | the original picture, resolution still adjusts |
| `?quality=sharp` | the original picture at full resolution |
| `?quality=low` | coarser water, foam and plants, simulation at 30 Hz |
| `?quality=fast` | the lighter phone renderer |
| `?sky=planet` | atmosphere-based sky and distance haze |
| `?curve=1` | draw the curvature of a 63.6 km planet |
| `?grid=small` | a smaller simulated water window, with thinner foam (low quality only) |
| `?room=name` | share the beach with everyone else who opens the same name (see below); `?room` alone makes a private random name |
| `?fresh=1` | start with an untouched beach instead of the saved one |
| `?woodcraft=1` | unfinished tree chopping (F or Axe) and fire (G or Fire) |
| `?props=1` | unfinished cloth, jelly and floating coconuts |
| `?assets=generated` | make textures and plants on your device instead of downloading them (sand and sky look simpler) |
| `?fps=30` | cap the frame rate to save power |
| `?stats` | frame rate, resolution and GPU time per pass |
| `?bench=1` | replay a fixed camera route (1 sea, 2 sand, 5 underwater) at full resolution |
| `?worker=0` | render on the page's own thread |

They combine, for example `?quality=sharp&stats`.

## Play together

Open the page with `?room` and send the link it turns into (click the badge to copy it). You see each other, and digging, building, reset, chopping and fire are shared. The sea runs on a shared clock and costs no bandwidth. What you dig, cut and burn is kept in your browser and comes back when you reload. Peers connect directly over WebRTC, found through public Nostr relays, so anyone who knows the name can join and see your network address.

To try it with two windows and a local relay, with `ws` installed in a wireweave checkout next to this folder:

```sh
node tools/relay.mjs ../wireweave 7777
python3 -m http.server 8000
```

Then open `http://localhost:8000/?room=cove&relay=ws://127.0.0.1:7777` in two windows side by side (a hidden tab updates only once a second).

## Run it locally

It is plain static files. Serve the folder with any web server, for example `python3 -m http.server`, and open the page. Opening `index.html` from disk does not work.

## Origin

Glasswater was built on [Spawn](https://www.spawn.co/@lanmower/glasswater). This is a port to static pages: the game code is in `game/`, and `runtime/` replaces the parts of Spawn's engine that the game used. The port itself is single player; `?room=` adds multiplayer.
