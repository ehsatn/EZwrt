#!/bin/sh
# No network, hardware or carrier requests.
set -eu
file=package/zirgozar/files/luci.zirgozar_clients
eval "$(sed -n '/^client_ipv4()/,/^}/p; /^client_gateways()/,/^client_json()/p' "$file" | sed '$d')"
ip() {
	printf '%s\n' 'default via 10.1.1.1 dev eth0' 'default via 10.1.1.1 dev eth0' \
		'default via 192.168.1.1 dev br-lan' 'default via 1.1.1.1 dev wan' 'default via 172.31.0.1 dev eth1'
}
[ "$(client_gateways)" = '10.1.1.1
172.31.0.1' ]
[ "$(printf '<response><SignalIcon>4</SignalIcon><IMEI>123</IMEI><CurrentDownload>123</CurrentDownload></response>' | client_hilink_fields)" = 'SignalIcon 4
CurrentDownload 123' ]
client_arg() { case "$1" in target) echo "$device";; operation) echo "$action";; value) echo "$input";; esac; }
client_json() { :; }
client_error() { echo rejected; return 1; }
json_add_string() { echo "$1=$2"; }
json_dump() { :; }
curl() { exit 90; }
mmcli() {
	case "$*" in
	*--3gpp-ussd-status*) echo ' modem.3gpp.ussd.status : idle' ;;
	*-K) printf '%s\n' ' modem.generic.supported-bands.value[1] : eutran-3' \
		' modem.generic.current-bands.value[1] : eutran-7' ' modem.generic.signal-quality.value : 75' ;;
	*--set-current-bands=eutran-3) return 0 ;;
	*'--3gpp-ussd-initiate=*123#') echo simulated ;;
	*) return 1 ;;
	esac
}
device=wan:192.168.8.1
if client_modem_read; then exit 1; fi
device=mm:0
client_modem_read | grep -q '^modem_generic_signal_quality_value=75$'
action=band
input=eutran-3
[ "$(client_mm_action)" = result=eutran-3 ]
for input in eutran-7 --help 'eutran-3;foo'; do
	if client_mm_action; then exit 1; fi
done
action=ussd
input='*123#'
[ "$(client_mm_action)" = result=simulated ]
input='123#'
if client_mm_action; then exit 1; fi
echo 'Modem routing, filtering, bands and USSD passed'
