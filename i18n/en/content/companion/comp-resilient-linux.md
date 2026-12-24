---
id: comp-resilient-linux
title: "Resilient onboard Linux: degradation, store-and-forward, read-only root, watchdogs"
level: L3
readingTime: 45 min
firmware: Raspberry Pi OS · systemd
status: published
added: 2026-12-20
tags:
  - Linux
  - systemd
  - Raspberry Pi
  - reliability
related:
  - comp-raspberry
  - comp-intro
  - emb-basics
  - comp-jetson-nano
next:
  - comp-field-updates
---

## summary
A companion computer that works on the desk and dies in the field usually dies of the same few things: one broken part takes the whole stack down, data is lost when the link drops, a power cut corrupts the root file system, the computer boots too slowly to be ready when the pilot is, or it hangs and nobody restarts it. This module turns the single service from `comp-raspberry` into a system that keeps flying with parts missing. It covers graceful degradation (which parts may die and which may not), store-and-forward for telemetry and logs during link loss, a read-only root with a separate data partition, boot time measured with `systemd-analyze`, the chain of watchdogs from your script to the hardware timer, and a survivability test run before a demo. Updates in the field (A/B partitions and rollback) and building your own image (Yocto or Buildroot) are the next two modules of the block.

## theory
### Degradation is a design, not luck
Write down every part of the onboard stack and answer three questions for each: what happens to the vehicle if it dies, what keeps running, and who finds out. A typical table:

| Part | If it dies | What must keep running | Who finds out |
|---|---|---|---|
| FC link (UART, mavlink-router) | the companion is blind and mute | the FC flies its own failsafe | the FC, by the lost companion heartbeat |
| Camera or detector | no detections | telemetry, logs, the link to the GCS | the GCS, by a status message |
| Ground link (Wi-Fi, LTE) | the GCS sees nothing from the companion | logging, the spool fills | the operator, by the silence; the companion, by missing acks |
| Data drive (USB stick, SSD) | no logs, no spool | everything that flies | the GCS, by a status message |

The responsibility boundary from `comp-intro` stays: the flight controller never depends on the companion to stay in the air. Inside the companion the rule is the same, one level down: an optional part may not take a core part with it.

### Dependencies decide who dies with whom
systemd expresses the table above in unit dependencies, and the wrong one is the most common way to wire a whole stack to its weakest part:

- `Requires=`: if the listed unit is stopped or restarted explicitly, this unit is stopped or restarted too; with `After=` on it, a failed start of the listed unit stops this one from starting. The systemd manual itself says that `Wants=` is often the better choice for a system that has to survive failing services.
- `Wants=`: the listed unit is started too, but its failure has no effect on this one. This is the dependency for optional parts.
- `BindsTo=`: stronger than `Requires=`; this unit also stops when the other one stops by itself (a device unplugged, a process exiting).
- `After=`/`Before=` only order the starts; they pull nothing in.

So the router keeps `Requires=` in the logger from `comp-raspberry` (without the FC stream the logger has nothing to do), while a detector service is pulled in with `Wants=` by a target of your own, and nothing core lists it at all. `RequiresMountsFor=/data` adds `Requires=` and `After=` on the mounts a path needs: the spool service may not start without its drive, the rest does not care.

A service that crash-loops is stopped by the start rate limit (`StartLimitIntervalSec=` and `StartLimitBurst=`): after that many starts in the interval, systemd refuses to start it again. `StartLimitAction=` can then reboot the whole computer, which is exactly wrong for an optional part in flight: a detector that dies ten times would take the router, the logger and the link with it. Reserve reboot actions for the part without which the companion is useless anyway, and report the failure of the rest (`OnFailure=` starts a unit of your choice, for example one that sends a status message through the router).

### Store-and-forward
A live MAVLink stream is a "now" channel: what is not delivered while the link is down is gone. Logs, detections and your own telemetry archive are different: they should reach the ground eventually, so they go through a spool, a queue on disk that survives the outage and the power cut. Five rules make a spool work:

1. **Write first, send second.** Every record goes to disk before it is sent; the ground acknowledges what it received, and the spool deletes only acknowledged records.
2. **Every record has an identity that is never reused.** A sequence number alone breaks after a power cut: the records written since the last `fsync` are lost, the counter restarts from the last record on disk, and new data gets the old numbers that the ground has already seen and will throw away. A boot counter saved at every start makes the identity `(boot, seq)` unique.
3. **The tail can be torn.** A cut in the middle of a write leaves half a record at the end of the file. Each record carries its length and a CRC, and recovery reads up to the first record that does not check and cuts the rest.
4. **At least once, duplicates removed at the ground.** An acknowledgement can be lost, so the spool sends some records twice; the ground keeps the identities it has seen and drops repeats.
5. **The spool is bounded.** Size it for the longest outage you plan for (records per second × seconds × bytes per record), and decide in advance what goes when it is full: here, the oldest records.

Which data is durable, and when, is the core of rule 2. `write()` puts data into the page cache, not on the card; ext4 commits its journal every 5 s by default (`commit=5`), so after a power cut up to the last 5 s of changes can be gone without the file system being damaged. `fsync()` on a file pushes it to the device; for a new or renamed file the directory entry is a separate piece of metadata, so a state file is replaced by writing a temporary file, `fsync`, `rename` over the old one (an atomic replace) and `fsync` on the directory. The lab script does exactly this, and its simulation shows what is lost: with `fsync` once a second at 10 records/s, a cut loses at most the 9 to 10 records since the last one.

### Read-only root and a data partition
`comp-raspberry` showed the quick fix: the Overlay File System option in `raspi-config`. Underneath is the kernel's overlayfs: a read-only lower layer (the real root), a writable upper layer, and a work directory on the same file system as the upper one; the merged view looks like a normal root. `raspi-config` installs the `overlayroot` package and adds `overlayroot=tmpfs` to the kernel command line, so the upper layer is in RAM and every change disappears at reboot. By default overlayroot does the same to the other disk drives in `fstab` (its `recurse` option), a data drive included; step 3 turns that off. That is the point: a power cut can no longer leave the root half-written, and every boot starts from the same known state.

What must survive goes to a separate partition or drive, mounted on its own (`/data` in this module) and written with the rules from the previous section. Two `fstab` options keep it from breaking the boot: `nofail` makes the mount only wanted, so the boot continues whether or not it succeeds, and `x-systemd.device-timeout=` limits how long systemd waits for the device to appear. A missing USB stick then costs the spool, not the flight.

The systemd journal with `Storage=volatile` lives in `/run/log/journal`, which is RAM; with `persistent` it goes to `/var/log/journal`, which on an overlay root is RAM too. To keep the journal of the boot that crashed, point `/var/log/journal` at the data drive (a bind mount or a symbolic link) and cap it with `SystemMaxUse=`. journald writes its files to disk every `SyncIntervalSec=` (5 min by default), but immediately after a message of priority CRIT, ALERT or EMERG, so the important lines of a dying service make it to disk.

### Boot time is a number you measure
A companion that needs a minute to boot is not ready when the pilot is, and after an in-flight brownout it is not back before the landing. `systemd-analyze time` prints the time spent in the kernel, in the initrd and in userspace until all services were started; the manual warns that this is the moment they were spawned, not the moment they finished initializing. On a Raspberry Pi the time spent in the boot ROM, the bootloader and the firmware before the kernel is not in that line, so the honest number is power-on to the first useful output (a heartbeat or the first spool record at the GCS), measured with a stopwatch or a GPIO.

`systemd-analyze blame` lists units by how long they took to start, and `systemd-analyze critical-chain <unit>` shows the chain of units that your unit waited for. The usual culprit is a wait for the network: a service ordered `After=network-online.target` waits until the network is configured, which can take tens of seconds (the example in the systemd manual spends 20.9 s in `systemd-networkd-wait-online.service`). A flight service that talks to the FC over a UART and to a local router does not need it.

### The watchdog chain
Each watchdog covers the level above it, and the chain is only as strong as its lowest working link:

1. **Your loop → systemd:** `WatchdogSec=` with `WATCHDOG=1` from the main loop catches a hung process (the setup and its trap are in `comp-raspberry`, step 3).
2. **systemd → the hardware timer:** `RuntimeWatchdogSec=` in `/etc/systemd/system.conf` makes systemd open the hardware watchdog (`/dev/watchdog0`) and ping it at least every half of the timeout; if systemd or the kernel hangs, the timer reboots the computer. The hardware may not support every value and the closest one is used. On Raspberry Pi 1 to 5 the timer is the SoC's PM block driven by `bcm2835_wdt` (on the Pi 5 the BCM2712 PM block uses the same driver), and its hardware maximum is 15 s. A larger value is not safe on every kernel: the driver in Raspberry Pi kernel 6.12 writes the timeout into a 20-bit field of 1/65536 s ticks without a limit, so 16 s becomes 0 and 20 s becomes 4 s; the driver in 6.18 writes the maximum instead. `wdctl` prints the device, its identity and the timeout in use.
3. **The companion → the FC:** the autopilot does not see a hardware reset; it sees the companion's heartbeat stop. What it does then (keep flying, hold, return) is the FC's failsafe, set on the FC (`comp-intro`, `ap-companion`).

The same idea on a microcontroller (an independent watchdog fed only from the main loop) is in `emb-basics`.

### Test it before the demo
A system is survivable when you have broken it on purpose and seen it recover, not when the units look right. A minimal matrix: pull the power at random moments, unplug the camera, the data drive and the ground link one at a time, freeze a process, crash the kernel, and for each write down what you expected (from the degradation table), what happened, and how long recovery took. Run it on the bench with the props off, on the same image and hardware that will fly.

### Place in the system

- **Receives:** the single service, router and power setup from `comp-raspberry`; the responsibility boundary from `comp-intro`; the microcontroller watchdog idea from `emb-basics`.
- **Provides:** a degradation table and unit dependencies that follow it; a spool that delivers logs after a link loss and a power cut; a read-only root with a data drive; a measured boot time; a tested watchdog chain; health reporting to the GCS (`comp-jetson-nano` shows HEARTBEAT and NAMED_VALUE_FLOAT from a companion).
- **If you get this wrong:** an optional service with `Requires=` or a reboot action takes the link down with it; a spool without a boot counter silently throws away new data after a power cut; a missing USB stick without `nofail` stops the boot; a service waiting for `network-online.target` adds tens of seconds; a hardware watchdog that was never tested is not there.

## practice
> **Lab card**
> - **Goal:** make the companion stack from `comp-raspberry` survive the loss of its optional parts, the ground link and the power, and measure its boot time and watchdog recovery
> - **Equipment and software:** a Raspberry Pi 4 or 5 with Raspberry Pi OS, the stack from `comp-raspberry` (mavlink-router, `uav-telemetry.service`), an FC on the bench, a laptop on the same Wi-Fi, a USB stick (it will be erased), a bench 5 V supply or the BEC with the props off, a stopwatch; `examples/store-forward/spool.py` from the repository
> - **Input data:** `examples/store-forward/spool_output.txt` (the expected simulation report); the `fstab` line, the units and the watchdog drop-in are in steps 1, 3 and 5
> - **Steps:** 1 degradation table and dependencies; 2 store-and-forward, simulated then real; 3 read-only root and `/data`; 4 boot time; 5 watchdog chain; 6 survivability run
> - **Expected result:** a degradation table; the simulation report matching the saved file; ground counts after a 2 min outage and a power cut; `findmnt` showing `overlay` on `/`; a boot time table before and after; recovery times for a frozen process and a crashed kernel; a filled survivability matrix
> - **Pass criteria:** stopping the detector leaves the router and the logger active; after the outage and the cut, made − lost − dropped − unsent = unique at the ground, lost ≤ 10; a file written to `/home` is gone after a reboot and one in `/data` is not; boot to the first record at the ground is measured and its slowest unit explained; the kernel crash ends in a reboot within RuntimeWatchdogSec + boot time; every row of the matrix recovered without manual action or is listed as a known limit
> - **Typical errors:** an optional unit with `Requires=` or `StartLimitAction=reboot`; reusing sequence numbers after a power cut; no `nofail` on the data drive, so the boot stops without it; reading the `systemd-analyze time` total as the time to a ready system; a watchdog timeout above the hardware maximum; testing on the image you edit every day instead of the flight image
> - **Safety:** props off on every step, the FC on the bench; power cuts and the kernel crash only with the overlay on or nothing on the SD card you cannot lose; the USB stick is erased in step 3, so check its device name twice; never put a reboot action on a service of a vehicle in flight; the hardware watchdog test reboots the Pi without a shutdown

**Not verified on hardware.** The commands of this lab were checked against the documentation and source code listed in the references; nobody has run the lab on a Raspberry Pi 5 for this course yet. If a step behaves differently, trust what you see and write it down.

### Step 1. The degradation table and the dependencies
Fill in the table from the theory section for your own stack, one row per service and device. Then check that the units say the same. For each core unit, `systemctl list-dependencies <unit>` shows what it pulls in, and `systemctl show -p Requires,Wants,BindsTo <unit>` shows how. An optional detector goes into a target of its own:

```ini
# /etc/systemd/system/uav-optional.target
[Unit]
Description=Optional onboard parts
Wants=uav-detector.service
After=uav-telemetry.service

[Install]
WantedBy=multi-user.target
```

**What this block is.** A systemd unit file of the type target, a named group of units; its first line is a comment with the path where the file goes. Create it on the Pi with `sudo nano /etc/systemd/system/uav-optional.target`, paste the lines and save, then run `sudo systemctl daemon-reload` so that systemd reads the new file, and `sudo systemctl enable --now uav-optional.target` so that the group starts now and on every boot. `Wants=` pulls the detector in without making anything depend on it: if the detector fails, the target and the rest of the stack stay up. `After=` only sets an order, and here only for the target itself: it counts as reached after the telemetry service has started. It does not delay the detector; a detector that has to start after telemetry needs `After=uav-telemetry.service` in its own unit. `WantedBy=multi-user.target` is what `enable` uses to hook the group into the normal boot.

Check: `sudo systemctl stop uav-detector`, then `systemctl is-active mavlink-router uav-telemetry` must print `active` twice. Make the detector crash in a loop (a test drop-in from `sudo systemctl edit uav-detector`: `[Service]`, an empty `ExecStart=`, then `ExecStart=/bin/false` and `Restart=on-failure`) and watch it hit the start limit in `systemctl status uav-detector` while the other two stay active.

### Step 2. Store-and-forward
First the simulation on the laptop or the Pi: `python3 examples/store-forward/spool.py simulate`. The report must match `spool_output.txt`. Read its three runs:

```
B. as A plus a 5 s power cut at 120.0 s
  records made 2950, unique at ground 2941, duplicates dropped 190
  lost in the power cut (not fsync'ed) 9, torn tail cut 7 bytes
  dropped because the spool was full 0, still unsent at 300 s 0
  check: made - lost - dropped - unsent = 2941 = unique at ground 2941
```

**What this block is.** The middle part of the report that `spool.py simulate` prints, run B: you read it and do not type it. `records made` is how many records the air side produced, `unique at ground` is how many different ones arrived, and `duplicates dropped` is how many repeats the ground threw away. The next two lines count the losses: the records not yet saved to disk at the power cut, the bytes of a half-written record removed at the restart, the records dropped because the spool was full and the records still waiting at the end. The last line is the bookkeeping check: made minus lost, dropped and unsent must equal what the ground got.

Run A (a 120 s outage, no power cut) delivers all 3000 records; 198 deliveries were repeats because acks were lost, and the ground dropped them. Run B loses the 9 records written after the last `fsync` and cuts a 7-byte torn tail; nothing else. Run C shows a spool that is too small: 600 records hold 60 s at 10 Hz, the outage is 120 s, and 542 records are dropped. Size check: 120 s × 10 records/s = 1200 records; at 64 bytes each that is 77 kB, so the spool size is never a storage problem, only a decision.

Then the real link. On the laptop: `python3 spool.py ground --listen 0.0.0.0:14600 > ground.txt`. On the Pi (after step 3, or in a temporary directory for now): `python3 spool.py air --spool /data/spool --ground <laptop IP>:14600`. Stop the ground side for 2 min (Ctrl+C) and start it again with `>> ground.txt`, so the file is appended to and not overwritten: the backlog arrives at the 20 records per packet the script sends. Then pull the Pi's power during a second outage, power it back and start `air` again: its first line reports the unsent records found on disk and the torn tail. Count at the ground: `sort -u -k1,1n -k2,2n ground.txt | awk '{print $1}' | uniq -c` gives the records per boot (`sort -u` drops records printed twice, because a restarted ground side forgets what it has seen); the numbers per boot must have no gaps except the last records before the cut.

### Step 3. Read-only root and /data
Plug in the USB stick, find it with `lsblk` (here `/dev/sda`; check that it is the stick and not your SSD), and format it: `sudo mkfs.ext4 -L UAVDATA /dev/sda1` after creating one partition with `sudo fdisk /dev/sda`. Add to `/etc/fstab`:

```
LABEL=UAVDATA  /data  ext4  defaults,noatime,nofail,x-systemd.device-timeout=5s  0  2
```

**What this block is.** One line for the file `/etc/fstab`, the table of drives that Linux mounts at boot: add it at the end with `sudo nano /etc/fstab` and change nothing else there. Its fields are the drive, found by the label `UAVDATA` that you gave it in `mkfs.ext4`; the folder where it appears, `/data`; the file system type; the options; and two numbers, 0 and 2, for the backup tool and for the order of the disk check. Among the options `noatime` stops Linux from writing the access time on every read, `nofail` lets the boot go on when the stick is missing, and `x-systemd.device-timeout=5s` limits the wait for the stick to 5 s.

`sudo mkdir /data && sudo mount -a && findmnt /data`, then `sudo chown pilot: /data` (your user from `comp-raspberry`) so the spool can write there. Copy the lab script with `sudo cp examples/store-forward/spool.py /opt/uav/` and run the spool as a service that needs the drive:

```ini
# /etc/systemd/system/uav-spool.service
[Unit]
Description=Store-and-forward spool
RequiresMountsFor=/data

[Service]
ExecStart=/usr/bin/python3 /opt/uav/spool.py air --spool /data/spool --ground <laptop IP>:14600
Restart=always
User=pilot

[Install]
WantedBy=multi-user.target
```

**What this block is.** A systemd service file; its first line is a comment with the path. Create it with `sudo nano /etc/systemd/system/uav-spool.service`, paste the lines and replace `<laptop IP>` with the address of your laptop and `pilot` with your user name if it differs, then run `sudo systemctl daemon-reload`. `RequiresMountsFor=/data` makes the service wait for the drive and not start without it, `ExecStart=` is the command the service runs (the `air` side of the lab script), `Restart=always` starts it again whenever it exits, and `User=pilot` runs it as your user and not as root.

`sudo systemctl enable --now uav-spool`; stop it while you run `air` by hand in step 2, so that only one process writes to `/data/spool`. Now turn on the overlay: `sudo raspi-config` → Performance Options → Overlay File System → yes; answer no when it asks to write-protect the boot partition and when it offers to reboot. `raspi-config` writes `overlayroot=tmpfs` into the kernel command line, and with exactly that text overlayroot puts `/data` under an overlay in RAM too: the spool would be gone after every power cut. Limit the overlay to the root with `sudo sed -i 's/overlayroot=tmpfs /overlayroot=tmpfs:recurse=0 /' /boot/firmware/cmdline.txt`, which changes that one word in the file, then `sudo reboot`. Check: `findmnt /` shows the file system type `overlay`, `cat /proc/cmdline` contains `overlayroot=tmpfs:recurse=0`, and `findmnt /data` still shows `ext4` on the stick; if `/data` shows `overlay`, the word was not changed. `raspi-config` cannot turn this overlay off, because it looks for the text it wrote itself. To turn it off, run `sudo sed -i 's/overlayroot=tmpfs:recurse=0 //' /boot/firmware/cmdline.txt` and reboot. Write a file to your home directory and one to `/data`, reboot: the first is gone, the second is there. Boot once without the stick: the boot must finish, and only `uav-spool` must stay down: `systemctl status uav-spool` shows it inactive, and `journalctl -b | grep 'Dependency failed'` names it (a unit whose dependency failed is not listed by `systemctl --failed`). To change the system later, turn the overlay off with that command, reboot, change, turn it on again the same way.

### Step 4. Boot time
The overlay from step 3 is on, so every change to the system in this step and the next one is gone after a reboot: turn the overlay off before you change units or settings, and on again when you are done. On the image as it is now: `systemd-analyze time`, `systemd-analyze blame | head -15`, `systemd-analyze critical-chain uav-telemetry.service`. Then the stopwatch: from plugging in the power to the first record at the ground (step 2) or the first heartbeat in the GCS through the router. Record both. Find the slowest unit on the chain of your service; if it is a wait for the network, remove `network-online.target` from your units if they do not need it, disable the services the vehicle does not use (`systemctl disable --now <unit>`, one at a time, checking after each), and measure again. Write the table: before, after, what you changed, why it was safe.

### Step 5. The watchdog chain
`sudo wdctl` prints the hardware watchdog device, its identity and its timeout; write them down. Create `/etc/systemd/system.conf.d/watchdog.conf`:

```ini
[Manager]
RuntimeWatchdogSec=10s
RebootWatchdogSec=2min
```

**What this block is.** A drop-in settings file for the systemd manager itself. Create the folder first with `sudo mkdir -p /etc/systemd/system.conf.d`, then the file with `sudo nano /etc/systemd/system.conf.d/watchdog.conf`; if the overlay from step 3 is on, turn it off first, as step 4 says, or the file is gone after the reboot. `RuntimeWatchdogSec=10s` tells systemd to arm the hardware watchdog with a 10 s timeout and to keep pinging it while the system runs; when the pings stop, the hardware resets the Pi. `RebootWatchdogSec=2min` is the same guard for a reboot that hangs: after 2 min the watchdog forces it.

Keep `RuntimeWatchdogSec` at 15 s or less on any Raspberry Pi: on kernel 6.12 the driver wraps a larger value around (see the watchdog chain in the theory). Reboot; `systemctl show -p RuntimeWatchdogUSec` prints the value systemd uses, and `journalctl -b | grep -i watchdog` shows the device it opened. Test the levels from the top:

- `sudo kill -STOP $(systemctl show -p MainPID --value uav-telemetry)`: `Watchdog timeout` in the journal and a restart (the level from `comp-raspberry`); time it.
- `echo c | sudo tee /proc/sysrq-trigger`: a kernel crash; writing to this file is allowed for root whatever `kernel.sysrq` says. Nothing pings the hardware timer any more, and the Pi must reboot by itself. Time from the crash to the first record at the ground. If the Pi reboots much sooner than RuntimeWatchdogSec, the kernel's own panic timeout did it (`sysctl kernel.panic`); for this test set it to 0 and repeat to see the watchdog alone.
- In the GCS, watch the FC: the companion heartbeat stops and comes back; the FC must not change mode on the bench unless you set a failsafe for it.

### Step 6. The survivability run
Fill in the matrix on the flight image, with the props off:

| Test | Expected (from the table) | Seen | Recovery time |
|---|---|---|---|
| 20 power cuts at random moments | boots every time, spool intact | | |
| Camera unplugged | detector failed, telemetry and link up | | |
| Data drive unplugged | spool failed, status sent, the rest up | | |
| Ground link down 5 min | spool fills, everything arrives later | | |
| Process frozen | systemd restarts it | | |
| Kernel crash | hardware watchdog reboots | | |

Self-check: the lab is done when the pass criteria in the lab card hold: the optional parts die alone, the spool count balances, the overlay and `/data` behave as described, the boot time is measured and explained, both watchdog levels recovered with their times written down, and every row of the matrix either recovered without manual action or is written down as a known limit with what you will do about it.

## diagnostics
- **Symptom:** stopping the detector also stops the router or the logger
  - Possible cause: a core unit lists the detector with `Requires=` or `BindsTo=`, or they share a unit.
  - What to do: pull the detector in with `Wants=` from a separate target; check with `systemctl show -p Requires,Wants,BindsTo`.
- **Symptom:** the Pi reboots when one service keeps crashing
  - Possible cause: `StartLimitAction=reboot` or `FailureAction=reboot` on a non-core unit.
  - What to do: remove the action, report the failure with `OnFailure=` instead.
- **Symptom:** after a power cut the ground has old data and is missing new records
  - Possible cause: sequence numbers restart after the cut and repeat numbers the ground already has.
  - What to do: identify records by (boot, seq) with a boot counter saved atomically at every start.
- **Symptom:** the spool will not start after a power cut, or it crashes reading its files
  - Possible cause: a torn record at the end of a segment.
  - What to do: length and CRC on every record; read up to the first bad one and cut the rest.
- **Symptom:** the boot stops in the emergency shell when the USB stick is not plugged in
  - Possible cause: no `nofail` on the data drive in `fstab`.
  - What to do: add `nofail,x-systemd.device-timeout=5s`; make only the spool depend on `/data`.
- **Symptom:** changes to the system vanish after a reboot
  - Possible cause: the overlay is on, and that is its purpose.
  - What to do: turn the overlay off as in step 3, change, turn it on; keep data in `/data`.
- **Symptom:** `systemd-analyze time` says 12 s, but the GCS sees the companion after 40 s
  - Possible cause: the line covers kernel and userspace until services were started; the firmware before the kernel and the service's own start are not in it.
  - What to do: measure from the power to the first useful output; find the wait with `critical-chain`.
- **Symptom:** the kernel crash test leaves the Pi hanging
  - Possible cause: `RuntimeWatchdogSec` is not set, the setting did not load, or no watchdog device was found.
  - What to do: `systemctl show -p RuntimeWatchdogUSec`, `wdctl`, `journalctl -b | grep -i watchdog`.
- **Symptom:** the journal of the boot that crashed is empty
  - Possible cause: the journal lives in RAM (`volatile`, or `persistent` on the overlay).
  - What to do: put `/var/log/journal` on the data drive, cap it with `SystemMaxUse=`.

## references
- systemd.unit — Requires=, Wants=, BindsTo=, RequiresMountsFor=, StartLimitIntervalSec=, StartLimitAction= | https://www.freedesktop.org/software/systemd/man/latest/systemd.unit.html | primary | A
- systemd.service — Restart=, WatchdogSec= | https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html | primary | A
- systemd-system.conf — RuntimeWatchdogSec=, RebootWatchdogSec= | https://www.freedesktop.org/software/systemd/man/latest/systemd-system.conf.html | primary | A
- systemd-analyze — time, blame, critical-chain | https://www.freedesktop.org/software/systemd/man/latest/systemd-analyze.html | primary | A
- systemd.mount — nofail, x-systemd.device-timeout= | https://www.freedesktop.org/software/systemd/man/latest/systemd.mount.html | primary | A
- journald.conf — Storage=, SyncIntervalSec=, SystemMaxUse= | https://www.freedesktop.org/software/systemd/man/latest/journald.conf.html | primary | A
- Linux kernel — Overlay Filesystem | https://docs.kernel.org/filesystems/overlayfs.html | primary | A
- Linux kernel — ext4 (commit= mount option) | https://docs.kernel.org/admin-guide/ext4.html | primary | A
- Linux kernel — Magic SysRq key (/proc/sysrq-trigger) | https://docs.kernel.org/admin-guide/sysrq.html | primary | A
- Raspberry Pi Linux — bcm2835_wdt watchdog driver | https://github.com/raspberrypi/linux/blob/rpi-6.12.y/drivers/watchdog/bcm2835_wdt.c | primary | A
- Linux man-pages — fsync(2) | https://man7.org/linux/man-pages/man2/fsync.2.html | primary | A
- Linux man-pages — rename(2) | https://man7.org/linux/man-pages/man2/rename.2.html | primary | A
- Raspberry Pi — Configuration (raspi-config, Overlay File System) | https://www.raspberrypi.com/documentation/computers/configuration.html | primary | A
- raspi-config — source code, Overlay File System (overlayroot=tmpfs) | https://github.com/RPi-Distro/raspi-config | primary | A

## checklist
- Every onboard part has a row: what dies with it, what keeps running, who finds out
- Optional parts are pulled in with `Wants=`, and no reboot action sits on them
- Logs and telemetry go through a spool with (boot, seq), CRC and a size limit
- The root is read-only, and data lives on a drive mounted with `nofail`
- Boot time is measured from the power to the first useful output
- `RuntimeWatchdogSec` is set below the hardware maximum, and a kernel crash was tested
- The survivability matrix was run on the flight image before the demo
