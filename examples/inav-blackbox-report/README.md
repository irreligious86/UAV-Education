# inav-blackbox-report

First pass over an INAV Blackbox log after `blackbox_decode --merge-gps` (blackbox-tools): the checks you
would otherwise do by eye in INAV Blackbox Explorer, as a script that prints one line per finding and
exits 1 when something fails. Lab code for the lesson `inav-blackbox`. Python 3 only, no packages.

```bash
python make_bbcsv.py LOG00001.01.csv            # synthetic 104 s mission with planted defects (+ .event file)
python make_bbcsv.py clean.01.csv --clean       # the same mission without them
python bb_report.py LOG00001.01.csv --acc1g 4096   # exit code 1 = at least one FAIL
python -m pytest -q tests                       # the report finds every planted defect, nothing in the clean flight
```

On a real log: `blackbox_decode --merge-gps LOG00001.TXT`, then `python bb_report.py LOG00001.01.csv`.
`acc_1G` is in the log header (`grep -a "H acc_1G" LOG00001.TXT`); without it vibration is judged only
against the first seconds in the air.

Checked on two real logs from INAV 9.1.0 SITL decoded with blackbox_decode cf74006: a bench log with
no battery and no GPS skips those checks instead of failing, and when the RC signal is lost until the
log ends (a `DROP` failsafe) the report points to `grep -a "End of log"` for the disarm reason. The
decoder prints `2 frames failed to decode` for such logs: that is INAV's `End of log (disarm reason:N)`
text, which the decoder does not recognise, not a damaged log.

| File | What it does |
|---|---|
| `make_bbcsv.py` | Writes the CSV `blackbox_decode --merge-gps` prints for INAV 9.1: main fields, `energyCumulative (mAh)`, slow (S) fields with flags as names, GPS (G) fields; a subset of the main fields only |
| `bb_report.py` | Checks: gaps in time, navState sequence, RTH not from the switch, failsafePhase, RC signal, accVib, axisRate vs gyroADC, motor saturation and imbalance, battery per cell, satellites, navEPH, POS_TRUSTED, position error, hwHealthStatus |
| `tests/` | 7 tests: CSV format, every planted defect found, clean flight passes, missing field groups skipped, a CSV without `--merge-gps`, a bench log without battery or GPS, RC lost until the log ends |

Thresholds from INAV settings where there is one (`gps_min_sats` 6, `inav_max_eph_epv` 1000 cm, motor
range 1000–2000 us). The others are course defaults, changed with `--set name=value`. They are written for
multicopters.

The CSV format follows the decoder source (`src/blackbox_decode.c`), and field meanings follow INAV 9.1.0
(`src/main/blackbox/blackbox.c`); the synthetic file was not produced by a decoder run, and its numbers
were chosen to make each defect visible. Run the script on your own SITL or real log as well.
