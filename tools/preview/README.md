# EasyWRT local preview

Run `python tools/preview/server.py` from the repository root and visit [the dashboard](http://127.0.0.1:18761/). The server binds to loopback. Edits to the preview and LuCI scripts and styles trigger a refresh.

- [Home](http://127.0.0.1:18761/) and [connection failure](http://127.0.0.1:18761/?offline) use the LuCI status module with sample responses. Export uses the selected 7 or 30 day range.
- [Device management](http://127.0.0.1:18761/?users) uses LuCI views. Select a row to edit the daily pause or speed limits. Sample device changes are confined to session storage.
- [Traffic priority, guest access and cellular selection](http://127.0.0.1:18761/?lab) are concept forms only. They do not configure services.
- The full LuCI forms, installation and upstream updater are outside the preview. Keep the existing package and UCI identifiers until migration is planned.

## Router verification still needed

Use a disposable test router before distributing packages. Check RPC permissions, firewall reload and reboot persistence, unsupported offload configurations, start and end boundaries, and manual block combined with a schedule. The daily pause converts the browser's current offset to UTC when saved. Save again if the desired offset changes. Time matching requires a synchronized router clock and nftables hour support.

Checks from repository root

- `node test/test-ui.js`
- `sh test/test-client-schedule.sh` (validates rule generation only)

## Panel preview

Open [configs](http://127.0.0.1:18761/?nodes) or [subscriptions](http://127.0.0.1:18761/?subscribe). Use the sample button or import newline-separated share links, including Base64-encoded lists. For custom subscription URLs, paste the content or select a text file. Only example.org entries simulate updates. No external subscription requests, real latency probes, firmware changes or router configuration writes are performed. The active node appears on Home. Changes are kept in this browser tab.

For an isolated LAN preview, serve only the preview HTML, JS, CSS and required LuCI static assets on a dedicated origin. The LAN copy is a snapshot without live reload. Use sample values only on HTTP. The temporary router instance and additional IP are not configured to survive reboot.
