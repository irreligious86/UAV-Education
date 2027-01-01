# Aborts in the INAV lessons and in `content/design` (step S015)

Checked 1 Jan 2027 on tree `2099dd68` (line numbers of `0b729d747`, English lines; RU and UK are EN + 2). Source: INAV 9.1.0 (`N:` = `src/main/` at tag `9.1.0`) for `content/inav`; `content/design` flies ArduPilot (FBWA, AltHold, Loiter), so its source is Plane-4.7.3 and Copter-4.7.3. Read, not run: nothing here was flown or run in a simulator. The FALSE rows of `inav-setup-wing`, `inav-wing`, `inav-geozones-landing` were fixed by step S001, those of `inav-intro`, `inav-gps`, `inav-setup-scratch` step 10 by step S004. The other FALSE and GAP rows are fixed in the same pull request as this file (edits S, I, T, A, B; edit W adds a detail to a true abort; register A-101501 to A-101505).

## Key lines

- **[NAV]** `N:navigation/navigation.c:4506-4691` `selectNavEventFromBoxModeInput()`: a navigation mode ends only when its own box goes off; BOXANGLE is not read. Order: failsafe, launch, geozone, RTH, then MANUAL, then WP, POSHOLD, CRUISE, ALTHOLD.
- **[FS]** `N:flight/failsafe.c:408, 496, 514, 551`: every failsafe procedure ends only with the link back **and** roll + pitch + yaw moved by `failsafe_stick_threshold` (50 µs); `N:fc/rc_controls.c:233` disarm by switch only with `!failsafeIsActive()`.

## Table

| Lesson, EN line | Abort as written | From which state | Does the firmware leave it | Source | Verdict |
|---|---|---|---|---|---|
| inav-sensors-extra 95, 278, 350, 392 | finger on the SURFACE switch, turn SURFACE off | ALTHOLD (or POSHOLD) with SURFACE, AGL lost, sinking | **No.** The flag `isTerrainFollowEnabled` is written only by `resetAltitudeController()`, for ALTHOLD in `…ALTHOLD_INITIALIZE`. In `ALTHOLD_IN_PROGRESS` the event SWITCH_TO_ALTHOLD has no entry (= `NAV_STATE_UNDEFINED`, ignored), so INITIALIZE is not run again; POSHOLD the same | `N:navigation/navigation.c:413-422, 449-462, 1298-1306, 1328-1336, 2650, 3694-3697`; `navigation_private.h:262`; descent `navigation_multicopter.c:124-146` | **FALSE**, fixed (edit S, A-101501) |
| inav-ipf 178, 183, 210, 243, 245, 247 | reset switch is the abort | RTH held by `Override RC Channel` from the latch, voltage still low, > 50 m | **No**, until the set condition is false: `if (operandA) return true;` stands before `if (operandB) return false;`. RTH then wins over MANUAL and ANGLE | `N:programming/logic_condition.c:165-177, 423-428, 1112-1114`; [NAV] | **FALSE**, fixed (edit I, A-101502) |
| inav-mc-tuning 247, 337, 376; quiz explanation (POSHOLD spiral) | oscillation, drift, toilet bowl: ANGLE, land | ALTHOLD or POSHOLD at 5–10 m | **No**, if only ANGLE is switched on; yes if the switch also turns the navigation box off | [NAV] | **FALSE**, fixed (edit T, A-101503) |
| inav-adjustments 239, 322 | step back, ANGLE or MANUAL, land | wing in CRUISE; multirotor in a hover | Wing: MANUAL yes; ANGLE yes with ANGLE / CRUISE / RTH on one switch. Multirotor: ANGLE does not end ALTHOLD or POSHOLD, and there is no MANUAL box at all | [NAV]; `N:fc/fc_msp_box.c:264-267` | **FALSE** for a multirotor, fixed (edit A, A-101504) |
| inav-blackbox 314 | radio on, disarm if still armed | bench, props off, failsafe active, motors may spin | **No**: the arming switch is ignored until a stick is moved | [FS] | **FALSE** (bench), fixed (edit B, A-101505) |
| inav-setup-scratch 271 (missed by S004) | radio off while armed; no ending is given | the same | the same | [FS] | **GAP** (bench), fixed (edit B, A-101505) |
| inav-blackbox 283 | RTH toward people: NAV RTH switch off; failsafe RTH: link back and sticks | RTH, failsafe RTH | Yes | [NAV], [FS] | TRUE |
| inav-missions 103, 157 | NAV WP off, take control | mission in progress, also in its RTH-landing item | Yes: all WP states have SWITCH_TO_IDLE. MANUAL alone also ends it, but with NAV WP still on, RTH starts when MANUAL goes off | `N:navigation/navigation.c:785-909`; `4610-4633` (`wpRthFallbackIsActive`) | TRUE; detail added (edit W) |
| inav-mixer-vtol 257, 342 | back to the hover profile | transition in ANGLE or ACRO, no navigation mode | Yes, at once; refused only with a navigation mode, during sensor calibration and in failsafe. The lesson names the navigation case | `N:flight/mixer_profile.c:208-213, 236, 245` | TRUE |
| inav-mixer-vtol 342 | motor in a wrong switch state, buzz, reboot | bench, props off | – | – | BENCH |
| inav-setup-scratch 275 | hover abort: land (or disarm) in ANGLE | ANGLE, 1–2 m | pilot action | – | TRUE |
| inav-setup-wing 258 | leave SERVO AUTOTRIM on or off | ANGLE | switch off before disarm restores the old centers | `N:flight/servos.c:520` | TRUE |
| inav-setup-wing 259, inav-wing 118 | AUTO TUNE off, fly in MANUAL or ANGLE | AUTO TUNE over ANGLE or ACRO | Yes, switch read every loop. The gains tuned so far stay in RAM | `N:flight/pid_autotune.c:132-149` | TRUE |
| inav-setup-wing 89, 192, 257, 260; inav-wing 92, 103, 107, 109; inav-geozones-landing (10 places) | MANUAL, throttle zero | autolaunch, RTH, zone action | – | S001 | FALSE on `0b729d747`, fixed by S001 (#229, #230) |
| inav-intro 182, 195, 213, 214; inav-gps 124, 155; inav-setup-scratch 93, 283 | ANGLE | ALTHOLD, POSHOLD, RTH, failsafe RTH | – | S004 | FALSE on `0b729d747`, fixed by S004 (#233) |
| inav-telemetry-gcs 367 | switch off, channel returns to the radio | MSP override, props off | Yes | `N:rx/rx.c:513, 534` | TRUE (BENCH) |
| inav-cli-backup, inav-osd-hd, inav-led-pinio-beeper, inav-setup-scratch 128, 265, inav-intro 187 | props off | bench | – | – | BENCH |
| aero-stability 88, 212 | throttle zero, land straight ahead | FBWA after a hand launch | Yes: in FBWA the throttle is the stick. Not in AUTO or TAKEOFF, which the lesson does not use | `ArduPlane/mode_fbwa.cpp:39-45` | TRUE |
| aero-wing 142, 278 | throttle, stick forward | FBWA, stall | Yes: pitch demand and throttle come from the sticks | `mode_fbwa.cpp:7-20, 39-45` | TRUE |
| ctl-allocation 88, 318 | land on drift or motor > 90 % | hover 1–2 m, Stabilize | pilot action | – | TRUE |
| ctl-allocation 315–317 | motor test | props off, smoke stopper | – | – | BENCH |
| des-sizing 107, 258 | land at once on drift, yaw, oscillation, battery warning | AltHold or Loiter | Yes: `BATT_FS_LOW_ACT` 0 by default only warns. With another value set the mode has already changed; the way out of that mode is step S016 | `AP_BattMonitor_Params.cpp:153` | TRUE |
| des-thrust-stand 90, 478, 479 | ESC power switch; PC silent → throttle 0, disarm | run on the stand | Yes: 500 ms timeout in the main loop, tested in the lesson (589 ms worst); the switch needs no firmware | lesson L333, 378 | TRUE / BENCH |
| inav-missions other steps, inav-ipf 222 | – | SITL, props off | – | – | no abort |

## Not run

- SURFACE: on hardware with props off, ALTHOLD + SURFACE armed, SURFACE off: the OSD keeps the surface state; in INAV SITL only with a simulated rangefinder.
- IPF: the sixth row of the truth table in the lesson is the test; it runs in INAV SITL with GVARs.
