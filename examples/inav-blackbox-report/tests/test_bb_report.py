"""The report finds every defect planted by make_bbcsv.py and nothing in the clean flight."""
import contextlib
import csv
import io
import os
import sys

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, HERE)
import bb_report  # noqa: E402
import make_bbcsv  # noqa: E402


def run(tmp_path, clean, name="LOG00001.01.csv", drop=(), extra=()):
    path = tmp_path / name
    make_bbcsv.write(str(path), clean)
    if drop:
        with open(path, newline="") as f:
            rows = list(csv.reader(f))
        keep = [i for i, h in enumerate(rows[0]) if not any(h.startswith(d) for d in drop)]
        with open(path, "w", newline="") as f:
            csv.writer(f).writerows([[r[i] for i in keep] for r in rows])
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        rc = bb_report.main([str(path), *extra])
    return rc, out.getvalue(), path


def test_csv_looks_like_blackbox_decode(tmp_path):
    _, _, path = run(tmp_path, clean=False)
    with open(path, newline="") as f:
        r = csv.reader(f)
        header = next(r)
        first = next(r)
    assert header[:2] == ["loopIteration", "time (us)"]
    assert "vbat (V)" in header and "amperage (A)" in header and "BaroAlt (cm)" in header
    assert header.index("energyCumulative (mAh)") < header.index("activeWpNumber")
    assert "flightModeFlags2" not in header            # the decoder merges it into flightModeFlags
    assert header[-2:] == ["GPS_home_lat", "GPS_home_lon"] and "GPS_speed (m/s)" in header
    row = dict(zip(header, first))
    assert row["flightModeFlags (flags)"] == "ARM|ANGLE" and row["failsafePhase (flags)"] == "IDLE"
    assert row["activeFlightModeFlags"] == "1"          # printed as a number
    assert "MULTIROTOR" in row["stateFlags (flags)"]
    assert open(str(path)[:-4] + ".event").read().startswith('{"name":"Sync beep"')


def test_demo_defects_found(tmp_path):
    rc, out, _ = run(tmp_path, clean=False, extra=["--acc1g", "4096"])
    assert rc == 1
    expect = [
        ("WARN", "log", "max 304 ms"),
        ("WARN", "modes", "RTH by failsafe"),
        ("WARN", "failsafe", "70.6 s RETURN_TO_HOME"),
        ("FAIL", "rx", "failsafe 0.6 s after the loss"),
        ("FAIL", "vibration", "high from 40 s"),
        ("WARN", "motors", "motor 3 at >= 1990 us"),
        ("WARN", "motors", "motor 3 mean"),
        ("WARN", "battery", "3.24 V per cell"),
        ("WARN", "gps", "below gps_min_sats"),
        ("FAIL", "gps", "above inav_max_eph_epv"),
        ("WARN", "nav", "POS_TRUSTED cleared 53.5"),
        ("WARN", "nav", "max 8.6 m"),
    ]
    lines = out.splitlines()
    for level, section, text in expect:
        assert any(l.startswith(level) and f" {section}:" in l and text in l for l in lines), (level, section, text)


def test_clean_flight_passes(tmp_path):
    rc, out, _ = run(tmp_path, clean=True)
    assert rc == 0
    assert "WARN" not in out and "FAIL" not in out


def test_missing_groups_are_skipped(tmp_path):
    rc, out, _ = run(tmp_path, clean=True, drop=("motor[", "accVib", "navPos", "navTgtPos"))
    assert rc == 0
    assert "motors: skipped" in out and "vibration: skipped" in out and "nav: skipped" in out


def test_without_merge_gps(tmp_path):
    rc, out, _ = run(tmp_path, clean=True, drop=("GPS_", "navEPH", "navFlags"))
    assert "gps: skipped: no GPS columns (decode with --merge-gps)" in out


def test_bench_log_without_battery_or_gps(tmp_path):
    """A bench log (checked against a real INAV 9.1 SITL log): vbat 0 and no G frames must not crash."""
    path = tmp_path / "LOG00001.01.csv"
    make_bbcsv.write(str(path), True)
    with open(path, newline="") as f:
        rows = list(csv.reader(f))
    v = rows[0].index("vbat (V)")
    keep = [i for i, h in enumerate(rows[0]) if not h.startswith("GPS_")]
    for r in rows[1:]:
        r[v] = "0.000"
    with open(path, "w", newline="") as f:
        csv.writer(f).writerows([[r[i] for i in keep] for r in rows])
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        bb_report.main([str(path)])
    text = out.getvalue()
    assert "battery: skipped: vbat is 0" in text
    assert "no GPS_numSat column" in text and "POS_TRUSTED" not in text


def test_rc_loss_at_the_end_of_the_log(tmp_path):
    """A DROP failsafe ends the log with failsafePhase still IDLE: point to the disarm reason."""
    path = tmp_path / "LOG00001.01.csv"
    make_bbcsv.write(str(path), True)
    with open(path, newline="") as f:
        rows = list(csv.reader(f))
    h = rows[0]
    t = h.index("time (us)")
    rx = h.index("rxSignalReceived")
    end = int(rows[-1][t])
    for r in rows[1:]:
        if end - int(r[t]) < 700_000:
            r[rx] = "0"
    with open(path, "w", newline="") as f:
        csv.writer(f).writerows(rows)
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        bb_report.main([str(path)])
    assert 'grep -a "End of log"' in out.getvalue()
