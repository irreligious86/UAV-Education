#!/usr/bin/env python3
"""ap-vtol-modes lab: transitions, Q-assist, back transition, a VTOL mission, a failed airspeed sensor
and RTL with Q_RTL_MODE = 1, in ArduPlane quadplane SITL with no MAVProxy and no ground station.
SITL only: never point this script at a real flight controller, it arms and takes off by itself.

Usage: python3 vtol_lab.py ~/ardupilot <scenario>      (run from an empty folder)
Scenarios: transitions (steps 1-3), mission (step 4), arspd-fail (step 5), arspd-control (step 5,
control run), rtl (step 6). Each one starts its own SITL (speedup 4, parameters wiped) and stops it.
Times are simulator seconds from boot (time_boot_ms), so they do not depend on how fast your PC is.
"""
import math, subprocess, sys, time
from pymavlink import mavutil

AP, SCENARIO = sys.argv[1], sys.argv[2]
C = mavutil.mavlink
HOME = (-35.363261, 149.165230)
K = 111319.5                                     # metres per degree of latitude

sitl = subprocess.Popen([AP + "/build/sitl/bin/arduplane", "--model", "quadplane", "--speedup", "4", "-w",
                         "--defaults", AP + "/Tools/autotest/default_params/quadplane.parm",
                         "--home", "%f,%f,584,353" % HOME], stdout=open("sitl.out", "w"), stderr=subprocess.STDOUT)
time.sleep(1)
m = mavutil.mavlink_connection("tcp:127.0.0.1:5760")
m.wait_heartbeat()
for msg_id in (30, 33, 36, 74):                  # ATTITUDE, GLOBAL_POSITION_INT, SERVO_OUTPUT_RAW, VFR_HUD
    m.mav.command_long_send(1, 1, C.MAV_CMD_SET_MESSAGE_INTERVAL, 0, msg_id, 100000, 0, 0, 0, 0, 0)

S = {"t": 0.0, "asp": 0.0, "gs": 0.0, "alt": 0.0, "thr": 0, "vtol": 0, "pitch": 0.0,
     "lat": HOME[0], "lon": HOME[1], "mode": "", "texts": []}
RC = [1500, 1500, 1000, 1500, 0, 0, 0, 0]        # roll, pitch, throttle, yaw; 0 = not overridden
last_rc = 0.0


def dist_home():
    dn = (S["lat"] - HOME[0]) * K
    de = (S["lon"] - HOME[1]) * K * math.cos(math.radians(HOME[0]))
    return math.hypot(dn, de)


def pump():
    """Read one message, update the state, print modes and messages, keep the RC override alive."""
    global last_rc
    if time.time() - last_rc > 0.2:
        m.mav.rc_channels_override_send(1, 1, *RC)
        last_rc = time.time()
    r = m.recv_match(blocking=True, timeout=1)
    if r is None:
        return
    k = r.get_type()
    if hasattr(r, "time_boot_ms"):
        S["t"] = r.time_boot_ms / 1000
    if k == "VFR_HUD":
        S["asp"], S["gs"], S["thr"] = r.airspeed, r.groundspeed, r.throttle
    elif k == "GLOBAL_POSITION_INT":
        S["alt"], S["lat"], S["lon"] = r.relative_alt / 1000, r.lat / 1e7, r.lon / 1e7
    elif k == "SERVO_OUTPUT_RAW":
        S["vtol"] = (r.servo5_raw + r.servo6_raw + r.servo7_raw + r.servo8_raw) / 4
    elif k == "ATTITUDE":
        S["pitch"] = math.degrees(r.pitch)
    elif k == "HEARTBEAT" and r.get_srcComponent() == 1 and r.type != C.MAV_TYPE_GCS:
        mode = mavutil.mode_string_v10(r)
        if mode != S["mode"]:
            S["mode"] = mode
            print("%7.2f  MODE %s" % (S["t"], mode))
    elif k == "STATUSTEXT":
        S["texts"].append(r.text)
        print("%7.2f  MSG  %s   [asp %.1f gs %.1f alt %.1f]" % (S["t"], r.text, S["asp"], S["gs"], S["alt"]))


def sample():
    print("%7.2f  ---- %-9s  asp %5.1f  gs %5.1f  alt %6.1f  thr %3d  vtol_pwm %6.0f  pitch %5.1f"
          % (S["t"], S["mode"], S["asp"], S["gs"], S["alt"], S["thr"], S["vtol"], S["pitch"]))


def wait_until(cond, seconds, sample_every=None):
    """Run for up to `seconds` of simulator time or until cond() is true; print a sample every sample_every s.
    Stops with an error if SITL exits or the simulator clock stalls (wall-clock cap)."""
    t0, wall_end = S["t"], time.time() + 3 * seconds / 4 + 30
    next_s = t0
    while S["t"] - t0 < seconds:
        assert sitl.poll() is None, "SITL exited, see sitl.out"
        assert time.time() < wall_end, "simulator time stopped advancing, see sitl.out"
        pump()
        if sample_every and S["t"] >= next_s:
            sample()
            next_s += sample_every
        if cond():
            return True
    return False


def mode(name):
    print("%7.2f  >>>> set mode %s" % (S["t"], name))
    m.set_mode(name)
    wait_until(lambda: S["mode"] == name, 5)


def setp(name, value):
    m.param_set_send(name, value)
    wait_until(lambda: False, 1)


def arm_and_climb(alt=60):
    """QLOITER, arm (retrying until the pre-arm checks pass), climb to `alt` and hold."""
    wait_until(lambda: False, 5)
    mode("QLOITER")
    t0 = S["t"]
    while not m.motors_armed():
        assert S["t"] - t0 < 180, "not armed in 180 s, see sitl.out"
        m.arducopter_arm()
        wait_until(lambda: m.motors_armed(), 2)
    RC[2] = 1800
    wait_until(lambda: S["alt"] >= alt, 90)
    RC[2] = 1500
    wait_until(lambda: False, 5)


def wp(seq, cmd, n=0.0, e=0.0, alt=0.0, frame=C.MAV_FRAME_GLOBAL_RELATIVE_ALT_INT):
    lat = HOME[0] + n / K
    lon = HOME[1] + e / (K * math.cos(math.radians(HOME[0])))
    return (seq, frame, cmd, int(lat * 1e7), int(lon * 1e7), alt)


def upload(items):
    while S["t"] < 10:                           # right after boot the upload is refused
        pump()
    m.mav.mission_count_send(1, 1, len(items))
    while True:
        r = m.recv_match(type=["MISSION_REQUEST_INT", "MISSION_REQUEST", "MISSION_ACK"], blocking=True, timeout=5)
        assert r is not None, "no mission request"
        if r.get_type() == "MISSION_ACK":
            assert r.type == 0, "mission refused: %d" % r.type
            return
        seq, frame, cmd, x, y, z = items[r.seq]
        m.mav.mission_item_int_send(1, 1, seq, frame, cmd, 0, 1, 0, 0, 0, 0, x, y, z)


def fly_mission(items):
    upload(items)
    wait_until(lambda: False, 5)
    mode("QLOITER")
    t0 = S["t"]
    while not m.motors_armed():
        assert S["t"] - t0 < 180, "not armed in 180 s, see sitl.out"
        m.arducopter_arm()
        wait_until(lambda: m.motors_armed(), 2)
    mode("AUTO")


def landed():
    return "Land complete" in S["texts"]


def run_scenario():
    if SCENARIO == "transitions":                    # steps 1-3
        arm_and_climb()
        RC[2] = 2000
        mode("FBWA")
        t_start = S["t"]
        wait_until(lambda: False, 25, sample_every=1.0)
        print("         FBWA forward transition window: %.1f s" % (S["t"] - t_start))
        RC[2] = 1000
        mode("CRUISE")
        wait_until(lambda: False, 40, sample_every=1.0)
        RC[2] = 2000                                 # speed up again before the back transition
        wait_until(lambda: S["asp"] > 27.5, 30)
        RC[2] = 1500
        mode("QLOITER")
        t_start = S["t"]
        wait_until(lambda: S["gs"] < 1.0, 30, sample_every=0.5)
        print("         QLOITER: groundspeed < 1 m/s after %.1f s" % (S["t"] - t_start))
    elif SCENARIO == "mission":                      # step 4
        fly_mission([wp(0, C.MAV_CMD_NAV_WAYPOINT),
                     wp(1, C.MAV_CMD_NAV_VTOL_TAKEOFF, alt=40),
                     wp(2, C.MAV_CMD_NAV_WAYPOINT, 800, 0, 60),
                     wp(3, C.MAV_CMD_NAV_WAYPOINT, 800, 200, 60),
                     wp(4, C.MAV_CMD_NAV_VTOL_LAND, 0, 0, 0)])
        wait_until(landed, 400)
        wait_until(lambda: False, 1)
        print("%7.2f  landed %.1f m from home" % (S["t"], dist_home()))
    elif SCENARIO in ("arspd-fail", "arspd-control"):  # step 5 and its control run
        # fail the sensor only after its zero calibration at boot, or the offset would absorb the fault
        wait_until(lambda: "Airspeed 1 calibrated" in S["texts"], 30)
        setp("SIM_ARSPD_FAIL", 3)
        if SCENARIO == "arspd-fail":
            setp("Q_TRANS_FAIL", 8)
        else:
            setp("ARSPD_WIND_MAX", 10)
            setp("Q_TRANS_FAIL", 0)
        arm_and_climb()
        RC[2] = 2000
        mode("FBWA")
        if SCENARIO == "arspd-fail":
            wait_until(lambda: S["mode"] == "QLAND", 30, sample_every=2.0)
            wait_until(lambda: S["gs"] < 1.0, 30, sample_every=2.0)
            wait_until(landed, 300)
        else:
            wait_until(lambda: False, 30, sample_every=2.0)
            m.param_fetch_one("ARSPD_USE")
            r = m.recv_match(type="PARAM_VALUE", blocking=True, timeout=5,
                             condition='PARAM_VALUE.param_id == "ARSPD_USE"')
            print("  ARSPD_USE now %.1f" % r.param_value)
    elif SCENARIO == "rtl":                          # step 6
        setp("Q_RTL_MODE", 1)
        fly_mission([wp(0, C.MAV_CMD_NAV_WAYPOINT),
                     wp(1, C.MAV_CMD_NAV_VTOL_TAKEOFF, alt=30),
                     wp(2, C.MAV_CMD_NAV_WAYPOINT, 1500, 0, 30)])
        wait_until(lambda: dist_home() > 700 and S["asp"] > 24, 200)
        mode("RTL")
        wait_until(landed, 300)
        wait_until(lambda: False, 1)
        print("%7.2f  landed %.1f m from home" % (S["t"], dist_home()))
    else:
        sys.exit("unknown scenario: " + SCENARIO)


try:
    run_scenario()
finally:                                         # never leave SITL holding TCP 5760 for the next run
    sitl.terminate()
    sitl.wait(5)
