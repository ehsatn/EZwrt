ez_backup() (
	umask 077
	mkdir -p /etc/easywrt || exit 1
	# Do not leave an incomplete archive on flash.
	tmp="$(mktemp -d /tmp/ezbackup.XXXXXX)" || exit 1
	trap 'rm -f "$tmp/save.tar"; rmdir "$tmp"' EXIT
	ZGZ_BACKUP_OUT="$tmp/save.tar" /usr/libexec/zgz-router backup >&2 &&
	tar -tf "$tmp/save.tar" | grep -qx 'etc/config/zirgozar' || exit 1
	space="$(df -k /etc | awk 'END{print $4}')"
	[ "$space" -gt "$(( $(wc -c <"$tmp/save.tar")/1024 + 4096 ))" ] || exit 1
	cp "$tmp/save.tar" /etc/easywrt/backup.new && chmod 600 /etc/easywrt/backup.new &&
	mv /etc/easywrt/backup.new /etc/easywrt/backup.tar
)
ez_run() {
	local item info
	case "$1" in
	report)
		info="$(
			printf 'Kernel %s\n' "$(uname -r)"
			awk '/MemAvailable:/{print "RAM free",int($2/1024),"MiB"}' /proc/meminfo
			df -k /etc | awk 'END{print "Storage free",int($4/1024),"MiB"}'
			for item in tc nft nlbw mmcli atinout upnpc mwan3 curl; do
				if command -v "$item" >/dev/null; then echo "$item ✓"; else echo "$item —"; fi
			done
			for item in passwall passwall2 openclash sing-box sqm; do
				if [ -x "/etc/init.d/$item" ] && "/etc/init.d/$item" running >/dev/null 2>&1; then echo "$item · running"; fi
			done
			[ ! -s "$CFG/backup.tar" ] || echo "Backup · $(wc -c <"$CFG/backup.tar") B"
		)"
		ez_text "$info" ;;
	backup) ez_backup && ez_ok || client_error 'Backup failed' ;;
	restore)
		[ -s "$CFG/backup.tar" ] && ZGZ_RESTORE_IN="$CFG/backup.tar" /usr/libexec/zgz-router restore >&2 &&
			/etc/init.d/zirgozar restart >&2 && ez_ok || client_error 'Check backup and service status' ;;
	*) client_error 'Unknown action' ;;
	esac
}
