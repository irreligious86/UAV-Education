# px4-log-report

First pass over a PX4 flight log (ULog, `.ulg`) with [pyulog](https://github.com/PX4/pyulog): the
checks you would otherwise do by eye in Flight Review, as a script that prints one line per finding
and exits 1 when something fails. Lab code for the lesson `px4-logs`.

```bash
pip install pyulog
python make_ulog.py demo.ulg              # synthetic 90 s mission with planted defects
python ulog_report.py demo.ulg            # the report; exit code 1 = at least one FAIL
python ulog_report.py demo.ulg --csv csv/ # every topic as CSV as well (like ulog2csv)
python -m pytest -q tests                 # the report finds every planted defect, nothing in a clean flight
```

| File | What it does |
|---|---|
| `make_ulog.py` | Writes a ULog byte by byte (header, B, F, I, P, A, D, L, O messages) with PX4 v1.18.0 topic and field names; `--clean` writes the same flight without defects |
| `ulog_report.py` | Checks: dropouts and logged messages, mode changes and failsafe, vibration (vibration metric, clipping, accel peak-to-peak), rate tracking, motor saturation and imbalance, battery, GPS and jamming, EKF2 test ratios |
| `tests/` | 5 tests: file format, every planted defect found, clean flight passes, missing topics skipped, a GPS gap found |

Thresholds come from the PX4 docs where the docs give one (accel peak-to-peak 2–3 m/s², satellites ≥ 12,
eph < 1 m, jamming indicator ≤ 40 / ≥ 80, test ratio > 1). The others are course defaults, printed as
such and changed with `--set name=value`. They are written for multicopters: on a boat or a rover the
"vibration" lines also catch waves and bumps.

The synthetic log is not a flight: it holds only the fields the report reads, and its numbers were chosen
to make each defect visible. Run the script on your own SITL or real log as well.
