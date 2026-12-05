#!/usr/bin/env python3
"""Run the field scripts against ArduCopter SITL with a scripted pilot (CI: .github/workflows/field-sitl.yml).

The harness plays the pilot on SITL serial0 (tcp 5760): it sets the fence and GUID_TIMEOUT, arms and takes off
in GUIDED, and switches modes. The field scripts connect as the companion on serial1 (tcp 5762).
Checks:
  1. companion_field.py before the handover (vehicle disarmed) refuses with exit 2 and sends no setpoint;
  2. after the pilot hands over (armed, GUIDED, 10 m) it moves the vehicle north, the vehicle stops by itself
     after GUID_TIMEOUT, and the script exits 0 without changing the mode;
  3. follow_field.py refuses outside 2-6 m, and at 4 m follows a live targets file north, then requests LOITER
     once the file stops (target lost) and exits 0;
  4. neither script ever arms, disarms or changes the mode except follow_field's single LOITER on timeout.
Exit 1 on any failed check.
"""
import math
import os
import subprocess
import sys
import tempfile
import threading
import time

from pymavlink import mavutil

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
COMP = "tcp:127.0.0.1:5762"
fails = []


def check(ok, what):
    print(("ok   " if ok else "FAIL ") + what, flush=True)
    if not ok:
        fails.append(what)


pilot = mavutil.mavlink_connection("tcp:127.0.0.1:5760", source_system=255, source_component=190, autoreconnect=True)
pilot.wait_heartbeat(timeout=60)
L = mavutil.mavlink
st = {"mode": "", "armed": False, "alt": 0.0, "vn": 0.0, "v": 0.0}
modes_seen = []
lock = threading.Lock()
seen_types = set()


def reader():
    while True:
        m = pilot.recv_match(blocking=True, timeout=1)
        if m is None or m.get_srcSystem() != 1:
            continue
        if not seen_types:
            print(f"     first message from the vehicle: {m.get_type()} sysid {m.get_srcSystem()} compid {m.get_srcComponent()}", flush=True)
        seen_types.add(m.get_type())
        t = m.get_type()
        with lock:
            if t == "HEARTBEAT" and m.get_srcComponent() == 1:
                mode = mavutil.mode_string_v10(m)
                if mode != st["mode"]:
                    modes_seen.append((round(time.time(), 1), mode))
                st["mode"], st["armed"] = mode, bool(m.base_mode & L.MAV_MODE_FLAG_SAFETY_ARMED)
            elif t == "GLOBAL_POSITION_INT":
                st["alt"], st["vn"], st["v"] = m.relative_alt / 1000.0, m.vx / 100.0, math.hypot(m.vx, m.vy) / 100.0


pilot.mav.request_data_stream_send(1, 1, L.MAV_DATA_STREAM_ALL, 10, 1)
threading.Thread(target=reader, daemon=True).start()


def wait(cond, timeout, what):
    t = time.time() + timeout
    while time.time() < t:
        with lock:
            if cond(st):
                return True
        time.sleep(0.1)
    print(f"     timeout waiting for {what}; state {st}", flush=True)
    return False


def set_param(name, value):
    for _ in range(5):
        pilot.mav.param_set_send(1, 1, name.encode(), float(value), L.MAV_PARAM_TYPE_REAL32)
        time.sleep(0.3)


def set_mode(name):
    pilot.set_mode(pilot.mode_mapping()[name])
    return wait(lambda s: s["mode"] == name, 10, f"mode {name}")


def run(script, *args, timeout=60):
    p = subprocess.run([sys.executable, script, *args], capture_output=True, text=True, timeout=timeout,
                       cwd=os.path.dirname(script))
    print("     " + (p.stdout + p.stderr).strip().replace("\n", "\n     "), flush=True)
    return p


for k, v in (("FENCE_ENABLE", 1), ("FENCE_TYPE", 3), ("FENCE_RADIUS", 50), ("FENCE_ALT_MAX", 20), ("FENCE_ACTION", 1),
             ("GUID_TIMEOUT", 3), ("ARMING_CHECK", 1)):
    set_param(k, v)
check(wait(lambda s: s["mode"] != "", 30, "heartbeat"), "SITL is up")

companion = os.path.join(ROOT, "examples/ap-companion/companion_field.py")
follow = os.path.join(ROOT, "examples/vision-pipeline/follow_field.py")

# 1. refuses before the handover
before = len(modes_seen)
p = run(companion, COMP)
check(p.returncode == 2 and "REFUSED" in p.stdout and "not armed" in p.stdout, "companion_field refuses while disarmed")
check(len(modes_seen) == before and not st["armed"], "companion_field did not arm or change the mode")

# the pilot: GUIDED, arm, take off to 10 m (stands for "takes off in Loiter and switches to GUIDED")
ok = False
for _ in range(60):                                  # wait for pre-arm (EKF, GPS)
    set_mode("GUIDED")
    pilot.mav.command_long_send(1, 1, L.MAV_CMD_COMPONENT_ARM_DISARM, 0, 1, 0, 0, 0, 0, 0, 0)
    if wait(lambda s: s["armed"], 3, "armed"):
        ok = True
        break
    time.sleep(2)
check(ok, "pilot armed in GUIDED")
pilot.mav.command_long_send(1, 1, L.MAV_CMD_NAV_TAKEOFF, 0, 0, 0, 0, 0, 0, 0, 10)
check(wait(lambda s: s["alt"] > 9.5, 60, "10 m"), "pilot took off to 10 m")

# 2. handover accepted, moves north, stops by itself after GUID_TIMEOUT, mode untouched
before = len(modes_seen)
peak = {"vn": 0.0}
def watch():
    t = time.time() + 20
    while time.time() < t:
        with lock:
            peak["vn"] = max(peak["vn"], st["vn"])
        time.sleep(0.1)
w = threading.Thread(target=watch); w.start()
p = run(companion, COMP)
w.join()
check(p.returncode == 0 and "handover accepted" in p.stdout, "companion_field accepts the handover")
check(0.5 < peak["vn"] < 1.6, f"vehicle moved north at about 1 m/s (peak {peak['vn']:.2f} m/s)")
check(wait(lambda s: s["v"] < 0.2, 10, "stop"), "vehicle stopped after the stream ended")
check(len(modes_seen) == before and st["mode"] == "GUIDED" and st["armed"], "companion_field did not change the mode or disarm")

# 3. follow_field: refuses at 10 m, follows a live file at 4 m, LOITER once on target loss
p = run(follow, COMP, "/nonexistent.csv")
check(p.returncode == 2 and "outside 2-6 m" in p.stdout, "follow_field refuses outside 2-6 m")
set_param("FENCE_RADIUS", 30); set_param("FENCE_ALT_MAX", 10)
pilot.mav.set_position_target_local_ned_send(0, 1, 1, L.MAV_FRAME_LOCAL_NED, 0b0000_1111_1111_1000, 0, 0, -4, 0, 0, 0, 0, 0, 0, 0, 0)
check(wait(lambda s: 3.6 < s["alt"] < 4.4, 30, "4 m"), "pilot descended to 4 m")
time.sleep(3)
live = tempfile.NamedTemporaryFile("w", suffix=".csv", delete=False)
live.write("t_us,state,n,e\n"); live.flush()
def feed():                                          # a target 5 m north for 6 s, then nothing (lost)
    t0 = time.time()
    while time.time() - t0 < 6:
        live.write(f"{int((time.time() - t0) * 1e6)},TRACK,5.0,0.0\n"); live.flush(); time.sleep(0.033)
before = len(modes_seen); peak["vn"] = 0.0
threading.Thread(target=feed, daemon=True).start()
w = threading.Thread(target=watch); w.start()
p = run(follow, COMP, live.name, timeout=40)
w.join()
check(p.returncode == 0 and "handover accepted" in p.stdout and "LOITER requested" in p.stdout,
      "follow_field accepts, then hands back on target loss")
check(0.5 < peak["vn"] <= 1.1, f"follow speed limited to 1 m/s (peak {peak['vn']:.2f} m/s)")
new = [m for _, m in modes_seen[before:]]
check(new == ["LOITER"], f"the only mode change was one LOITER (saw {new})")
check(st["armed"], "follow_field did not disarm")

set_mode("LAND")
print(f"{len(fails)} failed check(s)")
sys.exit(1 if fails else 0)
