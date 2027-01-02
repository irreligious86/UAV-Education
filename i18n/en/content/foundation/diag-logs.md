---
id: diag-logs
title: "Reading a log after an incident: one order for Betaflight, INAV, ArduPilot and PX4"
level: L2
readingTime: 35 min
firmware: "Betaflight 2025.12, INAV 9.1, ArduPilot 4.7, PX4 1.18"
status: published
added: 2026-12-16
tags:
  - logs
  - troubleshooting
  - Blackbox
  - DataFlash
  - ULog
  - incident analysis
related:
  - diag-troubleshooting
  - bf-blackbox
  - inav-blackbox
  - ap-logs
  - px4-logs
next:
  - ops-case-studies
---

## summary
A log answers "what happened" only if you read it in order: first whether it is whole, then who stopped the motors and why, then what changed before that (the mode, the link, the power), and only after that vibration, motors and navigation. This module gives that one order for four firmwares: a table of where Betaflight, INAV, ArduPilot and PX4 keep the answer to each step, setting up logging before the flight, the tools, the pitfalls shared by all of them, and an incident card you fill in after any analysis. The details of each firmware are in `bf-blackbox`, `inav-blackbox`, `ap-logs` and `px4-logs`; this module is what ties them together.

## theory
### Five questions for any log
1. **Is the log whole?** How long it runs, whether there are gaps in time, how it ends. A log cut off in the air with no disarm event points to power or a flight controller reboot, not to "the firmware went mad".
2. **Who stopped the motors and why?** Every firmware has a disarm reason code. It is the first line of the analysis, not the last.
3. **What changed in the 10–20 seconds before that?** The mode and who changed it, the RC signal, the voltage, the satellites.
4. **What did the mechanics do?** Vibration, a motor at its limit, motors out of balance.
5. **What did the navigation see?** Satellites, accuracy, the estimator's trust in the position.

The order matters. PID plots and the noise spectrum are interesting, but if the log ended in a failsafe, analysing the filters makes no sense: the link comes first. And the other way round, a "signal loss" on the RSSI plot explains nothing if the disarm was by switch.

### Turn logging on before the flight
A log that does not exist cannot be analysed. The most common reasons for an empty analysis are logging that is off, or logging that stops before the interesting part.

| | Betaflight 2025.12 | INAV 9.1 | ArduPilot 4.7 | PX4 1.18 |
|---|---|---|---|---|
| Where it writes | `blackbox_device`: SPIFLASH, SDCARD, SERIAL | the `BLACKBOX` feature is on (`feature`), `blackbox_device`: SPIFLASH, SDCARD, SERIAL | `LOG_BACKEND_TYPE`, usually a file on the card: `/APM/LOGS/00000042.BIN` | `SDLOG_BACKEND`: bit 0 is the card, bit 1 MAVLink |
| What and how often | `blackbox_sample_rate` (1/1, 1/2, … of the PID rate), field groups | `blackbox_rate_num`/`denom`, field groups (`blackbox` in the CLI) | `LOG_BITMASK` (Copter: 180222 by default) | `SDLOG_PROFILE` (1, Default, by default) |
| When | from arm to disarm; `blackbox_mode = ALWAYS` means always | `blackbox_arm_control`: 0 stops at disarm, 1…60 adds that many seconds after it, −1 means always | from arm and for another 15 s after disarm; `LOG_DISARMED` also before arm | `SDLOG_MODE`: 0 from arm to disarm, 1 from boot to disarm, 2 until power-off |
| How to get it | Betaflight App, Blackbox tab, USB mass storage mode | Configurator; the card or the CLI `msc` command | take the card out; Mission Planner: DataFlash Logs, Download DataFlash Log Via Mavlink | take the card out; QGC: Analyze Tools, Log Download |
| Format | `.BBL` (Blackbox) | `.TXT` (INAV Blackbox) | `.BIN` (DataFlash) | `.ulg` (ULog) |

Two settings are worth changing before the first serious flight:
- **A tail after disarm.** In INAV the log ends at the moment of disarm by default; `blackbox_arm_control = 5` gives five seconds after it, so you can see what happened after an impact. ArduPilot writes 15 seconds after disarm by itself.
- **Space on the storage.** A 2–16 MB Betaflight or INAV flash fills up in minutes: download and erase it before an important flight. At boot ArduPilot deletes old `.BIN` files by itself until `LOG_FILE_MB_FREE` is free (500 MB on an SD card by default), so take the log you need right away.

### One order of analysis for four firmwares
The steps are the same; only where the answer lies differs.

| Step | Betaflight 2025.12 | INAV 9.1 | ArduPilot 4.7 | PX4 1.18 |
|---|---|---|---|---|
| 1. Log is whole | the end: an `End of log` event; gaps in time | an `End of log (disarm reason:N)` line; gaps in time | time of the last message against the landing; `DSF.Dp`, dropped records | `Dropouts` in `ulog_info` |
| 2. Who stopped the motors | the disarm event with its reason code | the number N in `End of log` | `ARM`: `ArmState` = 0 and `Method` | `vehicle_status.latest_disarming_reason` |
| 3. Who changed the mode | `flightModeFlags` are the switches, not the mode | `activeFlightModeFlags` against `flightModeFlags` | `MODE`: `Mode` and `Rsn` (the reason) | `vehicle_status.nav_state` and the `failsafe` flag |
| 4. Link | `rxSignalReceived`, `failsafePhase` | `rxSignalReceived`, `failsafePhase` | `ERR` Subsys 5 (`ECode` 1 is the failsafe, 0 is cleared), `RCIN` | `failsafe_flags.manual_control_signal_lost`, `input_rc` |
| 5. Power | `vbatLatest`, current | `vbat (V)`, `sagCompensatedVBat` | `BAT`, `POWR.Vcc`, `ERR` Subsys 6 | `battery_status`, `failsafe_flags.battery_warning` |
| 6. Vibration | the `gyroUnfilt` spectrum in Explorer | `accVib` | `VIBE`: `VibeX/Y/Z`, `Clip` | `vehicle_imu_status.accel_vibration_metric` |
| 7. Motors | `motor[n]`, `eRPM[n]` | `motor[n]` | `RCOU.Cn` | `actuator_motors.control[]` |
| 8. Navigation | GPS fields (for GPS Rescue) | `GPS_numSat`, `navEPH`, the `POS_TRUSTED` bit in `navFlags` | `GPS.NSats`, `GPS.HDop`, `XKF4`, `ERR` Subsys 11 and 16 | `sensor_gps`, `estimator_status_flags` |

Disarm reason codes that are common in practice (the full tables are in the firmware modules and in tree 6 of `diag-troubleshooting`):

| What happened | Betaflight | INAV | ArduPilot Copter (`ARM.Method`) | PX4 (`latest_disarming_reason`) |
|---|---|---|---|---|
| arm switch | 4 SWITCH | 4 | 2 AUXSWITCH | 2 RC_SWITCH |
| sticks | 3 STICKS | 2 | 0 RUDDER | 1 STICK_GESTURE |
| link failsafe | 1 FAILSAFE | 6 | 16 RADIOFAILSAFE | 14 FAILSAFE |
| auto-disarm after landing | 9 LANDING (a jolt on touchdown), 2 THROTTLE_TIMEOUT | 8 | 13 LANDED, 17 DISARMDELAY | 6 LANDING |
| crash protection | 5 CRASH_PROTECTION, 6 RUNAWAY_TAKEOFF | — | 12 CRASH | 14 FAILSAFE and the `failure_detector_status` flags (the detector has no code of its own) |

The mode and the reason it changed are equally easy to mix up on every firmware. In ArduPilot the reason is written directly: `MODE.Rsn` 1 is the RC, 3 the radio failsafe, 4 the battery failsafe, 6 the EKF failsafe. In PX4 a mode change by a failsafe shows in the `vehicle_status.failsafe` flag and the `failsafe_flags` fields. In INAV the answer is the difference between two fields: the mode is in `activeFlightModeFlags` but not in `flightModeFlags` (the switches), so the pilot did not start it. In Betaflight the modes in the log are only the switches, so GPS Rescue by failsafe is told apart by `failsafePhase` = 6 (GPS_RESCUE).

### Tools
| Firmware | First look | Your own analysis | Course example |
|---|---|---|---|
| Betaflight | the Blackbox Viewer tab of the Betaflight App (since 2026.6; the standalone Blackbox Explorer, betaflight/blackbox-log-viewer, is feature-frozen) | `blackbox_decode` from betaflight/blackbox-tools → CSV; PIDscope for tuning | `examples/blackbox-grader` |
| INAV | INAV Blackbox Explorer (iNavFlight/blackbox-log-viewer) | `blackbox_decode --merge-gps` from iNavFlight/blackbox-tools → CSV | `examples/inav-blackbox-report` |
| ArduPilot | Mission Planner, UAV Log Viewer | MAVExplorer, `mavlogdump.py --format csv`, `pymavlink` | `examples/log-report` |
| PX4 | Flight Review | `pyulog`: `ulog_info`, `ulog_messages`, `ulog_params`, `ulog2csv`; PlotJuggler | `examples/px4-log-report` |

Use the tool of your own firmware. The Betaflight Explorer and decoder open an INAV log only partly, and Mission Planner does not read ULog.

### Pitfalls shared by all firmwares
- **Log time is not clock time.** It counts from boot or from the start of logging. To line a log up with video, look for a shared event: the arm beep (`SYNC_BEEP` in Betaflight and INAV), the moment of take-off, an impact.
- **The name of a code in the tool may not match the firmware.** The standalone Betaflight Explorer 2025.12.1 names disarm reasons only up to 8 and shows 9 and 10 as numbers; the INAV Explorer took its reason table from Betaflight. Check the number against the table from the source.
- **A switch is not a mode.** This is the rule above, but it is the most common mistake.
- **A crash detector is a consequence.** A disarm by CRASH or RUNAWAY_TAKEOFF says the firmware saw a loss of control; the cause is earlier in the log: a motor, an ESC, a propeller.
- **A gap in the log hides the event.** If there is a gap in time at the moment of the failure, check the storage first (a full flash, a slow card), conclusions second.
- **One log, one hypothesis.** "The GPS was to blame" without a log line where it shows is a guess.

### Sharing a log
A log holds the take-off coordinates and the route: the GPS fields in Blackbox, the `GPS` and `POS` messages in DataFlash, `vehicle_global_position` and `sensor_gps` in ULog. Flight Review publishes a log openly on logs.px4.io by default. Before you post a log on a forum, decide whether you are ready to show where you live and fly; if not, take off somewhere else for a test log, or post the report output instead of the file.

### Incident card
After any analysis, fill in one card. It is shorter than a report and makes you answer all five questions.

```text
Aircraft, firmware:       5" quadcopter, INAV 9.1
What the pilot saw:       went home by itself during a mission, landed
Log:                      LOG00001.TXT, 104 s, 304 ms gap at 63 s
Who stopped the motors:   disarm reason 6 (failsafe), landing at home
What changed before:      70.0 s signal lost, 70.6 s RTH by failsafe (switches on NAVWP)
Mechanics:                accVib x3.5 from 40 s, motor 3 9 % above the others
Power:                    4S, lowest 3.24 V per cell at 71.7 s, 547 mAh
Navigation:               52–56 s 5 satellites, navEPH 11.5 m, 8.6 m off the point
Conclusion:               link: receiver antenna; prop or motor 3; GPS: antenna installation
Fix and check:            prop 3 and vibration: 1 min hover, accVib normal;
                          receiver: range check; GPS: 10 min on the ground, satellites >= 8
```

If you could not find the cause, say so: "not established". A card with an honest "not established" is more useful than an invented cause: it stays open, and the next log adds to it.

### Place in the system
- **Receives:** the logs and their format from the firmware modules (`bf-blackbox`, `inav-blackbox`, `ap-logs`, `px4-logs`); the question to start from, from the troubleshooting tree (`diag-troubleshooting`, tree 6).
- **Provides:** the incident card to the aircraft log (`ops-maintenance`) and to the case studies (`ops-case-studies`); the cause to its subsystem: link, power, mechanics, navigation.
- **If you get this wrong:** you started from the PID plots → you analyse filters while the log ended in a link failsafe. You took a switch for a mode → you look for a fault in the radio while the failsafe started RTH. You did not turn on the tail after disarm → after an impact there is nothing to look at. You powered up and reflashed the aircraft before copying the log → the log is gone.

## practice
> **Lab card**
> - **Goal:** learn one order of log analysis: set up logging on your firmware, find the disarm reason in the log, fill in an incident card for a synthetic log and read four excerpts from different firmwares
> - **Equipment and software:** your aircraft on any of the four firmwares, or SITL (ArduPilot, INAV, PX4); Configurator, Mission Planner or QGroundControl; Python 3 and the course example `examples/inav-blackbox-report` (no third-party packages)
> - **Input data:** the theory tables; the synthetic log from `make_bbcsv.py`; four excerpts in step 3; your own log or a log from a forum
> - **Steps:** 1 is the bench without props (logging and a disarm by switch); 2 is the synthetic log and a card; 3 is four excerpts; 4 is your own log
> - **Expected result:** a bench log in which the switch disarm code is found; two incident cards (synthetic and your own log); answers for the four excerpts
> - **Pass criteria:** the bench disarm code matches the table; every line of a card is backed by a log field and a time; for the excerpts the cause and the field where it shows are named; in full, in the "Self-check" at the end
> - **Typical errors:** there is no log because logging is off (in INAV, the `BLACKBOX` feature) or the flash is full; the disarm reason is looked for in plots instead of the code; a switch is taken for a mode; log time is compared with the clock
> - **Safety:** step 1 only without props; the aircraft on the bench, the battery watched; your own flight for step 4 by the rules of the field, nobody closer than 15 m (30 m for 7″+ and for an X8), land at once on oscillation or drift

### Step 1. Logging and a disarm on the bench
Take the props off. Check logging against the "Turn logging on before the flight" table for your firmware: the storage, when it writes, whether there is space. In INAV set `blackbox_arm_control = 5`. Arm by switch, move the sticks for 20–30 seconds, throttle to zero, disarm by switch (PX4 in Stabilized: in Altitude and Position it refuses to disarm until it decides it has landed). If the motors do not stop, disconnect the battery. Download the log and find the disarm code in it: Betaflight, the disarm event in Explorer; INAV, `grep -a "End of log" LOG00001.TXT`; ArduPilot, the `ARM` message with `ArmState` = 0; PX4, `latest_disarming_reason` in `ulog_messages` or Flight Review. If you have no aircraft, do the same in SITL: arm and disarm from the radio or the ground station.

### Step 2. A card for the synthetic log
```bash
cd examples/inav-blackbox-report
python make_bbcsv.py LOG00001.01.csv
python bb_report.py LOG00001.01.csv --acc1g 4096
```

**Where to type this.** In a terminal, in the folder of the course repository: get it with `git clone https://github.com/irreligious86/UAV-Education.git` and start from the `UAV-Education` folder (on Linux, macOS or WSL; if `python` is not found, type `python3`). Only Python 3 is needed: no libraries, no board and no log of your own. The first line enters the folder with the two scripts. The second writes `LOG00001.01.csv`, a made-up 104 s INAV flight with planted defects, in the same format that `blackbox_decode` prints. The third reads that file and prints one line per finding, starting with `info`, `WARN` or `FAIL`; `--acc1g 4096` tells it which accelerometer reading equals 1 g. You should see 26000 frames, a lost RC signal from 70 s with `RTH by failsafe`, and `FAIL` lines for vibration and GPS. These lines are the report from which you fill in the incident card; its template is above, in the theory (“Incident card”).

Fill in an incident card from the report, going through the five questions: integrity, who stopped the motors, what changed, mechanics, navigation. The synthetic log has no `.TXT` file, so take the disarm reason from the `inav-blackbox` lesson: a failsafe landing ends the log with reason 6.

### Step 3. Four excerpts: who stopped the motors and why
For each excerpt answer: who stopped the motors, why, in which field it shows, and what to do next.
1. **Betaflight.** `rxSignalReceived` drops to 0 at 182.40 s and never comes back; at 183.90 s there is a disarm event with reason 1; `failsafe_procedure` = DROP.
2. **INAV.** At 61.0 s `NAVRTH` appears in `flightModeFlags` and `NAV_RTH` in `activeFlightModeFlags`; `navState` goes through RTH to landing; `rxSignalReceived` = 1 the whole time; the file ends with the line `End of log (disarm reason:8)`.
3. **ArduPilot Copter.** `MODE` with `ModeNum` 9 (Land) and `Rsn` 4; next to it `ERR` with `Subsys` 6 and `ECode` 1; then `EV` 18 (LAND_COMPLETE) and `ARM` with `ArmState` 0 and `Method` 13.
4. **PX4.** `nav_state` changes from 2 (POSCTL) to 5 (AUTO_RTL), the `failsafe` flag = true, `failsafe_flags.manual_control_signal_lost` = true; after the landing `latest_disarming_reason` = 6.

### Step 4. Your own log
Take your own flight log (or a forum log with a description of what the pilot saw) and fill in a card. Every line of the card must point to a log field and a time. If the cause is not found, write "not established" and what has to be logged next time to find it.

### Lab
Logging is set up and checked with a disarm on the bench, two cards are filled in by the five questions, four excerpts are analysed.

Self-check: the lab is done when the switch disarm code is found in the bench log and matches the table (Betaflight 4, INAV 4, ArduPilot `Method` 2, PX4 2); the card for the synthetic log names the 304 ms logging gap at 63 s, the signal loss at 70.0 s and RTH by failsafe at 70.6 s with the switches on the mission, vibration from 40 s and motor 3, poor GPS at 52–56 s; for each of the four excerpts the cause, the field and the next step are named; and in the card for your own log every line has a field and a time or says "not established".

**Reference for the self-check.** Excerpts: (1) Betaflight, a link failsafe: the signal was lost at 182.40 s, 1.5 s later (`failsafe_delay` = 15 by default) the firmware disarmed with reason 1 FAILSAFE, and DROP means a fall; next, why the link was lost (tree 5 of `diag-troubleshooting`) and whether to set up GPS Rescue; (2) INAV, nothing is broken: the pilot started RTH (`NAVRTH` is among the switches), the link was there, the aircraft landed and disarmed by landing, reason 8; (3) ArduPilot, the battery failsafe started Land (`Rsn` 4, `ERR` 6/1), the aircraft landed and disarmed after the landing (`Method` 13 LANDED); next, `BAT`: voltage, current and capacity, the `BATT_LOW_VOLT` and `BATT_LOW_MAH` thresholds; (4) PX4, the RC loss failsafe started the return, the aircraft landed, the disarm was by landing (6), not by failsafe: the land detector stopped the motors. Typical wrong answers: "in excerpt 2 a failsafe triggered": no, `rxSignalReceived` = 1 and the mode is among the switches; "in excerpt 3 the battery failsafe disarmed": no, the failsafe changed the mode and the landing did the disarm; "in excerpt 4 the reason is 14": 14 would show if the failsafe had disarmed by itself.

## diagnostics
- **Symptom:** there is no log at all after a flight
  - Possible cause: logging is off (in INAV, the `BLACKBOX` feature), the wrong storage, the flash is full, in PX4 the wrong `SDLOG_MODE` or card.
  - What to do: check against the "Turn logging on before the flight" table, record a log on the bench (step 1) before the next flight.
- **Symptom:** the log is cut off in the air with no disarm code
  - Possible cause: power was lost or the flight controller rebooted (brownout); the battery came loose.
  - What to do: the voltage in the last seconds, the battery connector and its soldering, the BEC: tree 6, step 2 of `diag-troubleshooting`.
- **Symptom:** the reason code shows as a number in the tool, or its name does not fit the event
  - Possible cause: the tool does not know every code, or took the table from another firmware.
  - What to do: check the number against the table from the source in your firmware's module.
- **Symptom:** RTH or landing "started by itself"
  - Possible cause: a failsafe, a geofence, the battery; or a switch was bumped.
  - What to do: step 3 of the order: switches against the mode (INAV), `MODE.Rsn` (ArduPilot), the `failsafe` flag (PX4), `failsafePhase` (Betaflight).
- **Symptom:** a gap in time at the moment of the failure
  - Possible cause: a slow or full card, the flash ran out.
  - What to do: the storage first, conclusions second; in ArduPilot `DSF.Dp`, in PX4 `Dropouts`.

## references
- Betaflight 2025.12.5 — src/main/fc/core.h, disarm reasons (accessed 2026-12-16) | https://github.com/betaflight/betaflight/blob/2025.12.5/src/main/fc/core.h | primary | A
- Betaflight 2025.12.5 — src/main/blackbox/blackbox.c (accessed 2026-12-16) | https://github.com/betaflight/betaflight/blob/2025.12.5/src/main/blackbox/blackbox.c | primary | A
- Blackbox flight data recorder — Betaflight Documentation | https://betaflight.com/docs/wiki/guides/current/Black-Box-logging-and-usage | primary | A
- Blackbox Explorer Is Now Part of the App — Betaflight blog, 2026-08-20 (accessed 2026-12-21) | https://betaflight.com/blog/2026/08/20/blackbox-explorer-is-now-part-of-the-app | primary | A
- betaflight/blackbox-log-viewer 2025.12.1 — src/flightlog_fielddefs.js, FLIGHT_LOG_DISARM_REASON (accessed 2026-12-21) | https://github.com/betaflight/blackbox-log-viewer/blob/2025.12.1/src/flightlog_fielddefs.js | primary | A
- INAV 9.1.0 — src/main/fc/fc_core.h, disarmReason_t (accessed 2026-12-16) | https://github.com/iNavFlight/inav/blob/9.1.0/src/main/fc/fc_core.h | primary | A
- INAV 9.1.0 — src/main/blackbox/blackbox.c (accessed 2026-12-16) | https://github.com/iNavFlight/inav/blob/9.1.0/src/main/blackbox/blackbox.c | primary | A
- ArduPilot Copter-4.7.2 — libraries/AP_Arming/AP_Arming.h, the Method field (accessed 2026-12-16) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.2/libraries/AP_Arming/AP_Arming.h | primary | A
- ArduPilot Copter-4.7.2 — libraries/AP_Vehicle/ModeReason.h (accessed 2026-12-16) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.2/libraries/AP_Vehicle/ModeReason.h | primary | A
- Diagnosing problems using Logs — ArduPilot Copter | https://ardupilot.org/copter/docs/common-diagnosing-problems-using-logs.html | primary | A
- PX4-Autopilot v1.18.0 — msg/versioned/VehicleStatus.msg (accessed 2026-12-16) | https://github.com/PX4/PX4-Autopilot/blob/v1.18.0/msg/versioned/VehicleStatus.msg | primary | A
- PX4-Autopilot v1.18.0 — msg/FailsafeFlags.msg (accessed 2026-12-16) | https://github.com/PX4/PX4-Autopilot/blob/v1.18.0/msg/FailsafeFlags.msg | primary | A
- PX4 Guide v1.18: Flight Log Analysis | https://docs.px4.io/v1.18/en/log/flight_log_analysis.html | primary | A

## checklist
- Logging on my firmware is checked on the bench before the first serious flight
- The tail after disarm is on (INAV `blackbox_arm_control`; ArduPilot writes it by itself)
- I start the analysis from log integrity and the disarm code, not from plots
- I tell a switch from a mode and know where my firmware records who changed the mode
- After the analysis I fill in an incident card, with a field and a time on every line
- Before publishing a log I decide whether the coordinates can be shown

## notes
- The disarm reason and mode codes are from the sources: Betaflight 2025.12.5 (`fc/core.h`, `blackbox.c`, `flight/failsafe.h`), INAV 9.1.0 (`fc/fc_core.h`, `blackbox.c`), ArduPilot Copter-4.7.2 (`AP_Arming.h`, `ModeReason.h`, `AP_Logger.h`, `ArduCopter/events.cpp`, `mode_land.cpp`, `motors.cpp`), PX4 v1.18.0 (`VehicleStatus.msg`, `FailsafeFlags.msg`). The logging settings are from the same tags; the details and file links are in the firmware modules.
- The INAV format was checked on real logs from INAV 9.1.0 SITL and `blackbox_decode` cf74006 (see `inav-blackbox`). The step 3 excerpts are built from the sources, not taken from real flights: the times are illustrative, the codes and fields are real.
- The incident card in the theory follows the report on the synthetic log from `examples/inav-blackbox-report`, taken from a run of the script.
