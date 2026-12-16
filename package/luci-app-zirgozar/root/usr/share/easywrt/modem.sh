ez_run() {
	local id port result
	id="$2"
	if [ "$1" = neighbors ]; then
		port="$id"
		case "$port" in ttyUSB[0-9]|ttyUSB[0-9][0-9]) ;; *) client_error 'AT port'; return ;; esac
		ez_ports | grep -Fxq "$port" || { client_error 'Quectel USB'; return; }
		if command -v fuser >/dev/null && fuser "/dev/$port" >/dev/null 2>&1; then client_error 'Port busy'; return; fi
		result="$(ez_at 'AT+QENG="neighbourcell"' | awk -F, '/^\+QENG:.*neighbou?r/ && $2=="\"LTE\"" && $3~/^[0-9]+$/ && $4~/^[0-9]+$/ && $6~/^-[0-9]+$/ {
			print $6,"dBm · EARFCN",$3,"· PCI",$4,"· RSRQ",$5
		}' | sort -rn | head -n 12)"
		[ -n "$result" ] && ez_text "$result" || client_error 'No LTE neighbors reported'
		return
	fi
	ez_uint "$id" 0 65535 && client_mm_ids | grep -Fxq "$id" || { client_error 'ModemManager ID'; return; }
	case "$1" in
	signal)
		result="$(mmcli -m "$id" --timeout=3 --signal-get -K 2>/dev/null | awk -F: '/modem[.]signal[.](lte|5g)[.](snr|rsrp|rsrq|rssi) / && $2~/[0-9]/ {sub(/.*signal[.]/,"",$1);print toupper($1),$2}')"
		[ -n "$result" ] || { client_error 'Signal data unavailable'; return; }
		printf '%s\n%s\n' "$(date '+%F %T')" "$result" >>"$RUN/signal.$id"
		tail -n 180 "$RUN/signal.$id" >"$RUN/sig.new" && mv "$RUN/sig.new" "$RUN/signal.$id"
		ez_text "$result" ;;
	signals) ez_text "$(tail -n 90 "$RUN/signal.$id" 2>/dev/null)" ;;
	inbox|sms)
		result="$(mmcli -m "$id" --timeout=3 --messaging-list-sms 2>/dev/null | sed -n 's|.*/SMS/\([0-9][0-9]*\).*received.*|\1|p')"
		if [ "$1" = inbox ]; then ez_text "$result"; return; fi
		ez_uint "$3" 0 999999 && printf '%s\n' "$result" | grep -Fxq "$3" || { client_error 'Invalid SMS'; return; }
		ez_text "$(mmcli -s "$3" --timeout=3 -K 2>/dev/null | sed -n 's/^ *sms.content.\(number\|text\) *: */\1  /p')" ;;
	*) client_error 'Unsupported action' ;;
	esac
}
