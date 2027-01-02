---
id: inav-blackbox
title: "INAV logs: Blackbox, navigation and failsafe analysis, your own CSV script"
level: L3
readingTime: 40 min
firmware: INAV 9.1 (checked against 9.1.0)
status: published
added: 2026-12-16
tags:
  - INAV
  - Blackbox
  - logs
  - navigation
  - failsafe
  - troubleshooting
related:
  - inav-mc-tuning
  - inav-gps
  - inav-setup-scratch
  - inav-missions
  - inav-cli-backup
  - bf-blackbox
  - ap-logs
  - px4-logs
  - data-python
next:
  - inav-missions
---

## summary
INAV writes a Blackbox log to flash, an SD card or a serial port: main frames at the loop rate, slow frames with modes and failsafe, GPS frames and events. Tuning PIDs from a log is already covered in `inav-mc-tuning`. This module covers what is not there: how to set up logging, what to decode a log with (`blackbox_decode`, INAV Blackbox Explorer, CSV in Python), how to read navigation and failsafe from the `navState`, `navFlags`, `navEPH`, `failsafePhase` and `activeFlightModeFlags` fields, and how to find the disarm reason with a single `grep`. The lab uses a synthetic log with planted defects, an analysis script with no third-party packages, then your own log from the bench and from a flight.

## theory
### What is logged and when
`blackbox_device` sets where the log goes:

| Value | Where | How to get it out |
|---|---|---|
| `SPIFLASH` | the flash chip on the board | CLI `flash_info` shows how full it is; download through Configurator; `flash_erase` erases **all** logs |
| `SDCARD` | an SD card, files `LOG00001.TXT`, `LOG00002.TXT`… | take out the card, or CLI `msc` turns the board into a USB drive; `sd_info` shows the card state |
| `SERIAL` | a UART with an external logger (OpenLog) | the logger's files |
| `FILE` | SITL only: a file `YYYY_MM_DD_HHMMSS.TXT` in the working directory | in the same place |

The default depends on the board (`default_value: :target`): a board with flash usually has `SPIFLASH`, a board with a card slot `SDCARD`. Check with `get blackbox_device` rather than from memory.

Logging runs only when the `BLACKBOX` feature is on: the CLI command `feature` must list it. The firmware does not turn it on by default on every board, only where the target sets it for flash. If it is missing: `feature BLACKBOX`, `save`. Without it no log appears at all, whatever the other settings are: in INAV 9.1 SITL the log file appeared only after this command.

`blackbox_arm_control` sets when to log:
- `0` (default): from arm to disarm. Nothing after the disarm goes into the log: the last frame is the moment of the disarm.
- `1…60`: from arm and for that many seconds after the disarm. You need it to see what happened after an emergency landing.
- `-1`: from power-on to power-off. For bench debugging; the log gets large.

If the `BLACKBOX` mode is assigned, logging runs only while that switch is on: switch off and it pauses, switch on and a `LOGGING_RESUME` event is written and logging continues. A `BLACKBOX` mode on a channel nobody switches on is a common cause of an "empty" log.

One file can hold several logs: each arm starts a new log inside the same file on flash. The decoder splits them into `LOG00001.01.csv`, `LOG00001.02.csv` and so on.

### Rate and field groups
The default INAV loop is `looptime` = 500 µs, which is 2 kHz (`docs/Blackbox.md` still says 2000 µs, which is outdated). `blackbox_rate_num` and `blackbox_rate_denom` set the logging rate, 1/1 by default: every loop is logged. Each frame is either a full I-frame or a P-frame holding the difference from the previous one. An I-frame is written every 32 logged frames, and with `denom` above 32 at the next power of two up. If an I-frame is lost, the decoder loses every P-frame until the next one: that is where "gaps" in time come from with a poor card or a slow UART.

Field groups set what to log. Enabled by default: `NAV_PID`, `NAV_POS`, `MAG`, `ACC`, `ATTI`, `RC_DATA`, `RC_COMMAND`, `MOTORS`, `SERVOS`; disabled: `NAV_ACC`, `GYRO_RAW` and the FFT peaks `PEAKS_R`, `PEAKS_P`, `PEAKS_Y`. CLI: `blackbox` lists them, `blackbox NAV_ACC` enables one, `blackbox -SERVOS` disables one.

| Group | Fields | When you need it |
|---|---|---|
| `NAV_POS` | `navPos`, `navVel`, `navTgtPos`, `navTgtVel`, `navEPH`, `navEPV`, `navTgtHdg`, `navSurf` | any navigation analysis: does it hold the point, where did it want to go |
| `NAV_PID` | `mcPosAxisP`, `mcVelAxis*`, `mcSurface*`, `fwPos*`, `fwAlt*` | navigation PID tuning (`inav-mc-tuning`) |
| `NAV_ACC` | `navAcc` | accelerations in the navigation frame, for the estimator |
| `ACC` | `accSmooth`, `accVib` | vibration |
| `ATTI` | `attitude` | angles in tenths of a degree |
| `MOTORS`, `SERVOS` | `motor[]`, `servo[]` | saturation, imbalance, control surfaces |
| `RC_DATA`, `RC_COMMAND` | `rcData` (raw channels), `rcCommand` (after expo and rates) | what the pilot did |
| `GYRO_RAW`, `PEAKS_*` | `gyroRaw`, FFT peaks | noise and filters (`inav-mc-tuning`) |

The `navState` and `navFlags` fields are always logged, without a group. The default set is enough for navigation and failsafe analysis; turning `NAV_POS` off to save space means losing half of this module.

### How the file is built
A log starts with a header: lines `H name:value` with the firmware version (`H Firmware revision`), `looptime`, `acc_1G`, the motor range, `debug_mode`, PIDs and filters. The header is a snapshot of the settings at the moment of arming, and you can read it without a decoder:

```bash
grep -a "^H " LOG00001.TXT | head -40
```

Then come the frames:
- `I` and `P`: main frames at the logging rate: time, loop targets and errors, gyro, motors, navigation.
- `S`: slow frames, written on any change and every 4096 loops. They hold the mode switches, the really active modes, `failsafePhase`, whether there is an RC signal, sensor health, temperatures, wind.
- `G`: GPS frames, written when the coordinates or the satellite count change. `H` in the stream is the home point.
- `E`: events: `SYNC_BEEP` at arming, `FLIGHTMODE` when the switches change, `INFLIGHT_ADJUSTMENT`, `LOGGING_RESUME`, `IMU_FAILURE`, and the end of the log, `LOG_END`.

INAV writes the end of the log as text: `End of log (disarm reason:N)`. So the disarm reason is visible without a decoder:

```bash
grep -a "End of log" LOG00001.TXT
```

| Code | Disarm reason |
|---|---|
| 0 | none (the log did not end normally) |
| 1 | timeout |
| 2 | sticks |
| 3 | 3D switch |
| 4 | arm switch |
| 6 | failsafe |
| 7 | navigation |
| 8 | landing: INAV detected the landing itself (`nav_disarm_on_landing`) |

No `End of log` line at all means the log broke off: power was lost, space ran out, or the card did not manage to write the tail.

### Fields to start with
| Field | Units | What it tells you |
|---|---|---|
| `axisRate[0..2]` | °/s | the target angular rate for roll, pitch, yaw |
| `gyroADC[0..2]` | °/s | the filtered gyro; the difference from `axisRate` is the quality of stabilisation |
| `accVib` | units of `acc_1G` | vibration; divide by `acc_1G` from the header to get g |
| `motor[i]` | µs, 1000–2000 | 1000 is stop, idle is 1080 with `throttle_idle` 8 %, 2000 is the limit |
| `vbat` | 0.01 V (the decoder prints volts) | battery voltage |
| `amperage` | 0.01 A (the decoder prints amps) | current |
| `navPos[0..2]`, `navTgtPos[0..2]` | cm | where the vehicle is and where it should be |
| `navEPH`, `navEPV` | cm | the estimated horizontal and vertical position accuracy |
| `navState` | state number | what navigation is doing (table below) |
| `navFlags` | bits | whether the estimator trusts altitude, position, heading |
| `GPS_numSat`, `GPS_hdop`, `GPS_eph` | count, ×100, cm | what the receiver itself reports |
| `rxSignalReceived` | 0/1 (S-frame) | whether there is a signal from the receiver |
| `failsafePhase` | phase (S-frame) | where in the failsafe chain the vehicle is |
| `flightModeFlags` | bits (S-frame) | what is enabled **by the switches** |
| `activeFlightModeFlags` | bits (S-frame) | what is **really** active |
| `hwHealthStatus` | 2 bits per sensor (S-frame) | sensor health |
| `sagCompensatedVBat`, `powerSupplyImpedance` | 0.01 V, mΩ (S-frame) | the voltage without sag and the resistance of the battery and wiring |

`navState` numbers are persistent and do not depend on the version:
- 1 IDLE
- 2–3 ALTHOLD
- 6–7 POSHOLD_3D
- 8–14 RTH (8 INITIALIZE, 9 CLIMB_TO_SAFE_ALT, 10 HEAD_HOME, 11 LOITER_PRIOR_TO_LANDING, 12 LANDING, 13 FINISHING, 14 FINISHED)
- 15–21 WAYPOINT
- 22–24 EMERGENCY_LANDING
- 25–28 LAUNCH
- 29–31 COURSE_HOLD
- 32–34 CRUISE
- 36 RTH_LOITER_ABOVE_HOME
- 38 RTH_TRACKBACK
- 42–48 fixed-wing landing FW_LANDING

`navFlags`: bit 0 means altitude is trusted, bit 1 height above ground, bit 2 position (`POS_TRUSTED`), bit 5 heading. A cleared bit 2 in POSHOLD or a mission means the position estimator has lost it, and the vehicle either drifts or goes into an emergency landing.

`hwHealthStatus` has two bits per sensor in the order gyro, accelerometer, compass, barometer, GPS, rangefinder, pitot:
- 0 not fitted
- 1 healthy
- 2 unavailable
- 3 unhealthy
For example, 341 = 1 + 1·4 + 1·16 + 1·64 + 1·256: gyro, accelerometer, compass, barometer and GPS are healthy, and there is no rangefinder or pitot.

### Switches versus the real mode
The most common question for an INAV log is "why did it go home by itself". The answer is in the difference between two S-frame fields. `flightModeFlags` are the switches: which modes are on at the transmitter. `activeFlightModeFlags` is what the firmware is really doing. If `NAV_RTH` is active and it is not among the switches, the pilot did not start RTH: a failsafe, a geozone or a lost position in a mission did. Look at `FAILSAFE` in the active modes and at `failsafePhase` next to it.

`activeFlightModeFlags` bits:
- 0 ANGLE
- 1 HORIZON
- 2 HEADING
- 3 NAV_ALTHOLD
- 4 NAV_RTH
- 5 NAV_POSHOLD
- 6 HEADFREE
- 7 NAV_LAUNCH
- 8 MANUAL
- 9 FAILSAFE
- 10 AUTO_TUNE
- 11 NAV_WP
- 12 NAV_COURSE_HOLD
- 13 FLAPERON
- 14 TURN_ASSISTANT
- 15 TURTLE
- 16 SOARING
- 17 ANGLEHOLD
- 18 NAV_FW_AUTOLAND
- 19 NAV_SEND_TO
The decoder prints `flightModeFlags` as mode names (`ARM|ANGLE|NAVWP`) and `activeFlightModeFlags` as a number, so you count the bits yourself or with a script.

### Failsafe in time
`failsafePhase`:
- 0 IDLE
- 1 RX_LOSS_DETECTED
- 2 RX_LOSS_IDLE
- 3 RETURN_TO_HOME
- 4 LANDING
- 5 LANDED
- 6 RX_LOSS_MONITORING
- 7 RX_LOSS_RECOVERED
This is how it looks in the log:

1. `rxSignalReceived` drops to 0: data from the receiver stopped.
2. After 200 ms + `failsafe_delay` × 100 ms (5 by default, 0.7 s in total) the failsafe triggers. The `RX_LOSS_DETECTED` phase is usually not visible in the log: the firmware chooses the procedure in the same call and goes straight to `RETURN_TO_HOME`, `LANDING` or `LANDED`. The exception is a mission with `failsafe_mission_delay`: then the phase stays at `RX_LOSS_DETECTED` and the mission carries on.
3. `failsafe_procedure` chooses the procedure (`LAND` by default; also `RTH`, `DROP`, `NONE`), and closer than `failsafe_min_distance` to home (if it is set) `failsafe_min_distance_procedure` does. If the throttle was low for longer than `failsafe_throttle_low_delay` (0 by default, the check is off), the firmware simply disarms.
4. `LANDED` under failsafe disarms with reason 6 and moves to `RX_LOSS_MONITORING` in the same call. So a failsafe landing ends the log with `End of log (disarm reason:6)`, and a normal landing with `nav_disarm_on_landing` gives reason 8.

If there is more than 0.7 s between the signal loss and the phase change, look at `failsafe_delay` in the header; if the phase did not change at all, the signal was lost for less than the delay, or `failsafe_mission_delay` is set. Failsafe setup is in `inav-setup-scratch`, the RTH logic in `inav-gps`.

### Tools
| Tool | What it does | When to use it |
|---|---|---|
| INAV Blackbox Explorer (v10.0.0) | plots, video next to the log, a map | a first look and tuning; it is a fork of the Betaflight Explorer, knows the INAV fields and the `End of log` message |
| `blackbox_decode` (INAV blackbox-tools) | log → CSV, GPX and an events file | anything you compute yourself: scripts, tables, comparing flights |
| `grep -a` on the `.TXT` | header and disarm reason | in a second, with nothing to install |
| Python, PlotJuggler, a spreadsheet | plots and metrics from the CSV | your own checks, spectra (`data-python`) |

Take Explorer and the decoder from the `iNavFlight` repositories, not Betaflight: INAV has its own fields (`navState`, `navEPH`, `activeFlightModeFlags`) that the Betaflight tools do not have.

`blackbox_decode --merge-gps LOG00001.TXT` gives:
- `LOG00001.01.csv`: the main frames, then `energyCumulative (mAh)`, then the S-frame fields, then (with `--merge-gps`) the GPS fields and the home point; the separator is a comma;
- `LOG00001.01.gps.csv` and `.gps.gpx`: the track;
- `LOG00001.01.event`: one event per line, like `{"name":"Sync beep", "time":12080000}`. The file appears only if the log has events the decoder knows; a log without them has no `.event` file.

Units in the CSV headers:
- `time (us)`
- `vbat (V)`
- `amperage (A)`
- `BaroAlt (cm)`
- `GPS_speed (m/s)`
Accelerations and angular rates are printed as logged by default (`--unit-rotation` and `--unit-acceleration` change that). `flightModeFlags` and `stateFlags` are printed as names, `failsafePhase` as the phase name (`--unit-flags raw` gives numbers back). The headers of these three columns end in `(flags)`: `flightModeFlags (flags)`, `stateFlags (flags)`, `failsafePhase (flags)`, so look a column up by the start of its name.

Three limits of the decoder, visible in its source:
- it does not know the `FLIGHTMODE` (30) and `IMU_FAILURE` (40) events, so they are not in the `.event` file: follow mode changes through the S-frames in the CSV;
- it looks for the end of the log by the exact text `End of log` with a zero byte right after it, while INAV appends the disarm reason. So the decoder does not recognise the end of the log: its summary prints `2 frames failed to decode` (that is the tail with the text, not a damaged log) and it writes no `Log clean end` event. Get the disarm reason with `grep -a`;
- its name for bit 10 of `stateFlags` is outdated (`PWM_DRIVER_AVAILABLE`); in INAV 9 it is `GPS_ESTIMATED_FIX`, an estimated position without GPS.

What this looks like in a real log (INAV 9.1 SITL, decoder cf74006, failsafe `DROP`, `failsafe_delay` = 5): `rxSignalReceived` drops to 0 at 29.41 s and the log ends at 30.11 s, exactly 0.7 s later (200 ms + 5 × 100 ms); `failsafePhase` in the CSV stays `IDLE` to the end, and the file has `End of log (disarm reason:6)`. You will not see the `RX_LOSS_DETECTED` phase in the CSV: the disarm happens in the same cycle, and no slow frame with it gets written.

Explorer's table of disarm reasons is taken from Betaflight, so the reason's name may not match the INAV code: check the number against the table above.

### Order of analysis
The same as in `ap-logs` and `px4-logs`, with INAV's own fields:
1. **Integrity:** duration, logging rate, gaps in time, the `End of log` line and the disarm reason. A gap at the moment of a failure means the card comes first, conclusions later.
2. **Modes and failsafe:** the `navState` sequence; whether the switches match the active modes; `failsafePhase` and `rxSignalReceived`.
3. **Mechanics:** `accVib` at the start of the flight and later; growth by a multiple means a prop, a motor or the mount (`f-frame-mech`). While vibration is high, analysing control is pointless.
4. **Control:** `axisRate` against `gyroADC`; motors at the limit (≥ 1990 µs) and a motor whose mean is above the others.
5. **Power:** the lowest voltage per cell, the mAh used, `powerSupplyImpedance`: battery or wiring.
6. **Navigation:** `GPS_numSat` against `gps_min_sats` (6), `navEPH` against `inav_max_eph_epv` (1000 cm), the `POS_TRUSTED` bit, the error of `navPos` from `navTgtPos` in holding modes.
7. **Sensors:** `hwHealthStatus`: was a sensor unhealthy even once.

Each point of the analysis is a field, a time and a number. "Vibration is high" is not an analysis; "`accVib` ×3.5 of the start of the flight from 40 s, 0.28 g" is.

### Pitfalls
- **The log ends at the disarm.** With `blackbox_arm_control` = 0 the last thing in the log is the disarm. What happened after an emergency disarm will not be there: for crash analysis set 5–10 s.
- **`RX_LOSS_DETECTED` is not visible.** That is not a log error: the phase passes within one call. Count the trigger time from the drop of `rxSignalReceived` to the first phase after IDLE.
- **The switches are not the mode.** RTH by failsafe is not visible in `flightModeFlags`, only in `activeFlightModeFlags`.
- **A `BLACKBOX` mode on an unused channel** pauses logging: the log holds only the header.
- **The documentation lags.** `docs/Blackbox.md` describes a `looptime` of 2000 µs; in 9.1.0 the default is 500. Check against the header of your own log.
- **Betaflight tools** open an INAV log only partly and lose the navigation.
- **`flash_erase` erases every log.** Download first and check that the file opens.
- **Multicopter thresholds.** A plane with the motor off, a boat and a rover give different vibration and a different motor range (a rover and a boat top out at 1850 µs).

### Worked example: a log with planted defects
`make_bbcsv.py LOG00001.01.csv` writes a CSV in the `blackbox_decode --merge-gps` format for a 104 s mission on a 4S 2200 mAh pack: POSHOLD from 3 s, the mission from 12 s, from 40 s the prop of motor 3 is loose, at 50–58 s the GPS is poor, at 63 s there is a 304 ms logging gap, at 70 s the transmitter signal is lost. The report `bb_report.py LOG00001.01.csv --acc1g 4096` (exit code 1, there is a FAIL), line by line in the order of analysis:

1. `WARN log: 1 gap(s) in time, max 304 ms at 63.0 s`: 0.3 s were lost at 63 s, so an event at that moment may be missing from the log.
2. `navState ... 12.1 s WAYPOINT_IN_PROGRESS -> 70.6 s RTH_INITIALIZE -> 70.7 s RTH_CLIMB_TO_SAFE_ALT ... 93.0 s RTH_LANDING` and `WARN modes: 70.6 s RTH active (ANGLE|NAV_RTH|FAILSAFE) while the switches show ARM|ANGLE|NAVWP - RTH by failsafe`: the failsafe took it home, the switches stayed on the mission.
3. `WARN failsafe: 0.0 s IDLE -> 70.6 s RETURN_TO_HOME` and `FAIL rx: no RC signal 70.0-104.3 s; failsafe 0.6 s after the loss`: the signal was lost at 70.0 s and did not come back; a 0.6 s delay against the expected 0.7 is within one step of the slow frames.
4. `FAIL vibration: accVib x3.5 of the first 5 s in the air (max at 53 s), high from 40 s, 0.28 g`: mechanics from 40 s.
5. `rates: roll RMS 8.3 deg/s, pitch RMS 8.4 deg/s`: stabilisation holds, but twice as badly as in the clean flight (4.0), a consequence of the vibration.
6. `WARN motors: motor 3 at >= 1990 us for 3.2 % ... (70.7-75.0 s)` and `motor 3 mean 1610 us vs 1522 us (+9 %)`: motor 3 runs consistently above the others, and during the RTH climb it hit the limit.
7. `WARN battery: 4S, lowest 3.24 V per cell at 71.7 s, 547 mAh used, impedance up to 58 mOhm`: sag at full throttle during the climb; the resistance doubled over the flight.
8. `WARN gps: satellites min 5 ... 52.0-56.0 s`, `FAIL gps: navEPH max 1150 cm ... 52.6-55.4 s`, `WARN nav: POS_TRUSTED cleared 53.5-57.0 s`, `position error ... max 8.6 m at 54.4 s`: at 52–56 s the receiver lost satellites, the estimator stopped trusting the position, and the vehicle left the track by 8.6 m.

The conclusion in five lines:
- the prop or motor 3 from 40 s (`accVib` ×3.5, motor 3 9 % above the others)
- poor GPS at 52–56 s, 5 satellites, `navEPH` 11.5 m, `POS_TRUSTED` cleared, 8.6 m off the track
- signal lost at 70.0 s, RTH by failsafe 0.6 s later, landing at home
- during the RTH climb motor 3 at the limit for 4.3 s and sag down to 3.24 V per cell
- a 304 ms logging gap at 63 s, so format or replace the card

### Place in the system
- **Receives:** fields from stabilisation and filters (`inav-mc-tuning`), navigation and GPS (`inav-gps`, `inav-missions`), failsafe and the receiver (`inav-setup-scratch`), power; field groups and `blackbox_device` are set in the CLI (`inav-cli-backup`).
- **Provides:** facts for the analysis: who changed the mode, when the failsafe triggered, where the estimator stopped trusting the position, which motor is at the limit; "before and after" logs for tuning; data for your own metrics (`data-python`); a comparison with the same checks in `bf-blackbox`, `ap-logs`, `px4-logs`.
- **If you get this wrong:** you read `flightModeFlags` instead of `activeFlightModeFlags` → you think the pilot started RTH and look for a problem in the transmitter instead of the failsafe. You turned `NAV_POS` off to save space → after a flyaway you have nothing to prove the GPS was at fault. You left `blackbox_arm_control` = 0 → after a crash there are no seconds that show what happened.

## practice
> **Lab card**
> - **Goal:** make a first pass of an INAV log with a CSV script, find the planted defects in a synthetic log, then record and analyse your own log from the bench and from a flight, and write the conclusion in five lines
> - **Equipment and software:** Python 3 with no third-party packages, the `examples/inav-blackbox-report` folder from the course repository; INAV Blackbox Explorer and `blackbox_decode` from the iNavFlight repositories; an INAV 9.1 board with flash or an SD card and a receiver; a real flight log, if you have one
> - **Input data:** the synthetic `LOG00001.01.csv` and the clean `clean.01.csv` from `make_bbcsv.py`; your own `LOG*.TXT` from the bench; your own flight log
> - **Steps:** 1 is the synthetic log and report; 2 is recording and decoding on the bench; 3 is a failsafe on the bench without props; 4 is a real flight; 5 is the five-line analysis
> - **Expected result:** on the synthetic log a report with exit code 1 and every defect found, on the clean flight no WARN or FAIL; your own log decoded, the disarm reason found with `grep -a`; in the bench log the signal loss, the failsafe phase change and the delay between them are visible; a five-line analysis next to each log
> - **Pass criteria:** logging gaps and the disarm reason are found; RTH by failsafe is told from RTH by switch; vibration, rate tracking, motors and power are assessed; satellites, `navEPH` and `POS_TRUSTED` are checked; every analysis has five points with a field, a time and a number; in full in the "Self-check" at the end
> - **Typical errors:** there is no log because the `BLACKBOX` feature is off; the log is empty because the `BLACKBOX` mode is on an unused channel; `flightModeFlags` is taken for the real mode; event times from `.event` are compared with the report's times without subtracting the log start time; multicopter thresholds on a plane
> - **Safety:** steps 2 and 3 only without props; the failsafe in step 3 is checked on the bench, the in-flight check is in `inav-setup-scratch`, in its order; the flight in step 4 by the rules of the field: nobody within 15 m (30 m for 7″+ and for an X8), land at once on oscillation or drift, if RTH heads toward people, turn the NAV RTH switch off (in INAV 9.1.0 an active RTH switch outranks ANGLE, so selecting ANGLE does not end it), and a failsafe RTH ends once the link is back and the roll, pitch or yaw sticks move past `failsafe_stick_threshold` (50); do not post the Explorer map with your home coordinates publicly

### Step 1. Synthetic log and report
```bash
cd examples/inav-blackbox-report
python make_bbcsv.py LOG00001.01.csv                  # defects from 40 s, plus LOG00001.01.event
python make_bbcsv.py clean.01.csv --clean             # the same mission without defects, RTH by switch
python bb_report.py LOG00001.01.csv --acc1g 4096; echo rc=$?   # rc=1, there is a FAIL
python bb_report.py clean.01.csv --acc1g 4096; echo rc=$?      # rc=0
python -m pytest -q tests                             # 7 passed
```

**Where to run it.** `examples/inav-blackbox-report` is a folder of the course repository: get it with `git clone https://github.com/irreligious86/UAV-Education.git` and start from the `UAV-Education` folder (on Linux, macOS or WSL). The two scripts use only the Python standard library; the last line needs pytest (`python3 -m pip install pytest`, in a virtual environment if pip answers `externally-managed-environment`, as in `tools-overview`). No board or simulator is needed: `make_bbcsv.py` writes a made-up 104 s flight in the same CSV format that `blackbox_decode --merge-gps` prints, with planted defects or, with `--clean`, without them, and `bb_report.py` reads such a CSV and prints one line per check. On Linux, type `python3` where the block says `python`. Each report line starts with `info`, `WARN` or `FAIL`, then the check and what it found, with the times in seconds; `rc=1` after the first report means at least one FAIL, `rc=0` after the clean one means none. Checked while writing this text: the log with defects gives 3 FAIL lines (rx, vibration, gps) and `rc=1`, the clean flight only `info` lines and `rc=0`, and the tests print `7 passed`.

Compare the output with the worked example above. Then change one threshold (`--set vibe_ratio_fail=4`) and see which line changed status. Open the CSV in a spreadsheet or PlotJuggler and find by eye what the script found:
- the rise of `accVib` at 40 s
- `motor[2]` above the others
- the drop of `GPS_numSat` at 52 s
- the `failsafePhase` change at 70.6 s

A question for this step: the clean flight also has an RTH, yet the report does not say `RTH by failsafe`. Why? The answer is in the clean flight's `flightModeFlags` after 70.6 s.

### Step 2. Recording and decoding on the bench
1. Take the props off. In the CLI: `feature` (`BLACKBOX` must be in the list), `get blackbox_device`, `get blackbox_arm_control`, `blackbox` (the list of groups). Check that the `BLACKBOX` mode is not assigned, or is switched on.
2. `set blackbox_arm_control = 5`, `save`. Arm, move the sticks for 20–30 s, disarm.
3. Download the log (flash through Configurator, SD by taking the card out or with `msc`). In SITL with `blackbox_device = FILE` the file appears in the working directory: that way you can check decoding without a board at all.
4. Without a decoder: `grep -a "^H Firmware revision" LOG00001.TXT`, `grep -a "H looptime" LOG00001.TXT`, `grep -a "End of log" LOG00001.TXT`. Write down the disarm reason and check it against the table: a disarm by switch is 4.
5. `blackbox_decode --merge-gps LOG00001.TXT` and `python bb_report.py LOG00001.01.csv --acc1g <the number from H acc_1G>`. On the bench without GPS and without a battery (powered from USB) the GPS and battery checks are skipped, and the script says so.
6. Open the same log in INAV Blackbox Explorer and compare the duration and the end of the log: there should be about 5 s more after the disarm.

### Step 3. A failsafe on the bench without props
1. No props. Arm, throttle just above zero, switch the transmitter off. After a few seconds switch the transmitter on. If the vehicle is still armed, first move the roll, pitch or yaw stick well off center, then disarm: until a stick moves, the failsafe stays active and the firmware ignores the arming switch.
2. Decode the log. In the CSV find the time when `rxSignalReceived` became 0, and the first time when `failsafePhase` stopped being `IDLE`. The difference should be close to 200 ms + `failsafe_delay` × 100 ms.
3. Write down which phase the failsafe went to and which disarm reason `grep -a "End of log"` gave. Explain both with the "Failsafe in time" section and your own `failsafe_procedure` and `failsafe_throttle_low_delay`.

What you are looking for:
- the moment of the signal loss
- the trigger delay
- the chosen procedure
- how the disarm happened
The exact numbers depend on your settings and receiver; on the bench without GPS the RTH procedure cannot run.

### Step 4. A real flight
Set `blackbox_arm_control` back to 5–10 s, fly your usual plan (hover, POSHOLD, a short mission or RTH by switch) and run the same script. Check each WARN and FAIL line by eye in Explorer: the script is a first pass, not a verdict. For a plane, raise the vibration and motor thresholds with `--set`, or read only navigation and power.

### Step 5. A five-line analysis
Five points, each with a field, a time and a number:
1. log integrity: gaps, the end, the disarm reason
2. modes and failsafe: who changed the mode and when
3. mechanics and control: `accVib`, `axisRate` against `gyroADC`, motors
4. power
5. navigation and the conclusion: what to change.
Save the analysis next to the log, in the vehicle's folder, with the date.

Self-check: the lab is done when on the synthetic log the report ended with exit code 1 and shows the 304 ms gap, RTH by failsafe at 70.6 s with a 0.6 s delay, vibration from 40 s, motor 3 above the others and at the limit, 3.24 V per cell, 5 satellites, `navEPH` 1150 and `POS_TRUSTED` cleared, and on the clean flight exit code 0 with no WARN or FAIL; in your own bench log the firmware version, `looptime` and the disarm reason are found with `grep -a`, and in the failsafe log the time of the signal loss, the time of the phase change and the difference between them; a real log is run through the script and each WARN and FAIL line is checked in Explorer; for every log a five-point analysis with a field, a time and a number is written.

**Reference for the self-check.** A correct result: every statement of the analysis can be found in the CSV by field and time, as in the worked example. The answer to the question for step 1: in the clean flight after 70.6 s `NAVRTH` is among the switches, so the pilot started RTH. Typical wrong results:
1. "the pilot started RTH" because `navState` went to RTH: `navState` does not say who started it, the difference between `flightModeFlags` and `activeFlightModeFlags` does
2. "the failsafe triggered late" because the `RX_LOSS_DETECTED` phase is not visible: it is not supposed to be visible
3. "the GPS is broken" because at 54 s it left the point: the receiver lost satellites for 4 s, after 57 s the position is trusted again, and what needs fixing is the antenna installation and interference (`inav-gps`).

## diagnostics
- **Symptom:** after an arm and a disarm there is no new log at all
  - Possible cause: the `BLACKBOX` feature is off; `blackbox_device` points at the wrong storage.
  - What to do: `feature` in the CLI, and if `BLACKBOX` is missing, `feature BLACKBOX`, `save`; `get blackbox_device`.
- **Symptom:** the log holds only the header, or is much shorter than the flight
  - Possible cause: the `BLACKBOX` mode is assigned and its switch was off; the flash is full.
  - What to do: check the Modes tab and `flash_info`; download and erase the flash before flying.
- **Symptom:** there is no `End of log` line
  - Possible cause: the board lost power in the air, the card did not finish writing.
  - What to do: the last `vbat` and current values before the break, the BEC and connectors; check or replace the card.
- **Symptom:** gaps in time in the CSV
  - Possible cause: a slow SD card, or the UART of an external logger cannot keep up with the rate.
  - What to do: format the card, use a fast one; raise `blackbox_rate_denom` to 2 or 4; turn off groups you do not need (`GYRO_RAW`, `PEAKS_*`).
- **Symptom:** the vehicle went home or landed by itself
  - Possible cause: a failsafe from signal loss, a geozone, a lost position.
  - What to do: `activeFlightModeFlags` against `flightModeFlags`, then `rxSignalReceived` and `failsafePhase` at that moment; disarm reason 6 means a failsafe landing.
- **Symptom:** drift or "toilet bowling" in POSHOLD
  - Possible cause: too few satellites, a large `navEPH`, a misaligned compass.
  - What to do: `GPS_numSat`, `navEPH`, the `POS_TRUSTED` bit, the error of `navPos` from `navTgtPos`; the compass and its installation are in `inav-gps`.
- **Symptom:** `accVib` grows by a multiple during the flight
  - Possible cause: a prop or a motor came loose, the flight controller mount loosened.
  - What to do: find which motor's mean is above the others; balancing and mechanics before tuning (`f-frame-mech`).
- **Symptom:** a sensor shows 3 in `hwHealthStatus`
  - Possible cause: the sensor dropped off its bus (often a compass or barometer on I2C).
  - What to do: the time of the event, the sensor's wiring and power, interference from power wires.

## references
- INAV 9.1.0: docs/Blackbox.md | https://github.com/iNavFlight/inav/blob/9.1.0/docs/Blackbox.md | primary | A
- INAV 9.1.0: src/main/blackbox/blackbox.c | https://github.com/iNavFlight/inav/blob/9.1.0/src/main/blackbox/blackbox.c | primary | A
- INAV 9.1.0: src/main/flight/failsafe.c | https://github.com/iNavFlight/inav/blob/9.1.0/src/main/flight/failsafe.c | primary | A
- INAV 9.1.0: src/main/fc/settings.yaml | https://github.com/iNavFlight/inav/blob/9.1.0/src/main/fc/settings.yaml | primary | A
- INAV 9.1.0: src/main/navigation/navigation_private.h | https://github.com/iNavFlight/inav/blob/9.1.0/src/main/navigation/navigation_private.h | primary | A
- INAV blackbox-tools (blackbox_decode) | https://github.com/iNavFlight/blackbox-tools | primary | A
- INAV Blackbox Explorer | https://github.com/iNavFlight/blackbox-log-viewer | primary | A

## checklist
- I know whether logging is on (the `BLACKBOX` feature), where the log goes (`blackbox_device`) and when (`blackbox_arm_control`, the `BLACKBOX` mode)
- Before analysing a crash I set logging to continue 5–10 s after the disarm
- I get the disarm reason with `grep -a "End of log"` and check it against the INAV table
- I tell RTH by failsafe from RTH by switch with `activeFlightModeFlags`
- I check navigation by satellites, `navEPH`, `POS_TRUSTED` and the position error
- The CSV script reads my log, and the analysis sits next to the log

## notes
- Logging settings, field groups, field names and units, the tables of `navState`, `navFlags`, modes, `hwHealthStatus` and disarm reasons are from the 9.1.0 tag sources (`blackbox.c`, `blackbox_io.c`, `settings.yaml`, `navigation_private.h`, `fc_core.h`, `runtime_config.h`); failsafe logic and delays are from `failsafe.c` 9.1.0.
- The CSV format, output file names and decoder limits are from the source `src/blackbox_decode.c` of the iNavFlight/blackbox-tools repository (commit cf74006). The decoder was run: built from the same commit, on two real logs from INAV 9.1.0 SITL (built from the 9.1.0 tag, receiver over MSP, logging to a file): a disarm by the switch gave `End of log (disarm reason:4)`, a signal loss gave `disarm reason:6`. These logs confirmed the column names (including `(flags)`), how flags are printed, `2 frames failed to decode` from the text at the end of the log, and no `.event` file for a log without events. The SITL run had no GPS, motors or battery, so those columns are checked against the source only. Explorer's behaviour is from the iNavFlight/blackbox-log-viewer v10.0.0 source.
- The output of step 1 was taken by running the course scripts. Steps 2–4 were not done on hardware: the 0.7 s failsafe delay and reason 6 are checked only in SITL with `DROP` and a receiver over MSP; with a real receiver, its own failsafe and the RTH procedure the numbers will differ, so step 3 gives what to look for rather than ready numbers. The name of the log download tab in INAV Configurator 9.1 was not checked.
