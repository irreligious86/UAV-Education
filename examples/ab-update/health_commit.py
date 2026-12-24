#!/usr/bin/env python3
"""Trial-boot health check for a Raspberry Pi A/B update (course module comp-field-updates).

Runs once per boot as a systemd service after the core units. In a normal boot it does nothing. In a trial boot
(`reboot '0 tryboot'`) it checks that mavlink-router and the logger are active and that a heartbeat from the FC
arrives through the router within 30 s. Healthy: it commits by rewriting autoboot.txt so that the partition it
booted from becomes the default (only if AUTOBOOT exists, that is, on the full A/B layout). Not healthy: it reboots
without a commit, and the one-shot tryboot flag is already cleared, so the Pi comes back on the old slot.

Needs pymavlink (the ~/uav venv from comp-raspberry).
"""
import os
import subprocess
import sys
import time

AUTOBOOT = "/mnt/autoboot/autoboot.txt"   # partition 1 of the A/B layout, mounted read-write here
CORE = ["mavlink-router", "uav-telemetry"]


def bootloader_u32(name):
    """/proc/device-tree/chosen/bootloader/* hold raw 32-bit big-endian integers."""
    with open(f"/proc/device-tree/chosen/bootloader/{name}", "rb") as f:
        return int.from_bytes(f.read(4), "big")


def make_autoboot(default_part, trial_part):
    """autoboot.txt in the layout of the Raspberry Pi documentation's A/B example."""
    return f"[all]\ntryboot_a_b=1\nboot_partition={default_part}\n[tryboot]\nboot_partition={trial_part}\n"


def healthy():
    # one call per unit: given several, is-active succeeds when at least one of them is active
    if any(subprocess.run(["systemctl", "is-active", "--quiet", unit]).returncode != 0 for unit in CORE):
        return False
    from pymavlink import mavutil
    m = mavutil.mavlink_connection("tcp:127.0.0.1:5760")
    deadline = time.monotonic() + 30
    while (left := deadline - time.monotonic()) > 0:   # the router also forwards GCS heartbeats: skip them
        hb = m.recv_match(type="HEARTBEAT", blocking=True, timeout=left)
        if hb is not None and hb.autopilot != mavutil.mavlink.MAV_AUTOPILOT_INVALID:
            return True
    return False


def commit(booted_part):
    other = {2: 3, 3: 2}[booted_part]
    tmp = AUTOBOOT + ".new"
    with open(tmp, "w") as f:
        f.write(make_autoboot(booted_part, other))
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, AUTOBOOT)               # FAT has no journal: keep this write as small as it is
    os.sync()


def main():
    if bootloader_u32("tryboot") != 1:
        print("normal boot: nothing to decide")
        return 0
    part = bootloader_u32("partition")
    if not healthy():
        print(f"trial boot from partition {part} is NOT healthy: rebooting without a commit", flush=True)
        subprocess.run(["systemctl", "reboot"])
        return 1
    if os.path.exists(AUTOBOOT):
        commit(part)
        print(f"trial boot from partition {part} is healthy: committed, it is the default now")
    else:
        print(f"trial boot from partition {part} is healthy (no {AUTOBOOT}: nothing to commit in this lab)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
