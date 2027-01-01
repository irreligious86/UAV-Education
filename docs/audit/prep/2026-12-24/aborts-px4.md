# Aborts in the PX4 and ROS 2 lessons (step S018)

Checked 1 Jan 2027 on tree `7c02432e` with steps S016 and S017 on top (line numbers of `0b729d747`, English lines; RU and UK are EN + 2). Source: PX4 v1.18.0 (`X:` = `src/modules/`) and, for `ros2-ardupilot` and `ros2-nav`, Copter-4.7.3 (`C:`). Read, not run: nothing here was flown or run in a simulator. The FALSE rows were fixed in commit 91180c0d9. `COM_RC_OVERRIDE` does not exist in 1.18; the stick takeover is `MAN_OVERRIDE_SPD` (default 1 /s, on).

## Key lines

- **[SW]** `X:manual_control/ManualControl.cpp:207-209` `if (switches.mode_slot != _previous_switches.mode_slot) evaluateModeSlot(...)`. Return, Hold and Offboard switches: `:232-260`, ON sets their mode, OFF goes back to the slot. After a signal loss the positions are only remembered (`:324-347`), nothing is sent while armed.
- **[TK]** Any change of the slot is a takeover from Hold, RTL, Land, Descend, also when the new mode is the one the pilot had before: `X:commander/Commander.cpp:2517-2524` (request passed along), `X:commander/failsafe/framework.cpp:510-517`. Works during the 5 s delay too.
- **[ST]** Sharp stick movement → Position, multicopter and VTOL in hover, in auto modes and Offboard: `X:commander/Commander.cpp:3131-3147`, `MAN_OVERRIDE_SPD` 1 (`X:manual_control/manual_control_params.yaml:43-52`). Not during `COM_FAIL_ACT_T` (`framework.cpp:503-507`, `commander_params.yaml:178`), not from a geofence Hold (`failsafe.cpp:108-112`), and **not after an Offboard loss with `COM_OBL_RC_ACT` 0**: the vehicle is then in Position, no auto or offboard flag (`X:commander/ModeUtil/control_mode.cpp:77-81`), the sticks fly it but do not cancel Offboard.
- **[OB]** Offboard loss changes only the action, the intended mode stays Offboard, so a returning stream puts it back: `X:commander/failsafe/failsafe.cpp:722-737`, `:700-704` (mode fallback, no clear condition).
- **[KL]** Kill: outputs go to the disarmed values at once, in any mode: `src/lib/mixer_module/mixer_module.cpp:491-496`; the switch works only while the transmitter (RC) is the active source (`ManualControl.cpp:204-206`); disarm after 5 s `Commander.cpp:849, 2491-2496`; released earlier, the motors run again (`:1871-1878`).
- **[DA]** Disarm by switch in the air is refused except in manual-thrust modes: `Commander.cpp:757-774`.
- **[AP]** Copter mode switch acts only on a change: `C:libraries/RC_Channel/RC_Channel.cpp:634-652`. No stick override in GUIDED. In LOITER the throttle stick is a climb rate, at the bottom = full descent: `C:ArduCopter/mode_loiter.cpp:96-97`, `C:ArduCopter/Attitude.cpp:94-102`.

## Table

| Lesson, EN line | Abort as written | From which state | Does the firmware leave it | Source | Verdict |
|---|---|---|---|---|---|
| px4-ros2 408 | Offboard drops out: "switches to Position at once" | Position fallback, intended Offboard; switch on Position since takeoff | **No**: no change of slot; sticks do not cancel Offboard either | [SW], [OB], [ST] | **FALSE**, fixed |
| px4-ros2 218, 408 | "the abort is a mode switch by the pilot" | Offboard set by the node | Only if the switch moves; a sharp stick works too | [SW], [ST] | **FALSE** as an instruction (which way is not said), fixed |
| px4-companion-jetson 276 | after any Offboard loss "first switch to Position" | as above | **No** | [SW], [OB] | **FALSE**, fixed |
| px4-companion-jetson 107 | stop criteria | bench, props off | – | – | BENCH |
| px4-camera-gimbal 324, 413 | leaves the leg, toward people: "switch to Position (or Return)" | Mission; started from QGC after a takeoff in Position the switch stands on Position | Position: **no** unless the slot changes; Return switch: yes; sharp stick: yes | [SW], [ST] | **FALSE**, fixed |
| px4-camera-gimbal 355, 405–412 | hands and cables clear | bench, props off | – | – | BENCH |
| ros2-app-arch 223, 380 | "switch to Position/LOITER" | Offboard / GUIDED set by the node after a hand takeoff in that same mode | **No** (PX4 sticks: yes in Offboard; ArduPilot: no) | [SW], [AP] | **FALSE**, fixed |
| ros2-ardupilot 124, 265 | "switch to LOITER" at wrong motion, no stop, `/ap/status` lost | GUIDED set by the `mode_switch` service, takeoff by the service; throttle stick still at the bottom | **No** if the switch stands on LOITER. If it does change: full descent with the stick at the bottom. RTL position: yes | [AP] | **FALSE**, fixed |
| ros2-nav 132, 328 | Loiter | GUIDED: the pilot took off in Loiter and *switched* to Guided; the bench check "the Loiter switch takes the vehicle out of Guided" is there | Yes, a change of position; the stick is in the middle after a hand takeoff | [AP] | TRUE |
| ros2-px4 81, 99 | pilot "holding the mode switch"; pass 3 of `px4-ros2` | Offboard set by the node | see px4-ros2 | [SW] | TRUE after the px4-ros2 fix (no mode is named here) |
| ros2-px4 122–124, ros2-basics, ros2-from-ros1 | none (SITL, no hardware) | – | – | – | no abort |
| px4-control 113, 119; px4-setup-scratch 118, 270; px4-setup-vtol 355, 490 | flip, jerk, oscillation: kill | any mode, 2–3 m | Yes, the vehicle drops | [KL] | TRUE |
| px4-control 119, 125; px4-rc-tuning 334, 442 | oscillation: land; knob to center | Position, Stabilized, Altitude | pilot action | – | TRUE |
| px4-control 122; px4-setup-scratch 272 | autotune: move roll or pitch stick, or change the mode | identification running | Yes: stick > 0.05 or another nav state aborts, gains not applied | `X:mc_autotune_attitude_control/mc_autotune_attitude_control.cpp:453-468` | TRUE |
| px4-setup-scratch 118, 271; px4-safety-return 268, 336 | Return by switch, back "with the mode switch"; transmitter on and "mode change", or Land | RTL from the switch; failsafe Hold or RTL | Yes: the text says *change*; Return switch off also returns to the slot. If nothing happened after the signal loss the vehicle is still in Position and the sticks fly it | [SW], [TK] | TRUE; optional detail not added |
| px4-safety-return 304 | geofence Hold: exit by changing the mode, sticks do not take over | Hold from `GF_ACTION` 2 | Yes | [TK], `failsafe.cpp:108-112` | TRUE |
| px4-safety-return 335; px4-rc-tuning 469, 477, 519; px4-outputs-servos 279, 375 | kill stops at once, released within 5 s the motors run again, then disarm | armed, props off | Yes | [KL] | TRUE |
| px4-rc-tuning 476 | "disarm" by switch in the air is refused, but not in Stabilized | airborne | Yes | [DA] | TRUE |
| px4-setup-vtol 490 | flip the transition switch back to MC, then Position and land | transition to FW | Yes, a change of the switch position | `ManualControl.cpp:287-294`, `X:vtol_att_control/vtol_att_control_main.cpp:122-131` | TRUE |
| px4-setup-scratch 268; px4-setup-vtol 484–486; px4-rc-tuning 436–441; px4-hardware-peripherals 435–438; px4-outputs-servos 347–356; px4-console-params 389, 433 | props off, motor order, failsafe on the bench | bench | – | – | BENCH |
| px4-hardware-peripherals 471 | failsafe light: "be ready to take over" | – | no action named | – | no abort |
| px4-intro, px4-architecture, px4-logs, px4-setup-scratch 173–222 | none (SITL) | – | – | – | no abort |

## Not checked

- Nothing was run. In SITL the switch can be checked only with an RC source: QGC's virtual joystick sends no switches (`ManualControl.cpp:204-206` reads them only from RC).
- Versions before 1.18 (`COM_RC_OVERRIDE` bit 1 off by default = no stick takeover in Offboard) were not read; the lessons are on 1.18, `ros2-px4` containers on 1.16, SITL only.
- Optional detail not added: `px4-safety-return` L336 and `px4-setup-scratch` L271 say "change the mode", which is right; "move the switch, also if it stands on Position" could be added later.
