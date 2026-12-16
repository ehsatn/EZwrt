# Record only probes actually attempted, never untested candidates.
ez_rank() {
	local dir="$1" results="$2" candidates="$3"
	touch "$dir/ez-history" || return 1
	: >"$dir/ez-next" || return 1
	awk -F '\t' -v old="$dir/ez-history" -v attempts="$dir/ez-attempts" -v nodes="$candidates" -v hist="$dir/ez-next" '
	FILENAME==nodes { key[$1]=$3 "|" $4 "|" $5; next }
	FILENAME==old {avg[$1]=$2; dev[$1]=$3; fail[$1]=$4; next}
	FILENAME==attempts {tried[$1]=1; next}
	NF>=2 && $1~/^[0-9]+$/ {ms[$2]=$1+0; line[$2]=$0}
	END {
		for(t in tried){
			k=key[t]; if(k=="")continue
			if(t in ms){
				d=ms[t]-avg[k]; if(d<0)d=-d
				dev[k]=avg[k]?0.7*dev[k]+0.3*d:0
				avg[k]=avg[k]?0.7*avg[k]+0.3*ms[t]:ms[t]
				fail[k]*=0.7
				printf "%.3f\t%s\n",ms[t]*0.55+avg[k]*0.45+dev[k]*0.5+fail[k]*600,line[t]
			}else fail[k]=fail[k]*0.7+0.3
		}
		for(t in key){k=key[t];if(!seen[k]++ && (k in avg || k in fail))printf "%s\t%.3f\t%.3f\t%.3f\n",k,avg[k],dev[k],fail[k] >hist}
	}' "$candidates" "$dir/ez-history" "$dir/ez-attempts" "$results" | sort -n | cut -f2- >"$dir/ez-ranked"
	[ ! -s "$dir/ez-next" ] || mv "$dir/ez-next" "$dir/ez-history"
	[ -s "$dir/ez-ranked" ] && [ "$(wc -l <"$dir/ez-ranked")" = "$(wc -l <"$results")" ]
}
ez_run() {
	case "$1" in
	ranking)
		ez_text "$(awk -F '\t' 'NR<=20{printf "#%d   %.0f ms   ±%.0f ms   %.0f%%\n",NR,$2,$3,100*$4}' /var/run/zirgozar/ez-history 2>/dev/null)" ;;
	wan)
		command -v mwan3 >/dev/null || { client_error 'mwan3'; return; }
		ez_text "$(mwan3 interfaces 2>/dev/null | head -n 25)" ;;
	failover)
		[ -x /etc/init.d/mwan3 ] && [ "$(uci -q show mwan3 | grep -c '=interface$')" -ge 2 ] &&
		uci -q show mwan3 | grep -q '=policy$' || { client_error 'Configure two interfaces and a policy in mwan3'; return; }
		/etc/init.d/mwan3 start >&2 && ez_ok || client_error 'mwan3 failed' ;;
	*) client_error 'Unknown action' ;;
	esac
}
