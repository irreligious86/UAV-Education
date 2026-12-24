#!/usr/bin/env python3
"""ap-ekf step 5: inject IMU biases and lose GPS, or fly with a rotated compass (ArduCopter 4.7.3 SITL).
SITL only: never point this script at a real flight controller, it arms and takes off by itself.

The same bias goes to both simulated IMUs (SIM_ACC1/2_BIAS, SIM_GYR1/2_BIAS), so EKF3 does not simply
switch lanes. Flight: GUIDED takeoff to 20 m, LOITER, then
  --learn N   inject the biases with GPS on and keep LOITER for N s (EKF3 learns them), then ALT_HOLD and GPS off;
  default     switch to ALT_HOLD, then GPS off and inject at the same moment (EKF3 never saw the bias);
  --toilet    no GPS loss: fly 15 m north in GUIDED, then LOITER for --len s (run with SIM_MAGn_ORIENT).
Prints SET lines with flight-controller time; the log analysis is drift_check.py.

usage: sensor_err_lab.py --port 5790 [--acc 0.1,0,0] [--gyr-dps 0.1,0,0] [--learn 60] [--len 35] [--toilet]
"""
import argparse, math, time
from pymavlink import mavutil

ap = argparse.ArgumentParser()
ap.add_argument("--port", type=int, default=5790)
ap.add_argument("--acc", default="0,0,0", help="accelerometer bias x,y,z in m/s^2 (body frame)")
ap.add_argument("--gyr-dps", default="0,0,0", help="gyro bias x,y,z in deg/s (body frame)")
ap.add_argument("--learn", type=float, default=0.0, help="inject with GPS on, LOITER this long, then GPS off")
ap.add_argument("--len", type=float, default=35.0, help="seconds recorded after GPS off (or in LOITER with --toilet)")
ap.add_argument("--toilet", action="store_true", help="compass experiment: 15 m north in GUIDED, then LOITER")
args = ap.parse_args()
acc = [float(v) for v in args.acc.split(",")]
gyr = [math.radians(float(v)) for v in args.gyr_dps.split(",")]

m = mavutil.mavlink_connection(f"tcp:127.0.0.1:{args.port}", source_system=255)
m.wait_heartbeat()
m.mav.request_data_stream_send(m.target_system, 1, mavutil.mavlink.MAV_DATA_STREAM_ALL, 4, 1)
rc = [1500, 1500, 1000, 1500, 1800, 1000, 1000, 1000]
st = {"t": 0.0, "mode": None, "gps": 0}


def pump(sec, until=None):
    t0 = time.time()
    while time.time() - t0 < sec:
        m.mav.rc_channels_override_send(m.target_system, 1, *rc)
        r = m.recv_match(blocking=True, timeout=0.1)
        if r is None:
            continue
        typ = r.get_type()
        if typ == "SYSTEM_TIME":
            st["t"] = r.time_boot_ms / 1000
        elif typ == "STATUSTEXT":
            print(f"{st['t']:7.1f} s  MSG  {r.text}", flush=True)
            if "is using GPS" in r.text:
                st["gps"] += 1
        elif typ == "HEARTBEAT" and r.get_srcComponent() == 1 and r.type != 6:
            md = mavutil.mode_string_v10(r)
            if md != st["mode"]:
                print(f"{st['t']:7.1f} s  MODE {md}", flush=True)
            st["mode"] = md
        if until and until():
            return


def setp(name, value):
    m.mav.param_set_send(m.target_system, 1, name.encode(), value, mavutil.mavlink.MAV_PARAM_TYPE_REAL32)
    print(f"{st['t']:7.1f} s  SET  {name} = {value:g}", flush=True)


def mode(name):
    m.mav.set_mode_send(m.target_system, mavutil.mavlink.MAV_MODE_FLAG_CUSTOM_MODE_ENABLED, m.mode_mapping()[name])
    pump(1)


def inject():
    for i in (1, 2):
        for ax, a, g in zip("XYZ", acc, gyr):
            if a:
                setp(f"SIM_ACC{i}_BIAS_{ax}", a)
            if g:
                setp(f"SIM_GYR{i}_BIAS_{ax}", g)


pump(90, until=lambda: st["gps"] >= 2)          # both EKF3 cores "is using GPS"
pump(5)
mode("GUIDED")
m.mav.command_long_send(m.target_system, 1, mavutil.mavlink.MAV_CMD_COMPONENT_ARM_DISARM, 0, 1, 0, 0, 0, 0, 0, 0)
pump(2)
m.mav.command_long_send(m.target_system, 1, mavutil.mavlink.MAV_CMD_NAV_TAKEOFF, 0, 0, 0, 0, 0, 0, 0, 20)
pump(15)
rc[2] = 1500                                     # throttle mid: hold altitude in LOITER and ALT_HOLD
if args.toilet:
    # 15 m north of the current point, 20 m up (MAV_FRAME_LOCAL_OFFSET_NED, position only)
    m.mav.set_position_target_local_ned_send(0, m.target_system, 1, mavutil.mavlink.MAV_FRAME_LOCAL_OFFSET_NED,
                                             0b110111111000, 15, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0)
    print(f"{st['t']:7.1f} s  GOTO 15 m north", flush=True)
    pump(12)
    mode("LOITER")
    pump(args.len)
else:
    mode("LOITER")
    pump(5)
    if args.learn > 0:
        inject()
        pump(args.learn)
        mode("ALT_HOLD")
        pump(3)
        setp("SIM_GPS1_ENABLE", 0)
    else:
        mode("ALT_HOLD")
        pump(5)
        setp("SIM_GPS1_ENABLE", 0)
        inject()
    pump(args.len)
print(f"{st['t']:7.1f} s  END", flush=True)
