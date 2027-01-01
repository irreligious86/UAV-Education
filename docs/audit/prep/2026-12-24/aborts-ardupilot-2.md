# Aborts in the other ArduPilot lessons: tuning, VTOL, Lua (step S017)

Checked 1 Jan 2027 on tree `7c02432e` with step S016 on top (line numbers of `0b729d747`, English lines; RU and UK are EN + 2). Source: Copter-4.7.3 (`C:`) and Plane-4.7.3 (`P:`, for `ap-plane-tuning`, `ap-quadplane`, `ap-vtol-anatomy`, `ap-vtol-modes`). Read, not run: nothing here was flown or run in a simulator. `[SW]`, `[AUX]`, `[DA]` are the key lines of `aborts-ardupilot-1.md`. The gap and the two missing details were fixed in commit 29e610ad4.

## Table

| Lesson, EN line | Abort as written | From which state | Does the firmware leave it | Source | Verdict |
|---|---|---|---|---|---|
| ap-sensors 314, 424, 503 | none | CompassMot, motors spinning, props on | Only throttle zero (passed straight to the ESCs), then any COMMAND_ACK from the GCS ends the loop. Switches not read; radio loss keeps the last throttle while the receiver sends nothing | `C:ArduCopter/compassmot.cpp:105` (`FS_THR_DISABLED`), `:135` (loop condition), `:148-151`; `read_aux_all` runs only from the scheduler `C:Copter.cpp:161`; `C:radio.cpp:121-124`; `C:GCS_MAVLink_Copter.cpp:409-412` | **GAP**, fixed |
| ap-tuning 91, 129 | oscillation, drift, 'Failed to level': AutoTune switch low, land in AltHold | AUTOTUNE | Yes: back to the mode switch's mode, original gains loaded. After "Failed to level" the mode is still AUTOTUNE, so the switch works | [AUX]; `C:mode_autotune.cpp:116-118`, `C:AC_AutoTune.cpp:91-94` | TRUE |
| ap-tuning 91, 126 | manual tuning: land at first oscillation | AltHold, 5–10 m | pilot action, gain changed on the ground | – | TRUE |
| ap-plane-tuning 122 | FBWA, or MANUAL if FBWA misbehaves, land | AUTOTUNE from the switch | Yes. But leaving AUTOTUNE **saves** the gains if the P and D limits are found, else restores the old ones | [SW]; `P:ArduPlane/mode.cpp:20-22`, `P:AP_AutoTune.cpp:142-152` | TRUE; detail added |
| ap-plane-tuning 125, 128 | 30 m off track, below 30 m, slow: FBWA, fly home | AUTO from the switch | Yes, also after a battery RTL (AUTO → FBWA is a change of position). Not during a fence RTL | [SW]; `P:system.cpp:288-298` | TRUE; fence case added in S016 (`ap-setup-plane`) |
| ap-quadplane 140, 153; ap-vtol-anatomy 231, 325 | jerk, spin, oscillation: throttle zero, disarm | QSTABILIZE, 1–2 m | Yes: zero throttle → ground idle (air mode off by default); disarm by switch accepted, by stick refused while flying | `P:quadplane.cpp:1016-1025` `hold_stabilize()`, `P:AP_Arming_Plane.cpp:325-334` | TRUE (the vehicle drops) |
| ap-quadplane 140, 155; ap-vtol-modes 215, 360 | no 'Transition airspeed reached' or bank > 30°: QHOVER (then QLAND) | FBWA, transition; or QLAND/QRTL set by `Q_TRANS_FAIL_ACT` 1/2 | Yes, both are changes of position. With `Q_TRANS_FAIL_ACT` 0 the firmware only sends a message, so this abort is the only one. A stick above the middle makes QHOVER climb | [SW]; `P:quadplane.cpp:1552-1577`, `:1384`, `:1401-1409` | TRUE; detail added |
| ap-quadplane 150 | first RTL from a switch | FBWA/QHOVER | Yes | `P:RC_Channel_Plane.cpp:54`, [SW] | TRUE |
| ap-quadplane 150, 162; ap-vtol-modes 358 | failsafe and mode checks | ground, props off | – | – | BENCH |
| ap-ahrs-choice 217, 481 | set 2 (flow, VIO): finger on AltHold | Loiter; or LAND after an EKF failsafe | Yes: AltHold needs no horizontal position, height is from the baro (`EK3_SRC2_POSZ` 1, L368) and the EKF failsafe acts once | [SW]; `C:ekf_check.cpp` `failsafe_ekf_event()`; `C:mode.h` | TRUE |
| ap-missions 348 | mission ended in AUTO: switch to RTL | AUTO hover | Yes | [SW] | TRUE |
| ap-missions 134, 189 | motor failure only on an octo, per `ap-heavy` | – | S016, ap-heavy 119 | S005 | TRUE |
| ap-notify 296, 352; ap-outputs 218, 357; ap-osd-video 192; ap-quick-calib 104 | props off; do not take off; disarmed | bench | – | – | BENCH |
| ap-ekf 108; ap-logs 233; ap-missions 148 | none (SITL, logs) | – | – | – | no abort |
| ap-quick-firmware | none | – | – | – | no abort |
| ap-lua (4 aborts) | esc_temp_guard, guard flight "switch to LOITER", motor test, revert switch | – | – | step S005, A-100502 to A-100504 | FALSE, fixed in S005 (95a7b136); the guard still re-sends LAND every 0.5 s until its code change (A-100501, word, PR #235): the lesson says to stop it with an `RCx_OPTION = 316` switch first |
| ap-aux-tune | knob to the middle or `TUNE` off | – | – | step S005, A-100505 | FALSE, fixed in S005 (95a7b136) |

## Not checked

- Nothing was run. CompassMot can be checked in SITL: start it, raise the throttle, flip the arming switch, expect no change.
- What a receiver outputs on signal loss differs; one that sends a low throttle stops the motors, one that is silent or holds does not. Hence "can stay".
- "Accept" in the L424 text is the Mission Planner button; the firmware takes any COMMAND_ACK.
