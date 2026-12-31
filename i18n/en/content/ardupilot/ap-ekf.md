---
id: ap-ekf
title: "EKF and navigation"
level: L3
readingTime: 25 min
firmware: ArduPilot 4.7 (checked against 4.7.3)
status: published
added: 2026-11-07
image:
  src: ap-ekf.webp
  kind: scene
  alt: "A navigator's table: pencil lines on a sea chart meet in one point, a leg of brass dividers stands on it, a brass compass with a single needle lies beside"
  caption: "A navigator brings different lines to one point, the EKF does the same with sensors"
  license: CC BY-NC-SA 4.0
  license_url: https://creativecommons.org/licenses/by-nc-sa/4.0
  source_url: https://github.com/irreligious86/UAV-Education/blob/main/tools/img/genai/ap-ekf.json
tags:
  - EKF3
  - navigation
  - GPS
related:
  - ap-missions
  - ap-logs
  - ap-ahrs-choice
next:
  - ap-ahrs-choice
---

## summary
The EKF is the filter that turns noisy, contradictory sensors into one consistent picture: where the vehicle is, where it is going, and how it is oriented. When ArduPilot "won't arm because of the EKF", "drifts in LOITER", or "flies off on a GPS glitch", the cause is almost always here. This module explains what the filter does, how to choose its data sources, what variances and lane switching are, and how to read its health in the GCS and in logs. The practical example is a HeeWing with no compass and an unstable GPS.

{{lesson:ap-ahrs-choice|How to choose between EKF3 and DCM, set up source sets, and work out why the EKF is complaining: a long lesson with GPS, IMU, and compass failure runs in SITL.}}

## theory
### Why a filter
A gyro is accurate over short intervals but drifts. GPS does not drift, but it is noisy and updates slowly. A barometer knows the altitude but is wrong in wind and when it heats up. A compass knows the heading but is disturbed by current. The EKF (extended Kalman filter) predicts the state from the inertial sensors hundreds of times per second and corrects that prediction with the infrequent GPS, baro, and compass measurements, weighting each by its stated noise. A measurement that is too far from the prediction is rejected, and that is how GPS glitches are handled.

### EKF3, DCM, and lane switching
- `AHRS_EKF_TYPE = 3` selects EKF3 as the main estimator; DCM (a simple complementary filter) runs in the background as the backup.
- Each IMU in `EK3_IMU_MASK` gets its own core ("lane"). The healthiest one is used; when one core degrades, the filter switches to another. `EK3_PRIMARY` selects the core used on startup.
- The fallback to DCM depends on the vehicle type. Copter has none; it has the EKF failsafe instead. Plane (and VTOL) falls back to DCM when EKF3 is unhealthy or loses navigation (position). On Rover in 4.7 the default `AHRS_OPTIONS = 3` disables the fallback on loss of navigation: it goes to DCM only if EKF3 is unhealthy or has no attitude.

The exact fallback conditions, whether EKF2 is still alive, and which estimator and source set to choose for your vehicle are covered in the `ap-ahrs-choice` module.

### Sources
`EK3_SRC1_*` sets where position, velocity, height, and yaw come from:

{{diagram:estimation-sources|EKF3 fuses all sensors into one estimate: the IMU drives the prediction, and the other sources correct it through innovation gates.}}

- `EK3_SRC1_POSXY`: 0 None, 3 GPS, 4 Beacon, 6 ExternalNav.
- `EK3_SRC1_VELXY`: the same plus 5 OpticalFlow and 7 WheelEncoder.
- `EK3_SRC1_POSZ`: 1 Baro, 2 RangeFinder, 3 GPS.
- `EK3_SRC1_YAW`: 1 Compass, 2 GPS, 3 GPS with Compass Fallback, 8 GSF (a yaw estimate from GPS velocity, without a compass).

The `SRC2`/`SRC3` sets are selected in flight with a switch, for example GPS outdoors and optical flow indoors.

### Variances and the failsafe
The filter estimates its own uncertainty in compass, velocity, position, and height. When two of the compass, velocity and position variances exceed `FS_EKF_THRESH` (0.8 Default, 0.6 Strict, 1.0 Relaxed), or velocity alone exceeds twice it (without healthy optical flow), or there is no position estimate, for about 1 s (10 checks at 10 Hz; height is not used here), the EKF failsafe triggers with the action from `FS_EKF_ACTION`:
- 0 reports only (this value appeared in 4.7)
- 1 switches to Land if the current mode requires position
- 2 switches to AltHold
- 3 switches to Land from all modes
The pre-arm check is stricter: any single variance above the threshold, height included, blocks arming; "EKF variance" when arming points to a bad compass or GPS and is not a reason to raise the threshold.

### What requires position
LOITER, AUTO, GUIDED, RTL, and PosHold need a healthy position estimate. STABILIZE, ALT_HOLD, and ACRO do not. Hence the rule from the ArduPilot intro module: you choose a mode by which sensors you trust.

### Case: flying with no compass and no trust in the GPS
A HeeWing T1 on its stock F405: there is no compass on board at all, and the GPS was unstable during setup. Instead of forcing the EKF to work with an unreliable heading, the decision was to disable EKF3 and fly on DCM: the aircraft arms and is controlled in the modes that need no position (MANUAL, FBWA, ACRO, QSTABILIZE, QLAND), and altitude and position hold are deliberately not used. The alternative for later, once the GPS is stable: `EK3_SRC1_YAW = 8` (GSF), which gives a heading from GPS without a compass, but only once the aircraft is moving.

### Reading EKF health in a log
`XKF4` (per core): `SV`, `SP`, `SH`, `SM` are the square root of the test ratio, that is, the ratio of the innovation to the allowed one (set by the gates `EK3_VEL_I_GATE`, `EK3_POS_I_GATE`, `EK3_HGT_I_GATE`, `EK3_MAG_I_GATE`, in %): < 0.5 is healthy, around 1 the measurement is on the edge of rejection, > 1 it is rejected; `SS` is the filter solution status bitmask (which sources are in use); `PI` is the primary core index; `XKF3` holds the innovations themselves (`IVN/IVE/IVD` velocity, `IPN/IPE/IPD` position, `IMX/IMY/IMZ` magnetic field); `XKF2` holds the estimated accelerometer bias, the wind, and the magnetic field; `XKF1` holds the state (angles, velocities, position) and the gyro bias (`GX/GY/GZ`). Messages such as `EKF3 IMU0 yaw aligned` and `EKF3 IMU0 MAG0 ground mag anomaly, yaw re-aligned` are automatic resets (normal when rare, suspicious when frequent). The math is covered in the "Kalman filter" module, and practical degradation scenarios in "Navigation resilience".

### Parameters you actually tune
`EK3_GPS_CHECK` (GPS quality checks before the filter trusts it), `GPS1_DELAY_MS`/`EK3_FLOW_DELAY`/`EK3_HGT_DELAY` (measurement delay, ms), `EK3_ALT_SOURCE`→`EK3_SRC1_POSZ`, `EK3_RNG_USE_HGT` (% of the rangefinder's maximum range), `EK3_GLITCH_RAD` (25 m: beyond it the states are reset to the GPS), `EK3_MAG_CAL` (when to learn the magnetic field in flight), `EK3_FLOW_USE`, `EK3_SRC_OPTIONS`. Touch the measurement noise (`EK3_*_M_NSE`) and process noise (`EK3_*_P_NSE`) only after you understand the Kalman module, and with before/after logs.

### From a sensor error to a navigation error
While GPS (or another aiding source) is fused, the EKF corrects the inertial prediction several times a second. When the source is lost, the prediction runs on the IMU alone, which is dead reckoning, and every IMU error is integrated: once into velocity, twice into position. The short-term forms below are the textbook single-axis error model (Groves, 2nd ed., section 5.7.1, "Short-Term Straight-Line Error Propagation"; the forms with Schuler feedback are in Titterton and Weston, 2nd ed., chapter 12, "Generalised System Performance Analysis"). The Schuler period is 84.4 min, so over the minute or so that a drone dead-reckons the short-term forms differ from the full ones by less than 0.1 % (computed for 60 s). The sensor numbers come from two IMUs that ArduPilot boards carry (both sit on the original Holybro Pixhawk 6X and on the CUAV 6X, `Pixhawk6X/hwdef.dat` lines 344–345 and 350–351 at Copter-4.7.3; the Holybro Rev6 and Rev8 boards use other IMUs): the Bosch BMI088 data sheet (rev. 1.9) and the TDK ICM-42688-P datasheet (DS-000347, rev. 1.6). `est-sensors` measures the same errors on your own board, and `est-kalman` ("Where the scalar model stops working") explains what a bias does to a filter that does not model it.

**Accelerometer bias b.** A constant error b becomes a velocity error b·t and a position error ½·b·t². For b = 10 mg (0.098 m/s²) that is 4.9 m after 10 s, 44 m after 30 s and 177 m after 60 s. The BMI088 lists a zero-g offset of 20 mg and a temperature drift below 0.2 mg/K, so 20 K of warm-up alone can move the zero by up to 4 mg after a calibration done cold. Noise matters much less: 160 µg/√Hz (BMI088, X and Y) integrates to a position spread of 0.42 m (1σ) after 60 s, against 177 m from a 10 mg bias (computed). In a level vehicle a horizontal bias is indistinguishable from a tilt of b/g, 0.57° for 10 mg: the accelerometer cannot tell "pushed forward" from "tilted forward".

**Gyro bias ω.** A rate bias tilts the attitude estimate at θ = ω·t. A tilt error θ resolves gravity into the horizontal plane, which is a horizontal acceleration error g·sin θ ≈ g·ω·t, so the velocity error grows as g·ω·t²/2 and the position error as g·ω·t³/6. For 0.1 °/s: 1° and 2.9 m after 10 s, 3° and 77 m after 30 s, 6° and 616 m after 60 s. Because of the t³, a gyro bias overtakes an accelerometer bias of similar quality within about 17 s (2.9 m against 4.9 m at 10 s, but 77 m against 44 m at 30 s; the two are equal at t = 3·b/(g·ω) = 17.2 s, computed). The BMI088 zero-rate offset is ±1 °/s and its temperature drift ±0.015 °/s/K (0.3 °/s over 20 K); the ICM-42688-P datasheet gives ±0.005 °/s/°C from 0 to 70 °C (0.1 °/s over 20 K). The offset at power-on is removed by the start-up gyro calibration (`INS_GYR_CAL`); what the filter has to track is the drift after it. Gyro noise is small again: 0.014 °/s/√Hz (BMI088) is 0.11° (1σ) after 60 s.

**Yaw error ψ.** A heading error does not move a position that GPS measures, but it rotates every body-frame velocity the filter integrates. Dead reckoning on optical flow or on airspeed and wind, or a pilot holding a compass heading, therefore drifts sideways by about d·sin ψ over a distance d: 17.5 m per kilometre per degree, 87 m per kilometre for 5°. With GPS in Loiter, the ArduPilot log-diagnosis page names the other symptom: a compass heading thrown off by interference "can lead to circling (aka "toilet bowling") or even the copter flying off in completely the wrong direction", because the position controller pushes in a direction rotated by ψ. Step 5 shows that in SITL, with GPS, EKF3 holds a 45° compass error down to 10–25° and the vehicle does not circle.

**Why this does not happen while GPS is fused.** EKF3 carries the biases as states. Its 24-state vector is attitude (4), velocity (3), position (3), gyro bias (3), accelerometer bias (3), Earth and body magnetic field (3 + 3) and wind (2) (`AP_NavEKF3_core.h`, lines 569–578 at Copter-4.7.3). GPS velocity and position make the biases observable, and the process noise sets how fast they are learned: `EK3_GBIAS_P_NSE` = 0.001 rad/s² and `EK3_ABIAS_P_NSE` = 0.02 m/s³ are the Copter defaults (`AP_NavEKF3.cpp`, lines 30–31; the rover, plane and other blocks use the same values), and the accelerometer bias state is limited to `EK3_ACC_BIAS_LIM` = 1.0 m/s². The description of `EK3_ABIAS_P_NSE` speaks of the vertical accelerometer, but in 4.7.3 the same noise goes to all three axes (`AP_NavEKF3_core.cpp`, lines 1051–1057); on the ground only an axis within about 37° of vertical is learned, in flight all three (line 1166). One limit remains even with GPS: in a hover without turns a horizontal accelerometer bias and a tilt give the same measurements, so the filter may book the bias as attitude. Step 5 shows that this is harmless for navigation while the heading stays the same.

**What is left: the GPS-loss timeline.** After GPS is lost, EKF3 keeps predicting inertially and fuses nothing horizontal. After 7 s without position and velocity measurements it times out the position (`posRetryTimeNoVel_ms` = 7000, `AP_NavEKF3.h` line 494; `AP_NavEKF3_Control.cpp` lines 376–401), and on Copter the EKF failsafe follows at about 8 s (`ap-ahrs-choice`, step 3, and the runs in step 5). After 15 s with no tilt-constraining source (`tiltDriftTimeMax_ms` = 15000, line 492) the core prints "stopped aiding", switches to constant position mode and fuses the last known position as a synthetic measurement to hold the tilt (a plane without a compass fuses zero velocity instead), which "assumes a non-manoeuvring vehicle" (`AP_NavEKF3_Control.cpp` lines 364–372 and 391–425; `AP_NavEKF3_PosVelFusion.cpp` lines 639–674); from then on it reports the last known position (`AP_NavEKF3_Outputs.cpp` lines 257–286). So on a copter without optical flow or drag fusion the inertial dead reckoning lasts 15 s, and the formulas above say how far off it is at the end: ½·b·t² is 11 m for b = 0.1 m/s². A plane with an airspeed sensor dead-reckons for much longer, and there the error is set by the wind estimate rather than by the IMU (`ap-ahrs-choice`, step 7: 11.5 m against 96 m in a minute).

### Worked example: "EKF variance" in Loiter over a parking lot
`XKF4.SM` = 1.3 and rising with throttle, `MAG.MagZ` correlates with `CTUN.ThO`, `GPS.NSats` is 14, `SP` is 0.2 → the compass is affected by the power wiring (the metal of the parking structure is secondary). The fix: compassmot or moving the compass onto a mast (see the "Interference" module), with `EK3_SRC1_YAW = 3` (GPS with Compass Fallback) as insurance; leave `FS_EKF_THRESH` alone.

### Place in the system

- **Receives:** IMU readings for the prediction and GPS, baro, and compass for the correction, whose errors and calibrations are covered in `est-sensors` and `est-gnss`; the frame vibration level (`ap-heavy`) and compass interference from the power wiring (`el-emi`).
- **Provides:** position, velocity, and attitude to the LOITER, AUTO, GUIDED, and RTL modes (`ap-missions`, `ap-companion`); variances to the pre-arm checks and the EKF failsafe (`ap-safety-fs`); the `XKF1…XKF4` messages to the log (`ap-logs`).
- **If you get it wrong here:** a compass next to the power wiring → `XKF4.SM` rises with throttle → "EKF variance" in Loiter; you fix it by moving the compass (`el-emi`), not with the `FS_EKF_THRESH` threshold. No healthy position → RTL on radio loss degrades to Land or AltHold (`ap-safety-fs`).

## practice
> **Lab card**
> - **Goal:** check EKF health, inject a GPS glitch in SITL up to the EKF failsafe, compare yaw from the compass and from GSF, and measure in meters what an accelerometer bias, a gyro bias and a compass error do to the navigation after a GPS loss
> - **Equipment and software:** SITL (ArduCopter), Mission Planner or MAVProxy; for step 5 ArduCopter 4.7.3 SITL, Python 3 with `pymavlink` and `examples/sitl-nav-labs` (`sensor_err_lab.py`, `drift_check.py`)
> - **Input data:** none: the glitch is set by the simulator's `SIM_GPS*` parameters (names via `param show SIM_GPS*`); `FS_EKF_ACTION` and `EK3_SRC1_YAW` (1 and 8) are checked; in step 5 the faults are `SIM_ACC1/2_BIAS_X` (m/s²), `SIM_GYR1/2_BIAS_X` (rad/s), `SIM_MAG1..3_ORIENT` and `SIM_GPS1_ENABLE`
> - **Steps:** 1 is the ground station, items 1–3 (EKF health); 2 is SITL, items 1–4 (LOITER takeoff to 20 m, GPS glitch, failsafe); 3 is SITL (heading sources); 4 is recording the results; 5 is SITL (five runs: GPS loss alone, with an accelerometer bias, with a gyro bias, with biases learned beforehand, a rotated compass)
> - **Expected result:** `ERR` 11/2 and the `POS` deviation as a number; the time from glitch start to the failsafe and what the vehicle did; seconds and meters of flight for GSF yaw to converge; for step 5 the navigation error at 5, 10 and 15 s after the GPS loss next to ½·b·t² and g·ω·t³/6, the learned `XKF2.AZ` and `XKF1.GX`, and the yaw error of the rotated compass
> - **Pass criteria:** `ERR` with `Subsys` 11, `ECode` 2 (after recovery, 0); failsafe triggered deliberately (`ERR` for subsystem 17, action exactly per `FS_EKF_ACTION`); GSF convergence recorded; step 5: accelerometer error at 10 s 5 ± 1 m, roll error at 10 s 1.0 ± 0.2°, learned biases leave an error under 2 m at 15 s; in full in the self-checks of step 4 and step 5
> - **Typical errors:** variances rose but nothing happened, because 1 or 2 is selected and the mode does not require position (only 3 lands from any mode); yaw undefined on the ground with `EK3_SRC1_YAW = 8`, which is not an error; raising `FS_EKF_THRESH` blindly; a bias on one IMU only (lane switch), `SIM_GYR*_BIAS` in °/s instead of rad/s, `POS` read as the navigation error
> - **Safety:** no hardware: steps 2, 3 and 5 are SITL (software only) and step 1 is a ground station, so no physical risk; never switch GPS off or inject sensor faults on a real vehicle in the air

### Step 1. Checking EKF health
1. In Mission Planner, open the EKF status window from the HUD: the variance bars should be green and low.
2. In MAVProxy: watch the `EKF3 IMU0 ...` messages at startup and wait for "is using GPS" before arming in a mode that requires position.
3. On a pre-arm "EKF compass variance" or "EKF velocity variance", look for the cause in the compass (interference, calibration) or the GPS (few satellites, HDOP).

### Step 2. SITL lab: GPS glitch
1. Take off in LOITER to 20 m.
2. Inject a glitch with the simulator's `SIM_GPS*` parameters (get the current names with `param show SIM_GPS*`).
3. Watch: the vehicle should hold on inertial data and reject the measurement; an `ERR` with the GPS subsystem appears in the log.
4. Increase the glitch until the EKF failsafe triggers and confirm that `FS_EKF_ACTION` does what you selected.

### Step 3. Lab: sources
Switch `EK3_SRC1_YAW` from 1 to 8 in SITL and see how the heading behaves on the ground and once the vehicle starts moving.

### Step 4. What you should get and what to record
- **A small glitch** (a GNSS position jump of a few meters): the EKF rejects the measurement, and the vehicle holds on inertial data and the remaining sensors. The log has an `ERR` with the GPS subsystem (`Subsys` 11, `ECode` 2, which is `GPS_GLITCH`; after recovery, `ECode` 0), and the normalized position innovation rises in `XKF3` or `XKF4`. The vehicle position in `POS` barely moves; record by how much.
- **A large, long glitch:** the innovations do not come back, the variances rise above `FS_EKF_THRESH`, the EKF failsafe triggers (subsystem 17), and the `FS_EKF_ACTION` action is carried out (1 is Land and 2 is AltHold, both only if the current mode requires position; 3 is Land from all modes, even from STABILIZE). Record the time from the start of the glitch to the failsafe and what the vehicle did.
- **Yaw without a compass.** `EK3_SRC1_YAW = 8` takes the yaw from the GSF estimator, which derives it from GNSS movement. On the ground the yaw is undefined or inaccurate; once the flight starts it converges within seconds of movement. Compare with `EK3_SRC1_YAW = 1` (compass): how many seconds and meters of flight GSF needed.

Self-check: the lab is done when the glitch was injected with the `SIM_GPS*` parameters and the log has an `ERR` with `Subsys` 11, `ECode` 2 (after recovery, `ECode` 0), with a small glitch the position in `POS` barely moved and the deviation is recorded as a number, the EKF failsafe was triggered deliberately (the log has an `ERR` for subsystem 17, the time from the start of the glitch to the trigger is recorded, and the vehicle did exactly what `FS_EKF_ACTION` specifies), and for `EK3_SRC1_YAW = 8` you recorded how many seconds and meters of flight GSF needed for the yaw to converge.

**Reference for the self-check.** A correct result: a small glitch gives `ERR` 11/2 with no mode change, a large, long one gives an `ERR` for subsystem 17 and the `FS_EKF_ACTION` action. Typical wrong results: (1) the variances rose but nothing happened, because you selected 1 or 2 and the current mode does not require position (STABILIZE, ALT_HOLD): only 3 lands from any mode; (2) with `EK3_SRC1_YAW = 8` the yaw on the ground is undefined or inaccurate, which is not an error: GSF derives the yaw from GNSS movement and converges only after the flight starts.

### Step 5. SITL lab: a sensor error in meters
SITL only (ArduCopter 4.7.3, no hardware). This step checks the numbers of "From a sensor error to a navigation error" against SIM truth. `examples/sitl-nav-labs/sensor_err_lab.py` takes off in GUIDED to 20 m and goes to LOITER; in the GPS-loss runs it switches to ALT_HOLD (a mode that needs no position, so the EKF failsafe only reports) and sets `SIM_GPS1_ENABLE = 0`. The fault goes to both simulated IMUs (`SIM_ACC1_BIAS_X` and `SIM_ACC2_BIAS_X` in m/s², `SIM_GYR1_BIAS_X` and `SIM_GYR2_BIAS_X` in rad/s), so EKF3 cannot simply switch to a healthy lane as in `ap-ahrs-choice`, step 5. `drift_check.py` compares the EKF displacement since the fault (`XKF1.PN/PE` of the primary core) with the true one (`SIM`), so the error column is the navigation error, not how far the vehicle moved. Five runs, in parallel (about 2 to 3.5 minutes each):

```bash
cd examples/sitl-nav-labs
export ARDUPILOT=~/ardupilot RUN_ROOT=~/sitl-runs/ap-ekf LAB_TIMEOUT=400   # Copter-4.7.3, build/sitl/bin/arducopter
INSTANCE=3 ./run_lab.sh dr_base - "" sensor_err_lab.py &                              # GPS loss only
INSTANCE=4 ./run_lab.sh dr_acc - "" sensor_err_lab.py --acc 0.1,0,0 &                 # + 0.1 m/s^2 on X at the loss
INSTANCE=5 ./run_lab.sh dr_gyr - "" sensor_err_lab.py --gyr-dps 0.1,0,0 &             # + 0.1 deg/s on X at the loss
INSTANCE=6 ./run_lab.sh learn - "" sensor_err_lab.py --acc 0.1,0,0.2 --gyr-dps 0.1,0,0 --learn 90 &   # biases 90 s before the loss
INSTANCE=7 ./run_lab.sh mag45 - "SIM_MAG1_ORIENT 1,SIM_MAG2_ORIENT 1,SIM_MAG3_ORIENT 1" sensor_err_lab.py --toilet --len 60 &
wait
python3 drift_check.py $RUN_ROOT/dr_acc/logs/00000001.BIN --acc 0.1        # likewise dr_base
python3 drift_check.py $RUN_ROOT/dr_gyr/logs/00000001.BIN --gyr-dps 0.1 --tilt-int
python3 drift_check.py $RUN_ROOT/learn/logs/00000001.BIN --t0-param SIM_ACC1_BIAS_X --every 10
python3 drift_check.py $RUN_ROOT/learn/logs/00000001.BIN --acc 0.1 --gyr-dps 0.1
python3 drift_check.py $RUN_ROOT/mag45/logs/00000001.BIN --loiter
```

**How to run it.** Run everything from `examples/sitl-nav-labs` of the course repository, in a Linux terminal (Ubuntu or WSL), with ArduCopter SITL built from the `Copter-4.7.3` tag as in `ap-sitl` and pymavlink installed (`python3 -m pip install pymavlink`). If pip answers `externally-managed-environment` (Ubuntu 24.04, Raspberry Pi OS Bookworm), make a virtual environment in that folder first, as in `tools-overview`: `python3 -m venv .venv`, then `source .venv/bin/activate`, and install again. The `export` line tells `run_lab.sh` where your ArduPilot checkout is (without `ARDUPILOT` it stops at once), where to keep the run folders, and how many seconds one run may take. Each `./run_lab.sh` line starts its own SITL, runs `sensor_err_lab.py` against it and stops it. That script arms and takes off, so run it only this way, against the simulator, and never against a real aircraft. The first word after `run_lab.sh` is the name of the run and of its folder. `INSTANCE` gives every run its own TCP port, and the `&` at the end sends the run to the background, so the five simulators fly at the same time; `wait` holds the terminal until all of them have finished, which takes a few minutes of real time. The `drift_check.py` lines then read the logs that the runs left in `$RUN_ROOT/<run>/logs/` and print tables like the one below. The numbers move a little between runs, so compare yours with the pass criteria, not digit by digit.

The accelerometer run, as printed (the theory columns are computed by the script):

```
t0 = 76.91 s (PARM SIM_GPS1_ENABLE)
 t-t0   true dN   true dE   EKF dN   EKF dE   error   ½Bt²    gWt³/6  roll err pitch err  AX    GX   core
  0.0    +0.00    +0.00    +0.00    +0.00    0.00    0.00    0.00   +0.09°  +0.11°  -0.01 +0.04   0
  5.0    +0.40    -0.36    +1.47    -0.29    1.07    1.25    0.00   +0.12°  +0.16°  +0.00 +0.04   0
 10.0    +0.94    -0.80    +5.36    -0.78    4.42    5.00    0.00   +0.13°  +0.22°  +0.00 +0.05   0
 15.0    +1.64    -1.28   +11.82    -1.66   10.19   11.25    0.00   +0.11°  +0.24°  +0.00 +0.05   0
 20.0    +2.45    -1.72   +11.39    -1.17    8.96   20.00    0.00   +0.10°  +0.27°  +0.00 +0.05   0
 30.0    +5.07    -2.59   +11.44    -1.09    6.55   45.00    0.00   +0.18°  +0.75°  +0.00 +0.06   0
MSG after t0:
  [  84.94] EKF variance
  [  84.94] EKF Failsafe
  [  92.00] EKF3 IMU0 stopped aiding
  [  92.00] EKF3 IMU1 stopped aiding
```

| Run | Navigation error at 5 / 10 / 15 s | What it shows |
|---|---|---|
| `dr_base` | 0.20 / 0.63 / 1.16 m | the floor: SITL adds its own slowly drifting gyro bias (`SIM_DRIFT_SPEED` = 0.05 °/s per minute on all axes, rising for `SIM_DRIFT_TIME` = 5 min after boot and then falling), which EKF3 tracked as `XKF1.GX` = 0.04–0.05 °/s |
| `dr_acc` | 1.07 / 4.42 / 10.19 m | the EKF north displacement minus that of `dr_base` is 1.28 / 5.07 / 11.35 m against ½·b·t² = 1.25 / 5.00 / 11.25 m; the true path is that of `dr_base` |
| `dr_gyr` | 0.40 / 2.38 / 6.82 m | the roll error grows by 0.49 / 0.90 / 1.20° from the +0.09° it had at the loss (the main table prints the totals, +0.58 / +0.99 / +1.29°, and the `--tilt-int` block prints the growth) against ω·t = 0.5 / 1.0 / 1.5°; ALT_HOLD levels the estimated attitude, so the real vehicle tilts and flies west: 0.23 / 1.50 / 4.00 m more than in `dr_base`, against g·ω·t³/6 = 0.36 / 2.85 / 9.63 m |
| `learn` | 0.25 / 0.66 / 0.89 m | the same biases, learned with GPS for 90 s before the loss, leave the baseline error |

Read the numbers. The accelerometer bias follows ½·b·t² to within 3 % once the baseline is subtracted, and at 15 s, when "stopped aiding" arrives (92.00 − 76.91 = 15.1 s), the EKF position stops following ½·b·t²: it steps back from 11.8 m to 10.7 m within half a second, creeps to 11.4 m by 20 s and stays there (constant position mode, as in the source; `--times 0,14,15,15.5,16,17,20` shows the step). The gyro run falls short of g·ω·t³/6 for two reasons that you can separate. The tilt grows about 20 % slower than ω·t (by 1.20° in 15 s, counted from the roll error at the loss), probably because the 3-axis compass fusion holds part of the attitude (inferred, not isolated by a run); integrating g·tan of that growth twice (`--tilt-int`) gives 0.35 / 2.80 / 9.04 m, close to the formula. The rest is air drag, which the SITL frame model includes (`SIM_Frame.cpp`, lines 706–709) and the formula does not: the true drift is 4.00 m, not 9.04 m. Some runs switch lanes (`EKF3 lane switch 1` about 8 s after the loss), which changes nothing, because both IMUs carry the same bias. The EKF failsafe came 8.0–8.1 s after the loss in every run, with no mode change in ALT_HOLD (`FS_EKF_ACTION` = 1).

The `learn` run shows what the EKF does with GPS. Every 10 s after the injection: `XKF2.AZ` reaches 0.18 of 0.2 m/s² in 60 s; `XKF1.GX` climbs from 0.03 to 0.23 °/s in 120 s, close to the injected 0.1 °/s plus the SITL drift (about 0.16 °/s by then, computed from `SIM_DRIFT_SPEED`); `XKF2.AX` stays at −0.03 instead of +0.1, and the pitch error rises from +0.13° to +0.73–0.88°, close to (0.1 + 0.03)/9.81 rad = 0.76°. This is the hover limit from the theory: the filter booked the horizontal bias as a tilt. Navigation does not suffer, because the wrong tilt and the unlearned bias cancel while the heading stays the same, and the error after the loss is the baseline one. A yaw turn of 180° would turn the cancellation into an error of 2·b (inferred, not run).

The compass run (`mag45`, all three simulated compasses rotated 45° in yaw, `SIM_MAGn_ORIENT = 1`) gives a yaw error (`XKF1.Yaw` − `SIM.Yaw`) of +46.7° on the ground. During the 15 m move north the GPS velocity makes yaw observable and the error falls to +8.3° (72.9 s), then in a still hover it creeps back: +10.5° at the start of LOITER, +24.4° 55 s later. The vehicle stayed within 0.36 m of its point: with GPS this EKF did not circle. The same run with a 5 m/s wind ended at +16.8° and 0.22 m. So in SITL a fixed compass error shows up as a yaw error that grows back between manoeuvres; that remaining error is what a GPS loss would carry into dead reckoning on flow or airspeed, at about 17.5 m per kilometre per degree. For the toilet bowl itself, use a real log and the diagnostics below.

Self-check for step 5: the five runs have logs; in `dr_acc` the error at 10 s is 5 ± 1 m and the EKF position stops following ½·b·t² within 1 s of "stopped aiding"; in `dr_gyr` the roll error at 10 s is 1.0 ± 0.2° and the extra true drift is smaller than g·ω·t³/6, with drag named as the reason; in `learn` `XKF2.AZ` is above 0.15 m/s² 60 s after the injection and the error 15 s after the loss is under 2 m; in `mag45` the yaw error was recorded on the ground, after the move and at the end of LOITER.

**Reference for step 5.** A correct result: the accelerometer error follows ½·b·t² and stops growing at 15 s; the gyro error grows faster than t² but stays under g·ω·t³/6 because of drag; learned biases leave the baseline error. Typical wrong results:
1. the bias on one IMU only: EKF3 can switch to the healthy lane (0.75 s for a large bias in `ap-ahrs-choice`, step 5), and the result no longer shows the bias
2. `SIM_GYR*_BIAS` entered in °/s: it is rad/s, so 0.1 means 5.7 °/s
3. the run done in LOITER instead of ALT_HOLD: the EKF failsafe lands the vehicle 8 s after the loss (`FS_EKF_ACTION` = 1)
4. comparing `POS` with the start point: that is how far the vehicle moved, not the navigation error.

## diagnostics
- **Symptom:** pre-arm "EKF compass variance"
  - Possible cause: interference from the power wiring, a poor calibration, the compass in the GPS module mounted rotated.
  - What to do: calibrate in a clean location, move the compass away, check its orientation.
- **Symptom:** in LOITER the vehicle slowly drifts or circles ("toilet bowling")
  - Possible cause: a heading error (compass) with a good GPS.
  - What to do: check the difference between the compass heading and the GPS heading in the log, recalibrate.
- **Symptom:** a sudden lurch sideways in position modes
  - Possible cause: a GPS glitch accepted by the filter.
  - What to do: look at `ERR`/GPS in the log, HDOP and the satellite count, the GPS antenna.
- **Symptom:** EKF failsafe and a landing in the middle of a flight
  - Possible cause: variances above the threshold because of vibration, the compass, or the GPS.
  - What to do: analyze the log (next module); do not raise `FS_EKF_THRESH` blindly.

## references
- Extended Kalman Filter (EKF) — ArduPilot | https://ardupilot.org/copter/docs/common-apm-navigation-extended-kalman-filter-overview.html | primary | A
- EKF Failsafe — ArduPilot Copter | https://ardupilot.org/copter/docs/common-ekf-inav-failsafe.html | primary | A
- EKF source parameters (AP_NavEKF_Source.cpp, GitHub) | https://github.com/ArduPilot/ardupilot/blob/master/libraries/AP_NavEKF/AP_NavEKF_Source.cpp | primary | A
- EKF3 states, bias noise and aiding timeouts (AP_NavEKF3 at Copter-4.7.3, GitHub) | https://github.com/ArduPilot/ardupilot/tree/Copter-4.7.3/libraries/AP_NavEKF3 | primary | A
- SITL sensor fault parameters (SITL.cpp at Copter-4.7.3, GitHub) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.3/libraries/SITL/SITL.cpp | primary | A
- Diagnosing problems using Logs, compass interference — ArduPilot Copter | https://ardupilot.org/copter/docs/common-diagnosing-problems-using-logs.html | primary | A
- BMI088 data sheet, BST-BMI088-DS001, rev. 1.9 — Bosch Sensortec | https://www.bosch-sensortec.com/media/boschsensortec/downloads/datasheets/bst-bmi088-ds001.pdf | primary | A
- ICM-42688-P datasheet, DS-000347, rev. 1.6 — TDK InvenSense | https://product.tdk.com/system/files/dam/doc/product/sensor/mortion-inertial/imu/data_sheet/ds-000347-icm-42688-p-v1.6.pdf | primary | A
- P. D. Groves, Principles of GNSS, Inertial, and Multisensor Integrated Navigation Systems, 2nd ed., Artech House, 2013, section 5.7 | https://oeaw.ac.at/resources/Record/5001531533/TOC | primary | A
- D. H. Titterton, J. L. Weston, Strapdown Inertial Navigation Technology, 2nd ed., chapter 12 | https://shop.theiet.org/strapdn-inertial-navig-t-2ed | primary | A

## checklist
- I know which modes require position
- I can view the EKF variances in the GCS
- I understand what `EK3_SRC1_*` sets
- I resolve EKF pre-arm failures by their cause, not with the threshold
- I have run a GPS glitch and the EKF failsafe in SITL
- I can turn an accelerometer bias, a gyro bias and a yaw error into meters of drift, and I know why the EKF stops dead reckoning after 15 s
