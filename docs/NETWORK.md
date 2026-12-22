# Target network profile

The owner named the connection of the development machine as the ideal target audience. These figures are the standing benchmark: design against them and do not remeasure unless the target changes.

Measured 2026-12-22 with `tools/net_bench.sh`, one sitting of about ten minutes.

## Conditions

- Laptop on Wi-Fi, signal -53 dBm, link rate about 104 to 116 Mbit/s, Wi-Fi power saving on.
- Other development jobs were using the CPU and GPU.
- Pings are ICMP to the local router and to public anycast hosts, not between two players. Relay figures are HTTPS websocket upgrades.
- One location, one time of day. Not a distribution over players.

## Delay and loss

| State | Path | Loss | min | p50 | p95 | p99 | max | jitter |
|---|---|---|---|---|---|---|---|---|
| idle | router | 4.0% | 3 | 305 | 1279 | 2208 | 2618 | 222 |
| idle | 1.1.1.1 | 2.7% | 32 | 429 | 1612 | 2942 | 3359 | 238 |
| idle | 8.8.8.8 | 3.7% | 38 | 262 | 530 | 913 | 1121 | 114 |
| saturated | router | 5.7% | 24 | 1748 | 5248 | 5857 | 6489 | 220 |
| saturated | 1.1.1.1 | 8.7% | 163 | 1776 | 5026 | 5857 | 6511 | 224 |
| just after load | router | 2.0% | 9 | 285 | 1272 | 1833 | 2040 | 229 |

Milliseconds, round trip. Jitter is the mean difference between consecutive replies. 300 pings per row at 5 per second, 150 for the last.

## Throughput

| Test | Down | Up |
|---|---|---|
| one transfer at a time | 1.04 Mbit/s | 1.99 Mbit/s |
| four down and two up together, 60 s | 1.52 Mbit/s | 2.16 Mbit/s |

## Relay connection setup, seconds, three tries each

| Relay | websocket upgrade complete |
|---|---|
| relay.damus.io | 1.4 to 8.4 |
| relay.primal.net | 1.1 to 3.8 |
| nos.lol | 1.1 to 2.7 |
| relay.snort.social | 0.8 to 1.6 |
| offchain.pub | 1.5 to 3.1 |
| nostr.wine | 1.2 to 3.4 |

## What the design must do

- Much of the delay is on the local Wi-Fi hop, so a nearer server does not remove it. Power saving is a likely contributor; this was not tested.
- Filling the link multiplies median delay by about six. Game traffic must stay far below capacity and back off when delay rises; downloading assets during play ruins the session.
- Round trips of 1 to 5 s are normal events here. Nothing a player feels may wait for a reply.
- A reliable ordered channel stalls everything behind each lost packet, and loss here is 3 to 9%. Send state and events on an unordered, unreliable channel with redundancy.
- Joining takes seconds. Show a playable world before the connection completes.
- Assets: at 1 Mbit/s, each megabyte is about 8 s.

## Emulating it

Needs root on a test machine. Applies to outgoing traffic only, so apply on both ends.

```sh
tc qdisc add dev IFACE root netem delay 150ms 110ms distribution pareto loss 4% rate 1mbit limit 1000
tc qdisc del dev IFACE root
```

This command has not been run or checked against the table above.
