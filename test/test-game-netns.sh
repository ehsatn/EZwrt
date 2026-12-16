#!/bin/sh
# Run only under unshare -n with an empty network namespace.
set -eu
[ "$(ip -o link show | wc -l)" = 1 ] || exit 1
eval "$(sed -n '/^ez_queue()/,/^}/p; /^ez_owned()/,/^}/p' package/zirgozar/files/luci.zirgozar_clients)"
ip link add dummy0 type dummy
ip link set dummy0 up
ip addr add 192.0.2.1/24 dev dummy0
ip neigh replace 192.0.2.2 lladdr 02:00:00:00:00:01 nud permanent dev dummy0
ez_queue dummy0 20000
ez_owned dummy0
python3 - <<'PY'
import socket,struct
for priority in (0,0xe5010010):
    with socket.socket(socket.AF_INET,socket.SOCK_DGRAM) as s:
        s.setsockopt(socket.SOL_SOCKET,socket.SO_PRIORITY,struct.pack("I",priority))
        s.sendto(b"traffic class test",("192.0.2.2",9999))
PY
sleep 0.1
for class in 10 20; do
	tc -s class show dev dummy0 | grep -A1 "htb e501:$class " | grep -E 'Sent [1-9][0-9]* bytes'
done
tc qdisc del dev dummy0 root handle e501:
if ez_owned dummy0; then exit 1; fi
