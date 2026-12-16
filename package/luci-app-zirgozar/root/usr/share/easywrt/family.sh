ez_radio() {
	case "$1" in ''|*[!A-Za-z0-9_]*) return 1 ;; esac
	[ "$(uci -q get "wireless.$1")" = wifi-device ]
}
ez_wifi_timer() {
	local radio start end now active=0
	if [ -f "$CFG/night" ]; then
		read -r radio start end <"$CFG/night"
		ez_radio "$radio" || return 1
		now="$(date +%H:%M)"
		if [ "$start" \< "$end" ]; then
			if [ ! "$now" \< "$start" ] && [ "$now" \< "$end" ]; then active=1; fi
		elif [ ! "$now" \< "$start" ] || [ "$now" \< "$end" ]; then active=1; fi
	fi
	if [ "$active" = 1 ]; then
		if [ ! -f "$RUN/night" ]; then wifi down "$radio" >&2 && echo "$radio" >"$RUN/night"; fi
	elif [ -f "$RUN/night" ]; then
		read -r radio <"$RUN/night"
		ez_radio "$radio" && wifi up "$radio" >&2 && rm -f "$RUN/night"
	fi
}
ez_quotas() {
	local rules
	[ -s "$CFG/people" ] || return 0
	[ -s "$RUN/count" ] || return 0
	rules="$(awk -F '[\t ]' 'NR==FNR{used[$1]=$2+$3; next}
	$2~/^[0-9]+$/ && $2>0 && used[$1]>=$2*1000000000 && length($1)==17 && $1~/^[0-9A-F:]+$/ {
	printf "ether saddr %s counter drop\n",$1
	}' "$RUN/count" "$CFG/people")"
	{
		if nft list table inet easywrt_quota >/dev/null 2>&1; then echo 'delete table inet easywrt_quota'; fi
		printf 'table inet easywrt_quota {\nchain forward {\ntype filter hook forward priority -8; policy accept;\n%s\n}\n}\n' "$rules"
	} | nft -f -
}
ez_watch() {
	local t
	t="$(date '+%F %H:%M')"
	[ -r /tmp/dhcp.leases ] || return 0
	awk 'length($2)==17 && $2~/^[a-fA-F0-9:]+$/{print toupper($2)}' /tmp/dhcp.leases | sort -u >"$RUN/leases"
	if [ -f "$RUN/seen" ]; then
		awk -v now="$t" 'FILENAME==ARGV[1]{seen[$1]=1;next} !($1 in seen){print now,"DHCP",$1}' "$RUN/seen" "$RUN/leases" >>"$RUN/events"
		tail -n 40 "$RUN/events" >"$RUN/new-events" && mv "$RUN/new-events" "$RUN/events"
	fi
	touch "$RUN/seen"
	sort -u "$RUN/seen" "$RUN/leases" | tail -n 2048 >"$RUN/new-seen" && mv "$RUN/new-seen" "$RUN/seen"
}
ez_tick() {
	ez_watch
	ez_wifi_timer
	if [ -s "$CFG/guest-end" ] && [ "$(date +%s)" -ge "$(cat "$CFG/guest-end")" ]; then
		if [ "$(uci -q get wireless.ezguest.easywrt)" != 1 ] ||
			printf '{"action":"off"}' | /usr/libexec/rpcd/luci.zirgozar_clients call guestNetwork | grep -q '"success":true'; then
			rm -f "$CFG/guest-end"
		fi
	fi
	if [ -s "$CFG/people" ] && command -v nlbw >/dev/null && [ -f "$EZ/quality.sh" ]; then
		( . "$EZ/quality.sh"; ez_account >"$RUN/family.new" )
		if [ -s "$RUN/family.new" ]; then mv "$RUN/family.new" "$RUN/count"; ez_quotas; fi
	fi
}
ez_before_disable() {
	rm -f "$CFG/night" "$CFG/guest-end"
	ez_wifi_timer || { client_error 'Radio recovery failed'; return 1; }
	if nft list table inet easywrt_quota >/dev/null 2>&1; then nft delete table inet easywrt_quota || return 1; fi
}
ez_run() {
	local mac sec
	case "$1" in
	events)
		ez_text "$(
			tail -n 20 "$RUN/events" 2>/dev/null
			if [ -s "$CFG/people" ] && [ -s "$RUN/count" ]; then
				awk 'NR==FNR{bytes[$1]=$2+$3;next}$2>0 && bytes[$1]>=0.8*$2*1000000000{printf "%s · %.1f%%\n",$1,bytes[$1]/($2*10000000)}' "$RUN/count" "$CFG/people"
			fi
		)" ;;
	group)
		mac="$(client_mac "$2")" && ez_uint "$3" 0 99999 && [ -n "$4" ] || { client_error 'MAC / GB'; return; }
		if [ "$(printf %s "$4"|LC_ALL=C tr -d '[:cntrl:]'|wc -c)" != "$(printf %s "$4"|wc -c)" ] || [ "$(printf %s "$4" | wc -c)" -gt 64 ]; then client_error 'Invalid name'; return; fi
		if [ "$3" != 0 ]; then
			command -v nlbw >/dev/null && [ -f "$EZ/quality.sh" ] && [ "$(uci -q get 'firewall.@defaults[0].flow_offloading')" != 1 ] ||
				{ client_error 'Requires nlbwmon, quality module files and offloading disabled'; return; }
		fi
		touch "$CFG/people"
		awk -v m="$mac" '$1!=m' "$CFG/people" >"$CFG/people.new"
		printf '%s\t%s\t%s\n' "$mac" "$3" "$4" >>"$CFG/people.new" && mv "$CFG/people.new" "$CFG/people" && ez_ok ;;
	people) ez_text "$(cat "$CFG/people" 2>/dev/null)" ;;
	guestTimer)
		ez_uint "$2" 0 168 && [ "$(uci -q get wireless.ezguest.easywrt)" = 1 ] || { client_error 'Guest network / hours'; return; }
		if [ "$2" = 0 ]; then rm -f "$CFG/guest-end"; else echo "$(($(date +%s)+3600*$2))" >"$CFG/guest-end"; fi
		ez_ok ;;
	night)
		if [ "$2" = off ]; then rm -f "$CFG/night"; ez_wifi_timer && ez_ok; return; fi
		ez_radio "$2" && client_clock "$3" && client_clock "$4" && [ "$3" != "$4" ] &&
			[ ! -f "$RUN/night" ] || { client_error 'Check radio, time range and existing schedule'; return; }
		printf '%s %s %s\n' "$2" "$3" "$4" >"$CFG/night" && ez_ok ;;
	wifi)
		sec="$2"
		case "$sec" in ''|*[!A-Za-z0-9_]*) client_error 'Invalid AP'; return ;; esac
		[ "$(uci -q get "wireless.$sec.mode")" = ap ] && [ -z "$(uci -q changes wireless)" ] || { client_error 'AP unavailable'; return; }
		case "$(uci -q get "wireless.$sec.encryption")" in psk2|sae|sae-mixed) ;; *) client_error 'WPA2/WPA3 required'; return ;; esac
		case "$3$4" in *"'"*|*\\*) client_error 'Invalid quote or backslash'; return ;; esac
		[ -n "$3" ] && [ "$(printf %s "$3"|wc -c)" -le 32 ] &&
		[ "$(printf %s "$3$4"|LC_ALL=C tr -d '[:cntrl:]'|wc -c)" = "$(printf %s "$3$4"|wc -c)" ] &&
		printf '%s\n' "$4" | LC_ALL=C grep -Eq '^[ -~]{12,63}$' || { client_error 'Invalid SSID / password'; return; }
		printf "set wireless.%s.ssid='%s'\nset wireless.%s.key='%s'\n" "$sec" "$3" "$sec" "$4" | uci -q batch &&
			[ "$(uci -q get "wireless.$sec.ssid")" = "$3" ] && [ "$(uci -q get "wireless.$sec.key")" = "$4" ] &&
			uci -q commit wireless && wifi reload >&2 && ez_ok || { uci -q revert wireless; client_error 'Verify wireless configuration'; } ;;
	*) client_error 'Unsupported action' ;;
	esac
}
