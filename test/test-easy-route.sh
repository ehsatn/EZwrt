#!/bin/sh
set -e
. "$(dirname "$0")/rig.sh"
rig_setup
rig_set cfgexit.link 'vless://11111111-2222-3333-4444-555555555555@exit.example.com:443?encryption=none&security=tls&sni=exit.example.com#EXIT'
rig_set office.chain_proxy 2
rig_set office.to_node cfgexit
. "$ZGZ_LIB/zgz-common.sh"
section_links() { printf 'client\nremote vpn.example.com 1194 udp\n<ca>\nAAAA\n</ca>\n'; }
node_records office | cut -f6- > "$RIG/etc/bridge.json"
grep -q '"easy_landing":"cfgexit"' "$RIG/etc/bridge.json"
printf '{"protocol":"freedom","settings":{},"streamSettings":{"sockopt":{"interface":"zgzovpn","mark":255,"domainStrategy":"UseIP"}}}\n' > "$RIG/etc/best.json"
printf 'tag=n0\nlabel=OV\nprotocol=openvpn\nhost=vpn.example.com\nport=1194\n' > "$RIG/etc/best.meta"
[ "$(wanted_engine)" = xray ]
if forwarding_device >/dev/null; then exit 1; fi
sh "$RIG/lib/zgz-mkconfig" > "$RIG/out.json"
python3 - "$RIG/out.json" <<'PY'
import sys,json
out={x['tag']:x for x in json.load(open(sys.argv[1]))['outbounds']}
assert out['proxy']['protocol']=='vless'
assert out['proxy']['streamSettings']['sockopt']['dialerProxy']=='ez-ovpn'
assert out['ez-ovpn']['streamSettings']['sockopt']['interface']=='zgzovpn'
PY
rig_set cfgexit.enabled 0
if sh "$RIG/lib/zgz-mkconfig" >/dev/null 2>&1; then exit 1; fi
echo 'OpenVPN entry and VLESS exit validated'

sed -n '/^easy_priorities() {/,/^cmd_select() {/p' "$RIG/lib/zgz-probe" | sed '$d' > "$RIG/priority"
. "$RIG/priority"
uci() { case "$*" in *show*) echo "zirgozar.office.easy_priority='1'";; esac; }
node_records() { printf 'tmp\tFirst\tvless\tpreferred\t443\tpayload\n'; }
printf 'a\tA\tvless\tfast\t443\tother\nb\tB\tvless\tpreferred\t443\tpayload\n' > "$ZGZ_CANDIDATES"
easy_priorities > "$ZGZ_RUN/ez-priorities"
printf 'a\nb\n' > "$RIG/order"
easy_order "$RIG/order" 1
[ "$(head -1 "$RIG/order")" = b ]
printf '10\ta\n80\tb\n' > "$RIG/results"
easy_order "$RIG/results" 2
[ "$(head -1 "$RIG/results" | cut -f2)" = b ]
printf '10\ta\n' > "$RIG/results"
easy_order "$RIG/results" 2
[ "$(cut -f2 "$RIG/results")" = a ]
echo 'Priority and unavailable node fallback validated'
