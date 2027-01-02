---
id: ap-quadplane
title: "QuadPlane and tilt-rotor VTOL"
level: L3
readingTime: 30 min
firmware: ArduPlane 4.7 (checked against 4.7.3)
status: published
added: 2026-11-07
image:
  src: ap-quadplane.webp
  kind: render
  alt: "A quadplane: an airplane with a straight wing and a tail, with booms under the wing carrying lift propellers for vertical take-off"
  caption: "Takes off like a copter, flies like an airplane"
  license: CC BY-NC-SA 4.0
  license_url: https://creativecommons.org/licenses/by-nc-sa/4.0
  source_url: https://github.com/irreligious86/UAV-Education/blob/main/tools/img/genai/ap-quadplane.json
tags:
  - QuadPlane
  - VTOL
  - tiltrotor
related:
  - ap-heavy
  - ap-intro
  - ap-vtol-anatomy
  - ap-vtol-modes
next:
  - ap-vtol-modes
---

## summary
A tilt-rotor VTOL takes off like a multirotor and flies like a plane, tilting its motors on the way. It is one of the most complex ArduPilot platforms: a copter mixer, a plane mixer, and a tilt mechanism all live in one aircraft. This module is written at the level of an experienced pilot and walks through a real bring-up from scratch of a HeeWing T1 Ranger tricopter wing: output assignment, an incident with a motor that spun up by itself, the limits of an F405, and a transition check on the ground. Which half of a QuadPlane is plane and which is copter, and which side to tune a symptom from, is in `ap-vtol-anatomy`; all modes, transitions, Q-assist, and the VTOL failsafes from the source and SITL are in `ap-vtol-modes`.

## theory
### QuadPlane tiltrotor configuration
- `Q_ENABLE = 1` enables the VTOL side in ArduPlane. Reboot after changing `Q_ENABLE`, `Q_FRAME_CLASS`, or `Q_FRAME_TYPE`.
- `Q_FRAME_CLASS = 7` is Tri.
- `Q_TILT_ENABLE = 1` enables tiltrotor functionality (the default is 0); while it is 0, the other `Q_TILT_*` parameters are hidden and have no effect.
- `Q_TILT_TYPE`: 0 Continuous (ordinary tilt servos), 1 Binary (only "up" or "forward"), 2 VectoredYaw (the left and right motors tilt independently and provide yaw in hover), 3 Bicopter.
- `Q_TILT_MASK` selects the motors that tilt (bit 0 is motor 1). A tricopter with two tilting front motors uses 3.
- `Q_TILT_MAX` is the tilt angle held while waiting for transition airspeed (the default of 45° suits most aircraft).
- `Q_TILT_RATE_UP` / `Q_TILT_RATE_DN` are the tilt rates in deg/s (defaults 40 and 0; `Q_TILT_RATE_DN = 0` means use `Q_TILT_RATE_UP`); a sensible start is about 15 deg/s.
- `Q_TILT_YAW_ANGLE` is for vectored yaw: how far the motors can tilt back past 90°.

### Output functions
Every output gets a role through `SERVOn_FUNCTION`:

- tricopter motors: Motor1 (33), Motor2 (34), Motor4 (36);
- tilt servos for vectored yaw: TiltMotorFrontLeft (75), TiltMotorFrontRight (76); for an ordinary tilt, TiltMotorsFront (41);
- surfaces: Elevator (19), FlaperonLeft (24), FlaperonRight (25).

Check the function numbers against the documentation for your version: the table grows, but old numbers do not change.

### The main trap: a motor on a servo channel
The outputs of a flight controller are grouped by timer. Within a group all outputs share one protocol and rate: you cannot have DShot for a motor and 50 Hz for a servo on the same timer. If the physical wiring does not match the assigned functions, one of two things happens: a servo receives "throttle" and drives against its stop, or an ESC receives a servo signal and the motor spins up with no command.

### Case: HeeWing T1 Ranger
Configuration: the stock HeeWing F405, a tilt tricopter with two tilting front motors and a fixed rear one. Project requirements: arming only from a transmitter switch, and GPS not required for arming or basic flight.

**The incident.** During a channel check one motor unexpectedly spun up to maximum. The cause was a category mismatch: motor functions had been assigned to outputs physically wired to servos, and the other way around. The project was stopped until everything had been rechecked.

**How it was sorted out.** With the props off, by hand, one output at a time, an "output → device" map was built and checked against the list of 8 devices:

1. elevator;
2. left flaperon;
3. right flaperon;
4. left nacelle tilt servo;
5. right nacelle tilt servo;
6. left tilting motor;
7. right tilting motor;
8. fixed rear motor.

After that the functions were reassigned on all 8 channels, and the motors and servos were placed in timer groups with compatible protocols.

**Hardware limits.** An F405 has no Lua scripting, and some features are cut. This build has no compass at all, and the GPS was unstable at the time of setup. So EKF3 is disabled and the DCM attitude estimate is used: the aircraft flies without GPS or a compass, but with no altitude or position hold. With the default checks the firmware refuses to arm without GPS: `AHRS: waiting for home` (SITL 4.7.3). The mode set for that decision:
- MANUAL
- FBWA
- ACRO
- QSTABILIZE for takeoff
- QLAND for landing
It is a deliberate trade-off for specific hardware, not a default recommendation.

{{lesson:ap-ahrs-choice|What a QuadPlane loses on DCM without GPS or a compass: there is no synthetic airspeed, so a transition in a fixed-wing mode without an airspeed sensor never completes.}}

### Danger: link loss on a build without GPS
The firmware picks the failsafe action by the mode in which the link was lost (`events.cpp`, Plane-4.7.3). Without a GPS position the two halves of a QuadPlane behave in opposite ways:

| Link lost in | Default action | What it does without a position |
|---|---|---|
| QSTABILIZE, QHOVER, QLOITER, QACRO | QLAND at once (`events.cpp:50-63`) | The aircraft comes down where it is and the wind carries it: in SITL 64 m of height took 35 s and 31 m of drift in a 3 m/s wind |
| MANUAL, ACRO, STABILIZE, FBWA | CIRCLE (`FS_SHORT_ACTN = 0`), and when `FS_LONG_TIMEOUT` (5 s) is over, RTL (`FS_LONG_ACTN` 0 or 1; `events.cpp:45, 162`) | **RTL does not bring it home.** The code that steers does not run without a position (`navigation.cpp:90`): the wings level and the aircraft flies away with the motors running. In SITL it went from 2.0 to 3.2 km from the takeoff point in 110 s and was still flying |

**The transition state decides too.** After a Q mode, FBWA without GPS and without an airspeed sensor stays in an unfinished transition: the lift motors keep running. MANUAL, ACRO and TRAINING end the transition by force and stop the lift motors (`quadplane.cpp:1771-1779`), so FBWA after them flies on the wing. From a hover this is a fall: in SITL the switch from QHOVER to ACRO at 63 m ended on the ground. Never switch to them there.

No setting suits every such build. The choices below come from the source and from SITL 4.7.3 runs without GPS, compass, airspeed sensor and EKF3; nothing was tried on a real aircraft:

1. **No airplane modes until GPS works.** Only the Q modes, so every link loss ends in QLAND. The price: hover only.
2. **A working GPS, and RTL stays** (`FS_LONG_ACTN` 0 or 1). The only choice that brings the aircraft back. It protects only while there is a position and home was set before takeoff.
3. **Glide, `FS_LONG_ACTN = 2`** (FBWA with zero throttle). On the wing the aircraft comes down somewhere ahead, without a turn home and without a flare: in SITL from 223 to 45 m in 110 s. In an unfinished transition it does not come down at all: the lift motors hold the height until the battery is empty. So use it only together with `Q_TRANS_FAIL`.
4. **A vertical landing, `Q_RTL_MODE = 3`** with `FS_LONG_ACTN` 0 or 1: instead of RTL the firmware enters QRTL (`mode_rtl.cpp:22`). In SITL without a position it did not come back: it descended at about 1 m/s from the place of the failsafe and drifted 1.1 km in 140 s even without wind. You need battery for this hover, and every RTL, from the switch too, becomes this landing. It cannot be combined with `RTL_AUTOLAND`.

Value 4 of `FS_LONG_ACTN` needs a position, 5 on a QuadPlane falls back to RTL, 3 needs a parachute. With any choice:

- **`Q_TRANS_FAIL` above 0** (the default 0 is no limit). When an unfinished transition lasts longer, the firmware enters QLAND by itself (`Q_TRANS_FAIL_ACT = 0`), with or without the link: in SITL with 10 s it came 10 s after the switch to FBWA. This does not guarantee height: the tilt model fell from 77 m to the ground before QLAND came. Without GPS and an airspeed sensor do not start this transition. On the wing the timer runs only while Q-assist is active, and then also ends in QLAND. How to choose the time: `ap-vtol-modes`.
- **No RTL without a position:** not on the mode switch and not in `FLTMODE1..6` (slots 1 and 2 are RTL by default), and bits 5 (QRTL) and 20 (RTL) of `Q_OPTIONS` off: bit 20 turns the QLAND from the first row into the same fly-away.
- **Battery:** in `BATT_FS_LOW_ACT` and `BATT_FS_CRT_ACT` the landing that needs no position is 4 (QLAND), and it drifts too: in SITL, started on the wing without wind, it touched down 1.3 km further on; 1, 2 and 7 lead to RTL, 6 from an airplane mode does not reach the landing (`bf-custom`). `FS_GCS_ENABL`, if it is on, uses the same `FS_LONG_ACTN`.
- **The link is back:** after the long failsafe the mode does not return by itself. The firmware acts only on a change of the switch position: move the mode switch to another position, hold it there for about half a second and set the mode you need.

### Transitions: the parameters that decide safety
- **Forward** (VTOL → fixed wing): in the fixed-wing modes with `Q_ENABLE` the aircraft is held by the VTOL motors until the airspeed (from the sensor or, without one, the AHRS synthetic estimate of "ground speed minus wind", which needs GPS; without GPS there is no estimate) exceeds the larger of `AIRSPEED_MIN` (the minimum fixed-wing airspeed; before 4.5 it was `ARSPD_FBW_MIN`) and `Q_ASSIST_SPEED`; after that the VTOL motor throttle ramps to zero over `Q_TRANSITION_MS` (5000 ms), which is the time after the threshold and not a timeout; the timeout is `Q_TRANS_FAIL` (`ap-vtol-modes`). The tilt motors rotate forward at `Q_TILT_RATE_DN` (0 means `Q_TILT_RATE_UP` is used, 40 deg/s). An `AIRSPEED_MIN` that is too low relative to V_s (see the "Wing aerodynamics" module) means a stall right after the transition.
- **Back** (fixed wing → VTOL): on a switch to the Q modes the VTOL motors start immediately; `Q_TRANS_DECEL` (m/s²) sets the deceleration; `Q_ASSIST_SPEED` (m/s) is the speed below which the VTOL motors assist automatically in fixed-wing modes, as protection against a stall; `Q_ASSIST_ANGLE` and `Q_ASSIST_ALT` give assistance at a large attitude error or at low altitude.
- **VTOL controllers**: `Q_A_RAT_*` (VTOL rate PIDs), `Q_A_ANG_*`, `Q_P_*` (position; in 4.7 these are `Q_P_NE_*` and `Q_P_D_*` instead of the 4.6 `Q_P_POSXY/VELXY/POSZ/VELZ/ACCZ_*`), `Q_M_THST_HOVER`, `Q_M_SPIN_MIN/ARM`, `Q_WVANE_*` (weathervaning into the wind). QAUTOTUNE is for the VTOL side; TECS, `RLL_RATE_*`/`PTCH_RATE_*` (the fixed-wing rate PIDs), and `RLL2SRV_*`/`PTCH2SRV_*` (`TCONST`, `RMAX`) are for the wing.
- **Landing**: `Q_LAND_FINAL_SPD` (m/s), `Q_LAND_FINAL_ALT`; with `Q_RTL_MODE` 1–3 an RTL changes to QRTL near home and lands vertically, or `RTL_AUTOLAND` takes it into the mission's landing sequence; you cannot have both at once (arming fails with "unset one of RTL_AUTOLAND or Q_RTL_MODE").

{{diagram:quadplane-transition|VTOL → fixed-wing transition: the VTOL motors hold the aircraft until the airspeed exceeds max(AIRSPEED_MIN, Q_ASSIST_SPEED); only then does their throttle ramp to zero over Q_TRANSITION_MS. The times are from SITL 4.7.2 (4.2 s + 5.0 s).}}

### Worked example: the first transition
The order:
1. a QSTABILIZE/QHOVER hover and QLOITER (GPS), so the VTOL side is tuned
2. FBWA/MANUAL checked separately with a hand launch, if the design allows
3. a transition at ≥ 60 m in FBWA with `AIRSPEED_MIN` = 1.3 V_s, `Q_ASSIST_SPEED` 3 m/s below `AIRSPEED_MIN` (5 m/s below without a sensor, per the parameter description) but not below V_s, `Q_TRANSITION_MS` 5000, and `Q_TRANS_FAIL` set (`ap-vtol-modes`); watch the airspeed (`ARSP`), the tilt angle (`RCOU`), and the altitude
4. the back transition into QHOVER; then the log → `QTUN` (VTOL), `TECS`, `ATT`
Without an airspeed sensor the transition completes on the synthetic airspeed from GPS, so fly it only with a working GPS, with `Q_TRANS_FAIL` set, over an open area, and with altitude to spare; with neither GPS nor a sensor the transition never completes at all.

### Which VTOL to choose: 4+1, tilt-rotor, tailsitter
All three layouts run the same ArduPlane 4.7.2 firmware; the difference is in the parameters:
- a 4+1 has separate lift motors (`Q_ENABLE = 1`, `Q_TILT_ENABLE = 0`)
- a tilt-rotor has `Q_TILT_ENABLE = 1`
- a tailsitter has `Q_TAILSIT_ENABLE = 1` (2 is for a vehicle with no control surfaces, stabilized by the motors only)
On a 4+1 and a tilt-rotor the transition completes on airspeed: max(`AIRSPEED_MIN`, `Q_ASSIST_SPEED`), then another `Q_TRANSITION_MS` to ramp down the VTOL motor throttle (on a tilt-rotor, also until the tilt is complete); on a tailsitter it completes on pitch angle: `Q_TAILSIT_ANGLE`, 45° by default.

**Inputs** to write down before you buy a frame:
1. the share of hover in the flight
2. the surface wind at takeoff and landing (`ops-weather`)
3. your experience with QuadPlane and your readiness for tilt mechanics
4. what must happen on a failure: fly on the wing after a lift motor failure, or land vertically after a cruise motor failure.

The ArduPilot documentation does not compare the layouts, so the table below is an **estimate** based on how they are built:

| Layout | What you pay | What you get | Choose it if |
|---|---|---|---|
| 4+1 | the mass of the lift motors, ESCs, and booms, plus their drag for the whole cruise | two independent propulsion systems; the wing and the VTOL side are tuned separately; in the transition the cruise motor accelerates and the lift motors fade out | it is your first VTOL, the site is windy, you need to be able to land "on whatever is left" |
| tilt-rotor | tilt servos and hinges; a tilt servo failure breaks control both in hover and on the wing; the timer map is more complex (see the case above) | the same motors in hover and in cruise, so less dead mass | long cruise, mass is critical, you have already mastered a 4+1 |
| tailsitter | in hover the wing stands vertical and catches the wind with its whole area; landing in wind is the hardest phase | the fewest parts: no separate lift motors and no tilt | a small aircraft, light wind, short hover, plenty of time for tuning |

**How to check the choice with a number.** Calculate the dead mass of a 4+1 in cruise: Δm is the lift motors, ESCs, and booms. The power a plane requires is P = D·V; at constant C_L the drag is D = W/(L/D) and the speed is V ∝ √W (the L and D formulas are in `aero-wing`), so P ∝ W^1.5, and the time on the wing with the same battery changes as ((m − Δm)/m)^1.5. Example: m = 6 kg, Δm = 0.8 kg (13%) → (5.2/6)^1.5 = 0.81, that is, about −19% of cruise time. The drag of the booms is not included, so the real loss is larger. If the calculated share (81% in the example, and less once boom drag is counted) of the time of a wing without the lift group is enough for the mission, choose a 4+1: it is simpler and more reliable. If it is not enough, choose a tilt-rotor, but only after the tilt mechanics have been checked on the ground with the bring-up protocol. A tailsitter makes sense when there is little hover and the landing wind is light.

**A check before hardware.** SITL has all three layouts: `sim_vehicle.py -v ArduPlane -f quadplane`, `-f quadplane-tilttri`, `-f plane-tailsitter`. Fly a "takeoff, transition, circuit, back transition, landing" mission on each and compare the transition duration and the attitude hold in wind (`SIM_WIND_SPD`) from `QTUN` and `ATT`.

### Place in the system

- **Receives:** the boundary between the halves (`ap-vtol-anatomy`); the mission profile and the surface wind (`ops-weather`), which decide the VTOL layout; V_s for `AIRSPEED_MIN` and `Q_ASSIST_SPEED` (`aero-wing`); the attitude estimate, EKF3 or the DCM backup (`ap-ekf`); the fixed-wing tune, TECS and `RLL_RATE_*`/`PTCH_RATE_*` (`ap-plane-tuning`).
- **Provides:** the `SERVOn_FUNCTION` output roles and the "output → device" map to the copter and plane mixers; the "DCM without position" decision to the set of available modes; the `QTUN`, `TECS`, and `ATT` of the first transition to log analysis (`ap-logs`, `ap-vtol-modes`).
- **If you get it wrong here:** a motor function is assigned to an output that is physically wired to a servo, and the other way around → the ESC receives a servo signal → the motor spins up with no command: that is an injury on the bench, so check with the props off only (`f-safety`). `AIRSPEED_MIN` too low relative to V_s → a stall right after the transition (`aero-wing`).

## practice
> **Lab card**
> - **Goal:** bring up a tilt QuadPlane with the props off: output map, `SERVOn_FUNCTION`, tilt and response in MANUAL and QSTABILIZE, arming and failsafe — then fly the first hover and transition
> - **Equipment and software:** a tilt-rotor QuadPlane on ArduPlane, a ground station, Motor Test or a servo tester, a transmitter with an arming switch; SITL for the failsafe
> - **Input data:** a parameter file saved before changes; the "output → device" map built by hand; `Q_ENABLE`, `Q_FRAME_CLASS`, `Q_TILT_*`
> - **Steps:** 1 — bench without props, items 1–7, item 8 — arming and failsafe (SITL, bench, then flight); 2 — field, items 1–3 (hover, QLAND, transition); 3 — records: output map, end positions, stick table
> - **Expected result:** an "output → device → function → protocol → timer group" table; end positions `SERVOn_MIN/MAX/TRIM`; a "stick → what responds → which way" table for both modes
> - **Pass criteria:** every `SERVOn_FUNCTION` matches the map; DShot motors and PWM servos share no timer group; motors forward in MANUAL, up in QSTABILIZE, no jerks or hum; arming only from the switch; ground failsafe triggers; in full in the self-check at the end
> - **Typical errors:** a motor spins with no command or a servo drives against the mechanism — function on the wrong output (check the map); motors tilt the wrong way — no `SERVOn_REVERSED`; servo hums at power-up — output on a motor protocol
> - **Safety:** props off for the whole protocol; failsafe first in SITL, in flight only after the first transitions, RTL from a switch first, and with no GPS position no RTL in flight at all; hover 30 s at 1–2 m, nobody within 30 m, jerk or oscillation — zero throttle, disarm; transition from 60 m into the wind, 200 m corridor, QHOVER on a switch; no 'Transition airspeed reached' within `Q_TRANS_FAIL` or bank over 30° — QHOVER, QLAND

### Step 1. Bring-up protocol (props off!)
1. Save the parameters to a file.
2. Build the "output → physical device" map by hand, one output at a time.
3. Assign `SERVOn_FUNCTION` from the map. Place the motors and servos in timer groups with compatible protocols.
4. Disconnect the battery and leave only USB. Make sure that no output with a servo or an ESC on it has `SERVOn_FUNCTION = 0`. The motor functions do not wait for the reboot: as soon as `Q_ENABLE = 1` is written, the firmware gives Motor1…Motor4 to the outputs 5–8 that still have 0 (`quadplane.cpp:675-696`; the default frame is Quad), and for the Tri frame Motor1, Motor2, Motor4 and Motor7 to 5, 6, 8 and 11 (`:712-715`). A servo there drives against the mechanism, an ESC there becomes live. Then set `Q_ENABLE`, `Q_FRAME_CLASS`, `Q_TILT_*`, reboot and compare every `SERVOn_FUNCTION` with the map again before you connect the battery.
5. Check the servo directions (`SERVOn_REVERSED`): in MANUAL the motors point forward, in QSTABILIZE they point up.
6. On the ground switch MANUAL ↔ QSTABILIZE and check that the tilt is smooth and the servos are trimmed.
7. Check the response of the surfaces and the tilt to roll, pitch, and yaw in both modes.
8. Arming only from the switch. Failsafe: SITL first (`SIM_RC_FAIL = 1`); then on the bench with props off: arm in QSTABILIZE, throttle at zero, transmitter off, and the throttle-failsafe message and the configured action appear (`ap-setup-plane`, item 5). Do it twice, because the two halves act differently: armed in QSTABILIZE, `RC Short Failsafe: switched to QLand`; armed and then switched to FBWA, first `switched to Circle` and about 5 s later `RC Long Failsafe On: switched to …` with the action you chose (RTL, FBWA or QRTL). The motors may speed up, and after RTL or FBWA the aircraft stays armed: to stop it, turn the transmitter on and disarm with the switch, or disconnect the battery. If the message shows another action or none, do not fly. This check proves the mode, not that the aircraft comes home. If arming is refused with `AHRS: waiting for home`, wait for a GPS position; do not switch the arming checks off for this. **Without a GPS position stop here: RTL is not tested in flight, it flies away** (see “Danger: link loss on a build without GPS”). With GPS: in flight only after the first transitions, at 60 m or more, first RTL from a switch (RTL in one of the `FLTMODE1..6` slots, 1 and 2 by default, or `RCx_OPTION = 4`; check it after QHOVER has been put on the switch), then the transmitter off (`f-safety`).

### Step 2. First flight
1. QSTABILIZE: a 30 s hover at 1–2 m, nobody within 30 m; abort: a jerk, a spin or oscillation means throttle to zero and disarm; assess the yaw from vectored yaw.
2. QLAND from a low altitude.
3. Transition to a fixed-wing mode only with a working GPS or airspeed sensor (without both it never completes), with `Q_TRANS_FAIL` above 0 (the default 0 never stops it), and only after a confident hover, at 60 m or more, into the wind, with a clear straight corridor of at least 200 m ahead and nobody within 30 m of it, and QHOVER on a switch. Abort: if 'Transition airspeed reached' has not appeared within `Q_TRANS_FAIL`, or the bank exceeds 30°, switch to QHOVER with the throttle stick to the middle (above it QHOVER climbs), and land in QLAND (`ap-vtol-modes`).

### Step 3. What you should get and what to record
- **The output map** is a table made before you assign functions: "output → what is connected → expected function → protocol (PWM/DShot) → timer group". You fill it in by driving one output at a time (Motor Test, a servo tester, or `SERVOn_*` by hand), not from memory.
- **Cross-check.** Every `SERVOn_FUNCTION` matches the map. Motors on DShot and servos on PWM do not share a timer group; otherwise the protocols conflict. No output in the table may be left with a function that is not in the map.
- **Tilt on the ground.** In MANUAL the motors point forward, in QSTABILIZE they point up. The change is smooth, with no jerks and no servo driving against the mechanism; a stalled servo hums and gets hot. Record the end positions (`SERVOn_MIN/MAX/TRIM`) after setup.
- **Stick response** in both modes: in QSTABILIZE the motors answer a roll input, in MANUAL the ailerons do. Draw a "stick → what responds → which way" table for both modes.
- **Arming and failsafe.** Arming only with the switch: `RCx_OPTION = 153` (Arm/Disarm) on the switch channel, rudder-stick arming off (`ARMING_RUDDER = 0`); with the transmitter off the failsafe triggers, tested on the ground with the props off: write down the mode after the loss in QSTABILIZE and after the loss in FBWA.

Self-check: the lab is done when the "output → device" map was built with the props off by driving one output at a time, every `SERVOn_FUNCTION` matches the map and the table has no outputs with a function outside the map, motors on DShot and servos on PWM do not share a timer group, in MANUAL the motors point forward and in QSTABILIZE up, with no jerks, binding, or servo hum, the "stick → what responds → which way" table is filled in for both modes (in QSTABILIZE the motors answer a roll input, in MANUAL the ailerons do), arming works only from the switch, and switching off the transmitter on the ground with the props off triggers the failsafe.

**Reference for the self-check.** A correct result: you can find any output in the map and explain its function, protocol, and timer group. Typical wrong results: (1) a motor spins up with no command or a servo drives against the mechanism, because a servo signal is going to an ESC (or the other way around): the function is assigned to the wrong output, so check against the map; (2) the motors tilt the wrong way, because the tilt servo reversal is not set (`SERVOn_REVERSED`).

## diagnostics
- **Symptom:** a motor spins up with no command during a check
  - Possible cause: the motor function is assigned to the wrong output, or a servo signal is going to an ESC.
  - What to do: cut the power immediately, rebuild the output map with the props off.
- **Symptom:** a servo hums and drives against its stop at power-up
  - Possible cause: the output is running a motor protocol (DShot or a high PWM rate).
  - What to do: check the timer groups and the output rates.
- **Symptom:** on switching to MANUAL the motors tilt back instead of forward
  - Possible cause: the tilt servo reversal is not set.
  - What to do: `SERVOn_REVERSED`, then check in both modes.
- **Symptom:** the aircraft holds yaw poorly in hover
  - Possible cause: `Q_TILT_YAW_ANGLE` is too small, or the left and right tilt servos are swapped.
  - What to do: check functions 75/76 and the direction of deflection on a yaw command.
- **Symptom:** a sag and a nose drop after the forward transition
  - Possible cause: `AIRSPEED_MIN` is below the real V_s, `Q_TRANSITION_MS` is too short.
  - What to do: `AIRSPEED_MIN` ≥ 1.2–1.3 V_s from the calculation, `Q_ASSIST_SPEED` not above `AIRSPEED_MIN`, transition higher.
- **Symptom:** the VTOL motors kick in during level flight
  - Possible cause: `Q_ASSIST_SPEED` is above the airspeed the mode holds (FBWB/CRUISE at low throttle hold `AIRSPEED_MIN`), or the airspeed reading is wrong.
  - What to do: calibrate the airspeed sensor; set `Q_ASSIST_SPEED` 3 m/s below `AIRSPEED_MIN` (5 m/s below without a sensor), as the parameter description advises, but not below V_s (`ap-vtol-modes`).

## references
- Tilt Rotor Planes — ArduPilot Plane | https://ardupilot.org/plane/docs/guide-tilt-rotor.html | primary | A
- Pre-Arm Safety Checks — ArduPilot | https://ardupilot.org/plane/docs/common-prearm-safety-checks.html | primary | A
- Lua Scripts (F4 limitation) — ArduPilot | https://ardupilot.org/copter/docs/common-lua-scripts.html | primary | A
- Tailsitter Planes — ArduPilot Plane (Q_TAILSIT_*; accessed 2026-11-22) | https://ardupilot.org/plane/docs/guide-tailsitter.html | primary | A
- ArduPilot Plane-4.7.2 — tailsitter.cpp, tiltrotor.cpp (Q_TAILSIT_ENABLE, Q_TAILSIT_ANGLE = 45) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.2/ArduPlane/tailsitter.cpp | primary | A
- ArduPilot — SITL vehicleinfo.py (the quadplane, quadplane-tilttri, and plane-tailsitter frames) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.2/Tools/autotest/pysim/vehicleinfo.py | primary | A
- ArduPilot Plane-4.7.3 — events.cpp, navigation.cpp, quadplane.cpp, mode_rtl.cpp (link loss without a position, transition timeout, motor outputs) | https://github.com/ArduPilot/ardupilot/blob/Plane-4.7.3/ArduPlane/events.cpp | primary | A

## checklist
- The "output → device" map is built by hand with the props off
- `SERVOn_FUNCTION` matches the map on every channel
- Motors and servos are in timer groups with compatible protocols
- The tilt is checked on the ground in MANUAL and QSTABILIZE
- Arming only from the switch, failsafe tested on the bench in QSTABILIZE and in FBWA
- Without a GPS position: the link-loss action for the airplane modes is chosen, `Q_TRANS_FAIL` is above 0, there is no RTL on the mode switch or in `FLTMODE1..6`
- The hardware limits (F405, no compass) are reflected in the choice of modes
