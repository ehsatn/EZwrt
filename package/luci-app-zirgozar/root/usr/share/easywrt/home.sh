ez_run() {
	[ "$1" = rates ] || { client_error 'Invalid request'; return; }
	local dev
	dev="$(ip -4 route show default | awk '{for(i=1;i<NF;i++)if($i=="dev"){print $(i+1);exit}}')"
	case "$dev" in ''|*[!A-Za-z0-9_.-]*) client_error 'WAN unavailable'; return ;; esac
	ez_text "$(cat "/sys/class/net/$dev/statistics/rx_bytes") $(cat "/sys/class/net/$dev/statistics/tx_bytes")"
}
