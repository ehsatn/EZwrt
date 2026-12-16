#!/bin/sh
# Offline fixtures. No modem, network requests or host changes.
set -eu
EZ=package/luci-app-zirgozar/root/usr/share/easywrt
RUN="$(mktemp -d)"
trap 'rm -f "$RUN"/count "$RUN"/daily "$RUN"/history "$RUN"/nodes "$RUN"/results "$RUN"/ez-*; rmdir "$RUN"' EXIT
. "$EZ/quality.sh"
[ "$(printf 'time=10.0 ms\ntime=12.0 ms\ntime=9 ms\n' | ez_times 4)" = '10.3 2.5 25.0' ]
[ "$(printf '' | ez_times 4)" = '-1.0 -1.0 100.0' ]
ez_ping() { echo '20.0 3.0 0.0'; }
nlbw() { printf '"mac"\t"rx_bytes"\t"tx_bytes"\n"02:00:00:00:ab:cd"\t%s\t1200\n' "$rx"; }
rx=1200
ez_tick
rx=3000
ez_tick
grep -q '02:00:00:00:AB:CD 1800 0 3000 1200' "$RUN/daily"
rx=50
ez_tick
grep -q '02:00:00:00:AB:CD 1850 0 50 1200' "$RUN/daily"
. "$EZ/routing.sh"
printf 'a\tlabel1\tvless\texample.org\t443\nb\tlabel2\tvless\texample.net\t80\n' >"$RUN/nodes"
printf 'a\nb\n' >"$RUN/ez-attempts"
printf '000040\tb\n' >"$RUN/results"
ez_rank "$RUN" "$RUN/results" "$RUN/nodes"
printf '000030\ta\n000040\tb\n' >"$RUN/results"
ez_rank "$RUN" "$RUN/results" "$RUN/nodes"
[ "$(head -1 "$RUN/ez-ranked" | cut -f2)" = b ]
echo 'Quality, traffic resets and routing history passed'
