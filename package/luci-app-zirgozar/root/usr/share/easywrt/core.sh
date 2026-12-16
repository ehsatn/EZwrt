# SPDX-License-Identifier: AGPL-3.0-or-later
EZ=/usr/share/easywrt
CFG=/etc/easywrt
RUN=/var/run/easywrt
umask 077
mkdir -p "$RUN" || exit 1
chmod 700 "$RUN" || exit 1
ez_modules="quality gaming routing family modem safety home"
ez_enabled() { [ -f "$CFG/$1.on" ] && [ -f "$EZ/$1.sh" ]; }
ez_ok() { printf '{"success":true}\n'; }
ez_text() { client_json; json_add_string text "$1"; json_dump; }
ez_list() {
	local name
	client_json
	for name in $ez_modules; do
		[ -f "$EZ/$name.sh" ] || continue
		if ez_enabled "$name"; then json_add_boolean "$name" 1; else json_add_boolean "$name" 0; fi
	done
	json_dump
}
ez_dispatch() {
	local name op a b c
	name="$(client_arg module)"
	op="$(client_arg op)"
	case "$name" in quality|gaming|routing|family|modem|safety|home) ;; *) client_error 'Unknown module'; return ;; esac
	[ -f "$EZ/$name.sh" ] || { client_error 'Module not installed'; return; }
	. "$EZ/$name.sh"
	case "$op" in
	enable)
		mkdir -p "$CFG" && touch "$CFG/$name.on" || { client_error 'Cannot enable'; return; }
		case "$name" in quality|family|gaming)
			if ! /etc/init.d/easywrt enable >&2 || ! /etc/init.d/easywrt start >&2; then
				rm -f "$CFG/$name.on"; client_error 'Scheduler failed'; return
			fi ;;
		esac
		ez_ok; return ;;
	disable)
		if type ez_before_disable >/dev/null 2>&1; then ez_before_disable || return; fi
		rm -f "$CFG/$name.on" || { client_error 'Cannot disable'; return; }
		if ! ez_enabled quality && ! ez_enabled family && ! ez_enabled gaming; then
			/etc/init.d/easywrt stop >&2
			/etc/init.d/easywrt disable >&2
		fi
		ez_ok; return ;;
	esac
	ez_enabled "$name" || { client_error 'Enable module first'; return; }
	a="$(client_arg a)"
	b="$(client_arg b)"
	c="$(client_arg c)"
	ez_run "$op" "$a" "$b" "$c"
}
