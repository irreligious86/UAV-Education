"""The comp-field-updates lab scripts: saved output and the committed autoboot.txt of the Raspberry Pi example."""
import importlib.util
import subprocess
import sys
import types
from pathlib import Path

LAB = Path(__file__).resolve().parents[2] / "examples" / "ab-update"


def test_ab_lab_output_matches_saved_file():
    out = subprocess.run([sys.executable, str(LAB / "ab_lab.py")], capture_output=True, text=True, check=True).stdout
    assert out == (LAB / "ab_lab_output.txt").read_text()


def load_health_commit():
    spec = importlib.util.spec_from_file_location("health_commit", LAB / "health_commit.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_one_dead_core_unit_makes_the_trial_unhealthy(monkeypatch):
    # systemctl is-active returns 0 when at least one of the units it is given is active
    active = {"mavlink-router"}
    mod = load_health_commit()
    monkeypatch.setattr(mod.subprocess, "run", lambda cmd, **kw: subprocess.CompletedProcess(
        cmd, 0 if active & set(cmd) else 3))
    fake = types.ModuleType("pymavlink")
    fake.mavutil = types.SimpleNamespace(
        mavlink=types.SimpleNamespace(MAV_AUTOPILOT_INVALID=8),
        mavlink_connection=lambda url: types.SimpleNamespace(
            recv_match=lambda **kw: types.SimpleNamespace(autopilot=3)))
    monkeypatch.setitem(sys.modules, "pymavlink", fake)
    assert mod.healthy() is False
    active.add("uav-telemetry")
    assert mod.healthy() is True


def test_commit_writes_the_documented_autoboot_txt():
    mod = load_health_commit()
    assert mod.make_autoboot(3, 2) == "[all]\ntryboot_a_b=1\nboot_partition=3\n[tryboot]\nboot_partition=2\n"
