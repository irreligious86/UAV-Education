---
id: nav-resilience
title: "Navigation and link resilience to interference"
level: L3
readingTime: 35 min
firmware: ArduPilot 4.7 (checked against 4.7.3) · INAV 9.1.0 (checked against the source) · PX4 1.18 (checked against v1.18.0)
status: published
added: 2026-11-08
tags:
  - GNSS
  - interference
  - failsafe
  - EKF
  - frequency planning
related:
  - est-gnss
  - ap-ekf
  - el-emi
  - est-alt-sources
  - rf-link-budget
next:
  - ap-ekf
---

## summary
GNSS and the compass are the most vulnerable sensors on board: the satellite signal is weaker than thermal noise, and the Earth's magnetic field is weaker than the field of a power wire. Degradation can be accidental (construction sites, power lines, your own interference, multipath) or deliberate; the engineer designs the vehicle so that it **notices** the degradation and responds **safely**. The module is civilian: how to recognize the problem from logs (NSats, HDOP, innovations, GPS glitch, heading jumps), how to set up backup EKF sources and the behavior on GPS or compass loss, how to plan RC and video frequencies and power at a site with other people's transmitters, and how to test each scenario in SITL.

## theory
### Types of degradation and their log signature
| What is happening | GPS.NSats | GPS.HDop / GPA.HAcc | XKF4.SP/SV | Other signs |
|---|---|---|---|---|
| Partly blocked sky (a wall, a forest) | falls gradually | rises | rise somewhat | the position "wanders" by meters |
| Multipath | normal | HAcc jumps | SP spikes > 1 | position jumps, velocity normal |
| Wideband interference (your own electronics, someone else's transmitter) | drops sharply to 0–3 | HAcc → hundreds of m | SV and SP rise, then GPS glitch | coincides with a device switching on or approaching a site; satellite C/N0 falls (`GRAW`/u-center) |
| Spoofing | a "good" fix | "excellent" accuracy | SP/SV rise: the model disagrees with the measurement | a position jump with normal satellites; GPS velocity contradicts the accel; disagreement with baro/flow |
| Magnetic anomaly / compass interference | — | — | SM > 1; a yaw reset shows in `MSG` ("emergency yaw reset") | the heading jumps, "toilet bowling," "Compass variance" |

The main tool is **disagreement between sources**: the EKF compares every measurement with the prediction from the inertial sensors. The inertial solution is immune to external interference, which is why the innovations rise first. The second tool is the signal quality at the receiver itself: the satellite count and the signal-to-noise ratio (per-satellite C/N0 in u-center; in ArduPilot, logging the raw GPS data with `GPS_RAW_DATA`). "Satellites normal, innovations rising" suggests spoofing or a wrong model; "no satellites" means jamming or a blocked sky.

{{lesson:ap-ahrs-choice|The `EK3_SRC*` source sets and switching from GPS to optical flow step by step; why the "EKF variance" failsafe fires with zero variances.}}

### What the firmware does by itself
- **ArduPilot**: GPS glitch protection (innovation gates; when the position has been rejected for about 10 s, or the filter's own position uncertainty exceeds `EK3_GLITCH_RAD`, 25 m by default, the position is reset to GPS), lane switching between EKF cores, the **EKF failsafe** (`FS_EKF_ACTION`: 0 Report only, 1 Land if the mode requires position, 2 AltHold if it requires position, 3 Land from all modes; threshold `FS_EKF_THRESH`), the **GPS failsafe** through the EKF (on losing position in a mode that requires it, a switch to Land/AltHold), **yaw source fallback** (`EK3_SRC1_YAW = 3` GPS with Compass Fallback; the GSF yaw estimate from motion, `EK3_SRC1_YAW = 8` or automatically with `COMPASS_USE = 0`). Dead reckoning on the inertial sensors and wind gives acceptable accuracy for seconds on a copter without drag fusion (`EK3_DRAG_BCOEF_*`), tens of seconds on a plane with an airspeed sensor, not minutes.
- **PX4**: `EKF2_GPS_CHECK` (the GPS quality check mask), the accuracy threshold `COM_POS_FS_EPH`; on losing position in Position mode PX4 1.18 (like 1.17) falls back to Altitude by itself, and without an altitude estimate to Stabilized (before 1.17 this was chosen by `COM_POSCTL_NAVL`: 0 Altitude, 1 Land; the parameter is gone); in Mission and Hold, low position accuracy triggers `COM_POS_LOW_ACT` (since 1.16, Return by default; its threshold `COM_POS_LOW_EPH` is off by default); u-blox receivers have built-in jamming detection (its high-sensitivity mode is enabled in 1.18 by `GPS_UBX_JAM_DET`, default 1), and the state is the `jamming_state` field in `sensor_gps`.
- **INAV**: if there is no position for longer than `nav_position_timeout` (5 s; 0 disables it) in RTH/WP, Emergency Landing starts: a descent at `nav_emerg_landing_speed` (5 m/s) while the altitude is valid, until the landing detector (`nav_disarm_on_landing`); `failsafe_throttle` is used only when there is no altitude either (1000 by default: motors off); `failsafe_procedure` is the response to RC loss, not GPS loss; dead reckoning (`inav_allow_dead_reckoning`), `inav_allow_gps_fix_estimation` (fixed wing only: heading from the compass (without one the heading drifts quickly), altitude from the baro, airspeed from a pitot or the constant `fw_reference_airspeed`, plus the wind estimated before the loss; the fix and home must exist before takeoff).

{{diagram:gps-loss-ladder|Each firmware steps down the degradation ladder in its own way, but the last step is the same for all: a mode without position and a pilot who can fly it, and the choice of action depends on where you fly.}}

### Designing for resilience
1. **Reduce your own interference** (see the EMI module): in the course's experience, that is most real GPS problems.
2. **Backup EKF sources**: optical flow + rangefinder for low heights; baro as the POSZ backup; a second GPS with `GPS_AUTO_SWITCH`; compass + GPS yaw + GSF.
3. **A failsafe for the scenario**: what to do on position loss depends on the place. Over a field: AltHold and a manual landing. Over people: Land. Over water: do not count on the inertial solution to get you back to shore, it will not last; AltHold and a manual return to shore by eye or by video. Record the decision and its rationale in the engineering folder.
4. **Modes that do not depend on GPS are always available to the pilot**: Stabilize/AltHold on a switch, and the pilot knows how to use them, practiced in training.
5. **Geofence and altitude**: when position degrades, the geofence is useless; account for that in the site risk assessment.

### Limits of each navigation source
A backup source helps only if it does not fail for the same reason as the source it replaces. The table puts the navigation sources taught in the course side by side: the accuracy to expect in good conditions, whether the error stays bounded or grows with time or distance, what breaks the source, and where it shows in an ArduPilot log. The numbers are typical values from the lesson in the last column or from the data sheet named in the cell, not guarantees; your vehicle and site set the real ones, so measure them in that lesson's lab.

| Source | Typical accuracy | Error over time | What breaks it | In the log (ArduPilot) | Lesson |
|---|---|---|---|---|---|
| GNSS, standalone | 1.5–3 m CEP in the open, 5–20 m in a city; data sheets: 2.0 m (M9N without SBAS), 2.5 m (M8N without SBAS); the M10's 1.5 m is measured with SBAS; Doppler velocity 0.05–0.2 m/s | bounded, but jumps when the sky changes | a blocked sky, multipath, wideband interference, spoofing, an antenna under carbon or next to the VTX | `GPS.NSats`, `GPS.HDop`, `GPA.HAcc`, `XKF4.SP` | `est-gnss` |
| GNSS with SBAS | 1.0 m CEP against 1.5 m without SBAS (ZED-F9P data sheet, 24 h static); 1.5 m for the M9N | bounded | everything that breaks standalone GNSS; outside the coverage area the corrections can get in the way | `GPS.Status` 4 (DGPS) when the receiver reports differential corrections | `est-gnss` |
| RTK, fixed and float | fixed 1–3 cm (data sheet: 0.01 m + 1 ppm CEP); float 10–50 cm and wandering (a practical guideline) | bounded while corrections arrive; on a correction outage it falls to float, then back to meters | loss of the correction link, a base too far away, no RTCM 1230 for GLONASS, an antenna without a ground plane, and everything that breaks GNSS | `GPS.Status` 5 float, 6 fixed; `GPA.HAcc`; `GPA.RTCMFU`/`RTCMFD` | `nav-rtk` |
| PPK | the same carrier-phase solution as RTK, computed after the flight | nothing in flight: the autopilot never sees it | a missing raw log from either receiver | `GRAW`/`GRXH`/`GRXS` with `GPS_RAW_DATA = 1` | `nav-rtk` |
| Inertial dead reckoning | copter without drag fusion: up to 15 s, then constant position mode (the EKF failsafe usually fires at about 8 s); plane in SITL, 60 s without GPS in a 7.3 m/s wind: 11.5 m with an airspeed sensor, 96.3 m without | grows with time (on a plane about Δw·t from the wind error); yaw on the gyro alone drifts ~3°/min | nothing outside the vehicle; the growth itself is the limit | `XKF4.TS` bits 0–1 (position and velocity timeouts); on a copter `XKF4.SS` loses bits 3–4 (horizontal position); bit 18 (dead reckoning) only with wind-relative navigation, that is on a plane (with or without an airspeed sensor) or with drag fusion; `XKF4.SV/SP` stay near zero, because nothing is fused; at its end, `MSG` "EKF3 IMU0 stopped aiding" (`XKF4.SS` bit 7, constant position mode) | `ap-ahrs-choice`, `ap-ekf`, `est-attitude` |
| Barometer (altitude) | 0.2–0.5 m RMS noise in flight unfiltered; chip relative accuracy ±0.06 hPa, about ±0.5 m (DPS310) | drifts with time: weather 0.3–1 hPa/h is 2.5–8 m per hour, ±0.5–1.5 m over a 10-minute flight | prop wash (a false −1…−3 m near the ground), dynamic pressure (2.4 hPa at 20 m/s), chip warm-up, a squall | `BARO.Alt`, `BARO.Press`, `XKF4.SH` | `est-alt-sources` |
| Rangefinder (lidar) | TFmini-S: ±6 cm from 0.1 to 6 m, ±1 % from 6 to 12 m (white 90 % target); range 12 m at 90 % reflectivity, 7 m at 10 % | bounded inside its range | water, black or mirror-like surfaces, leaving the range, tilt (`RNGFND1_MAX` needs `H / cos θ`), grass and canopy read as "ground" | `RFND.Dist`, `RFND.Stat` (4 is Good), `XKF5.rng` | `est-alt-sources`, `nav-terrain` |
| Optical flow + rangefinder | position 1–3 % of the distance flown; height typically 0.3–10 m | velocity bounded, position drifts with distance | a plain floor, water, snow, darkness, motion blur, no rangefinder; ground speed limited to (`EK3_FLOW_MAX` − 1)·h | `OF.flowX/bodyX`, `OF.Qual`, `XKF5.FIX/FIY` | `est-alt-sources`, `nav-indoor` |
| Visual odometry, VIO | VIO 0.5–2 % of the distance (good texture and calibration); mono VO: the altitude error in % plus sin δψ of the heading error (1° is 1.7 % of the path) | grows with distance; jumps on a loop closure or reset | poor texture, bad light, fast rotation, moving objects; a frozen pose passes the EKF gates | `VISP.PX/PY/PZ`, `VISP.PErr`, `VISP.Rst`, `VISP.Ign`, `XKF4.SP` | `per-visual-nav`, `nav-vtrn` |
| Motion capture (external navigation) | 0.1–1 mm at 100–360 Hz | bounded inside the capture volume | leaving the volume, glare, the network, a delay larger than `VISO_DELAY_MS`, ENU sent instead of NED | `VISP`, `XKF3.IPN/IPE`, `XKF4.SP` | `nav-indoor` |
| UWB beacons | 10–30 cm in line of sight | bounded | reflections, metal, anchors in one plane (poor Z), leaving the area that the four anchors ArduPilot accepts can cover | `BCN.Health`, `BCN.D0`…`D3`, `BCN.PosX/PosY/PosZ` | `nav-indoor` |
| Visual terrain navigation (map matching) | each fix independent, fractions of a meter at a GSD of 0.2–0.25 m (synthetic lab: fused median 0.45 m) | bounded at each fix; between fixes it drifts like VO | season, uniform terrain or water, low altitude (a small footprint), repeating patterns, an outdated map | the second GPS instance (`GPS` with `I` = 1), `GPS.U`, `GPA.HAcc`, `XKF4.SP` | `nav-vtrn` |
| Terrain database (height above ground) | typically ±10 m, 35 m observed; a 100 m grid | fixed by the survey date, not by time in flight | trees and buildings (a DSM), quarries newer than the survey, tiles not loaded | `TERR.TerrH`, `TERR.CHeight`, `TERR.Pending`, `TERR.ROfs` | `nav-terrain` |
| Compass (heading) | turning by 90° against landmarks must read 90 ± 10°; MagFit is accepted below 10° of deviation | bounded in time, but biased by local fields | currents in power wires, magnetized parts, rebar indoors (tens of degrees), a wrong `COMPASS_ORIENT` | `MAG.MagX/Y/Z`, `XKF4.SM`; on a copter, `ERR` subsystem 16 (EKF check) and `MSG` "EKF variance" when the check fires; "Error compass variance" only on the transmitter (passthrough telemetry) | `est-sensors`, `ap-sensors`, `nav-indoor` |
| GNSS heading (moving baseline) | 0.4° (ZED-F9P data sheet, Table 6, whose baseline row is measured on a 1 m baseline); by atan(σ/L) with σ = 1 cm: 0.57° at 1 m, about 2° at 30 cm | bounded, only while the relative solution is RTK fixed | a float relative solution, a baseline that differs from `GPSx_POS` by more than 20 %, everything that breaks GNSS | `GPS.Yaw`, `GPA.YAcc`, `XKF3.IYAW`; MAVLink `GPS2_RAW.yaw` = 65535 | `nav-rtk` |

Read the third column first. A bounded source (GNSS, RTK, the rangefinder, map matching, beacons, mocap, the compass) has an error that does not grow while it works, but it can stop working or lie at any moment. A drifting source (the inertial solution and the barometer anywhere, optical flow, VO and VIO wherever they see texture) keeps working where a bounded source fails, but its error grows with time or distance, so it holds the vehicle only until the next bounded fix. A resilient set pairs each drifting source with a bounded one, and the two must not share a failure.

Here is how the pairs cover each other, in the terms of the signature table above. A blocked sky, multipath and wideband interference do not touch optical flow with a rangefinder, and a plain floor, water and darkness do not touch GNSS; over a forest where the GPS is jumping, flow smooths the jumps (the source table in `est-alt-sources`). Prop wash and weather drift do not touch the rangefinder near the ground, and water, grass and leaving its range do not touch the baro, so the baro is the `POSZ` backup and the rangefinder is the source within its range. A magnetic anomaly (`XKF4.SM` > 1) does not touch GPS heading, and losing the RTK fix does not touch the compass. Spoofing gives a "good" fix with excellent accuracy, so it is seen mostly as disagreement with an independent source such as baro, flow or VIO, and the `XKF4.SP` innovations rise first. Two groups do not cover each other. SBAS and RTK fail together with standalone GNSS, because they correct the atmosphere and the orbits of the same satellite signals, not a blocked sky, multipath or jamming. Optical flow, VO and map matching all go blind together over water, snow and uniform terrain, so such a stretch needs a time limit without fixes or a route along landmarks, not a second camera.

### Planning frequencies and power at the site
- A table of occupied video channels and RC bands (the "Field operations" module): a new participant adds themselves to it instead of switching a transmitter on at random.
- RC: 2.4 GHz and 900 MHz degrade differently; 900 MHz holds range and obstacles better, 2.4 GHz is more crowded (Wi-Fi, other radios). Two receivers on two bands are a link backup.
- Power: the minimum the link budget requires (the "Link budget" module); extra watts jam your neighbors and heat the VTX; on the ground, minimum power (pit mode).
- Telemetry: a separate channel (900 MHz/4G/LTE) to monitor the vehicle's state if RC and video are lost.
- The legality of bands and power is covered in the "Regulations" module.

### What this module does not cover
Methods of creating interference, countering specific jamming systems, and circumventing restrictions are outside the course and illegal in most jurisdictions. The course teaches you to **detect and end the flight safely**, not to "push through."

{{diagram:degradation-signatures|How to tell the types of navigation degradation apart from the log: satellites and accuracy, EKF innovations, compass.}}

### Place in the system

- **Receives:** the satellite count, HDOP and the accuracy estimate (`est-gnss`); the `XKF4` normalized innovations (`ap-ekf`); the level of on-board interference (`el-emi`); the site's table of occupied frequencies (`ops-field`).
- **Provides:** the set of backup EKF sources and the action on position loss to the failsafe configuration (`ap-safety-fs`); a justified decision for the site to the engineering folder (`eng-method-101`); the GNSS row in the threat table (`f-remote-id-security`).
- **If you get this wrong:** the action on position loss chosen without regard to the place → over water the vehicle lands in the water, over people it hangs in AltHold with no pilot ready to fly it manually (`ap-safety-fs`; the recovery reflex is in `diag-troubleshooting`). Your own interference from the VTX or the companion computer taken for external jamming → the cause stays on board (`el-emi`).

## practice
> **Lab card**
> - **Goal:** capture in SITL the fingerprints of GPS loss, noise, a position jump and a compass fault, set the firmware reaction for your flying site and draw up a frequency plan for the site
> - **Equipment and software:** ArduPilot SITL (or PX4), a GCS, `XKF1`, `XKF4`, `GPS`, `MSG` logs; for step 3, your vehicle
> - **Input data:** none; the scenario parameters (`SIM_GPS1_ENABLE`, `SIM_GPS1_NOISE`, `SIM_GPS1_GLTCH_X`, `SIM_MAG1_OFS_X`) are in the text of step 1
> - **Steps:** 1–2 are SITL (degradation fingerprints in Loiter at 20 m, reaction setup and a repeat); 3 is field work (a log at a poor-GPS site and AltHold/Stabilize flight at 3–5 m); 4 is paper work (a frequency plan)
> - **Expected result:** a "scenario → signs → firmware reaction → time to reaction" table; the chosen `FS_EKF_ACTION` and `EK3_SRC*` with the flying site; a NSats/HDOP/innovation log; a frequency table of participants
> - **Pass criteria:** for at least three of the four scenarios the log signs match the theory fingerprints, the reaction and its time are recorded in seconds; `FS_EKF_ACTION` and sources justified by the flying site; in full in the self-check at the end
> - **Typical errors:** nothing happens on "GPS loss" (before 4.7 the parameter is `SIM_GPS_DISABLE`); no reaction to the EKF failsafe means `FS_EKF_ACTION = 0` or the mode does not need position; a lurch on GPS loss means the action does not fit the scenario
> - **Safety:** fly no closer than 10 m horizontally to the canopy or building, nobody closer than 15 m (30 m for 7″ and larger and for an X8) to the path, land manually on any abort sign from step 3; before the field flight no automatic action may fly a route (step 3); practice Loiter-to-AltHold switching first in SITL, then at HDOP ≤ 1.4, never in Loiter under a canopy

### Step 1. Signatures in SITL
Run ArduPilot SITL in Loiter at 20 m (how to start SITL and take off is in `ap-sitl`; the GPS-loss scenario as a ready script is step 3 of `ap-ahrs-choice`). Type the `SIM_*` values in the MAVProxy console as `param set NAME VALUE`. After each scenario put the value back: `SIM_GPS1_ENABLE` 1, `SIM_GPS1_NOISE` 0, `SIM_GPS1_GLTCH_X` 0, `SIM_MAG1_OFS_X` 5 (its default is 5, not 0). With the default `FS_EKF_ACTION = 1` the copter starts to land about 8 s after the GPS is switched off. The scenarios:
- **GPS loss**: `SIM_GPS1_ENABLE = 0` (before 4.7, `SIM_GPS_DISABLE = 1`) for 30 s → what the vehicle does, when the EKF failsafe fires, how `XKF4.SP`, `XKF1.PN/PE` and the `MSG` messages behave.
- **GNSS altitude noise**: `SIM_GPS1_NOISE` (before 4.7, `SIM_GPS_NOISE`) = 5 m: in the simulator this is only a slow sinusoid on the GPS altitude (amplitude 5 m, period about 12.6 s), and the horizontal position is not noisy → `GPS.Alt` swings, and Loiter does not drift horizontally; the EKF height changes only if it comes from GPS (`EK3_SRC1_POSZ = 3`).
- **A position jump (glitch)**: `SIM_GPS1_GLTCH_X` (before 4.7, `SIM_GPS_GLITCH_X`) = 0.0005° of latitude (~56 m) → rejection by the gate (`XKF4.SP` > 1, `MSG` "GPS Glitch or Compass error"); when the rejection has lasted about 10 s, or the filter's own position uncertainty has grown beyond `EK3_GLITCH_RAD` (25 m by default), the EKF resets the position to GPS.
- **Compass fault**: `SIM_MAG1_OFS_X` (older: `SIM_MAG_OFS_X`) = 300 → `XKF4.SM` > 1; if velocity or position degrade too, `MSG` "EKF variance"; a yaw reset, if it happens, shows as `MSG` "EKF3 IMU0 emergency yaw reset". The text "Error compass variance" comes from the ground station or the transmitter telemetry and is not in the log.
Record a table: scenario → signs → firmware response → time to the response.

### Step 2. Set up the response
Set `FS_EKF_ACTION`, `FS_EKF_THRESH`, `EK3_SRC1_YAW = 3`, `EK3_SRC2_*` with flow (if you have it) and `GPS_AUTO_SWITCH`. Repeat the scenarios and compare the behavior. In PX4: `COM_POS_LOW_ACT` with the `COM_POS_LOW_EPH` threshold, `EKF2_GPS_CHECK` (before 1.17, also `COM_POSCTL_NAVL`).

### Step 3. Field check (civilian)
At a site where GPS is known to be poor (under a canopy, next to a building): on the ground, log NSats/HDOP/innovations; in flight, fly AltHold/Stabilize at 3–5 m, at least 10 m horizontally from the canopy or the building, nobody within 15 m (30 m for 7″ and larger and for an X8) of the flight path, and watch the EKF status in the GCS. Abort and land by hand at once if the vehicle changes mode by itself, the GCS shows a failsafe, "EKF variance" or "GPS Glitch or Compass error", the heading twitches or the vehicle starts to circle, you are no longer sure of its orientation, or anyone enters the 15 m (30 m) zone. If the vehicle went into Land by itself, only a change of the mode switch position takes it back: a switch that already stands on AltHold does nothing. Put the throttle stick in the middle, then move the switch to Stabilize (if it stands on Stabilize, to AltHold) and leave it there; in Land the throttle stick by default does nothing, roll and pitch still steer. While the radio link is lost the switch is not read. If the height moves by itself in AltHold, change to Stabilize as well: with the default `EK3_SRC1_VELZ = 3` the EKF height also takes the GPS vertical speed. Drift with the wind is normal in AltHold and Stabilize: you hold the spot with the sticks, so do not fly this step in a wind you cannot hold by hand. Before the flight make sure that no automatic action flies a route on the position you came here to distrust: `FS_THR_ENABLE = 3` (radio loss: always Land instead of the default RTL); `BATT_FS_LOW_ACT`, `BATT_FS_CRT_ACT` and `FS_GCS_ENABLE` on 0 (no action) or on Land (1, 1 and 5), not on an RTL, SmartRTL or Brake variant; `FENCE_ENABLE = 0`; only Stabilize, AltHold and Land on the flight-mode switch, and no RTL on an auxiliary switch. Write the old values down and restore them after the lab. Land still holds its spot by GPS while the EKF accepts the position, so stay close and keep the vehicle in line of sight. For the ground log set `LOG_DISARMED = 1` and do not arm; set it back to 0 afterwards. If the vehicle refuses to arm with poor GPS, do not switch the arming checks off: remove the requirement that needs position (usually the fence). Practice the manual switch from Loiter to AltHold on an EKF message first in SITL, then in open sky with HDOP ≤ 1.4 (`est-gnss`), never in Loiter under the canopy.

### Step 4. The site frequency plan
Make a table of participants:
- RC band
- video channel
- power
- telemetry
Check the link budget for your power.

Self-check: the lab is done when, for at least three of the four SITL degradation scenarios, the table holds the log signs matching the signatures in the theory table, the firmware response and the time to it in seconds. The chosen `FS_EKF_ACTION` and `EK3_SRC*` sources must also be recorded together with the flying site they follow from (over a field, AltHold and a manual landing; over people, Land).

**Reference for the self-check.**

| SITL scenario | What the log should show |
|---|---|
| GPS loss for 30 s | `GPS.Status` drops to 1 (no fix) and `GPS.NSats` to 3 (the simulator's no-fix value; a real receiver shows 0–3); `XKF4.SP/SV` stay near zero because nothing is fused; after about 7 s `XKF4.TS` gets bits 0–1, and about 1 s later the EKF failsafe fires with the `FS_EKF_ACTION` action (`MSG` "EKF variance", `ERR` subsystems 16 and 17); on the inertial solution the position holds for seconds on a copter without drag fusion (tens of seconds on a plane with an airspeed sensor), not minutes |
| 5 m noise (altitude) | `GPS.Alt` swings by ±5 m with a period of about 12.6 s; `XKF4.SP` and horizontal Loiter barely change; with `EK3_SRC1_POSZ = 3`, `XKF4.SH` rises and the height "breathes" |
| A ~56 m jump | the outlier is rejected by the gate (`XKF4.SP` > 1, `MSG` "GPS Glitch or Compass error"); after about 10 s of rejection the EKF resets the position to GPS (`MSG` "Glitch cleared"); the EKF failsafe does not fire, because the GPS velocity stays good |
| Compass offset 300 | `XKF4.SM` > 1; `MSG` "EKF variance" if velocity or position degrade too; a yaw reset, if it happens, as `MSG` "EKF3 IMU0 emergency yaw reset" |

Common wrong results: nothing happens on "GPS loss" (in versions before 4.7 the parameter is called `SIM_GPS_DISABLE`); the vehicle "does not react" to the EKF failsafe, because `FS_EKF_ACTION = 0` (Report only) is set or the mode does not require position.

## diagnostics
- **Symptom:** "EKF variance" and a switch to Land for no visible reason
  - Possible cause: compass/GPS disagreement from interference or multipath.
  - What to do: `XKF4.SM/SP` at the moment of the event; on-board EMI; yaw sources.
- **Symptom:** satellites disappear only over a particular spot
  - Possible cause: external interference or shielding (power lines, buildings, an industrial site).
  - What to do: mark the zone and do not fly GPS modes there; C/N0 telemetry.
- **Symptom:** GPS shows excellent accuracy, but Loiter wanders off
  - Possible cause: wrong data with a "good" fix (spoofing or a receiver fault), or the compass.
  - What to do: EKF innovations, a comparison with baro/flow, land in AltHold, or in Stabilize if the height moves by itself (throttle stick in the middle first).
- **Symptom:** on GPS loss the vehicle sank or veered sharply
  - Possible cause: the failsafe action does not fit the scenario, the pilot is not ready for AltHold.
  - What to do: revisit `FS_EKF_ACTION`, train the manual modes.
- **Symptom:** RC drops out when a neighbor switches on their radio
  - Possible cause: a crowded band / the same binding phrase.
  - What to do: a frequency plan, a different band, a second receiver.

## references
- ArduPilot — EKF Failsafe | https://ardupilot.org/copter/docs/common-ekf-inav-failsafe.html | primary | A
- ArduPilot — EKF Source Selection and Switching | https://ardupilot.org/copter/docs/common-ekf-sources.html | primary | A
- PX4 — Safety (failsafe) configuration | https://docs.px4.io/main/en/config/safety.html | primary | A
- u-blox — ZED-F9P-04B Data sheet UBX-21044850 (PVT, SBAS and RTK CEP, moving base heading) | https://content.u-blox.com/sites/default/files/ZED-F9P-04B_DataSheet_UBX-21044850.pdf | primary | A
- Benewake — TFmini-S LiDAR datasheet (range by reflectivity, accuracy) | https://en.benewake.com/uploadfiles/2024/04/20240426140025367.pdf | primary | A
- Infineon — AN112329 Choosing the right pressure sensor, Rev. 1.10, Table 1 (DPS310 relative accuracy ±0.06 hPa, 800–1200 hPa, 20–60 °C) | https://www.infineon.com/assets/row/public/documents/30/42/infineon-an112329-choosing-the-right-pressure-sensor-applicationnotes-en.pdf | primary | A
- ArduPilot — Optical Flow Sensor Setup (height, texture, OF and XKF5 checks) | https://ardupilot.org/copter/docs/common-optical-flow-sensor-setup.html | primary | A

## checklist
- I can tell a blocked sky, multipath, interference and source disagreement apart from the log
- I know what the EKF failsafe does and how it is set up on my vehicle
- I set up backup EKF sources and the yaw fallback
- I tested at least three of the four degradation scenarios in SITL
- I drew up the site frequency plan, with power set by the link budget
