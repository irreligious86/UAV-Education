#!/usr/bin/env python3
"""Field variant of sitl_follow.py for the first step with props (module per-vision-pipeline, step 3).

What it does NOT do, by design (sitl_follow.py does all of these in SITL):
  * no arming, no takeoff, no mode change into GUIDED: the pilot arms, takes off in Loiter and switches to GUIDED;
  * no parameter writes: it only reads FENCE_*, GUID_TIMEOUT and refuses to start if they are outside the step's limits;
  * no RC_CHANNELS_OVERRIDE: the sticks stay with the pilot;
  * no FOLLOW mode, no speed or geofence tests;
  * no automatic return to GUIDED: after the timeout it switches to LOITER once and exits.
What it does: reads live targets and sends GUIDED velocity setpoints with the TRACK / HOLD / LOITER interlock,
KP = 0.3, at most 1 m/s per axis (follow_core.py).

Live targets: a CSV file that the on-board pipeline appends to and flushes after every frame, with at least the
columns  state,n,e  (state TRACK when the target is tracked; n, e = target offset north/east of the vehicle, m).
The age of a target is measured from the moment its row arrives, not from a timestamp in the file.

Run on the companion after the pilot has handed over in GUIDED at 2-6 m:
    python3 follow_field.py udpin:0.0.0.0:14551 /run/vision/targets_live.csv
Stop: Ctrl+C (the script sends a zero velocity and exits; the pilot switches to Loiter).
"""
import csv
import io
import sys
import time

from pymavlink import mavutil

from follow_core import FIELD_KP, FIELD_V_MAX, field_preflight, interlock

URL = sys.argv[1] if len(sys.argv) > 1 else "udpin:0.0.0.0:14551"
LIVE = sys.argv[2] if len(sys.argv) > 2 else "/run/vision/targets_live.csv"
RATE = 10.0
VEL_MASK = 0b1101_1100_0111               # use vx vy vz only
PARAMS = ("FENCE_ENABLE", "FENCE_RADIUS", "FENCE_ALT_MAX", "GUID_TIMEOUT")


def read_param(m, name, timeout=3.0):
    m.mav.param_request_read_send(m.target_system, m.target_component, name.encode(), -1)
    t_end = time.time() + timeout
    while time.time() < t_end:
        r = m.recv_match(type="PARAM_VALUE", blocking=True, timeout=0.5)
        if r is not None and r.param_id == name:
            return r.param_value
    return None


def send_vel(m, vn, ve):
    m.mav.set_position_target_local_ned_send(0, m.target_system, m.target_component, mavutil.mavlink.MAV_FRAME_LOCAL_NED,
                                             VEL_MASK, 0, 0, 0, vn, ve, 0, 0, 0, 0, 0, 0)


def tail_rows(f, header):
    """New complete lines appended since the last call, parsed with the header of the file."""
    rows = []
    while True:
        pos = f.tell()
        line = f.readline()
        if not line:
            break
        if not line.endswith("\n"):          # the pipeline is still writing this line
            f.seek(pos)
            break
        rows.extend(csv.DictReader(io.StringIO(line), fieldnames=header))
    return rows


def main():
    m = mavutil.mavlink_connection(URL, source_system=255, source_component=191)
    m.wait_heartbeat(timeout=30)
    params = {k: read_param(m, k) for k in PARAMS}
    hb = m.recv_match(type="HEARTBEAT", blocking=True, timeout=3)
    g = m.recv_match(type="GLOBAL_POSITION_INT", blocking=True, timeout=3)
    armed = bool(hb and hb.base_mode & mavutil.mavlink.MAV_MODE_FLAG_SAFETY_ARMED)
    mode = mavutil.mode_string_v10(hb) if hb else "UNKNOWN"
    rel_alt = g.relative_alt / 1000.0 if g else -1.0
    problems = field_preflight(params, armed, mode, rel_alt)
    if problems:
        print("REFUSED, nothing sent:")
        for p in problems:
            print("  -", p)
        return 2
    print(f"handover accepted: {mode}, {rel_alt:.1f} m, fence {params['FENCE_RADIUS']:g} m / {params['FENCE_ALT_MAX']:g} m")

    f = open(LIVE, newline="")
    header = next(csv.reader([f.readline()]))
    last_seen, tgt_n, tgt_e = None, 0.0, 0.0      # no target yet: HOLD (zero velocity), LOITER after the timeout
    t0 = time.monotonic()
    state_prev = None
    try:
        while True:
            now = time.monotonic()
            for r in tail_rows(f, header):
                if r.get("state") == "TRACK":
                    last_seen, tgt_n, tgt_e = time.monotonic(), float(r["n"]), float(r["e"])
            age = now - last_seen if last_seen is not None else now - t0 + 0.6
            hb = m.recv_match(type="HEARTBEAT", blocking=False)
            if hb is not None and hb.get_srcSystem() == m.target_system and mavutil.mode_string_v10(hb) != "GUIDED":
                print(f"pilot took over ({mavutil.mode_string_v10(hb)}): exiting, nothing more is sent")
                return 0
            cmd = interlock(age, tgt_n, tgt_e, False, FIELD_KP, FIELD_V_MAX)
            if cmd.state != state_prev:
                print(f"t={now - t0:5.1f}s {state_prev}->{cmd.state}")
                state_prev = cmd.state
            if cmd.send:
                send_vel(m, cmd.vn, cmd.ve)
            if cmd.to_loiter:
                m.set_mode(m.mode_mapping()["LOITER"])
                print("target lost for longer than the timeout: LOITER requested, exiting (the pilot re-enables follow)")
                return 0
            time.sleep(1.0 / RATE)
    except KeyboardInterrupt:
        send_vel(m, 0.0, 0.0)
        print("stopped by the operator: zero velocity sent, switch to Loiter on the radio")
        return 0


if __name__ == "__main__":
    sys.exit(main())
