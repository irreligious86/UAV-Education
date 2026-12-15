"""The report finds every defect planted by make_ulog.py and nothing in the clean flight."""
import contextlib
import io
import os
import sys

import pytest

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, HERE)
import make_ulog  # noqa: E402
import ulog_report  # noqa: E402

pyulog = pytest.importorskip("pyulog")


def run(tmp_path, clean, **kw):
    path = tmp_path / ("clean.ulg" if clean else "demo.ulg")
    path.write_bytes(make_ulog.flight(clean, **kw))
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        rc = ulog_report.main([str(path)])
    return rc, out.getvalue(), path


def test_file_is_valid_ulog(tmp_path):
    _, _, path = run(tmp_path, clean=False)
    log = pyulog.ULog(str(path))
    assert open(path, "rb").read(7) == b"ULog\x01\x12\x35"
    assert {d.name for d in log.data_list} >= {"sensor_combined", "vehicle_imu_status", "actuator_motors"}
    assert [d.duration for d in log.dropouts] == [420]
    assert log.initial_parameters["SDLOG_PROFILE"] == 1


def test_demo_defects_found(tmp_path):
    rc, out, _ = run(tmp_path, clean=False)
    assert rc == 1
    expect = [
        ("WARN", "log", "max 420 ms"),
        ("FAIL", "vibration", "accel clipping"),
        ("FAIL", "vibration", "peak-to-peak"),
        ("WARN", "rates", "RMS rate error"),
        ("FAIL", "motors", "motor 3 at >= 0.95"),
        ("FAIL", "battery", "CRITICAL"),
        ("FAIL", "gps", "jamming_state DETECTED"),
        ("WARN", "ekf", "pos_test_ratio"),
        ("WARN", "modes", "failsafe active"),
    ]
    lines = out.splitlines()
    for verdict, check, text in expect:
        assert any(l.startswith(verdict) and f" {check} " in l and text in l for l in lines), (verdict, check, text, out)


def test_clean_flight_passes(tmp_path):
    rc, out, _ = run(tmp_path, clean=True)
    assert rc == 0, out
    assert not [l for l in out.splitlines() if l.startswith(("WARN", "FAIL"))], out


def test_missing_topics_are_skipped(tmp_path, monkeypatch):
    keep = {"vehicle_status", "battery_status"}
    monkeypatch.setattr(make_ulog, "TOPICS", {k: v for k, v in make_ulog.TOPICS.items() if k in keep})
    orig = make_ulog.Writer.data

    def data(self, name, *a):
        if name in keep:
            orig(self, name, *a)
    monkeypatch.setattr(make_ulog.Writer, "data", data)
    rc, out, _ = run(tmp_path, clean=True)
    assert "skip  vibration no vehicle_imu_status" in out
    assert "skip  gps       no sensor_gps" in out
    assert rc == 0


def test_gps_gap_found(tmp_path):
    rc, out, _ = run(tmp_path, clean=True, gps_off=(30.0, 45.0))
    assert "WARN  gps       no sensor_gps for 16.0 s (29-45 s)" in out, out
