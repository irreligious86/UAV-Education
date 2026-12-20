#!/usr/bin/env python3
"""A/B update with automatic rollback, modelled on the Raspberry Pi tryboot flow (course module comp-field-updates).

The model follows the Raspberry Pi documentation (autoboot.txt, tryboot, kernel_watchdog_timeout):
  - autoboot.txt names the default boot partition and, under [tryboot], the partition for a trial boot;
  - `reboot '0 tryboot'` sets a one-shot flag; the bootloader clears it before it starts the firmware,
    so any crash, watchdog reset or power cut during the trial boot comes back on the default partition;
  - the update is committed only by rewriting autoboot.txt so that the new slot becomes the default.
Each scenario prints the boots one by one and where the vehicle ends up. Standard library only.

  python3 ab_lab.py
"""

SLOT_PART = {"A": 2, "B": 3}


class Pi:
    def __init__(self):
        self.default, self.trial = "A", "B"       # autoboot.txt: boot_partition=2, [tryboot] boot_partition=3
        self.tryboot_flag = False
        self.images = {"A": "v1 good", "B": "empty"}
        self.log = []

    def boot(self, why):
        slot = self.trial if self.tryboot_flag else self.default
        self.tryboot_flag = False                 # one-shot: cleared before the firmware starts
        self.log.append(f"{why}: boots partition {SLOT_PART[slot]} (slot {slot}, {self.images[slot]})")
        return slot


def run(title, image, steps):
    pi = Pi()
    print(title)
    for step in steps:
        if step == "write":
            pi.images[pi.trial] = image
            pi.log.append(f"update written to slot {pi.trial} while slot {pi.default} keeps running")
        elif step == "cut-during-write":
            pi.images[pi.trial] = "half-written"
            pi.log.append(f"power cut while writing slot {pi.trial}")
            pi.boot("power on")
        elif step == "tryboot":
            pi.tryboot_flag = True
            slot = pi.boot("reboot '0 tryboot'")
            state = pi.images[slot]
            if "kernel hangs" in state:
                pi.log.append("kernel hangs, nothing pings the watchdog, kernel_watchdog_timeout resets the SoC")
                pi.boot("watchdog reset")
            elif "app broken" in state:
                pi.log.append("health check fails (no FC heartbeat through the router): plain reboot, no commit")
                pi.boot("reboot")
            elif "good" in state:
                pi.log.append("health check passes: autoboot.txt rewritten, slot B is the new default")
                pi.default, pi.trial = pi.trial, pi.default
                pi.boot("next power on")
        elif step == "commit-blind":
            pi.default, pi.trial = pi.trial, pi.default
            pi.log.append(f"autoboot.txt switched to slot {pi.default} at install time, no trial boot")
            slot = pi.boot("reboot")
            if "kernel hangs" in pi.images[slot]:
                pi.log.append("kernel hangs, watchdog reset")
                pi.boot("watchdog reset")
                pi.log.append("the default is the bad slot: it hangs again on every boot")
    for line in pi.log:
        print("  " + line)
    end = pi.default
    print(f"  result: default slot {end} = {pi.images[end]}\n")
    return pi.images[end]


if __name__ == "__main__":
    run("1. good update, trial boot, health check, commit", "v2 good", ["write", "tryboot"])
    run("2. update whose kernel hangs, trial boot", "v2 kernel hangs", ["write", "tryboot"])
    run("3. update that boots but breaks the onboard app", "v2 app broken", ["write", "tryboot"])
    run("4. power cut while the update is written", "v2 good", ["cut-during-write"])
    run("5. the same hanging update, committed at install time", "v2 kernel hangs", ["write", "commit-blind"])
