# Aborts in the ArduPilot setup, failsafe and simulator lessons (step S016)

Checked 1 Jan 2027 on tree `7c02432e` (line numbers of `0b729d747`, English lines; RU and UK are EN + 2). Source: Copter-4.7.3 (`C:`) and Plane-4.7.3 (`P:`, for `ap-setup-plane`). Read, not run: nothing here was flown or run in a simulator. The FALSE rows were fixed in commit b05939ad4; `ap-sitl`, `ap-quick-prearm` and `ap-payload` needed no edit.

## Key lines

- **[SW]** `C:libraries/RC_Channel/RC_Channel.cpp:634-652` `debounce_completed()`: `if (switch_state.current_position == position)` → no action. Same code in Plane.
- **[AUX]** `C:ArduCopter/RC_Channel_Copter.cpp:159-175`: switch high sets the mode; low goes back to the mode switch, only if the vehicle is still in that mode.
- **[RF]** `C:ArduCopter/events.cpp:82-88` radio back: only a log entry and "Radio Failsafe Cleared", the mode stays; "user can … use flight mode switch".
- **[AV]** `C:libraries/AC_Avoidance/AC_Avoid.h:19` default = fence + proximity (3); `AC_Avoid.cpp:777` circle, `:409` ceiling (also AltHold, `mode_althold.cpp:84`); called in Loiter `AC_Loiter.cpp:379-388` and for GUIDED velocity `mode_guided.cpp:852`. ArduPilot's own fence test sets `AVOID_ENABLE` 0 first (`Tools/autotest/arducopter.py:2003-2008`, "enable fence, disable avoidance").
- **[DA]** `C:ArduCopter/AP_Arming_Copter.cpp:798-808`: in the air disarm is refused from the GCS and, in modes without manual throttle, from the stick; the switch (`RC_Channel.cpp:1049-1064`, AUXSWITCH) is never refused.

## Table

| Lesson, EN line | Abort as written | From which state | Does the firmware leave it | Source | Verdict |
|---|---|---|---|---|---|
| ap-companion 214, 398 | pilot takes over, "switches to LOITER" | GUIDED, velocity targets | Yes if GUIDED is a position of the same switch; **no** if GUIDED came from the GCS. The script stops by itself on any mode change (`companion_field.py:97, 108`) | [SW] | **FALSE**, fixed |
| ap-companion 405 | (result, not abort) velocity target flies to the boundary, then RTL | GUIDED | Stops ~2 m before it, stays in GUIDED | [AV] | **FALSE**, fixed |
| ap-companion 396, 397 | lower the baud rate; read PreArm | bench, props off | – | – | BENCH |
| ap-companion 383 | station switches to LOITER | GUIDED, SITL | Yes, by command, not by switch | run in the lesson | TRUE |
| ap-setup-plane 365, 572 | no CIRCLE in 3 s or toward people: transmitter on, FBWA, land | CIRCLE < 5 s; RTL > 5 s; or no change | CIRCLE: the old mode is restored by itself. RTL: **not** restored, a switch already on FBWA does nothing | `P:ArduPlane/events.cpp:243-252` (restore), `:255-267` (no restore), [SW]; `FS_LONG_TIMEOUT` 5 `P:Parameters.cpp:459` | **FALSE**, fixed |
| ap-setup-plane 337 | MANUAL: land by hand | MANUAL | no mode needed | – | TRUE |
| ap-setup-plane 338 | FBWA builds up a roll: MANUAL at once | FBWA from the switch | Yes, change of position | [SW] | TRUE |
| ap-setup-plane 340 | RTL goes wrong: MANUAL or FBWA | RTL from the switch | Yes. **Not** when the RTL comes from the fence: every change is refused | `P:ArduPlane/system.cpp:288-298`, `P:AC_Fence.cpp:38-40` | TRUE; fence case added (L285) |
| ap-setup-plane 569 | transmitter on and *move* the mode switch | RTL, ground, prop off | Yes, the right wording | [SW] | TRUE, BENCH |
| ap-setup-scratch 154, 355 | no mode change in 2 s: transmitter on, Loiter, land | Loiter hover, 5 m | Sticks work while nothing changed; if RTL starts late, a switch already on Loiter does **nothing** | [SW], [RF] | **FALSE**, fixed |
| ap-setup-scratch 359 | no battery RTL: AltHold, land | "a hover at 5 m", mode not named | Yes from Loiter; from AltHold no change of position | [SW] | **FALSE** when hovering in AltHold, fixed ("in Loiter") |
| ap-setup-scratch 154, 351, 374 | jerk or spin at liftoff: throttle zero, disarm | Stabilize | Yes: zero throttle → ground idle, stick or switch disarm accepted | `C:mode_stabilize.cpp:20-21`, [DA] | TRUE |
| ap-setup-scratch 154, 351 | toilet bowl in Loiter: AltHold, land | Loiter from the switch | Yes; AltHold needs no position. Also after an EKF LAND | [SW], `C:ekf_check.cpp` `failsafe_ekf_event()` (acts once) | TRUE |
| ap-setup-scratch 352 | QuikTune: switch low, land | Loiter, script tuning | Yes, all gains restored ("Tuning: reverted"); after "save" they stay | `C:AP_Scripting/applets/VTOL-quicktune.lua:538-548` | TRUE |
| ap-setup-scratch 352 | AutoTune instead (abort in `ap-tuning`) | AUTOTUNE | see S017 | – | TRUE |
| ap-setup-scratch 355; ap-safety-fs 149 | first RTL from `RCx_OPTION` 4 | RTL | Yes, switch low = back to the mode switch | [AUX] | TRUE |
| ap-setup-scratch 269 | Motor Emergency Stop, option 31 | any | Yes, all motors | `C:RC_Channel.cpp:1664-1678` | TRUE (in the air = a fall) |
| ap-setup-scratch 154, 346 | CompassMot: no abort named | motors at 50–75 %, props on | throttle zero only | S017, row CompassMot | **GAP**, one line added |
| ap-setup-scratch 247, 279, 284, 348 | `disarm`, zero throttle, transmitter off → disarm | ground, props off or SITL | Yes | `C:events.cpp:463-487` | BENCH |
| ap-safety-fs 131, 149 (RC loss) | transmitter on, *change the mode*, land by hand | Loiter or late RTL | Yes | [SW], [RF] | TRUE |
| ap-safety-fs 131, 149 (fence) | no RTL 2 m past the boundary: switch to LOITER | LOITER | The copter never gets there: it stops ~2 m before the fence. And the switch already stands on LOITER | [AV], [SW] | **FALSE** twice, fixed |
| ap-safety-fs 67, 145 | SITL: Loiter to the boundary → RTL, by altitude and radius | Loiter | No breach with the default `AVOID_ENABLE` | [AV] | **FALSE**, fixed |
| ap-heavy 96, 116 | jerk, spin, oscillation: throttle zero (and disarm) | STABILIZE, then ALT_HOLD, 2–3 m | STABILIZE yes. ALT_HOLD: zero throttle is a descent at up to 2.5 m/s (`PILOT_SPD_DN` 0 = `PILOT_SPD_UP`); motors stop only from the switch | `C:Attitude.cpp:102, 130`, `C:config.h:514`, [DA] | **FALSE** in ALT_HOLD, fixed |
| ap-heavy 118 | AutoTune switch low, land | AUTOTUNE | Yes | S017 | TRUE |
| ap-heavy 96, 119 | failure test: Scripting1 low, land | LOITER, one motor off | Yes, motor back within ~15 ms + one call | S005, section 2 | TRUE |
| ap-heavy 116 | clipping, throttle above 0.5: land | any | pilot action | – | TRUE |
| ap-intro 230, 243 | jerk or spin: throttle zero, disarm | STABILIZE, then ALT_HOLD | as ap-heavy; the stick disarm is refused in ALT_HOLD in the air | [DA] | **FALSE** in ALT_HOLD, fixed |
| ap-intro 230, 243 | oscillation: land | both | pilot action | – | TRUE |
| ap-intro 250 | LOITER without a fix is refused | STABILIZE | stays, message | `C:mode.cpp` `set_mode()` | TRUE |
| ap-sitl 178, 425 | no failsafe: stop; variant 2: disarm from the GCS or battery off | bench, props off, landed | Yes: GCS disarm is refused only in the air; the arm switch is dead without the transmitter, as written | [DA] | TRUE, BENCH |
| ap-sitl 368, 439 | – | SITL | – | – | no abort |
| ap-quick-prearm 86, 89–101 | disarm at once (switch, `disarm`, throttle down + yaw left) | board, props off, landed | Yes | [DA] | TRUE, BENCH |
| ap-payload 484 | load stuck or swinging: do not retry, land | altitude-hold mode, 2–3 m | pilot action, no mode | – | TRUE |

## Not checked

- Nothing was run. One SITL check is worth it: Loiter toward `FENCE_RADIUS` with `AVOID_ENABLE` 3 (expect a stop) and 2 (expect RTL).
- `ap-heavy`, `ap-quadplane`, `ap-vtol-anatomy` cut the motors on oscillation at 1–3 m, `ap-intro` and `ap-setup-scratch` say "land". Both work in the firmware; which one is right is a course decision, not changed here.
- The CompassMot abort itself is in step S017 (`ap-sensors`); here only one line in `ap-setup-scratch`.
