# EasyWRT releases

A Windows scheduled task checks the latest stable Zirgozar GitHub Release every six hours under the signed-in user. No development snapshots are published. Missed runs resume at sign-in. The PC must be online and GitHub CLI and Git must be authenticated for the fork. GitHub Actions stays disabled for the fork.

The installed runner is a separate copy of tools/easywrt_sync.py and test/test-client-schedule.sh in the local EasyWRT directory. Reinstall both files after reviewing changes to the runner. Run the Python script with no arguments to verify a pending version or with --publish to enable publication. Logs and release directories are under %LOCALAPPDATA%/EasyWRT. A nonzero task exit requires inspection of sync.log. Stop the task using Disable-ScheduledTask -TaskName EasyWRT-StableSync.

The runner merges the stable tag in an isolated Git checkout. Conflicts, protected UI or device changes, missing checksums, failing tests or changed packaging stop publication. Review overlaps manually and push a tested integration to master. The next check retries. Existing published versions are immutable. Never force-push over a concurrent change.

The IPKs reuse the upstream release binaries. The runner checks GitHub asset digests and verifies each replaced file against the upstream source before applying the EasyWRT changes. It validates metadata, every payload file and the draft release hashes. The main package includes LuCI. The small second package supports legacy upgrades. Downloads are limited to OpenWrt 24.10 opkg on arm_cortex-a7_neon-vfpv4. These are offline checks. Installation, gateway changes and firmware flashing are never automatic.

Diagnostics use the first readable thermal zone, Linux memory and one-minute load. A user-initiated test transfers 2 MB from Cloudflare. Three tunnel requests show HTTP response time and spread. The modem picker lists private IPv4 default gateways and attached devices visible to mmcli. On request it reads selected public HiLink counters or falls back to WAN interface byte counters. These totals may include traffic from multiple clients. SMS opens the native WebUI on compatible devices. No modem passwords or inbox contents are collected.

For USB modems already managed by ModemManager, supported LTE and NR bands can be selected individually or reset to all. This may interrupt connectivity. USSD initiation is available for idle sessions only. Carrier fees may apply. No automatic retries. These controls are separate from Ethernet modem management. Interactive USSD replies and universal SMS management are not implemented. Run sh test/test-modems.sh for offline checks.

## Network controls

Open User Management → Network. The local browser preview uses the same view with simulated RPC. Only the installed OpenWrt package applies changes.

* Game priority is temporary. It shapes both LAN and WAN interfaces with HTB and fq_codel and marks direct forwarded IPv4 traffic before NAT. The selected client receives a 25% guarantee and first access to spare bandwidth. Set both limits below sustained link capacity. Use a reserved IPv4 address. Proxied, offloaded or tunneled traffic may bypass this classification. Requires tc-full, HTB, fq_codel, nftables, a single default path and flow offloading disabled. Stop before changing client or upgrading. Reboot clears both queues.
* Guest creates persistent WPA2 Wi-Fi with its own bridge, address pool and firewall zone. It requires fw4, dnsmasq, a wan zone and an active radio supporting an additional AP. Guest clients may request DHCP and DNS, and forward IPv4 to WAN. Private ranges are blocked. Existing custom firewall rules and proxy redirects require separate verification. Back up before use. Verify isolation from a guest device before sharing credentials.
* Cell lock requires an unused Quectel USB AT port, atinout, timeout and common/lte with EARFCN and PCI (EC2x, supported EG variants or EM05). Set LTE-only mode first. A readback confirms modem configuration, not successful network attachment. Unlock may require restarting the modem. Ethernet HiLink gateways cannot use this driver. See https://forums.quectel.com/uploads/short-url/w8Y0o7voqL5apyCaZtpszM0up1D.pdf#page=94

Run sh test/test-network.sh offline. Linux queue integration test uses unshare -n sh test/test-game-netns.sh as root inside a disposable network namespace. The --local-build runner option rebuilds the latest stable package against remote master without publishing it or replacing the release directory.

## EasyWRT + modules

Find the module center in User Management. Modules default to off on a router. The browser demo starts with simulated results and enabled controls. The optional scheduler uses procd and starts when quality, gaming or family is enabled. Counters, network samples, signal readings and server history are volatile. Settings in /etc/easywrt include the flags and local backup. Disable automations before switching to a smaller package.

Run python tools/easywrt_sync.py --local-build for all modules, or append --modules quality safety home for a smaller local IPK. Gaming and family include the quality helpers. Existing core screens remain included. The selection applies to this build. Normal stable releases ship all module files and preserve activation flags.

* Quality checks ICMP, Cloudflare throughput, DNS, interface and gateway availability. ICMP filtering can look like packet loss. nlbwmon must be configured for the LAN. Daily totals start at the first successful sample and billing periods follow nlbwmon. A restart loses daily deltas. Intervals are approximate.
* Gaming estimates latency under a short download, checks the WAN topology against ipify and inspects UPnP via miniupnpc. It cannot determine a console-specific NAT type. SQM and mwan3 actions require existing configuration. Saved primary priority is retried when the client appears. Extra devices are session-only.
* Routing ranks only tested nodes by observed duration, recent failures and variation. It keeps original millisecond measurements. No identities or payloads are exported.
* Family uses router time. Wi-Fi operations can disconnect clients. Use Ethernet during configuration. Per-MAC quotas apply to forwarded packets, depend on nlbwmon and update about every five minutes. Group labels do not imply shared quotas. Use the existing per-device access timer for individual controls.
* Modem reads supplied signal metrics and individual received SMS through ModemManager. Only an unoccupied supported USB AT port can return Quectel LTE neighbors. RSRP comparison does not imply a verified throughput win. No automatic tower switching.
* Safety stores one private Zirgozar configuration snapshot before in-app updates and can restore it. This is not a firmware or IPK rollback. Back up router settings separately. Review the report before sharing.
* Home stores display preferences in the local browser. Live traffic uses WAN interface deltas while visible. Use HTTPS for manifest support. No offline cache of authenticated data.
