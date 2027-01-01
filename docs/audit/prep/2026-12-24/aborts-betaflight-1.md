# Aborts in the Betaflight setup and failsafe lessons (step S013)

Checked 30 Dec 2026 on tree `0b729d747`, source lines re-read 1 Jan 2027 from raw files at the tags. Source: Betaflight 2025.12.5 (`N:` = `src/main/` at tag `2025.12.5`) and 4.5.3 (`O:` = `src/main/` at tag `4.5.3`), read, not run. Lesson lines are English lines on `0b729d747`; RU and UK are EN + 2. FALSE and GAP rows are fixed in the same pull request as this file (edits F, R, G, M, X, J, L; register A-101301 to A-101305).

Key lines:
- **[SW]** `N:fc/rc_controls.c:183-201` (`O:` 172-188): disarm by switch works in every mode, also with the FAILSAFE switch on; needs more than 3 ticks. Not possible while the link is really lost, and in GPS Rescue after a real loss not until the rescue has ended: in Stage 2 an AUX channel on `h` (default) returns the last value, not the current one (`N:rx/rx.c:722-725, 642-647`; `O:rx/rx.c:715-718, 635-640`).
- **[FS]** `N:flight/failsafe.c`: AUTO-LAND ends as soon as the switch is released (`:349-352`); GPS Rescue started by the switch ends on release, started by a real loss only with the link back 0.5 s **and** a stick ≥ 30 % (`:368-375`, `:80`; `N:fc/core.c:743-751`). `O:` the same, one line up.

## Table

| Lesson, EN line | Abort as written | From which state | Does the firmware leave it | Source | Verdict |
|---|---|---|---|---|---|
| bf-failsafe 83, 139, 177, 180, 181 | no reaction within 2 × `failsafe_delay`: release the switch, take control, or disarm | Stage 1 by switch, 5–10 m | Released, control is back at once, but the throttle has been at 885 µs since the first moment, so the aircraft is down before the time limit | `N:rx/rx.c:158, 625-635, 727-731`; `O:rx/rx.c:612-629, 721-724`; `N:target/common_defaults_post.h:67` | **FALSE** → F |
| the same | the same | Stage 2, AUTO-LAND | Yes: release or disarm. Control returns with the throttle wherever the stick is; with a baro the sink is 5–7 m/s, not 1 | [FS], [SW]; `N:flight/alt_hold_multirotor.c`, `altHoldUpdateTargetAltitude()`; `N:pg/alt_hold_multirotor.c:38` | TRUE; no time → F |
| bf-failsafe 179 | release, control returns | bench, armed | Yes, but only if the throttle was above `min_check` in the last 10 s; armed with the throttle at zero, the firmware disarms instead (`throttleLowPeriod` = 0) | `N:flight/failsafe.c:267-298, 308` | TRUE; detail → F |
| bf-failsafe 181 | after touchdown: release, disarm | Stage 2 on the ground | Yes | [SW] | TRUE |
| bf-setup-scratch 114, 369 | GPS Rescue from a switch, aborts per `f-safety` | Stage 1, then Rescue, 30–50 m | Yes, on release. The same zero throttle for 1.5 s first (up to 11 m) | [FS]; `N:rx/rx.c:727-731` | TRUE; detail → R |
| f-safety 157 (same class, not in the plan) | switch the transmitter on and change mode, or disarm | GPS Rescue after a real link loss | **No**: neither switch is read until a stick is moved ≥ 30 %; then the rescue ends and both work. AUTO-LAND ends by itself 0.5 s after the link is back | [FS], [SW] | **FALSE** for Rescue → G |
| bf-setup-scratch 114, 378; bf-arming-safety 177, 421 | disarm at once on a roll, a spin, RUNAWAY | ANGLE, ground or < 0.5 m | Yes, by switch | [SW] | TRUE |
| bf-setup-scratch 378–384 | land | hover | pilot action | – | TRUE |
| bf-setup-scratch 355; bf-arming-safety 417 | none | motors spinning from the sliders, props off | The value stays until a new one, CLI exit or a reboot: no timeout, the arming switch does nothing (`motor[i] = motor_disarmed[i]` while disarmed). USB or app hung: only the battery | `N:msp/msp.c:2927-2931`, `N:flight/mixer.c:485-489`, `N:cli/cli.c:6915`; `O:msp/msp.c:2902-2906`, `O:cli/cli.c:3587` | **GAP** (bench) → M |
| bf-setup-scratch 357 | disconnect the battery | ESC calibration, props off | – | – | BENCH |
| bf-setup-scratch 365; bf-arming-safety 402–419; bf-gps-setup 536–540; bf-led-buzzer 244, 403–412; bf-servos-pwm 166, 299–308 | remove power, disarm, switch off | bench, props off | – | – | BENCH |
| bf-gps-setup 170, 541 | turn back, land | manual flight, Rescue off | pilot action | – | TRUE |
| bf-features-tour 233, 563, 566 | disarm; three bursts, then walk | turtle | Yes: disarm stops the motors and restores the direction. Turtle switch off while armed: 2025.12 disarms (`crashflip_auto_rearm` OFF; in a RACE_PRO build it is ON and the motors go straight to forward), 4.5 changes nothing until the disarm. The order in the lesson (disarm, turtle off, ARM) is right for both | `N:fc/core.c:286-303, 529-536`, `N:flight/mixer_init.c:63-69`; `O:fc/core.c:437-474` | TRUE |
| bf-features-tour 561 | ARM off stops the motors | 3D, bench | Yes | [SW] | TRUE (BENCH) |
| bf-features-tour 568 | "Abort: a tumble, creeping, no LAUNCH", no action; "disarm if it tumbles" further up | launch control waiting or leaving | Disarm works in both states; the LAUNCH CONTROL switch off does not end a waiting launch | [SW]; `N:fc/core.c:597-600, 920-938, 1426-1429` | TRUE; action missing → L |
| bf-features-tour 233, 570 | throttle up, land, disarm | drop from 40 m | pilot action | – | TRUE |
| bf-adjustments 174, 337 | selector to "nothing", land, no saving | hover, value changed | Stops further steps only; the changed value stays in RAM until a reboot, the oscillation goes on. "No saving" is right: a changed config is not written by the flight statistics either | `N:fc/rc_adjustments.c:775, 790-794`; `N:fc/stats.c:74` | TRUE; detail → J |
| bf-servos-pwm 166, 310 | picture shakes, 5 V sag: abort | ANGLE hover 1–2 m | pilot action (land) | – | TRUE |

Edit letters: F bf-failsafe step 4; R bf-setup-scratch GPS Rescue; G f-safety stage 4; M motor sliders; X `aux` and `adjrange` overwrite the student's slots; J bf-adjustments abort; L launch control abort.
