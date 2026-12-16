#!/bin/sh
# Offline checks only. Do not source the rpc dispatcher or touch host networking.
set -eu
file=package/zirgozar/files/luci.zirgozar_clients
eval "$(sed -n '/^ez_uint()/,/^}/p; /^ez_free_subnet()/,/^}/p; /^ez_guest_batch()/,/^}/p; /^ez_cell()/,/^}/p' "$file")"
for n in -1 08 504 '0;exit' ''; do if ez_uint "$n" 0 503; then exit 1; fi; done
ez_uint 0 0 503
ez_uint 503 0 503
routes='default via 192.168.8.1 dev wan
192.168.73.127 dev eth0
192.168.128.0/17 dev wan'
for n in 73 147 214 245; do
	if printf '%s\n' "$routes" | ez_free_subnet "$n"; then exit 1; fi
done
printf '%s\n' "$routes" | ez_free_subnet 72
batch="$(ez_guest_batch 192.168.73 radio0 'Guest WiFi' 'offline-check')"
for rule in "input='REJECT'" "forward='REJECT'" "isolate='1'" "encryption='psk2'" "dest='wan'" "network='ezguest'" "dest_ip='192.168.0.0/16'"; do
	printf '%s\n' "$batch" | grep -Fq "$rule"
done
if printf '%s\n' "$batch" | grep -q "dest='lan'"; then exit 1; fi
ez_ports() { echo ttyUSB2; }
fuser() { return 1; }
client_arg() {
	case "$1" in port) echo ttyUSB2 ;; action) echo "$mode" ;; freq) echo 1400 ;; pci) echo "$cell" ;; esac
}
client_error() { return 1; }
ez_at() {
	case "$1" in
	ATI) echo EC25 ;;
	'AT+QNWLOCK=?') echo '+QNWLOCK: "common/lte"' ;;
	'AT+QCFG="nwscanmode"') echo '+QCFG: "nwscanmode",3' ;;
	'AT+QNWLOCK="common/lte",2,1400,42'|'AT+QNWLOCK="common/lte",0') echo OK ;;
	'AT+QNWLOCK="common/lte"') echo "+QNWLOCK: \"common/lte\",$reply" ;;
	*) return 1 ;;
	esac
}
cell=42 mode=lock reply=2,1400,42,0
ez_cell | grep -q '"success":true'
reply=2,1400,42,1
if ez_cell; then exit 1; fi
reply=2,1400,43,0
if ez_cell; then exit 1; fi
cell=504
if ez_cell; then exit 1; fi
mode=unlock reply=0,0,0,0
ez_cell | grep -q '"success":true'
echo 'Guest isolation, subnet conflicts, cell lock and readback checks passed'
