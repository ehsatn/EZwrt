# Ping interval jitter is the mean absolute difference of successive replies.
ez_times() {
	awk -v count="$1" '{
		for(i=1;i<=NF;i++) if($i~/^time[=<][0-9.]+$/){
			v=substr($i,6)+0; if(n){d=v-last;delta+=(d<0?-d:d)}
			total+=v;n++;last=v
		}
	} END {printf "%.1f %.1f %.1f\n", (n?total/n:-1),(n>1?delta/(n-1):-1),100*(count-n)/count}'
}
ez_ping() {
	LC_ALL=C ping -c "$1" -W 1 -w "$(($1+2))" 1.1.1.1 2>/dev/null | ez_times "$1"
}
ez_account() {
	nlbw -c csv -g mac 2>/dev/null | awk -F '\t' '{
		gsub(/"/,"")
		if(NR==1){for(i=1;i<=NF;i++)f[$i]=i;next}
		if(!f["mac"]||!f["rx_bytes"]||!f["tx_bytes"])next
		m=toupper($f["mac"]);rx=$f["rx_bytes"];tx=$f["tx_bytes"]
		if(length(m)==17 && m~/^[0-9A-F:]+$/ && rx~/^[0-9]+$/ && tx~/^[0-9]+$/)print m,rx,tx
	}'
}
ez_tick() {
	local now day
	now="$(date +%s)"
	day="$(date +%F)"
	printf '%s %s\n' "$now" "$(ez_ping 3)" >>"$RUN/history"
	tail -n 8640 "$RUN/history" >"$RUN/h.new" && mv "$RUN/h.new" "$RUN/history"
	command -v nlbw >/dev/null || return 0
	ez_account >"$RUN/count.new"
	[ -s "$RUN/count.new" ] || return 0
	mv "$RUN/count.new" "$RUN/count"
	touch "$RUN/daily"
	awk -v day="$day" 'FILENAME==ARGV[1]{
		k=$1 SUBSEP $2; if($1>=day || ++old<=3200){r[k]=$3;t[k]=$4;prev[$2]=$5;out[$2]=$6}; next
	}{k=day SUBSEP $1;seen=($1 in prev);dr=$2-prev[$1];dt=$3-out[$1]
		if(seen){r[k]+=(dr>=0?dr:$2);t[k]+=(dt>=0?dt:$3)}else{r[k]=0;t[k]=0}
		last[k]=$2;sent[k]=$3
	}END{for(k in r){split(k,p,SUBSEP);printf "%s %s %.0f %.0f %.0f %.0f\n",p[1],p[2],r[k],t[k],(k in last?last[k]:prev[p[2]]),(k in sent?sent[k]:out[p[2]])}}' "$RUN/daily" "$RUN/count" | sort | tail -n 3200 >"$RUN/d.new" && mv "$RUN/d.new" "$RUN/daily"
}
ez_rate() {
	local stats
	if [ "$1" = down ]; then
		stats="$(curl -q -fs --max-time 7 --max-filesize 10000000 -o /dev/null -w '%{size_download} %{speed_download}' 'https://speed.cloudflare.com/__down?bytes=10000000')" || return 1
	else
		stats="$(dd if=/dev/zero bs=100000 count=20 2>/dev/null | curl -q -fs --max-time 7 --data-binary @- -o /dev/null -w '%{size_upload} %{speed_upload}' https://speed.cloudflare.com/__up)" || return 1
	fi
	printf '%s\n' "$stats" | awk -v n="$2" '$1==n && $2>0{printf "%.2f",$2*8/1000000}'
}
ez_run() {
	local down up
	case "$1" in
	ping) ez_text "$(ez_ping 6)" ;;
	speed)
		down="$(ez_rate down 10000000)"
		up="$(ez_rate up 2000000)"
		ez_text "${down:-—} Mbps ↓  ·  ${up:-—} Mbps ↑" ;;
	stability)
		awk -v now="$(date +%s)" '$1>=now-2592000 {n++;if($4==100){if(!down)events++;down=1;bad++}else down=0} END{if(n)printf "%d %d %d",n,n-bad,events}' "$RUN/history" 2>/dev/null >"$RUN/summary"
		ez_text "$(cat "$RUN/summary")" ;;
	diagnose)
		local gw info
		gw="$(ip -4 route show default | awk '$2=="via"{print $3;exit}')"
		info="$(
			if [ -n "$gw" ]; then
				ping -c 1 -W 2 "$gw" >/dev/null 2>&1 && echo 'Gateway ✓' || echo 'Gateway ?'
			else echo 'Gateway —'; fi
			ping -c 1 -W 2 1.1.1.1 >/dev/null 2>&1 && echo 'Internet ICMP ✓' || echo 'Internet ICMP ?'
			timeout 3 nslookup example.org >/dev/null 2>&1 && echo 'DNS ✓' || echo 'DNS ?'
			curl -q -fs --max-time 4 -o /dev/null https://www.cloudflare.com/cdn-cgi/trace && echo 'HTTPS ✓' || echo 'HTTPS ?'
		)"
		ez_text "$info" ;;
	history) ez_text "$(tail -n 288 "$RUN/history" 2>/dev/null)" ;;
	month)
		command -v nlbw >/dev/null || { client_error 'nlbwmon'; return; }
		ez_text "$(ez_account | head -n 128)" ;;
	daily)
		command -v nlbw >/dev/null || { client_error 'nlbwmon'; return; }
		ez_text "$(awk -v d="$(date +%F)" '$1==d{print $2,$3,$4}' "$RUN/daily" 2>/dev/null | head -n 128)" ;;
	*) client_error 'Unsupported test' ;;
	esac
}
