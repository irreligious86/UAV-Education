# ap-vtol-modes: QuadPlane transitions in SITL

`vtol_lab.py` is the lab script of the lesson `ap-vtol-modes`. It starts ArduPlane quadplane SITL itself
(speedup 4, parameters wiped), flies one scenario with pymavlink and RC overrides (no MAVProxy, no ground
station), prints the mode changes, the STATUSTEXT messages and samples of airspeed, ground speed, altitude,
forward throttle, the mean PWM of the VTOL motors and pitch, then stops SITL.

```bash
# once, in your ArduPilot checkout (see the lesson ap-sitl):
./waf configure --board sitl && ./waf plane
# then, from an empty folder next to examples/:
mkdir run-vtol && cd run-vtol
python3 ../examples/ap-vtol-modes/vtol_lab.py ~/ardupilot transitions
```

| Scenario | Lesson step | What it does |
|---|---|---|
| `transitions` | 1–3 | QLOITER climb to 60 m; FBWA at full throttle (forward transition); CRUISE at zero throttle (Q-assist); speed up, then QLOITER (back transition) |
| `mission` | 4 | VTOL takeoff to 40 m, two waypoints 800 m out at 60 m, VTOL land at home; prints the landing stages |
| `arspd-fail` | 5 | `SIM_ARSPD_FAIL = 3` after the airspeed zero calibration, `Q_TRANS_FAIL = 8`; FBWA until QLAND lands |
| `arspd-control` | 5 | the same fault with `ARSPD_WIND_MAX = 10`, `Q_TRANS_FAIL = 0`; 30 s, then prints `ARSPD_USE` |
| `rtl` | 6 | `Q_RTL_MODE = 1`, a mission 1.5 km out at 30 m, RTL past 700 m; prints the switch to QRTL and the landing |

Checked on ArduPlane 4.7.2 (tag `Plane-4.7.2`) with pymavlink 2.4.x: every scenario runs to the end in 1–3
minutes of real time. Times are simulator seconds from boot, so they do not depend on the PC, but they and
the last digits of the numbers differ from run to run; the thresholds the lesson checks (18.2–18.3 m/s,
`Q_TRANSITION_MS`, 8.0 s to QLAND, the airbrake distance v²/(2·`Q_TRANS_DECEL`)) do not. The SITL binary
listens on TCP 5760, so run one scenario at a time and close any other SITL first.
