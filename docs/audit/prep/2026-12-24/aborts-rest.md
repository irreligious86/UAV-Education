# Aborts in the foundation, electronics, radio and tools lessons (step S021)

Checked 1 Jan 2027 on tree `199a40a9` (English line numbers, the same before and after the edits; RU and UK are EN + 2). Folders `content/foundation`, `electronics`, `link`, `tools`. Sources: Copter-4.7.3 (`C:`), PX4 v1.18.0 (`X:` = `src/modules/`), Betaflight 2025.12.5 (`N:` = `src/main/`) and 4.5.3 (`O:`), INAV 9.1.0 (`I:` = `src/main/`). Read, not run: nothing here was flown, put on a bench or run in a simulator. The FALSE and GAP rows marked "fixed" were fixed in commit f6ce4c9a7; the wording after review, and `f-safety`, in e42538466 and f8097cb27. Verdicts: TRUE, BENCH (power off is enough, no firmware involved), **FALSE**, **GAP** (something dangerous runs and nothing that stops it is named).

## Key lines

- **[CM]** CompassMot: `C:ArduCopter/compassmot.cpp:135-240`, a loop of its own that calls only `read_radio()` (`:146`), passes the throttle stick straight to the motors (`:151`) and ends only on an ACK from the ground station, an unhealthy compass or `motors->armed()` false (`:135`). The arming and emergency-stop switches are read by the scheduler task `read_aux_all` (`C:ArduCopter/Copter.cpp:161`), which does not run meanwhile. The throttle failsafe is off (`:105`), so on signal loss `read_radio()` just returns and the last throttle stays (`C:ArduCopter/radio.cpp:121-124`).
- **[DA]** PX4 refuses a disarm while not landed, except a stick, switch or button disarm in a manual-thrust mode of a multicopter: `X:commander/Commander.cpp:757-774`. Altitude and Position control the climb rate, Stabilized and Acro do not. "Landed" needs the thrust near minimum: `X:land_detector/MulticopterLandDetector.cpp:267-314`.
- **[KL]** PX4 kill: no condition on mode or landing, `X:commander/Commander.cpp:1881-1898`; outputs go to the disarmed values, `src/lib/mixer_module/mixer_module.cpp:491-496`; released within 5 s the motors run again (`X:commander/Commander.cpp:1871-1878`), then disarm (`:849, 2491-2496`). Not assigned by default: `RC_MAP_KILL_SW` 0, `X:rc_update/params.yaml:1310-1325`. Read only while the transmitter is the active source: `X:manual_control/ManualControl.cpp:203-204, 262-269`.
- **[AD]** Copter: the arm switch is never refused (`C:libraries/RC_Channel/RC_Channel.cpp:1049-1063`), only a ground station, and the stick in modes without manual throttle: `C:ArduCopter/AP_Arming_Copter.cpp:798-808`.
- **[BD]** Betaflight: arm switch off disarms in every mode while the link is there: `N:fc/rc_controls.c:183-199`, `O:` 172-188. INAV: `I:fc/rc_controls.c:233-238`, not during an active failsafe.
- **[MT]** Motors tab: the slider value goes to `motor_disarmed[]` and stays there, no timeout: `N:msp/msp.c:2927-2931`, `N:flight/mixer.c:485-489`; `O:msp/msp.c:2902-2906`, `O:flight/mixer.c:420-425`; INAV `I:fc/fc_msp.c:2296-2304`, `I:flight/mixer.c:503-506`. While disarmed the arm switch changes nothing. ArduPilot Motor Test ends by its own timeout: `C:ArduCopter/motor_test.cpp:28-48, 185`; PX4 after at most 3 s: `X:commander/Commander.cpp:1826-1829`.
- **[SW]** Copter and PX4: only a change of the switch position sets a mode. Copter `C:libraries/RC_Channel/RC_Channel.cpp:634-652`, the new position must hold for 200 ms (`:64`), radio back leaves the failsafe mode as it is `C:ArduCopter/events.cpp:82-88`; PX4 `X:manual_control/ManualControl.cpp:207-209`, a change is a takeover `X:commander/failsafe/framework.cpp:510-517`. Betaflight and INAV read the position on every update, no movement needed: `updateActivatedModes()` `N:fc/rc_modes.c:139`, called from `N:fc/core.c:1011`; `O:fc/core.c:957`; `I:fc/fc_core.c:670`.
- **[FS]** After a real signal loss the return ends only with the link back and a stick moved: Betaflight GPS Rescue `N:flight/failsafe.c:368-375`, 30 % `:80`, roll, pitch or yaw `N:fc/core.c:743-751` (`O:flight/failsafe.c:367-374`); INAV `I:flight/failsafe.c:513-518, 550-554`.

## Leads from the task

| Lead | Result |
|---|---|
| el-emi: in CompassMot disarm is not read, only zero throttle stops the motors | Confirmed, [CM]. Accept in the ground station also ends it. Fixed with the wording of `ap-sensors` (29e610ad4) |
| PX4 refuses a disarm when not landed except in Stabilized, Acro and Manual: el-measure, el-redundancy, ops-weather | Confirmed, [DA]. All three fixed: the kill switch on PX4, which works in every mode [KL] |
| el-battery-packs: a discharge with nothing named to stop it | Confirmed: "the discharge stops at once", no action named; the same for the charge. Fixed |

## Table

| Lesson, EN line | Abort as written | From which state | Does it work | Source | Verdict |
|---|---|---|---|---|---|
| el-emi 92, 98 | CompassMot: throttle to zero and disarm | CompassMot, props on, clamped | Zero throttle: yes. Disarm: **no** | [CM] | **FALSE**, fixed |
| el-emi 92, 98 | hover: land if the heading drifts or it circles | Loiter with a bad compass | The descent works, the circle goes on | AltHold needs no position: `C:ArduCopter/mode.h:498-509` | **GAP**, fixed: AltHold, then land |
| el-measure 142, 155 | stand: disarm | props on, clamped, throttle up | ArduPilot, Betaflight, INAV: yes. PX4 in Altitude and Position: **no**. Throttle from a Motors tab slider: **no** | [DA], [AD], [BD], [MT] | **FALSE**, fixed |
| el-measure 253 | punch: back to hover, land | manual flight | pilot action | – | TRUE |
| el-measure 262–265 | hot wires, uncommanded current: disconnect the battery | bench, props off | Yes | power off | BENCH |
| el-redundancy 82, 108 | stand: disarm | props on, clamped, throttle up to hover | PX4 in Altitude and Position: **no** | [DA], [KL] | **FALSE**, fixed |
| ops-weather 104, 110 | tether: disarm with the ARM switch | tethered hover | PX4 in Altitude and Position: **no** | [DA], [KL] | **FALSE**, fixed |
| ops-weather 104, 110 | position hold: sticks to center, land | position-holding mode | Yes, the pilot is already in that mode | – | TRUE |
| ops-maintenance 73 | take control back or disarm | first hover, mode not named | PX4 in Altitude and Position: disarm **no** | [DA], [KL] | **FALSE**, fixed |
| ops-maintenance 69 | bench failsafe: motors still spin, disconnect the battery | bench, props off | Yes | power off | BENCH |
| ops-maintenance 106 | none | Motors tab, props off | slider value stays | [MT] | **GAP**, fixed |
| diag-logs 137 | disarm by switch | bench, armed, throttle moved | PX4 in Altitude and Position: **no**, until it decides it has landed | [DA] | **FALSE**, fixed: Stabilized, throttle to zero, battery |
| diag-logs 134 | land on oscillation or drift | manual flight | pilot action | – | TRUE |
| diag-troubleshooting 118, 219 | one switch to a mode without GPS | Loiter, Position: changes the mode. RTL, Return or Rescue from a failsafe with the switch already there: **no** (ArduPilot, PX4: the switch must move; Betaflight, INAV: a stick first) | | [SW], [FS] | **FALSE**, fixed in 118 |
| diag-troubleshooting 121 | disarm as the last resort | any flying mode | PX4 in Altitude, Position and automatic modes: **no** | [DA], [KL] | **FALSE**, fixed |
| diag-troubleshooting 155, 187 | switch to position hold, land | hover in the mode under test | Yes, a change of position | [SW] | TRUE |
| diag-troubleshooting 158 | none | Motors tab, props off | slider value stays | [MT] | **GAP**, fixed |
| rf-link-quality 182, 216 | land at once on any failsafe | return already flying | The sticks do not land it until control is taken back | [SW], [FS] | **FALSE**, fixed in 216 |
| rf-link-quality 182, 196 | disconnect the battery on smoke | bench, USB may be connected | The USB cable still feeds the board | power off | **GAP**, fixed |
| el-battery-packs 103, 123 | the discharge stops at once | discharger or resistor | No action named; a resistor has no cut-off | bench | **GAP**, fixed |
| el-battery-packs 103, 122 | none | charging | – | bench; 45 °C is the charge limit already in the lesson | **GAP**, fixed |
| el-battery-packs 123 | flight: land at 3.0 V per cell | manual flight | pilot action | – | TRUE |
| f-physics 145, 152 | none | hover 2–3 m | – | wording of f-frame-mech 85 | **GAP**, fixed |
| f-physics 156; f-motors-esc 110; f-esc-firmware 265; f-micro-whoop 273; f-frame-mech 94; el-peripherals 225; el-kicad 127 | none | Motors tab, props off | slider value stays; Motor Test ends by itself | [MT] | **GAP**, fixed (wording of `bf-intro`, A-101304) |
| f-motors-esc 105 | bulb stays lit: disconnect the battery | first power-up | Yes | power off | BENCH |
| f-esc-firmware 253, 271; f-frame-mech 85, 97; f-aero-props 127, 155 | land and disarm | manual flight; disarm after landing | Yes | [BD], [AD], [DA] landed | TRUE |
| f-electricity-101 90, 98, 101; f-mechanics 95, 107 | disconnect, land | bench; manual flight | Yes | power off | BENCH, TRUE |
| f-micro-whoop 206, 276 | disarm with ARM | Angle, Betaflight | Yes | [BD] | TRUE |
| f-micro-whoop 206, 275 | motors spin over 3 s after radio off: disconnect the battery | bench, props off | Yes | power off | BENCH |
| ops-pilot-training 153, 185–187, 217, 275, 276 | disarm; land | Betaflight, manual flight | Yes | [BD] | TRUE |
| ops-applications 172, 206 | "the test is off after arming"; no stop named | pump running, disarmed | Arming clears the test: `C:ArduCopter/AP_Arming_Copter.cpp:751-754`. The stop is the switch out of HIGH | `C:libraries/RC_Channel/RC_Channel.cpp:1320-1329`, `C:libraries/AC_Sprayer/AC_Sprayer.cpp:90-113` | **GAP**, fixed in 172 |
| ops-field 83, 102, 165, 191–194, 200 | land, stop, bench rules | team procedure | person, not firmware | – | TRUE, BENCH |
| el-peripherals 123, 242; el-dronecan 110; link-elrs-start 160; tx-lua-firmware 264 | cut power, disconnect the battery | bench, USB connected | The USB cable still feeds the board | power off | **GAP**, fixed |
| tx-lua-firmware 264, 273 | disarm and unplug the battery | bench, props off, any firmware | Disarm not in every state (radio off, PX4), the battery: yes | [BD], [DA] | TRUE, the battery is named |
| el-power-design 198, 361 | abort: find the cause first | smoke stopper lit, hot BEC | No action named | power off | **GAP**, fixed |
| el-power-design 198, 359 | load pulses ≤ 30 s; stand by `des-thrust-stand`, emergency switch in hand | bench | Yes | power off | BENCH |
| el-wiring 130 | none | 20–30 A bench load | – | power off | **GAP**, fixed |
| el-wiring 140 | none | supply limited to 5 A | no danger to stop | – | BENCH |
| el-kicad 107, 127 | none | load on the flight battery | – | power off | **GAP**, fixed |
| el-bench-power 56, 170, 324, 330, 333, 376, 382 | output off, input off | bench supply | Yes | power off | BENCH |
| link-edgetx 251, 303 | none | bench failsafe, radio off, motors may run on (return, landing) | The arm switch cannot be heard with the radio off | [FS], [SW] | **GAP**, fixed: battery |
| link-protocols 125, 153; link-elrs 386, 401 | radio off, look at the channels | bench, props off, disarmed | nothing spins | – | BENCH |
| rf-link-budget 157, 300–302 | turn back, land | manual flight, link present | pilot action | – | TRUE |
| rf-antennas 118, 139, 142; link-vtx; link-digital-video 111, 123; link-telemetry-radios; tx-lua-widgets 188, 477 | power off | bench | Yes | power off | BENCH |
| data-python 241, 505; ctl-theory 92, 101 | ANGLE on a switch; land on oscillation | manual flight | Yes, a change of position; pilot action | [BD] | TRUE |
| ctl-sysid 43, 138 | take over by switching modes | excitation running, SITL first | Yes, by a change of position | [SW] | TRUE |
| f-components-choice, f-regulations, f-remote-id-security, f-starter-kit, f-power, f-fc-sensors, ops-case-studies, ctl-guidance, ctl-signals, tools-gazebo, tools-overview | none | paper or SITL | – | – | no abort |
| f-safety 157 | switch the transmitter on and change mode, or disarm | RTL, LAND, Return, Land after a real loss | Disarm in PX4 Return and Land: **no**. "Change mode": only if the switch really moves (ArduPilot, PX4). The Betaflight stick sentence is already there and right | [DA], [KL], [SW], [FS]; throttle stick at the bottom in Stabilize = ground idle: `C:ArduCopter/mode_stabilize.cpp:20-21` | **FALSE**, fixed: throttle at about hover, then move the switch; disarm or kill only as the last resort, the vehicle falls |

## Not checked

- Nothing was run. That a USB cable keeps the board powered, and the battery and supply rows, are electronics, not firmware: no source line.
- In `f-safety` only line 157 was edited in this step.
- Whether the kill switch is assigned on the reader's aircraft: the lessons now say to assign and check it beforehand without props.
