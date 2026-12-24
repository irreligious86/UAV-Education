---
id: comp-field-updates
title: "Updates in the field: A/B slots, trial boot and rollback without bricking the drone"
level: L3
readingTime: 40 min
firmware: Raspberry Pi OS · Raspberry Pi bootloader (tryboot)
status: published
added: 2026-12-20
tags:
  - Linux
  - OTA
  - Raspberry Pi
  - reliability
related:
  - comp-resilient-linux
  - comp-raspberry
  - comp-intro
next:
  - comp-own-distro
---

## summary
An update that goes wrong on a desk costs a reflash; on a drone in the field it costs a trip to the landing site with a laptop, or the vehicle itself. This module shows how to update a companion computer so that no single failure can leave it unbootable: two copies of the system (A/B slots), a one-shot trial boot of the new copy, a watchdog that turns a hang into a reset, and a health check that commits the update only when the onboard stack really works. The Raspberry Pi has this mechanism in its own bootloader (`autoboot.txt` and `tryboot`), so the lab uses it directly; the theory compares the update frameworks that build on the same idea (RAUC, SWUpdate, Mender). Building the image that goes into a slot is the next module of the block.

## theory
### Why a drone is the worst place to update
Three things make an update on a vehicle different from `apt upgrade` on a laptop. The power can go at any moment (a battery swap, a crash, a brownout). The only way in is a radio link that can drop in the middle of the download. And nobody sees a screen: if the new system does not boot, the companion is silent, and the fix needs physical access. So the question is not "does the update work" but "what state is the vehicle in if it stops at any point".

| Way to update | What a power cut in the middle leaves | Rollback |
|---|---|---|
| Packages in place (`apt upgrade`) | a mix of old and new files, maybe an unbootable system | none |
| Single copy plus a small rescue system | the rescue system boots and repeats the update | manual or repeated update |
| Two copies (A/B slots) | the running copy is untouched, the new one is incomplete | boot the old copy |

The A/B layout costs storage (each copy gets less than half of it) and buys the property that matters: the running system is never touched by the update, so there is always one copy that worked last time.

### Rollback needs three parts
Two slots alone are not enough: something has to decide which one boots, and to change its mind when the new one is bad. That takes three parts, and each catches a different failure:

1. **A trial boot that happens once.** The new slot is booted one time, on probation. Any reset during that boot (a crash, a watchdog, a power cut) must come back on the old slot, without anyone writing anything.
2. **A watchdog.** A kernel that hangs does not reset by itself. The hardware watchdog from `comp-resilient-linux` turns a hang into a reset, and the reset ends the trial.
3. **A health check that commits.** A system that boots is not yet a system that works. A service checks what the vehicle needs (the router runs, the FC heartbeat arrives, the logger writes) and only then makes the new slot the default. Not healthy: reboot without a commit.

The order matters. If the switch to the new slot is written at install time, before any trial, a bad image becomes the default and fails on every boot after it; the lab's simulation shows exactly this case next to the safe one.

### The Raspberry Pi way: autoboot.txt and tryboot
The Raspberry Pi bootloader has all three hooks built in:

- **`tryboot`:** `sudo reboot '0 tryboot'` sets a one-shot flag. The bootloader clears it before it starts the firmware, so a crash or reset during the trial boot loads the original configuration on the next boot. With the flag set, the firmware reads `tryboot.txt` instead of `config.txt` (file-level mode). The documentation says all Raspberry Pi models support it; on Pi 4 Model B revisions 1.0 and 1.1 the EEPROM must not be write-protected, because the flag is kept there.
- **`autoboot.txt`:** a file on the first FAT partition that names the boot partition with `boot_partition=`; the `[tryboot]` filter gives another partition for the trial boot. With `tryboot_a_b=1` the firmware loads the normal `config.txt` from the chosen partition instead of `tryboot.txt`, so the switch is made at the partition level and the two slots can hold identical boot files. Each slot's `cmdline.txt` points the kernel at its own root partition (`root=`).
- **The documented A/B layout:** partition 1 with `autoboot.txt`, partitions 2 and 3 as the boot partitions of slots A and B, partitions 4 and 5 as their root file systems, partition 6 as optional persistent data. Committing means rewriting `autoboot.txt` so that the new slot is the default and the old one is the trial slot.
- **What booted:** `/proc/device-tree/chosen/bootloader/tryboot` and `.../partition` tell the running system whether this is a trial boot and from which partition. They are raw 32-bit big-endian integers, not text, so `cat` shows nothing useful.
- **Watchdogs:** `kernel_watchdog_timeout=` in `config.txt` enables the hardware watchdog and hands it to the OS at boot, which covers the time before systemd takes over; the documentation notes that `RuntimeWatchdogSec` must be set in systemd as well. `kernel_watchdog_partition=` names the partition to boot after a watchdog reset. On Pi 4 and 5 the EEPROM setting `BOOT_WATCHDOG_TIMEOUT` covers the bootloader itself and hands over to the kernel watchdog. Keep every timeout at 15 s or less: that is the hardware maximum of the Pi watchdog (`comp-resilient-linux`).

The documentation itself warns that `autoboot.txt` only chooses the boot partition: the partition layout and the update tooling around it are yours, and it points to Raspberry Pi Connect's A/B update and the `rpi-image-gen` tool for a complete solution.

### Update frameworks
On other boards, and on a Pi when you want signed update files and a server, the same three parts come from a framework:

| | RAUC | SWUpdate | Mender |
|---|---|---|---|
| License | LGPL-2.1 | GPL-2.0 (with an OpenSSL exception) | client Apache-2.0 |
| Update file | bundle, signed | `.swu` with a `sw-description` | artifact |
| Layouts | slots in `system.conf` (A/B and more) | double copy with fall-back, or single copy with a rescue system | A/B root file systems |
| Boot switch | U-Boot, GRUB, barebox, EFI, or a custom backend script | U-Boot, GRUB, EFI Boot Guard | bootloader integration (meta-mender for Yocto) |
| "It works" step | `rauc status mark-good` from a service started after the rest | bootloader variable set after a successful install | the client commits after it starts in the new system |

RAUC's own documentation recommends a service that runs `rauc status mark-good` only after the relevant services came up, which is the health check of this module. Its custom bootloader backend hands the switching to a script of yours, which is how such a framework can drive a bootloader it does not know; on a Pi that script would edit `autoboot.txt`, and writing and testing it is your work. Mender's README notes that rollback needs an integration with the bootloader and a partition layout, most easily built with its Yocto layer.

### Do not brick the drone
- Update on the ground only: before installing, check over MAVLink that the vehicle is disarmed (the armed flag in `HEARTBEAT.base_mode`), and refuse otherwise.
- Power from a bench supply or a full battery for the whole update, the trial boot and the health check.
- Write only the other slot, never the running one, and keep logs and the spool on the data partition, which neither slot owns.
- Verify the update file before writing (a signature, or at least a checksum from a trusted source); a framework with signed bundles does this for you.
- One component at a time: do not update the FC firmware and the companion in the same session, or a failure has two suspects.
- The commit is the one write where a power cut still matters: `autoboot.txt` lives on FAT, which has no journal. Keep it one small write followed by a sync, and put "power cut during the commit" into the test matrix.

### Place in the system

- **Receives:** the watchdog chain, the read-only root and the data partition from `comp-resilient-linux`; the onboard stack and the router from `comp-raspberry`; the rule from `comp-intro` that the FC flies without the companion.
- **Provides:** a way to change the onboard software in the field that always leaves one working copy; a health check that defines "this update works" in terms of the vehicle; the image layout the next module builds.
- **If you get this wrong here:** the switch written before a trial boot makes a bad image permanent; no watchdog in the trial boot leaves a hung kernel hanging; a health check that only checks "booted" commits an image whose router is dead; an update started while armed reboots the companion in the air.

## practice
> **Lab card**
> - **Goal:** see the A/B rollback logic in a simulation, then use the Raspberry Pi's own trial boot: a trial boot that returns by itself, a hung trial kernel rolled back by the watchdog, and a health check that refuses a broken onboard stack
> - **Equipment and software:** a Raspberry Pi 4 or 5 with Raspberry Pi OS and the stack from `comp-raspberry` (mavlink-router, `uav-telemetry.service`, the `~/uav` venv), the hardware watchdog set up in `comp-resilient-linux` step 5, an FC on the bench, a bench 5 V supply, a stopwatch; `examples/ab-update/` from the repository
> - **Input data:** `examples/ab-update/ab_lab_output.txt` (the expected simulation report); `tryboot.txt`, the trial command line and the health check unit are in steps 3 to 5
> - **Steps:** 1 simulation; 2 read the boot state; 3 a trial boot that comes back; 4 a hung trial rolled back by the watchdog; 5 the health check and a broken stack; 6 plan the full A/B layout
> - **Expected result:** the simulation report matching the saved file; `tryboot` = 1 and the trial marker in `/proc/cmdline` in the trial boot, both gone after a plain reboot; a watchdog reset within about 10 s of the trial kernel crash and a normal boot after it; the health check log for a healthy and a broken trial; a partition plan for the full layout
> - **Pass criteria:** all five simulation scenarios end on a good slot except the commit at install time; the trial boot is seen and reverts without any file edited; the crashed trial kernel ends in a normal boot within kernel_watchdog_timeout + boot time with no manual action; the broken trial is refused and the Pi is back on the normal boot; the partition plan names each partition, its size and what writes to it
> - **Typical errors:** editing `config.txt` instead of `tryboot.txt`; a watchdog timeout above 15 s; reading the device-tree values with `cat`; leaving the overlay from `comp-resilient-linux` on, so `tryboot.txt` vanishes at reboot; a health check that only checks that the Pi booted; a write-protected EEPROM on an old Pi 4
> - **Safety:** props off for the whole lab, the FC on the bench; keep a second SD card with a known-good image ready; the kernel crash test reboots the Pi without a shutdown, so nothing you cannot lose may be on the card; never start an update on a vehicle that is armed or in the air

**Not verified on hardware.** The commands of this lab were checked against the documentation and source code listed in the references; nobody has run the lab on a Raspberry Pi 5 for this course yet. If a step behaves differently, trust what you see and write it down.

### Step 1. The simulation
`python3 examples/ab-update/ab_lab.py` prints five scenarios; the report must match `ab_lab_output.txt`. The model follows the Raspberry Pi flow: `autoboot.txt` with slot A on partition 2 as the default and slot B on partition 3 for the trial, a one-shot trial flag, and a commit that swaps the two. Scenario 2 is the one to read twice:

```
2. update whose kernel hangs, trial boot
  update written to slot B while slot A keeps running
  reboot '0 tryboot': boots partition 3 (slot B, v2 kernel hangs)
  kernel hangs, nothing pings the watchdog, kernel_watchdog_timeout resets the SoC
  watchdog reset: boots partition 2 (slot A, v1 good)
  result: default slot A = v1 good
```

**How to run it and how to read it.** The program is a model in plain Python: it touches no hardware and needs neither a Raspberry Pi nor extra libraries, only Python 3.9 or newer. Run the command on any computer, in a terminal opened in the root folder of the course repository (the folder that contains `examples/`). To compare the report with the saved one without reading both by eye, run `python3 examples/ab-update/ab_lab.py | diff - examples/ab-update/ab_lab_output.txt` (Linux, macOS or WSL): no output means that the two are identical. Each scenario is a numbered title, then the events in order, one per line, then a `result:` line that names the slot the Pi will boot from next time and what that slot holds.

Scenarios 1 to 4 (a good update, a hanging kernel, a broken onboard app, a power cut while writing) all end on a working slot. Scenario 5 takes the same hanging update and switches the default at install time: the result is a slot that hangs on every boot. That is the bricked drone the three parts of the theory exist to prevent.

### Step 2. Read the boot state
If the overlay from `comp-resilient-linux` is on, turn it off as in step 3 of that lesson and reboot first: the files of the next steps have to survive a reboot. Then read what the bootloader reports:

```
for v in tryboot partition; do
  printf "%s=%d\n" $v "0x$(od /proc/device-tree/chosen/bootloader/$v -v -An -t x1 | tr -d ' ')"
done
```

**Where to type this.** In a terminal on the Raspberry Pi (over SSH, or with a keyboard and a monitor): paste the three lines together and press Enter. They change nothing. The bootloader leaves the two values for the system as raw 4-byte numbers, which is why `cat` shows nothing readable. Here `od` prints the four bytes as hexadecimal digits, `tr` removes the spaces between them, and `printf` turns the result into an ordinary decimal number. Keep these three lines at hand: steps 3 to 5 use them again.

A normal boot prints `tryboot=0` and the partition it booted from (1 on a standard Raspberry Pi OS card). Write both down.

### Step 3. A trial boot that comes back
File-level mode, no repartitioning: the trial boot reads `tryboot.txt` instead of `config.txt`, and a marker on its kernel command line shows that it happened.

```
cd /boot/firmware
sudo cp config.txt tryboot.txt
sudo sh -c 'printf "%s uav.slot=try\n" "$(cat cmdline.txt)" > cmdline-try.txt'
echo "cmdline=cmdline-try.txt" | sudo tee -a tryboot.txt
sync
sudo reboot '0 tryboot'
```

**Where to type this.** On the Pi, one line at a time. `/boot/firmware` is the boot partition, from which the bootloader reads its files. Line 2 copies the normal configuration to `tryboot.txt`, the file a trial boot reads instead of `config.txt`. Line 3 writes `cmdline-try.txt`: the kernel command line from `cmdline.txt` with `uav.slot=try` added at the end; the system has no use for that word, it only serves as a visible marker. Line 4 adds a line to `tryboot.txt` that tells the trial boot to take this second file. `sync` makes sure that everything has reached the SD card. The last line reboots the Pi at once with the one-time trial flag; the quotes are needed so that `0 tryboot` reaches `reboot` as one argument. An SSH session drops at this moment: log in again when the Pi is back. `config.txt` and `cmdline.txt` stay untouched, so a normal boot is the same as before.

After the boot, step 2 must print `tryboot=1`, and `cat /proc/cmdline` must contain `uav.slot=try`. Now `sudo reboot` (a plain one): `tryboot=0`, and the marker is gone. Nothing was edited between the two boots: the flag cleared itself. Time both boots.

### Step 4. A hung trial rolled back by the watchdog
Add the firmware watchdog to the trial configuration only: `echo "kernel_watchdog_timeout=10" | sudo tee -a /boot/firmware/tryboot.txt`, `sync`. The systemd side (`RuntimeWatchdogSec=10s`) is already set from `comp-resilient-linux`. Start a trial boot, check the marker as in step 3, and crash the trial kernel:

```
sudo sysctl -w kernel.panic=0        # no panic reboot: the watchdog alone must act
echo c | sudo tee /proc/sysrq-trigger
```

**Where to type this.** On the Pi, in the trial boot, after you have seen the marker. The first line changes a kernel setting until the next reboot: with `kernel.panic=0` a crashed kernel does not restart by itself and stays hung, so only the watchdog can bring the Pi back. The second line crashes the kernel on purpose, at once: the terminal freezes, nothing is shut down properly, and a file that is being written at that moment can be lost. That is why the lab card tells you to keep nothing on the SD card that you cannot lose and to have a second SD card ready. Do this only on the bench, with the props off, as the lab card says.

Start the stopwatch. The Pi must reset by itself within about 10 s and come back in a normal boot: `tryboot=0`, no `uav.slot=try`. That is scenario 2 of the simulation on real hardware: the trial ended without a single file changed, because the reset cleared the trial. Write down the time from the crash to the first heartbeat in the GCS.

### Step 5. The health check
Copy `examples/ab-update/health_commit.py` to `/opt/uav/` and run it once per boot after the core units:

```ini
# /etc/systemd/system/uav-health-commit.service
[Unit]
Description=Trial-boot health check and commit
After=mavlink-router.service uav-telemetry.service

[Service]
Type=oneshot
ExecStart=/home/pilot/uav/bin/python3 /opt/uav/health_commit.py

[Install]
WantedBy=multi-user.target
```

**What this block is.** The text of a systemd unit: a small settings file that tells the system to start a program at boot. Create it with `sudo nano /etc/systemd/system/uav-health-commit.service` (the path is in the first line of the block), paste the text, save with Ctrl+O and Enter, and leave with Ctrl+X. To put the script in place, run `sudo mkdir -p /opt/uav` and then `sudo cp examples/ab-update/health_commit.py /opt/uav/` in the root folder of the course repository on the Pi. `After=` starts the check after the router and the logger. `Type=oneshot` means that the program runs once and exits. `ExecStart=` is the command itself: the Python of the `~/uav` environment, which has the pymavlink library that the script needs; replace `pilot` with your user name if it differs, because with a wrong path the check never runs and a broken trial is not rolled back. `WantedBy=multi-user.target` puts the unit into every normal start of the system after the `enable` command below. Keep in mind what the script does in a trial boot that fails its check: it reboots the Pi by itself. In a normal boot it reboots nothing.

`sudo systemctl enable uav-health-commit` (`pilot` is the user from `comp-raspberry`). The script reads the router's TCP port 5760 and counts only a heartbeat from an autopilot, not one from the GCS, so keep `TcpServerPort=5760` in the router config. In a normal boot the script logs `normal boot: nothing to decide`. Start a trial boot with the FC connected: `journalctl -u uav-health-commit -b` must show a healthy trial (on this file-level setup it has nothing to commit). Now break the trial on purpose: add ` systemd.mask=uav-telemetry.service` to the end of the line in `cmdline-try.txt`, `sync`, start a trial boot. The script must find the logger inactive, log `NOT healthy`, and reboot; the Pi comes back in a normal boot with the logger running. Remove the mask afterwards.

### Step 6. Plan the full A/B layout
Write the partition plan for your card following the layout from the theory:
- partition 1 with `autoboot.txt`
- two boot partitions
- two root partitions
- one data partition
For each: size, file system, what writes to it (only the updater writes the inactive slot, only `health_commit.py` writes `autoboot.txt`, only your services write the data partition), and the `root=` in each slot's `cmdline.txt`. Building such an image is the next module; until then, the plan and the tests above are the lab.

Self-check: the lab is done when the simulation report matches the saved file and its scenario 5 is explained; a trial boot was seen (`tryboot=1`, the marker) and reverted by a plain reboot; the crashed trial kernel was reset by the watchdog and came back in a normal boot with its time written down; the health check passed a healthy trial and refused one with the logger masked; and the partition plan names every partition, its size and who writes to it.

## diagnostics
- **Symptom:** `sudo reboot '0 tryboot'` boots the normal configuration
  - Possible cause: `tryboot.txt` is missing or was lost at reboot (the overlay is on), or the EEPROM of an old Pi 4 is write-protected.
  - What to do: turn the overlay off, check `/boot/firmware/tryboot.txt`, check the EEPROM write protection on Pi 4 rev 1.0/1.1.
- **Symptom:** `cat /proc/device-tree/chosen/bootloader/tryboot` prints nothing
  - Possible cause: the value is a raw 32-bit big-endian integer, not text.
  - What to do: read it with `od` as in step 2.
- **Symptom:** the crashed trial kernel hangs and never resets
  - Possible cause: no `kernel_watchdog_timeout` in the trial configuration, or `RuntimeWatchdogSec` not set in systemd.
  - What to do: add both, keep them at 15 s or less, repeat step 4.
- **Symptom:** the Pi resets after a few seconds instead of about 10
  - Possible cause: the kernel panic timeout rebooted it (`kernel.panic`), or the timeout is above 15 s and the driver wrapped it around.
  - What to do: `sysctl -w kernel.panic=0` before the test; keep the timeout at 15 s or less.
- **Symptom:** after an update the drone fails on every boot
  - Possible cause: the default was switched at install time, before a trial boot and a health check.
  - What to do: switch the default only from the health check of a trial boot (`health_commit.py`, `rauc status mark-good`).
- **Symptom:** the health check passes, but the vehicle has no telemetry
  - Possible cause: the check only looks at "booted" or at one service.
  - What to do: check what the vehicle needs: the router, the logger, an FC heartbeat through the router.
- **Symptom:** the companion rebooted in flight during an update
  - Possible cause: the updater does not check the armed state.
  - What to do: refuse to install while `HEARTBEAT.base_mode` shows the vehicle armed; update on the ground only.

## references
- Raspberry Pi — autoboot.txt (boot_partition, tryboot_a_b, the A/B update flow) | https://www.raspberrypi.com/documentation/computers/config_txt.html#autoboot-txt | primary | A
- Raspberry Pi — Fail-safe OS updates (tryboot) | https://www.raspberrypi.com/documentation/computers/raspberry-pi.html#fail-safe-os-updates-tryboot | primary | A
- Raspberry Pi — config.txt boot options (kernel_watchdog_timeout, kernel_watchdog_partition) | https://www.raspberrypi.com/documentation/computers/config_txt.html#boot-options-in-config-txt | primary | A
- Raspberry Pi — conditional filters ([tryboot], [boot_partition]) | https://www.raspberrypi.com/documentation/computers/config_txt.html#conditional-filters | primary | A
- Raspberry Pi documentation — source (asciidoc) | https://github.com/raspberrypi/documentation | primary | A
- RAUC — Integration (bootloader backends, custom backend, mark-good service) | https://rauc.readthedocs.io/en/latest/integration.html | primary | A
- SWUpdate — Overview (double copy with fall-back, single copy) | https://sbabic.github.io/swupdate/overview.html | primary | A
- Mender — README (A/B rootfs, rollback, license) | https://github.com/mendersoftware/mender | primary | A
- systemd — kernel command line (systemd.mask=) | https://www.freedesktop.org/software/systemd/man/latest/kernel-command-line.html | primary | A
- MAVLink — HEARTBEAT and MAV_MODE_FLAG_SAFETY_ARMED | https://mavlink.io/en/messages/common.html#HEARTBEAT | primary | A

## checklist
- The update writes only the slot that is not running
- The new slot gets one trial boot, and any reset during it returns to the old slot
- A hardware watchdog (15 s or less) covers the trial boot from the kernel on
- A health check commits only when the router, the logger and the FC heartbeat work
- The default slot is never switched at install time
- The updater refuses to run while the vehicle is armed
- A power cut during the commit is in the test matrix
