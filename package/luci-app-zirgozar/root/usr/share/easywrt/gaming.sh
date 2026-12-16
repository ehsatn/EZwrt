ez_nat() {
	local addr public msg
	addr="$(ubus call network.interface.wan status 2>/dev/null | jsonfilter -e '@["ipv4-address"][0].address')"
	public="$(curl -q -4fs --max-time 4 --max-filesize 64 https://api.ipify.org)" || public=''
	client_ipv4 "$addr" || { client_error 'WAN IPv4'; return; }
	case "$addr" in
		100.*) if ez_uint "$(echo "$addr"|cut -d. -f2)" 64 127; then msg=CGNAT; fi ;;
		10.*|192.168.*|172.1[6-9].*|172.2[0-9].*|172.3[01].*) msg='Private WAN · possible double NAT' ;;
	esac
	if [ -z "$msg" ]; then
		if ! client_ipv4 "$public"; then msg='Unknown'
		elif [ "$public" = "$addr" ]; then msg='Public IPv4'
		else msg='Different exit IP / proxy'; fi
	fi
	ez_text "$msg"
}
ez_extra() {
	local mac addr wan lan dev
	read -r wan lan rest </var/run/easywrt-game || return 1
	mac="$(client_mac "$1")" && client_ipv4 "$2" || return 1
	addr="$2"
	dev="$(ip -4 neigh show to "$addr" | awk -v m="$mac" '$2=="dev" && $4=="lladdr" && toupper($5)==m {print $3;exit}')"
	[ "$dev" = "$lan" ] || return 1
	nft -f - <<EOF
add rule inet easywrt_game forward iifname "$lan" oifname "$wan" ether saddr $mac ip saddr $addr counter meta priority set 0xe5010010
add rule inet easywrt_game forward iifname "$wan" oifname "$lan" ip daddr $addr counter meta priority set 0xe5010010
EOF
}
ez_tick() {
	[ -s "$CFG/game" ] && [ ! -e /var/run/easywrt-game ] || return 0
	read -r mac addr up down <"$CFG/game"
	printf '{"action":"on","mac":"%s","ip":"%s","up":"%s","down":"%s"}' "$mac" "$addr" "$up" "$down" |
		/usr/libexec/rpcd/luci.zirgozar_clients call gamePriority >/dev/null
}
ez_before_disable() { rm -f "$CFG/game"; }
ez_run() {
	local wan lan mac addr up down base load pid speed
	case "$1" in
	buffer)
		[ -f "$EZ/quality.sh" ] || { client_error 'Quality module files required'; return; }
		. "$EZ/quality.sh"
		base="$(ez_ping 4)"
		(ez_rate down 10000000) >"$RUN/download" & pid=$!
		load="$(ez_ping 4)"
		wait "$pid"
		speed="$(cat "$RUN/download")"
		[ -n "$speed" ] || { client_error 'Download failed'; return; }
		ez_text "$base $load $speed" ;;
	nat) ez_nat ;;
	upnp)
		command -v upnpc >/dev/null || { client_error 'miniupnpc'; return; }
		upnpc -s 2>/dev/null | grep -q 'ExternalIPAddress' && ez_text 'IGD · UPnP' || client_error 'No IGD response' ;;
	save)
		[ -s /var/run/easywrt-game ] || { client_error 'Start priority first'; return; }
		read -r wan lan mac addr up down </var/run/easywrt-game
		printf '%s %s %s %s\n' "$mac" "$addr" "$up" "$down" >"$CFG/game" && ez_ok ;;
	extra) ez_extra "$2" "$3" && ez_ok || client_error 'Check active game queues and IPv4 neighbor' ;;
	sqm)
		[ -x /etc/init.d/sqm ] || { client_error 'sqm-scripts / luci-app-sqm'; return; }
		[ ! -e /var/run/easywrt-game ] || { client_error 'Stop HTB first'; return; }
		case "$2" in start|stop) /etc/init.d/sqm "$2" >&2 && ez_ok || client_error 'SQM failed' ;; *) client_error 'Invalid action' ;; esac ;;
	*) client_error 'Unknown action' ;;
	esac
}
