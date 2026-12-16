#!/bin/sh
. /usr/share/easywrt/core.sh
while :; do
	for module in family gaming quality; do
		if ez_enabled "$module"; then
			( . "$EZ/$module.sh"; ez_tick )
		fi
	done
	sleep 300
done
