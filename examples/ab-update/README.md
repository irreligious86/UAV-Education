# A/B update lab

The lab of the course module `comp-field-updates`: an A/B update with automatic rollback on a Raspberry Pi, using
the bootloader's own `autoboot.txt` and `tryboot` flow as the Raspberry Pi documentation describes it.

```bash
python3 examples/ab-update/ab_lab.py          # the five scenarios, no hardware
```

- `ab_lab.py` models the flow: a default and a trial partition in `autoboot.txt`, a one-shot trial flag that any
  reset clears, and a commit that swaps the two. It prints five scenarios (a good update, a hanging kernel, a broken
  onboard app, a power cut while writing, and a hanging update committed at install time). The output is saved in
  `ab_lab_output.txt`; a re-run must match it byte for byte.
- `health_commit.py` is the trial-boot health check for the Pi (a systemd oneshot after the core units): it checks
  mavlink-router, the logger and an FC heartbeat through the router, commits by rewriting `autoboot.txt` on the full
  A/B layout, and reboots without a commit when the trial is not healthy. Needs pymavlink.

Standard library only for `ab_lab.py`, Python 3.9+.
