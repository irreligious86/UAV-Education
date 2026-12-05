#!/usr/bin/env python3
"""Field variant of the ap-companion lab script (module ap-companion, "Moving to real hardware", step 3).

The SITL script in the lesson switches to GUIDED, arms, takes off, runs a ground-station thread and finally
switches back to GUIDED and lands by itself. This one does none of that:
  * never changes the mode, never arms, never takes off or lands; no second (GCS) connection;
  * refuses to send anything unless the pilot has handed over: armed, GUIDED, 5-15 m, geofence on with
    radius <= 50 m and altitude <= 20 m, GUID_TIMEOUT above 0 and at most 3 s;
  * sends 1 m/s north for 3 s at 5 Hz, then goes silent and records the speed against time
    (the stop must come after GUID_TIMEOUT);
  * the moment the mode is not GUIDED (the pilot took over) it stops sending and exits.

Run on the companion after the pilot has taken off in Loiter to 10 m and switched to GUIDED:
    python3 companion_field.py udpin:0.0.0.0:14650
"""
import math
import sys
import time

from pymavlink import mavutil

V_FIELD, T_STREAM, RATE = 1.0, 3.0, 5.0
VEL_ONLY = 0b0000_1111_1100_0111
LIMITS = {"alt": (5.0, 15.0), "fence_radius": 50.0, "fence_alt": 20.0, "guid_timeout": 3.0}


def preflight(params, armed, mode, rel_alt):
    """Reasons to refuse; an empty list means the pilot has handed over and the autopilot interlocks are set."""
    out = []
    if not armed:
        out.append("not armed: the pilot arms and takes off in Loiter; this script never arms")
    if mode != "GUIDED":
        out.append(f"mode is {mode}: the pilot switches to GUIDED; this script never changes the mode")
    lo, hi = LIMITS["alt"]
    if not lo <= rel_alt <= hi:
        out.append(f"altitude {rel_alt:.1f} m is outside {lo:g}-{hi:g} m")
    if not params.get("FENCE_ENABLE"):
        out.append("FENCE_ENABLE is not on")
    r = params.get("FENCE_RADIUS")
    if r is None or r > LIMITS["fence_radius"]:
        out.append(f"FENCE_RADIUS is {r}, must be at most {LIMITS['fence_radius']:g} m")
    a = params.get("FENCE_ALT_MAX")
    if a is None or a > LIMITS["fence_alt"]:
        out.append(f"FENCE_ALT_MAX is {a}, must be at most {LIMITS['fence_alt']:g} m")
    g = params.get("GUID_TIMEOUT")
    if g is None or not 0 < g <= LIMITS["guid_timeout"]:
        out.append(f"GUID_TIMEOUT is {g}, must be above 0 and at most {LIMITS['guid_timeout']:g} s")
    return out


def main():
    url = sys.argv[1] if len(sys.argv) > 1 else "udpin:0.0.0.0:14650"
    m = mavutil.mavlink_connection(url, source_system=1, source_component=191)
    m.wait_heartbeat(timeout=20)
    L = mavutil.mavlink

    def param(name, timeout=3.0):
        m.mav.param_request_read_send(m.target_system, m.target_component, name.encode(), -1)
        t = time.time() + timeout
        while time.time() < t:
            p = m.recv_match(type="PARAM_VALUE", blocking=True, timeout=0.5)
            if p and p.param_id == name:
                return p.param_value
        return None

    st = {"mode": "", "armed": False, "alt": 0.0, "v": 0.0}

    def pump(dt):
        end = time.time() + dt
        while True:
            msg = m.recv_match(blocking=True, timeout=max(0.01, end - time.time()))
            if msg is not None and msg.get_srcSystem() == m.target_system:
                t = msg.get_type()
                if t == "HEARTBEAT" and msg.get_srcComponent() == 1:
                    st["mode"] = mavutil.mode_string_v10(msg)
                    st["armed"] = bool(msg.base_mode & L.MAV_MODE_FLAG_SAFETY_ARMED)
                elif t == "GLOBAL_POSITION_INT":
                    st["alt"], st["v"] = msg.relative_alt / 1000.0, math.hypot(msg.vx, msg.vy) / 100.0
            if time.time() >= end:
                return

    # 4.7: stream rates are 0 by default; ask for GLOBAL_POSITION_INT (id 33) at 10 Hz on this channel
    m.mav.command_long_send(m.target_system, m.target_component, L.MAV_CMD_SET_MESSAGE_INTERVAL, 0,
                            33, 100000, 0, 0, 0, 0, 0)
    params = {n: param(n) for n in ("FENCE_ENABLE", "FENCE_RADIUS", "FENCE_ALT_MAX", "GUID_TIMEOUT")}
    pump(2.0)
    problems = preflight(params, st["armed"], st["mode"], st["alt"])
    if problems:
        print("REFUSED, nothing sent:")
        for p in problems:
            print("  -", p)
        return 2
    print(f"handover accepted: GUIDED at {st['alt']:.1f} m, GUID_TIMEOUT {params['GUID_TIMEOUT']:g} s")

    t0, last = time.time(), None
    while time.time() - t0 < T_STREAM:
        if st["mode"] != "GUIDED":
            print(f"pilot took over ({st['mode']}): nothing more is sent"); return 0
        m.mav.set_position_target_local_ned_send(0, m.target_system, m.target_component, L.MAV_FRAME_LOCAL_NED,
                                                 VEL_ONLY, 0, 0, 0, V_FIELD, 0, 0, 0, 0, 0, 0, 0)
        last = time.time(); pump(1.0 / RATE)
    print(f"speed at the last setpoint: {st['v']:.2f} m/s; now silent")
    trace, t_stop = [], None
    while time.time() - last < 10:
        pump(0.1); dt = time.time() - last; trace.append((round(dt, 2), round(st["v"], 2)))
        if t_stop is None and st["v"] < 0.2:
            t_stop = dt
        if st["mode"] != "GUIDED":
            print(f"pilot took over ({st['mode']})"); break
        if t_stop and dt > t_stop + 1:
            break
    open("guided_timeout_field.csv", "w").write("t_s,v_ms\n" + "".join(f"{a},{b}\n" for a, b in trace))
    print(f"speed < 0.2 m/s after {t_stop if t_stop is not None else float('nan'):.1f} s from the last setpoint "
          f"(expected: after GUID_TIMEOUT {params['GUID_TIMEOUT']:g} s); mode={st['mode']}. The pilot takes over now.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
