# Losing a motor in SITL: hexa and X8 (step S023, part 1 of A-304)

Measured on 2 January 2027 with ArduCopter `Copter-4.7.3` SITL from the shared folder `uav-sitl/` (see `sitl-toolkit.md`). A prep note only: no lesson is changed. Part 2 (S024) brings the lessons to one sentence.

## 1. What was run

Each case is a fresh SITL start (`-w`, speedup 5) in an empty folder: GUIDED, arm, take off to 30 m, 8 s of hover, then motor 1 (`SERVO1`: front on the plus hexa, front-right on the X8) gives no thrust (`SIM_ENGINE_MUL` 0, `SIM_ENGINE_FAIL` 1). The script then watches 20 s of simulated time. GUIDED holds position and height, so what it shows is how well the controller copes, not what a pilot would do.

- **Frames.** Hexa: SITL model `hexa`, `FRAME_CLASS` 2, `FRAME_TYPE` 0 (plus, the layout of the SITL `hexa` motors). X8: SITL model `octa-quad`, `FRAME_CLASS` 4 with the tuning of `Tools/autotest/default_params/copter-octaquad.parm`, and `FRAME_TYPE` 1 (X), because the SITL `octa-quad` motors stand at ±45° and ±135° (`libraries/SITL/SIM_Frame.cpp:224-234`), as in `setup_octaquad_matrix()` for X; the autotest file leaves `FRAME_TYPE` 0 (plus) from `copter.parm`. Mass 3 kg (SITL default).
- **Thrust to weight.** Set by `hoverThrOut` of the SITL frame model (a small `frame.json` beside the run): 0.5 and 0.33. The velocity at full throttle is the hover velocity divided by √`hoverThrOut` (`SIM_Frame.cpp:616`), so the full thrust of all motors is about 1/`hoverThrOut` times the weight: **T/W about 2 and about 3**. With one motor gone that leaves about 1.7 and 2.5 (hexa) or 1.75 and 2.6 (X8).
- **Settings.** "default" = the 4.7.3 defaults `MOT_YAW_HEADROOM` 200, `ATC_RAT_RLL_IMAX`, `ATC_RAT_PIT_IMAX`, `ATC_RAT_YAW_IMAX` 0.5. "A-304" = the comment in `libraries/AP_Motors/AP_MotorsMatrix.cpp:263-271`: hexa the "usable minimums" line (0, 1.0, 1.0, 0.5; the comment has no "optimal" line for a hexa), X8 x the "optimal" line (300, 0.375, 0.375, 0.375). The values were read back from the running SITL for three cases. For the X8 the "default" row replaces the `MOT_YAW_HEADROOM` 300, `ATC_RAT_RLL_IMAX` 1 and `ATC_RAT_PIT_IMAX` 0.75 of `copter-octaquad.parm` (the file leaves `ATC_RAT_YAW_IMAX` at the 0.5 default), so a plain `-f octa-quad` start is neither row.
- **Measured.** Height loss = height at the cut minus the lowest height; max tilt from roll and pitch; max yaw rate; max horizontal distance from the point of the cut; "ground after" = first height below 0.5 m.

## 2. Result

| Frame | hoverThrOut (T/W about) | Settings | Hover throttle, % | Height loss, m | Max tilt, deg | Max yaw rate, deg/s | Max drift, m | Ground after, s |
|---|---|---|--:|--:|--:|--:|--:|--:|
| hexa | 0.5 (2.0) | default | 46 | 30.2 | 47 | 50 | 41.2 | 10.5 |
| hexa | 0.5 (2.0) | A-304 | 46 | 15.9 | 33 | 36 | 12.6 | not reached |
| hexa | 0.33 (3.0) | default | 30 | 1.6 | 27 | 28 | 45.3 | not reached |
| hexa | 0.33 (3.0) | A-304 | 30 | 1.7 | 27 | 31 | 2.9 | not reached |
| x8 | 0.5 (2.0) | default | 60 | 7.6 | 7 | 35 | 0.3 | not reached |
| x8 | 0.5 (2.0) | A-304 | 60 | 7.6 | 7 | 35 | 0.3 | not reached |
| x8 | 0.33 (3.0) | default | 46 | 0.1 | 6 | 27 | 0.3 | not reached |
| x8 | 0.33 (3.0) | A-304 | 46 | 0.1 | 6 | 27 | 0.3 | not reached |

The whole table was run three times (between the runs the script changed only in how it waits for the port): every value repeated within 0.1 m, 1° and 0.1 s.

What it says, for this SITL model only:

1. **Hexa at T/W about 2 does not hold height.** With the defaults it turns, tilts to 47°, drifts 41 m and reaches the ground 10.5 s after the cut. With the A-304 settings it stays in the air for the 20 s but loses 16 m and drifts 13 m.
2. **Hexa at T/W about 3 holds height (1.6 m) with both settings.** With the defaults it still drifts 45 m from the point of the cut; with the A-304 settings 3 m. So at T/W about 3 the A-304 settings decide whether a hexa stays in place, not whether it stays up; at about 2 they decide whether it reaches the ground within 20 s.
3. **X8 holds attitude (6–7° tilt) and position (0.3 m) at both ratios.** Height loss is 7.6 m at T/W about 2 and 0.1 m at about 3. The A-304 settings change nothing here: the two rows differ by 0.01 m in the raw values, which points to integrators that stay below even the smaller limit of 0.375 (not logged, so not proven).
4. **Against the lessons** (for S024, not changed here): `el-redundancy` asks for T/W ≥ 2 on the remaining motors of a hexa. The table agrees: with about 1.7 left the hexa falls or loses 16 m, with about 2.5 left it holds. Its pass criterion "hexa and X8 hold altitude (loss < 5 m)" (EN L80, L118) names both frames, but the lesson gives a T/W only for the hexa: at T/W about 2 the X8 (1.75 left) loses 7.6 m; both frames pass only at T/W about 3.

## 3. Script

Run from a local copy of the shared folder (the shared folder does not keep the execute bit), with `pymavlink` (the venv of `sitl-toolkit.md` section 2 has it). About 25 s per case, 3 minutes for the table.

```bash
cp -r /mnt/project-files/uav-sitl ~/uav-sitl && chmod +x ~/uav-sitl/bin/*
python3 -I motor_loss_sitl.py ~/uav-sitl
```

```python
#!/usr/bin/env python3
"""Step S023: cut one motor of a hexa and an X8 in a GUIDED hover in ArduCopter SITL and measure
height loss, tilt, yaw rate, horizontal drift and time to the ground.

Usage: python3 motor_loss_sitl.py /path/to/uav-sitl      (needs pymavlink; prints a Markdown table)
The SITL folder is the shared uav-sitl/ folder: bin/arducopter_4.7.3 and default_params/copter.parm.
The octaquad tuning file copter-octaquad.parm of the Copter-4.7.3 tree is written out below.
"""
import json, math, os, socket, subprocess, sys, tempfile, time
from pymavlink import mavutil

SITL = sys.argv[1]
BIN = os.path.join(SITL, "bin", "arducopter_4.7.3")
COPTER_PARM = os.path.join(SITL, "default_params", "copter.parm")
SPEEDUP = 5
HOVER_ALT = 30.0      # m above home
WATCH = 20.0          # s of simulated time after the cut

# Tools/autotest/default_params/copter-octaquad.parm at Copter-4.7.3, the tuning SITL uses for "octa-quad"
OCTAQUAD_PARM = """FRAME_CLASS 4
ATC_ACC_P_MAX 1000
ATC_ACC_R_MAX 1000
ATC_ACC_Y_MAX 180
ATC_ANG_PIT_P 10
ATC_ANG_RLL_P 10
ATC_ANG_YAW_P 6.545896
ATC_RAT_PIT_D 0.002108911
ATC_RAT_PIT_I 0.1170543
ATC_RAT_PIT_IMAX 0.75
ATC_RAT_PIT_P 0.1170543
ATC_RAT_RLL_D 0.002219906
ATC_RAT_RLL_I 0.1232151
ATC_RAT_RLL_IMAX 1
ATC_RAT_RLL_P 0.1232151
ATC_RAT_YAW_P 0.04
ATC_RAT_YAW_I 0.004
ATC_RATE_FF_ENAB 1
ATC_RATE_P_MAX 0
ATC_RATE_R_MAX 0
ATC_RATE_Y_MAX 0
MOT_THST_EXPO 0
MOT_THST_HOVER 0.4826759
MOT_YAW_HEADROOM 300
"""

# The four A-304 parameters. "default" = Copter-4.7.3 defaults; "A-304" = the comment in
# AP_MotorsMatrix.cpp:263-271 (hexa: the "usable minimums" line; X8 x: the "optimal" line).
SETS = {
    "hexa": {"default": (200, 0.5, 0.5, 0.5), "A-304": (0, 1.0, 1.0, 0.5)},
    "x8":   {"default": (200, 0.5, 0.5, 0.5), "A-304": (300, 0.375, 0.375, 0.375)},
}
FRAMES = {  # SITL frame model, extra parameters
    "hexa": ("hexa", "FRAME_CLASS 2\nFRAME_TYPE 0\n", 6),
    "x8":   ("octa-quad", OCTAQUAD_PARM + "FRAME_TYPE 1\n", 8),   # the SITL octa-quad motors are the X layout
}


def run(frame, hover_out, settings):
    model, extra, n = FRAMES[frame]
    yaw_head, imax_r, imax_p, imax_y = SETS[frame][settings]
    with tempfile.TemporaryDirectory() as d:
        js = os.path.join(d, "frame.json")
        json.dump({"hoverThrOut": hover_out, "num_motors": n}, open(js, "w"))
        parm = os.path.join(d, "case.parm")
        with open(parm, "w") as f:
            f.write(extra)
            f.write(f"MOT_YAW_HEADROOM {yaw_head}\nATC_RAT_RLL_IMAX {imax_r}\nATC_RAT_PIT_IMAX {imax_p}\n"
                    f"ATC_RAT_YAW_IMAX {imax_y}\nSIM_ENGINE_MUL 0\nSIM_ENGINE_FAIL 0\n")
        log = open(os.path.join(d, "out.txt"), "w")
        p = subprocess.Popen([BIN, "--model", f"{model}:frame.json", "--speedup", str(SPEEDUP), "-w",
                              "--defaults", f"{COPTER_PARM},{parm}"], cwd=d, stdout=log, stderr=log)
        try:
            return fly(n)
        finally:
            p.kill(); p.wait()
            if os.environ.get("SHOW_SITL"):
                print(open(os.path.join(d, "out.txt")).read()[-1500:], file=sys.stderr)


def fly(n):
    for _ in range(100):                   # wait for the port, so pymavlink does not print its retries
        try:
            socket.create_connection(("127.0.0.1", 5760), 1).close()
            break
        except OSError:
            time.sleep(0.2)
    m = mavutil.mavlink_connection("tcp:127.0.0.1:5760", source_system=255)
    m.wait_heartbeat(timeout=30)
    for msg_id in (30, 33, 74):            # ATTITUDE, GLOBAL_POSITION_INT, VFR_HUD at 50 Hz
        m.mav.command_long_send(m.target_system, m.target_component,
                                mavutil.mavlink.MAV_CMD_SET_MESSAGE_INTERVAL, 0, msg_id, 20000, 0, 0, 0, 0, 0)
    t_end = time.time() + 120
    while not (m.motors_armed() and m.flightmode == "GUIDED"):   # GUIDED and arming wait for a position
        if time.time() > t_end:
            return {"error": "did not arm in GUIDED"}
        m.set_mode("GUIDED"); m.arducopter_arm(); m.recv_match(type="HEARTBEAT", blocking=True, timeout=3)
    m.mav.command_long_send(m.target_system, m.target_component,
                            mavutil.mavlink.MAV_CMD_NAV_TAKEOFF, 0, 0, 0, 0, 0, 0, 0, HOVER_ALT)
    state = {}

    def pump(until_ms=None, stop=None):
        t_end = time.time() + 120
        while time.time() < t_end:
            msg = m.recv_match(type=["ATTITUDE", "GLOBAL_POSITION_INT", "VFR_HUD"], blocking=True, timeout=10)
            if msg is None:
                return False
            state[msg.get_type()] = msg
            if stop and stop():
                return True
            if until_ms and "ATTITUDE" in state and state["ATTITUDE"].time_boot_ms >= until_ms:
                return True
        raise RuntimeError("no climb to the hover height")

    pump(stop=lambda: "GLOBAL_POSITION_INT" in state and state["GLOBAL_POSITION_INT"].relative_alt > (HOVER_ALT - 0.3) * 1000)
    pump(until_ms=state["ATTITUDE"].time_boot_ms + 8000)          # settle
    hover_thr = state["VFR_HUD"].throttle
    gp0 = state["GLOBAL_POSITION_INT"]; a0 = state["ATTITUDE"]
    t0 = a0.time_boot_ms
    m.param_set_send("SIM_ENGINE_FAIL", 1)                           # motor 1 (SERVO1) gives no thrust
    alt0 = gp0.relative_alt / 1000.0
    res = {"hover_thr": hover_thr, "min_alt": alt0, "tilt": 0.0, "yaw": 0.0, "ground_s": None, "drift": 0.0}
    while True:
        msg = m.recv_match(type=["ATTITUDE", "GLOBAL_POSITION_INT", "VFR_HUD"], blocking=True, timeout=10)
        if msg is None:
            break
        t = msg.time_boot_ms if hasattr(msg, "time_boot_ms") else None
        if msg.get_type() == "ATTITUDE":
            tilt = math.degrees(math.acos(max(-1.0, min(1.0, math.cos(msg.roll) * math.cos(msg.pitch)))))
            res["tilt"] = max(res["tilt"], tilt)
            res["yaw"] = max(res["yaw"], abs(math.degrees(msg.yawspeed)))
        elif msg.get_type() == "GLOBAL_POSITION_INT":
            alt = msg.relative_alt / 1000.0
            res["min_alt"] = min(res["min_alt"], alt)
            dn = (msg.lat - gp0.lat) * 1.113195e-2
            de = (msg.lon - gp0.lon) * 1.113195e-2 * math.cos(math.radians(gp0.lat * 1e-7))
            res["drift"] = max(res["drift"], math.hypot(dn, de))
            if alt < 0.5 and res["ground_s"] is None:
                res["ground_s"] = (t - t0) / 1000.0
        if t is not None and t - t0 > WATCH * 1000:
            break
    res["loss"] = alt0 - res["min_alt"]
    return res


if __name__ == "__main__":
    print("| Frame | hoverThrOut (T/W about) | Settings | Hover throttle, % | Height loss, m | Max tilt, deg | Max yaw rate, deg/s | Max drift, m | Ground after, s |")
    print("|---|---|---|--:|--:|--:|--:|--:|--:|")
    for frame in ("hexa", "x8"):
        for hover_out in (0.5, 0.33):
            for settings in ("default", "A-304"):
                r = run(frame, hover_out, settings)
                if "error" in r:
                    print(f"| {frame} | {hover_out} | {settings} | {r['error']} |||||"); continue
                g = "not reached" if r["ground_s"] is None else f"{r['ground_s']:.1f}"
                print(f"| {frame} | {hover_out} ({1 / hover_out:.1f}) | {settings} | {r['hover_thr']} | {r['loss']:.1f} | "
                      f"{r['tilt']:.0f} | {r['yaw']:.0f} | {r['drift']:.1f} | {g} |", flush=True)
```

## 4. Not run

A real aircraft; LOITER, the mode the lab of `el-redundancy` uses, and a pilot in STABILIZE or ALT_HOLD, instead of GUIDED; motors other than motor 1; a second failed motor; wind (`SIM_WIND_SPD` 0); the plus layout of an X8; the X8 "usable minimums" line (0.25 each); other masses or inertias than the SITL default. The T/W values are the ones the SITL model is built from, not measured thrust. The hover throttles of the two frames are not comparable: `copter-octaquad.parm` sets `MOT_THST_EXPO` 0, the hexa keeps the default.
