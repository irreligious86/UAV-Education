"""ap_setup_run.py --log on a small synthetic DataFlash log: the summary must look like step 17 of ap-setup-scratch.

The flight part needs a simulator: tests/sitl/setup_scratch_sitl.py runs it in CI.
"""
import socket
import subprocess
import sys
import threading
import time
from pathlib import Path

import pytest

pytest.importorskip("pymavlink")
from pymavlink import mavutil  # noqa: E402

LAB = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(LAB.parent / "sitl-pymavlink"))
from make_fixture_log import FORMATS, Log  # noqa: E402

EXPECTED = """\
== step 17: log
VIBE p95 X/Y/Z: 0.0 / 0.0 / 0.0 m/s^2, clip total 0
CTUN.ThH in flight: first 0.390, last 0.429; MOT_THST_HOVER in log 0.429
events:
    141.6 s  ERR Subsys=5 ECode=1      141.6 s  MODE RTL (reason 3)
    151.9 s  ERR Subsys=5 ECode=0      167.8 s  ERR Subsys=6 ECode=1
    167.8 s  MODE RTL (reason 4)
"""


def test_log_summary(tmp_path, monkeypatch):
    monkeypatch.setitem(FORMATS, "PARM", (11, "QNf", "TimeUS,Name,Value"))
    log = Log()
    log.add("PARM", 1, Name="MOT_THST_HOVER", Value=0.39)
    log.add("MODE", 60, Mode=5, ModeNum=5, Rsn=1)              # the pilot's own change is not an event
    for t, hover in ((100, 0.390), (140, 0.361), (180, 0.429)):
        log.add("CTUN", t, ThH=hover)
        log.add("VIBE", t, IMU=0)
    for t, name, vals in ((141.6, "ERR", dict(Subsys=5, ECode=1)), (141.6, "MODE", dict(Mode=6, ModeNum=6, Rsn=3)),
                          (151.9, "ERR", dict(Subsys=5, ECode=0)), (167.8, "ERR", dict(Subsys=6, ECode=1)),
                          (167.8, "MODE", dict(Mode=6, ModeNum=6, Rsn=4))):
        log.add(name, t, **vals)
    log.add("PARM", 185, Name="MOT_THST_HOVER", Value=0.429)
    log.write(tmp_path / "flight.bin")
    out = subprocess.run([sys.executable, str(LAB / "ap_setup_run.py"), "--log", str(tmp_path / "flight.bin")],
                         capture_output=True, text=True, check=True).stdout
    assert out == EXPECTED


@pytest.mark.parametrize("script", ["ap_setup_run.py", "px4_rc_loss.py"])
def test_a_serial_port_is_refused(script):
    r = subprocess.run([sys.executable, str(LAB / script), "--connect", "/dev/ttyACM0"], capture_output=True, text=True)
    assert r.returncode != 0 and "SITL only" in r.stderr


def test_an_autopilot_without_sim_parameters_gets_no_commands():
    """A stand-in for a real flight controller: it sends heartbeats and has no SIM_ parameters."""
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    received, stop = [], threading.Event()
    server = mavutil.mavlink_connection(f"tcpin:127.0.0.1:{port}", source_system=1, source_component=1)

    def autopilot():
        while not stop.is_set():
            server.mav.heartbeat_send(mavutil.mavlink.MAV_TYPE_QUADROTOR, mavutil.mavlink.MAV_AUTOPILOT_ARDUPILOTMEGA,
                                      0, 0, mavutil.mavlink.MAV_STATE_STANDBY)
            while msg := server.recv_match(blocking=False):
                received.append(msg.get_type())
            time.sleep(0.1)

    thread = threading.Thread(target=autopilot, daemon=True)
    thread.start()
    r = subprocess.run([sys.executable, str(LAB / "ap_setup_run.py"), "--connect", f"tcp:127.0.0.1:{port}"],
                       capture_output=True, text=True, timeout=60)
    time.sleep(0.3)
    stop.set()
    thread.join()
    assert r.returncode != 0 and "not a simulator" in r.stderr
    assert "PARAM_REQUEST_READ" in received
    assert set(received) <= {"PARAM_REQUEST_READ", "REQUEST_DATA_STREAM"}
