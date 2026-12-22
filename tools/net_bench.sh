#!/usr/bin/env bash
set -u
iface=${1:-$(ip route show default | awk '{print $5}' | head -1)}
gw=$(ip route show default | awk '{print $3}' | head -1)
work=$(mktemp -d)
cd "$work" || exit 1
summ(){ python3 -I -c '
import re,sys
t=open(sys.argv[1]).read()
r=[float(x) for x in re.findall(r"time=([0-9.]+)",t)]
sent=int(re.search(r"(\d+) packets transmitted",t).group(1))
s=sorted(r); q=lambda p:s[min(len(s)-1,int(p*len(s)))]
j=sum(abs(a-b) for a,b in zip(r,r[1:]))/max(1,len(r)-1)
print(sys.argv[2],"sent",sent,"loss %.1f%%"%(100*(sent-len(r))/sent),"rtt ms min %.0f p50 %.0f p95 %.0f p99 %.0f max %.0f"%(s[0],q(.5),q(.95),q(.99),s[-1]),"jitter %.1f"%j)
' "$1" "$2"; }
probe(){ ping -i 0.2 -c "$2" "$1" > "$3"; }
echo "power_save $(iw dev "$iface" get power_save 2>/dev/null)"
probe "$gw" 300 g.txt & probe 1.1.1.1 300 c.txt & probe 8.8.8.8 300 o.txt & wait
summ g.txt idle-router; summ c.txt idle-cloudflare; summ o.txt idle-google
head -c 8000000 /dev/zero > up.bin
probe "$gw" 300 lg.txt & probe 1.1.1.1 300 lc.txt &
for i in 1 2 3 4; do curl -s -o /dev/null -A generic --max-time 60 -w "%{size_download} %{time_total}\n" "https://speed.cloudflare.com/__down?bytes=40000000" > dl$i.txt & done
for i in 1 2; do curl -s -o /dev/null -A generic --max-time 60 -w "%{size_upload} %{time_total}\n" --data-binary @up.bin https://speed.cloudflare.com/__up > ul$i.txt & done
wait
rate(){ cat "$1"*.txt | awk -v n="$2" '{b+=$1; if($2>t)t=$2} END{printf "%s Mbit/s %.2f over %.0f s\n", n, b*8/1e6/t, t}'; }
rate dl down; rate ul up
summ lg.txt loaded-router; summ lc.txt loaded-cloudflare
probe "$gw" 150 r.txt; summ r.txt recovery-router
for h in relay.damus.io relay.primal.net nos.lol relay.snort.social offchain.pub nostr.wine; do
for i in 1 2 3; do curl -s -o /dev/null -A generic --max-time 10 --http1.1 -w "$h tcp %{time_connect} tls %{time_appconnect} upgrade %{time_starttransfer} code %{http_code}\n" -H "Connection: Upgrade" -H "Upgrade: websocket" -H "Sec-WebSocket-Version: 13" -H "Sec-WebSocket-Key: $(head -c 16 /dev/urandom | base64)" "https://$h/"; done
done
rm -rf "$work"
