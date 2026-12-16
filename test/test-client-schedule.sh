#!/bin/sh
# Exercise the clock validator and generated time bounds without touching a firewall.
set -eu
source_file=package/zirgozar/files/luci.zirgozar_clients
functions="$(sed -n '/^client_clock()/,/^client_nft_rules()/p' "$source_file" | sed '$d')"
eval "$functions"
mac=02:00:00:00:00:01
for invalid in 24:00 01:60 7:00 22:000 '12:30;' ''; do
	if client_clock "$invalid"; then exit 1; fi
done
if client_schedule_rules "$mac" 12:00 12:00; then exit 1; fi
[ "$(client_schedule_rules "$mac" 07:15 15:45)" = 'ether saddr 02:00:00:00:00:01 meta hour >= "07:15" meta hour < "15:45" counter drop' ]
[ "$(client_schedule_rules "$mac" 22:00 07:00)" = 'ether saddr 02:00:00:00:00:01 meta hour >= "22:00" counter drop
ether saddr 02:00:00:00:00:01 meta hour < "07:00" counter drop' ]
[ "$(client_schedule_rules "$mac" 23:59 00:00)" = 'ether saddr 02:00:00:00:00:01 meta hour >= "23:59" counter drop' ]
echo 'Daily schedule bounds passed'
