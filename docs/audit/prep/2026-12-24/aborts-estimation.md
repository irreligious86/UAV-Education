# Aborts in the estimation and navigation lessons (step S019)

Checked 1 Jan 2027 on tree `199a40a9` (line numbers of `a1d89d620`, English lines; RU and UK are EN + 2). Source: Copter-4.7.3, paths from the repository root, `A:` = `ArduCopter/`, `L:` = `libraries/`. Read, not run: nothing here was flown or run in a simulator. The FALSE rows were fixed in commit a1d89d620, the corrections after review round 1 in c7828f0d7; the line numbers are the same in both.

## Key lines

- **[ST]** Surface tracking runs in AltHold as in Loiter, PosHold, Circle, Sport, FlowHold, ZigZag and the Auto loiter-to-altitude leg: `update_surface_offset()` at `A:mode_althold.cpp:88`, `mode_loiter.cpp:170`, `mode_poshold.cpp:206`, `mode_circle.cpp:123`, `mode_sport.cpp:112`, `mode_flowhold.cpp:312`, `mode_zigzag.cpp:363`, `mode_auto.cpp:1239`. On by default: `SURFTRAK_MODE` = GROUND, `A:Parameters.cpp:887`. `A:mode_stabilize.cpp:10-61` has no such call and no height controller.
- **[RF]** It acts only while the downward rangefinder is enabled and healthy (status Good and 3 valid readings, `L:AP_SurfaceDistance/AP_SurfaceDistance.cpp:65-66, 196-199`) and no glitch is being counted (`A:surface_tracking.cpp:14`). Without good data for 1 s the offset goes back to the EKF height (`:39-43`, `A:config.h:78`). A step of 2 m or more is a glitch and is taken over after 3 samples without moving the target (`AP_SurfaceDistance.cpp:80-96`, `surface_tracking.cpp:28-32`). So a wrong reading with status Good that creeps or steps by less than 2 m is followed.
- **[TS]** In Stabilize the throttle stick is thrust, the middle is about the learned hover thrust: `A:mode.cpp:975-1000`, `A:mode_stabilize.cpp:60`. It is learned only in a hover in modes without manual throttle: `A:Attitude.cpp:32-67`.
- **[SW]** The mode switch acts only when its position changes and stays 200 ms: `L:RC_Channel/RC_Channel.cpp:634-657`, `:64`. It is not read without valid RC input: `L:RC_Channel/RC_Channels.cpp:232-237`, `A:RC_Channel_Copter.cpp:45-54`.
- **[MC]** AltHold and Stabilize need no position (`A:mode.h:508-509, 1732-1733`) and can be entered from Land, Loiter, RTL and during an EKF failsafe. Loiter and PosHold cannot: "requires position", `A:mode.cpp:391-396`, `position_ok()` is false while the EKF failsafe is on, `A:system.cpp:221-230`. Exception: from Stabilize AltHold is refused without a height estimate ("need alt estimate", `A:mode.cpp:400-406`); no abort here depends on it.
- **[LD]** In Land the throttle stick is ignored unless `PILOT_THR_BHV` bit 1 is set (default 0, `A:Parameters.cpp:58`; `A:mode_land.cpp:157`, `A:mode.cpp:792`). Roll and pitch steer, `LAND_REPOSITION` 1 by default (`A:config.h:325`, `mode_land.cpp:163`, `mode.cpp:800`). Nothing makes Land give the mode back by itself.
- **[EK]** EKF failsafe with `FS_EKF_ACTION` 1 or 2 changes the mode only if the mode needs position: `A:ekf_check.cpp:190-195`; the action runs once per event (`:65, :79-89`), a later switch change is not overridden. **Without an EKF origin the check returns at once**, no message and no failsafe: `:34-39`. Without GPS only an external origin (GCS, script, beacons) sets it: `L:AP_NavEKF3/AP_NavEKF3_Control.cpp:686-696`.
- **[VZ]** `EK3_SRC1_VELZ` is GPS by default (`L:AP_NavEKF/AP_NavEKF_Source.cpp:53`) and the GPS vertical speed is fused while the source is GPS: `L:AP_NavEKF3/AP_NavEKF3_Measurements.cpp:650`, `AP_NavEKF3_PosVelFusion.cpp:558`. So the AltHold height is not fully free of GPS.

## Table

| Lesson, EN line | Abort as written | From which state | Does the firmware leave it | Source | Verdict |
|---|---|---|---|---|---|
| nav-terrain 85, 151 | `SAlt` off by more than 5 m from the eye: "AltHold and return" | Loiter with surface tracking, rangefinder status Good but wrong | **No**: the mode changes, the height still follows the same rangefinder | [ST], [RF] | **FALSE**, fixed: Stabilize, stick in the middle first |
| nav-terrain 85, 151 | rangefinder status not 4 for 2 s, any `Failsafe`, below 10 m: the same | Loiter; RTL or Land after a failsafe; BRAKE from the applet (`copter_terrain_brake.lua`, acts only in Loiter) | AltHold would leave it (tracking is released after 1 s); Stabilize also does, from every one of these states. Climbing *before* the switch works only in Loiter: BRAKE holds climb rate 0 (`A:mode_brake.cpp:61`), RTL has no climb input, Land ignores the throttle stick ([LD]) | [RF], [SW], [MC], [LD] | TRUE; now one action for all signs. The first fix said "climb first", **FALSE** in BRAKE, RTL and Land, corrected: switch at once, climb in Stabilize |
| nav-terrain 150 | bench, hand-held rangefinder | props off | – | bench | BENCH |
| nav-terrain 87–146 | none (SITL) | – | – | – | no abort |
| nav-resilience 122 (card 108) | "abort and land by hand at once if the vehicle changes mode by itself" | Land from the radio, battery or GCS failsafe (or `FS_EKF_ACTION` 3); the switch stands on AltHold or Stabilize since takeoff | **No** if the switch is not moved; the throttle stick does nothing in Land | [SW], [LD] | **FALSE** as an instruction (how is not said), fixed: stick in the middle, switch to the other of the two modes |
| nav-resilience 122 | the height source in AltHold at a site with bad GPS | AltHold | AltHold is not free of GPS with the default `VELZ` 3 | [VZ] | **FALSE** (absent), fixed: Stabilize if the height moves by itself |
| nav-resilience 154 | wrong data with a good fix: "land in AltHold" | Loiter | Leaves the position loop; the height still takes the GPS vertical speed | [MC], [VZ] | **FALSE** in part, fixed: Stabilize if the height moves |
| nav-resilience 122 (end), 108 | from Loiter to AltHold on an EKF message | Loiter, or Land already set by the EKF failsafe; the switch stands on Loiter | Yes, a change of position, AltHold needs no position | [SW], [MC], [EK] | TRUE |
| nav-resilience 52, 53, 132 | over a field AltHold and a manual landing; Stabilize/AltHold on a switch | position loss in Loiter | Yes | [MC], [EK] | TRUE (default action is Land, then a switch change) |
| nav-resilience 110–120 | none (SITL) | – | – | – | no abort |
| est-alt-sources 108 (card 102) | AltHold with a rangefinder over grass, height jumps or climbs: "land" | AltHold | **No**: landing in AltHold keeps the rangefinder in the height loop | [ST], [RF] | **FALSE**, fixed: Stabilize, then land |
| est-alt-sources 105 (card 102) | hover at 2 m, the height pumps: "land" | AltHold or Stabilize, rangefinder mounted | In AltHold as above | [ST] | **FALSE** in AltHold, fixed by reference to step 2 |
| est-alt-sources 120 | drift, wobbling: AltHold and land | Loiter on flow, switch on Loiter; or Land from the EKF failsafe | Yes, needs no position | [SW], [MC] | TRUE |
| est-alt-sources 120 | "an EKF variance message" as the sign | Loiter without GPS, no origin step in this lesson | **The message and the failsafe never come** without an origin | [EK] | **FALSE**, fixed: set the origin before arming, after the whole Land list (`FS_DR_ENABLE` 2 = RTL by default, 1 = Land: `A:Parameters.cpp:893-895`, `A:Copter.h:599-608`) |
| est-alt-sources 120 | height jumps, "`POSZ = 2`": Stabilize | AltHold or Loiter | Yes; but it happens with `POSZ` 1 too, and the stick may be low after a started landing | [ST], [TS] | TRUE, condition corrected, stick added |
| est-alt-sources 110–111 | none (SITL) | – | – | – | no abort |
| est-alt-sources 75–83 | INAV SURFACE and POSHOLD | theory, no flight step | – | – | no abort |
| nav-indoor 298 | flow: drift, wobbling, `EKF variance`: AltHold and land; height runs away: Stabilize | Loiter on flow, `POSZ` 1, origin set in item 3 | Yes, both | [SW], [MC], [EK] | TRUE; the reason was wrong (AltHold also uses the rangefinder, [ST]), corrected; stick added |
| nav-indoor 306 | UWB: AltHold with `POSZ` 1, Stabilize with `POSZ` 4 | Loiter on beacons | Yes | [SW], [MC]; beacon height `L:AP_NavEKF3/AP_NavEKF3_PosVelFusion.cpp:1203-1287` | TRUE; stick added |
| nav-indoor 307 | mocap: Stabilize, not AltHold, stick near the middle | AltHold, Loiter, Guided | Yes, a change of position | [SW], [TS] | TRUE |
| nav-indoor 141 (card), 346 | the same in short | as above | Yes | as above | TRUE; "or when the rangefinder is wrong" added at 346 |
| nav-indoor 323 | spiral after takeoff: Stabilize and land | Loiter, or Guided after a takeoff with the stick at the bottom | Yes, but with the stick at the bottom the thrust is zero and the vehicle drops | [TS] | TRUE as a mode, **dangerous stick**, fixed |
| nav-indoor 281–291 | radio, battery, fence actions = Land | Loiter on flow, beacons or pose | Yes: the values are Land | `A:defines.h:122, 134`, `L:AC_Fence/AC_Fence.h:34` | TRUE |
| nav-indoor 295–297 | calibration, hand walk | props off | – | bench | BENCH |
| nav-indoor 143–278 | none (SITL) | – | – | – | no abort |
| est-gnss 407 (card 153) | comparison flight in Loiter near a wall: **no abort named** | Loiter with a jumping GPS | AltHold by the switch leaves the position loop | [SW], [MC], [VZ] | **FALSE** (absent), fixed: finger on AltHold, Stabilize if the height moves |
| est-gnss 155–406 | none (calculation, SITL, ground without props) | – | – | bench | BENCH |
| est-sensors 65 | CompassMot with props on: **no stop named** | compassmot running | Only the throttle stick at zero (or Accept in the GCS, as in `ap-sensors`); the loop reads the radio but runs no switches | `A:compassmot.cpp:135-151` | **FALSE** (absent), fixed |
| est-sensors 97–120 | none, motors not started | bench | – | bench | BENCH |
| est-attitude 130, 349 | drifts or oscillates: land | Angle (Betaflight) or Stabilize, flown by hand | pilot action, no sensor mode to leave | [TS] | TRUE |
| est-attitude 386 | horizon off by 5° on the ground: stop | ground | – | bench | BENCH |
| est-kalman 158 | none (no hardware) | – | – | – | no abort |
| nav-rtk 190, 327–331 | none, props off on every step | bench and cart | – | bench | BENCH |

## Leads

- **nav-terrain, AltHold for a wrong rangefinder is false:** confirmed for a wrong reading with status Good. For a rangefinder that is out of range or silent AltHold would work, the offset is dropped after 1 s.
- **nav-resilience, a switch already on AltHold does nothing after a failsafe Land:** confirmed, [SW] and [LD].

## Not checked

- Nothing was run. How far a wrong rangefinder carries the vehicle in AltHold was not measured.
- `compassmot` was not run; the Accept path is taken from `ap-sensors`, only the loop condition was read.
- A drift "with centered sticks" (est-alt-sources 105, est-attitude 349) is normal in wind without a position hold; it is a needlessly strict sign, not a false abort, and was left.
