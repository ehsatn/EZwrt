# EasyWRT releases

A Windows scheduled task checks the latest stable Zirgozar GitHub Release every six hours under the signed-in user. No development snapshots are published. Missed runs resume at sign-in. The PC must be online and GitHub CLI and Git must be authenticated for the fork. GitHub Actions stays disabled for the fork.

The installed runner is a separate copy of tools/easywrt_sync.py and test/test-client-schedule.sh in the local EasyWRT directory. Reinstall both files after reviewing changes to the runner. Run the Python script with no arguments to verify a pending version or with --publish to enable publication. Logs and release directories are under %LOCALAPPDATA%/EasyWRT. A nonzero task exit requires inspection of sync.log. Stop the task using Disable-ScheduledTask -TaskName EasyWRT-StableSync.

The runner merges the stable tag in an isolated Git checkout. Conflicts, protected UI or device changes, missing checksums, failing tests or changed packaging stop publication. Review overlaps manually and push a tested integration to master. The next check retries. Existing published versions are immutable. Never force-push over a concurrent change.

The IPKs reuse the upstream release binaries. The runner checks GitHub asset digests and verifies each replaced file against the upstream source before applying the EasyWRT changes. It validates metadata, every payload file and the draft release hashes. The main package includes LuCI. The small second package supports legacy upgrades. Downloads are limited to OpenWrt 24.10 opkg on arm_cortex-a7_neon-vfpv4. These are offline checks. Installation, gateway changes and firmware flashing are never automatic.

Diagnostics use the first readable thermal zone, Linux memory and one-minute load. A user-initiated test transfers 2 MB from Cloudflare. Three tunnel requests show HTTP response time and spread. The optional Huawei H155-381 status page reads public counters from 192.168.8.1. No SMS bodies or modem credentials are collected. Missing data stays unavailable.
