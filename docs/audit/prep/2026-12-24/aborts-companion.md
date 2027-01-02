# Aborts in the companion computer lessons (step S020)

Checked 1 Jan 2027 on tree `199a40a9` (English line numbers; RU and UK are EN + 2). All 35 lessons of `content/companion` and their quiz and task banks were searched. Every abort that reaches a real vehicle belongs to ArduPilot, so the source is Copter-4.7.3 (`C:`); PX4 v1.18.0 only for the theory line of `per-tracking`, MAVSDK v4.2.1 for the script of `mav-sdk`. Read, not run: nothing here was flown or run in a simulator. The FALSE rows were fixed in commit 4cd3f34b4, those of `nav-vtrn` and the quiz of `per-tracking` in c5a3ed9cb (after review). No other bank repeats a false sentence.

## Key lines

- **[SW]** `C:libraries/RC_Channel/RC_Channel.cpp:634-652` `debounce_completed()`: a switch acts only when its position changes, and the new position must stand for 200 ms (`:64`).
- **[DN]** In LOITER and ALT_HOLD the throttle stick is a climb rate, at the bottom = full descent: `C:ArduCopter/Attitude.cpp:94-102`, `C:ArduCopter/mode_loiter.cpp:96-97`.
- **[RF]** `C:ArduCopter/events.cpp:82-88`: radio back changes no mode, the RTL goes on until the mode changes.
- **[GD]** Outside GUIDED velocity targets are ignored: `C:ArduCopter/GCS_MAVLink_Copter.cpp:1005-1007`, so a script that goes on sending for up to one heartbeat does not fight the pilot.
- **[FN]** After a fence RTL Copter lets the pilot change the mode: `FENCE_OPTIONS` default 0 (`C:libraries/AC_Fence/AC_Fence.cpp:43`), `C:ArduCopter/mode.cpp:408-419`.
- **[EK]** The EKF failsafe sets LAND once, and only from a mode that needs a position: `C:ArduCopter/ekf_check.cpp:189-198`; ALT_HOLD needs none (`C:ArduCopter/mode.h:508`).

## Table

| Lesson, EN line | Abort as written | From which state | Does the firmware leave it | Source | Verdict |
|---|---|---|---|---|---|
| mav-sdk 174, 357 | "switch to LOITER" (10 m off the line, toward people, mode change, battery) | AUTO, set by the script over MAVLink after a hand takeoff in LOITER | **No**: the switch stands on LOITER since the takeoff. RTL: yes | [SW], `start_mission` sets the mode by command (MAVSDK `system_impl.cpp:950-953`) | **FALSE**, fixed (ALT_HOLD and back, or RTL; stick in the middle [DN]) |
| mav-sdk 357 | the script after the takeover | LOITER or ALT_HOLD | It does not take the mode back: RTL is sent only when the mission state is COMPLETE, and leaving AUTO stops the mission (state NOT_STARTED); the script ends with its 150 s timeout | MAVSDK `mission_impl.cpp:1060-1068`; `C:ArduCopter/mode_auto.cpp:73-74`, `C:libraries/GCS_MAVLink/GCS_Common.cpp:702-708` | TRUE |
| mav-sdk 170, 354; comp-intro 122 | `kill -9`, Ctrl+C on the script | SITL | The mode stays (said so for LOITER and GUIDED); not named as a stop for a real vehicle | – | no abort |
| eng-systems 220, 446 | RTL not started in 2 s: transmitter on, "take control" | LOITER at 20 m, or an RTL that starts late | Sticks work while nothing has changed; a late RTL stays when the radio is back, and a switch already on LOITER does nothing | [RF], [SW]; `RC_FS_TIMEOUT` 1.0 s `C:libraries/RC_Channel/RC_Channels_VarInfo.h:113` | **FALSE**, fixed (LOITER to ALT_HOLD, stick in the middle [DN]) |
| eng-systems 446; eng-ci-configs 473 | first RTL from `RCx_OPTION` 4 | RTL | Yes, switch low = back to the mode switch | `C:ArduCopter/RC_Channel_Copter.cpp:159-175` | TRUE |
| eng-ci-configs 130 (card) | no mode change in 2 × `RC_FS_TIMEOUT`: transmitter on, land by hand | as above | As above; the mode change was left out | [RF], [SW] | **FALSE**, fixed (stick in the middle [DN]) |
| eng-ci-configs 473 (text) | the same, "change the mode and land by hand" | as above | Yes, a change | [SW], [RF] | TRUE |
| eng-ci-configs 473 | bench: transmitter off → disarm in about 1 s | STABILIZE, throttle at zero, props off | Yes | `C:ArduCopter/radio.cpp:115-132`, `C:ArduCopter/events.cpp:47-51, 463-472` | TRUE, BENCH |
| per-vision-pipeline 110, 232 | Loiter from the radio, then land; finger on the Loiter switch | GUIDED; who set it is not said | Yes if GUIDED is a position of the mode switch; **no** if it came from the ground station | [SW] | **FALSE** in the second case, fixed (GUIDED only with the mode switch, as in `ap-companion`) |
| per-vision-pipeline 232 | the script after the takeover (`follow_field.py`) | LOITER, set by the pilot | Yes: it exits on the first heartbeat that is not GUIDED, never sets GUIDED again, its late targets are ignored. It can ask for LOITER up to one heartbeat (1 s) after the pilot chose another mode | `examples/vision-pipeline/follow_field.py:97-99, 106-109`, [GD] | TRUE for the named abort; the rest is a question in the pull request (code) |
| per-vision-pipeline 89, 208, 232 | timeout 3 s → LOITER by the script | GUIDED | Yes, a command; holds height only with the stick in the middle, as written | [DN] | TRUE |
| per-vision-pipeline 231 | bench | props off | – | – | BENCH |
| per-vision-pipeline 91 | "the mode switch breaks the loop" | GUIDED | On a change | [SW] | TRUE after the fix of 232 |
| per-tracking 57 | "a mode switch on the transmitter breaks the loop instantly" | GUIDED or Offboard, often set by the companion | Only when the position changes | [SW]; PX4 `src/modules/manual_control/ManualControl.cpp:207-209` | **FALSE** as a general promise, fixed |
| per-tracking quiz, line 69 | "A mode switch on the transmitter has absolute priority" | as above | Only when the position changes | [SW] | **FALSE** as a general promise, fixed; the answer was right |
| per-tracking 39, 61, 80, 136 | switching the mode; finger on the switch; hardware passes of `per-vision-pipeline` | GUIDED | Yes, a change | [SW] | TRUE |
| per-tracking 55, 136 | target lost: BRAKE without a pilot, LOITER only with the stick in the middle | GUIDED | Yes | `C:ArduCopter/mode_brake.cpp:61-62` (climb rate 0), [DN] | TRUE |
| per-visual-nav 99 | "a pilot with AltHold on a switch" | Loiter on a VIO that froze | With `EK3_SRC1_POSZ` 6 (used in this lesson) the AltHold height is the same frozen pose: the EKF checks only that messages arrive | `C:libraries/AP_NavEKF3/AP_NavEKF3_PosVelFusion.cpp:1263-1264` | **FALSE** with `POSZ` 6, fixed (Stabilize, as line 250) |
| per-visual-nav 132, 250 | stopped stream at 1 m, pilot on AltHold | Loiter → LAND from the EKF failsafe | Yes: when the stream stops, the EKF falls back to the baro. But the line named AltHold also for `POSZ` 6, against the rule two sentences above | `AP_NavEKF3_PosVelFusion.cpp:1282-1287`, [EK] | TRUE, wording aligned with the rule |
| per-visual-nav 132, 250 | position off 0.5 m or EKF variance: that mode, land | Loiter, or LAND | Yes | [SW], [EK] | TRUE |
| nav-vtrn 99, 243 (shadow mode) | `EKF variance`, `GPS Glitch`: AltHold, land by hand | Loiter, or LAND from the EKF failsafe | The mode yes, the height only in part: the position is from the baro (`EK3_SRC1_POSZ` default 1), but the vertical speed is from the GPS (`EK3_SRC1_VELZ` default 3, not set in the lesson), in every flight mode. The real receiver is primary here, so its error can move the height in AltHold | [SW], [EK]; `C:libraries/AP_NavEKF/AP_NavEKF_Source.cpp:46, 53`, `C:libraries/AP_NavEKF3/AP_NavEKF3_Measurements.cpp:650-651`, `AP_NavEKF3_PosVelFusion.cpp:558, 872-923` | **FALSE** in part, fixed (Stabilize if the height moves by itself, stick in the middle first) |
| nav-vtrn 99, 244 (live mode) | the same, AltHold | Loiter, or LAND from the EKF failsafe | Yes: the vision receiver is selected (`GPS_PRIMARY = 1`) and sends no vertical speed, so the EKF takes none from GPS; the height is from the baro | [SW], [EK]; `examples/nav-vtrn/sitl_vtrn.py:182`, `C:libraries/AP_GPS/AP_GPS_MAV.cpp:59, 87-89`, `C:libraries/AP_NavEKF3/AP_NavEKF3_Measurements.cpp:650-651` | TRUE |
| nav-vtrn 99, 241 | battery reserve, line of sight: Loiter and fly back | Loiter, flown by hand | pilot action | – | TRUE |
| comp-jetson-nano 167, 453; payload-gimbal 113, 145; per-fpv-footage 158, 189 | oscillation, drift, output above 85 %, other sound: land | hand-flown hover at 1–3 m | pilot action, no mode change needed | – | TRUE |
| mav-multi-vehicle 50, 88 | conflict: BRAKE for the lower-priority vehicle, no pilot | GUIDED, SITL | Yes, holds position and height | `C:ArduCopter/mode_brake.cpp:48-62` | TRUE |
| per-landing 64 | 7 s hover "time to take over" | LAND, SITL | Yes | `C:libraries/AC_PrecLand/AC_PrecLand_StateMachine.cpp:11, 264` | TRUE |
| comp-intro 61 | pilot with a companion-free mode on a switch | – | On a change | [SW] | TRUE |
| per-yolo 173 | mode or kill switch overrides the companion | – | Yes; the kill switch drops the vehicle | S016, option 31 | TRUE; optional detail not added |
| comp-mavlink 96, 125; comp-raspberry 91, 207 | arm only with the props off | bench (a GUIDED arm without a takeoff disarms itself after `DISARM_DELAY` with the throttle down) | – | `C:ArduCopter/motors.cpp:11-56` | BENCH |
| comp-esp32 94; comp-field-updates 93; comp-resilient-linux 101; mav-component 105 | props off, disarmed | bench | – | – | BENCH |
| eng-docs 126, 203 | overheating, smoke, overcurrent: load off at its switch | bench, no motor | – | – | BENCH |
| comp-own-distro, emb-basics, emb-protocols, eng-career, fw-reading, mav-protocol, mav-routing, mav-services, per-camera, per-cv, per-depth-avoid, per-edge-ml, per-geometry, per-mapping | none (paper, SITL, bench without props, or footage from a manual flight) | – | – | – | no abort |

## Not checked

- Nothing was run. Worth one SITL run with an RC source: take off in LOITER, start the mission over MAVLink, move channel 5 to the same slot (expect nothing), to ALT_HOLD and back (expect LOITER).
- Whether a transmitter that is switched on again with the throttle stick in the middle starts to transmit at once: many radios first ask to confirm a throttle warning. This touches every "transmitter on" abort of the course.
