---
id: px4-logs
title: "PX4 logs: ULog, Flight Review and your own analysis with pyulog"
level: L3
readingTime: 40 min
firmware: PX4 1.18 (checked against v1.18.0)
status: published
added: 2026-12-15
tags:
  - PX4
  - ULog
  - logs
  - Flight Review
  - troubleshooting
related:
  - px4-intro
  - px4-setup-scratch
  - px4-safety-return
  - px4-control
  - px4-console-params
  - ap-logs
  - bf-blackbox
  - data-python
---

## summary
PX4 writes a ULog (`.ulg`) to the SD card: uORB topics at set rates, parameters, text messages and logging dropouts. This module gives you an order of analysis for a PX4 flight: what is logged and when (`SDLOG_*`), which topics to open first and how they map to ArduPilot messages, how to read Flight Review plot by plot, and how to make your own first pass with a `pyulog` script. The lab uses a synthetic log with planted defects, a GPS failure in SITL and a real log.

## theory
### What is logged and when
The logger (`src/modules/logger`) starts at boot and writes a file according to `SDLOG_MODE`:

| `SDLOG_MODE` | When it logs |
|---|---|
| 0 (default) | from arming to disarming |
| 1 | from boot to disarming (the SITL setting) |
| 2 | from boot to shutdown |
| 3 | while AUX1 is above 30 % |
| 4 | from the first arming to shutdown |

`SDLOG_BACKEND` sets where: bit 0 is the SD card, bit 1 is a stream over MAVLink, the default is 3 (both). Every arming starts a new file, and the folders are named by date (if GPS time is available) or `sess001`, `sess002`. The roots on the card are `log/` for flight logs and `mission_log/` for a small mission log (`SDLOG_MISSION`: 0 is off, 1 is all mission messages, 2 is geotags only). Rotation and the file limit (`SDLOG_MAX_SIZE`, `SDLOG_ROTATE`) are in `px4-intro`; on NuttX a single file cannot be larger than about 2 GB. In the console: `logger status` (whether it is logging, the rate, dropouts), `logger on` and `logger off` for a manual start and stop.

### Profiles and default rates
`SDLOG_PROFILE` is a mask of topic sets; the default is 1 (bit 0, Default).

| Bit | Set | When to enable |
|---|---|---|
| 0 | Default | always |
| 1 | Estimator replay | EKF2 analysis with replay |
| 2 | Thermal calibration | sensor thermal calibration |
| 3 | System identification | model identification |
| 4 | High rate | tuning: setpoint and rate at the loop rate |
| 5 | Debug | debugging your own modules |
| 6 | Sensor comparison | comparing several IMUs |
| 7 | Computer Vision and Avoidance | external vision |
| 8 | Raw FIFO high-rate IMU (Gyro) | gyro spectrum before the filters |
| 9 | Raw FIFO high-rate IMU (Accel) | accelerometer spectrum before the filters |
| 10 | Mavlink tunnel message logging | MAVLink tunnel |
| 11 | High rate sensors | barometer, GPS, compass, rangefinder and optical flow at up to 100 Hz (no IMU) |

The intervals in the Default set (`logged_topics.cpp`, v1.18.0) define what you can see at all:

| Topic | Interval | What follows from it |
|---|---|---|
| `sensor_combined` | every sample | raw accelerometer and gyro for the vibration peak-to-peak |
| `vehicle_angular_velocity`, `vehicle_rates_setpoint` | 20 ms (50 Hz; in SITL `vehicle_angular_velocity` is 10 ms) | rate tracking is coarse; bit 4 for tuning |
| `vehicle_attitude`, `vehicle_attitude_setpoint` | 50 ms | angles |
| `vehicle_thrust_setpoint`, `vehicle_torque_setpoint` | 20 ms | what the controller asked for |
| `actuator_motors`, `actuator_servos`, `esc_status` | 100 ms | motor commands and ESC telemetry at 10 Hz |
| `battery_status` (up to 3 instances) | 200 ms | voltage, current, warning level |
| `sensor_gps` (up to 2) | 1000 ms | satellites, accuracy, jamming, once a second |
| `vehicle_gps_position` | 100 ms | the selected GPS solution |
| `vehicle_imu_status` (up to 4) | 1000 ms | vibration metrics and clipping counters |
| `estimator_status` | 200 ms | EKF2 test ratios |
| `estimator_status_flags`, `estimator_event_flags` | 10 ms | EKF2 flags and events |
| other `estimator_*` | 500 ms (10 ms in SITL) | innovations, EKF2 sensors |
| `failure_detector_status`, `logger_status` | 100 and 200 ms | failure detector, the logger itself |
| `input_rc` | 500 ms | the transmitter, twice a second |

In the default set `vehicle_status` and `failsafe_flags` have no rate limit. Your own set is the file `etc/logging/logger_topics.txt` on the card (in SITL, `build/px4_sitl_default/rootfs/fs/microsd/etc/logging/logger_topics.txt`): lines of the form `topic_name interval_ms [instance]`, added to the profile.

### How a ULog file is built
The header is 16 bytes: the magic `ULog` and `0x01 0x12 0x35`, a version byte, and the start time in microseconds since boot. Then come messages: a `uint16` size, a `uint8` type and the body. The definitions section has compatibility flags (`B`), topic formats (`F`), information (`I`: `sys_name`, `ver_hw`, `ver_sw_release_str`, `sys_uuid`) and parameters (`P`). The data section has a subscription with an ID (`A`), data (`D`), text messages with a level (`L`, levels 0–7 as in syslog: 3 is ERROR, 4 is WARNING, 6 is INFO), a dropout (`O`, how many milliseconds were lost) and parameter changes. This has three consequences: every time is in microseconds since boot, not since arming; the parameters are right in the log, as they were in flight; a dropout is a separate event and does not have to be guessed from a gap.

### Topics to start with
| Question | PX4 (topic.field) | ArduPilot (`ap-logs`) |
|---|---|---|
| Vibration | `vehicle_imu_status.accel_vibration_metric`, `gyro_vibration_metric`, `accel_clipping[3]`; raw `sensor_combined.accelerometer_m_s2` | `VIBE` |
| Rate tracking | `vehicle_rates_setpoint` against `vehicle_angular_velocity.xyz` | `RATE` |
| Angles | `vehicle_attitude_setpoint` against `vehicle_attitude` | `ATT` |
| Motors | `actuator_motors.control[]` (0…1, `NaN` means disarmed) | `RCOU` |
| Battery | `battery_status.voltage_v`, `current_a`, `discharged_mah`, `warning` | `BAT` |
| GPS | `sensor_gps.satellites_used`, `eph`, `jamming_indicator`, `jamming_state` | `GPS`, `GPA` |
| EKF | `estimator_status.*_test_ratio`, `estimator_status_flags` | `XKF4` |
| Modes and failsafe | `vehicle_status.nav_state`, `failsafe`; `failsafe_flags` | `MODE` |
| Messages | logged messages (`L`) and events | `MSG`, `ERR` |

`accel_vibration_metric` is computed as `m = 0.99·m + 0.01·|a − a_prev|` (m/s², the difference between neighboring samples). It is not a peak-to-peak value but a smoothed "roughness": compare it with the start of the same flight, not with an ArduPilot limit. The PX4 documentation gives a limit for the peak-to-peak of the raw acceleration: strong vibration is anything above 2–3 m/s² peak-to-peak. Clipping must be zero: it is a count of samples in which the accelerometer hit its range.

`estimator_status.*_test_ratio` is a smoothed test ratio: while it stays above 1, EKF2 rejects this sensor's measurements; single rejections show only in `estimator_aid_src_*.innovation_rejected` (the theory of gates is in `px4-control`).

### Order of analysis
1. **Where the log ends.** A log that ends in the air means a power loss or a hard fault. On STM32 boards a hard fault is written to the root of the card as a `fault_<date>.log` file: check for it.
2. **Logging dropouts.** `O` messages or the `Dropouts` line in `ulog_info`. A 400 ms dropout at the moment of an event hides the event itself.
3. **Messages.** WARNING and above, by time: what fired first. In a real log read them with `ulog_messages`: it also decodes PX4 events, and the cause of a failsafe is often only there; `ulog_report.py` shows plain text only ("Failsafe activated").
4. **Modes.** `nav_state` and the `failsafe` flag: was the mode changed by the pilot or by a failsafe.
5. **Vibration.** While it is high, the rest is not analyzed.
6. **Control.** Rate setpoint against the estimate, then the motors: saturation and imbalance.
7. **Power.** Sag and warning level, and whether they coincide with events.
8. **Navigation.** GPS (satellites, `eph`, jamming) and the EKF2 test ratios at the moment of the problem.

The order is the same as in `ap-logs`, with two steps moved earlier: logging dropouts and messages. In PX4 a failsafe leaves text in the log, and that text is the first thing to look for.

### Flight Review plot by plot
Flight Review (logs.px4.io, the "Flight Review" documentation page) builds a report from an uploaded log. What counts as normal on each plot:

| Plot | Normal according to the documentation | What a deviation means |
|---|---|---|
| Roll/Pitch/Yaw Angle and Angular Rate | the estimate follows the setpoint | lag means a soft tune, oscillation means an aggressive one (`px4-control`); rate needs the High rate profile |
| Actuator Controls FFT | one peak below about 20 Hz (needs High rate) | peaks above that mean noise in D or a frame resonance |
| Acceleration Power Spectral Density | yellow only up to a few Hz | bands at the motor frequency; with the default 80 Hz filters, vibration at 50 Hz is not filtered |
| Raw Acceleration | the z axis does not touch x and y in hover | if it does, vibration is too high |
| Raw High-rate IMU | the spectrum before the filters | needs `IMU_GYRO_RATEMAX` = 400 and profile bit 8 or 9 with the other bits off; only the first IMU is logged; put both parameters back after the test |
| Actuator Outputs | motors are not at the limit and close to each other | neighboring motors apart means the center of gravity is off; opposite motors apart means a tilted motor (yaw) |
| GPS Uncertainty | at least 12 satellites, `eph` < 1 m, `epv` < 2 m | fewer means the position modes work worse |
| GPS Noise & Jamming | jamming indicator around 40 or below | 80 and above means the installation has to be checked; USB 3 is a known source of interference |
| Thrust and Magnetic Field | the magnetic field norm is constant and does not grow with throttle | if it grows, a power wire is near the compass |
| Estimator Flags (Estimator Watchdog in the docs) | all flags are zero | a flag means EKF2 rejected a sensor |
| Sampling Regularity | delta t around 5 ms (4 ms in SITL) | spikes at multiples of the step are logger skips; others come from driver scheduling; a growing `timeslip` means overload |
| Logged Messages | a table of WARNING and ERROR | the first message before the problem |

Flight Review is public by default: logs at logs.px4.io/browse are published under CC-BY, and a log holds the home coordinates and the route. Encrypted logs (the "Log Encryption" page) must be decrypted before analysis; the public Flight Review does not accept them.

### Tools
| Tool | What it is for |
|---|---|
| QGC → Analyze Tools → Log Download | download a `.ulg` from the card over MAVLink |
| Flight Review | a first overall look, a link for discussion |
| PlotJuggler | any topic and field, your own formulas, a synchronized cursor |
| Foxglove (with the PX4 converter) | the log together with 3D and ROS data |
| `pyulog` | command line and Python: your own report, CSV |
| FlightPlot, PX4Tools, MAVGCL, Data Comets | more viewers from the documentation list |

Rule of choice:
- "what happened at all" is Flight Review
- "look at a field that is not on the plots" is PlotJuggler
- "the same check on ten logs" is your own `pyulog` script

Log streaming over MAVLink (bit 1 of `SDLOG_BACKEND`) is for vehicles with no card on board: a link from about 50 KB/s, one client, MAVLink 2 (`MAV_PROTO_VER`); the logger uses at most 70 % of the link rate, and you check it with `mavlink status`, the `ULog rate` line.

### pyulog: command line and Python
`pip install pyulog` (version 1.4.0) installs the commands:

| Command | What it prints |
|---|---|
| `ulog_info flight.ulg` | duration, dropouts, the topic list with message counts; `-v` adds performance counters and long info messages; parameters are in `ulog_params` |
| `ulog_messages flight.ulg` | text messages with the time since boot |
| `ulog_params flight.ulg` | all parameters as they were in flight |
| `ulog2csv -m vehicle_imu_status -o out flight.ulg` | CSV for a topic (without `-m`, all topics) |
| `ulog2kml flight.ulg` | a track for Google Earth (first `pip install simplekml`) |

```python
from pyulog import ULog
import numpy as np

ulog = ULog("flight.ulg")
d = ulog.get_dataset("vehicle_imu_status").data       # dict: field -> numpy array
t = (d["timestamp"] - ulog.start_timestamp) / 1e6      # seconds from the start of the log
print("accel vibe max:", d["accel_vibration_metric"].max(),
      "clipping z:", int(d["accel_clipping[2]"][-1]))
for m in ulog.logged_messages:
    print((m.timestamp - ulog.start_timestamp) / 1e6, m.log_level_str(), m.message)
print("dropouts:", [x.duration for x in ulog.dropouts])
```

Arrays in a ULog are unrolled into indexed fields: `accel_clipping[2]`, `control[0]`. If a topic is logged in several instances (several IMUs), `get_dataset(name, instance)` takes the one you need; which IMU is selected for control is in `sensor_selection`.

A ready first pass is in `examples/px4-log-report`: `ulog_report.py` checks dropouts, messages, modes, vibration (the metric, clipping, the raw acceleration peak-to-peak), rate tracking, motors, battery, GPS and the EKF2 test ratios, and prints an `info`/`WARN`/`FAIL` line for each check; the limits are changed with `--set name=value`. Next to it, `make_ulog.py` writes a valid ULog byte by byte with planted defects: it shows that the check catches what it should.

### Pitfalls
- **The MAVLink `VIBRATION` message from PX4 is not to the spec.** `vibration_x` is the delta-angle coning metric, `vibration_y` is gyro vibration, `vibration_z` is accelerometer vibration; in ArduPilot x/y/z are the accelerometer axes. GCS numbers from the two firmwares cannot be compared directly.
- **There is no vibration check before arming.** Commander does not block arming for vibration; the land detector uses metric limits (`gyro` 0.02, `accel` 1.2) only to tell that the vehicle is at rest. The imbalanced propeller detector (`FD_IMB_PROP_THR` = 30, 0 disables it) only gives the warning "Imbalanced propeller detected"; its metric is `failure_detector_status.imbalanced_prop_metric`.
- **The `jamming_indicator` scale is u-blox's.** The Flight Review limits of 40 and 80 are for it; another receiver may fill the field differently or not at all.
- **`NaN` in the motors.** `actuator_motors.control` is `NaN` while the vehicle is disarmed: an unfiltered mean gives `NaN`.
- **Time since boot.** In SITL with `SDLOG_MODE` = 1 the log starts before arming, and `ulog_messages` shows times tens of seconds larger than the "flight time".
- **SITL rates are different.** In SITL the angular velocity and `estimator_*` are logged more often than on a flight controller: a rate-based metric from SITL does not carry over to hardware.
- **The limits are for multirotors.** On a boat or fixed-wing log the same checks give false WARN lines: waves are not frame vibration.

### Worked example: a log with planted defects
`make_ulog.py demo.ulg` writes 90 s of a mission flight on a 6S 1500 mAh pack: from 35 s the flight controller mount is loose and motor 3 is unbalanced, at 41 s there is a 420 ms logging dropout, at 44–50 s the GPS is jammed, and the pack starts at 35 %. The report `ulog_report.py demo.ulg` (exit code 1, there is a FAIL), line by line in the order of analysis:

1. `WARN log dropouts: 1, total 420 ms`: there is a dropout, and events at 41 s may be missing from the log.
2. Messages: 44.0 s `WARNING GPS jamming detected`, 53.1 s `WARNING Low battery`, 70.6 s `CRITICAL Critical battery` and `Failsafe activated`.
3. `modes ... 70.8 s RTL (failsafe) -> 78.8 s LAND (failsafe)`: the mode was changed by a failsafe, not by the pilot; the cause is in the line above, the battery.
4. `vibration`: the metric is ×4.3 of the start of the flight from 35 s, z clipping is 689 samples (FAIL), the raw acceleration peak-to-peak is up to 23.7 m/s² against a limit of 3 (FAIL): mechanics, and analyzing control before fixing them makes no sense.
5. `rates`: the RMS error is about 11 deg/s over the whole flight: about 1 before 35 s and 14 after, a consequence of the vibration, not of the tune.
6. `motors`: motor 3 is at ≥ 0.95 for 8.7 % of the air time (38–46 s), the m3 mean is 0.56 against 0.42 for the others: no headroom for control, the motor or prop needs replacing.
7. `battery`: LOW from 53.2 s, CRITICAL from 70.8 s, 539 mAh used: the flight started on an undercharged pack.
8. `gps` and `ekf`: 7 satellites and `eph` 3.5 m at 44 s, the jamming indicator up to 120 and `DETECTED` at 44–49 s, `pos_test_ratio` 1.47 for six seconds: EKF2 rejected GPS because of the interference, not because of itself.

The five-line conclusion:
- motor 3 imbalance and a loose mount from 35 s (z clipping, peak-to-peak 23.7); do not fly until both are fixed
- motor 3 saturated at 38–46 s
- GPS jamming at 44–49 s, EKF2 rejected the position
- RTL on critical battery (this log has `COM_LOW_BAT_ACT` set to return; the default 0 only warns) at 70.8 s after a start at 35 %
- a 420 ms logging dropout at 41 s, so copy the logs off the card, then format it
The method is the same as in `ap-logs`: every item is a topic, a field, a time and a number.

### Place in the system
- **Receives:** uORB topics from every module (`px4-architecture`): EKF2 and the controllers (`px4-control`), sensors and drivers (`px4-setup-scratch`), commander and failsafe (`px4-safety-return`); `SDLOG_PROFILE` and `logger_topics.txt` set what is logged and how often, and the SD card and console are covered in `px4-console-params`.
- **Provides:** facts for the analysis: who changed the mode, whether a motor saturated, whether EKF2 rejected a sensor; data for your own metrics and spectra (`data-python`); "before and after" logs for tuning (`px4-control`) and for checking failsafes (`px4-safety-return`).
- **If you get this wrong:** you start with EKF2 while the accelerometer clips → you treat the navigation when the cause is the flight controller mount (`f-frame-mech`). You tune on the Default profile → angular velocity at 50 Hz, an empty FFT in Flight Review, D and filters set blind (`px4-control`). A slow SD card → logging dropouts hide exactly the moment of the failure.

## practice
> **Lab card**
> - **Goal:** make a first pass of a PX4 log with a `pyulog` script, find the planted defects in a synthetic log, then analyze a GPS failure in SITL and a real log and write a five-line conclusion
> - **Equipment and software:** Python 3 with `pyulog` and `numpy`, the `examples/px4-log-report` folder from the course repository; PX4 v1.18 SITL (`make px4_sitl gz_x500`); QGC; a real flight log, if you have one
> - **Input data:** the synthetic `demo.ulg` and the clean `clean.ulg` from `make_ulog.py`; a SITL log from `build/px4_sitl_default/rootfs/log/`; your own `.ulg` log
> - **Steps:** 1 is the synthetic log and report; 2 is a GPS failure in SITL, the report and Flight Review; 3 is a real log; 4 is the five-line analysis
> - **Expected result:** on `demo.ulg` a report with exit code 1 and all eight sections, on `clean.ulg` no WARN or FAIL; in the SITL log the GPS failure is visible by time, with its effect on EKF2 and the failsafe action; a five-line analysis next to each log
> - **Pass criteria:** the script prints vibration, clipping and the acceleration peak-to-peak; logging dropouts and messages of WARNING and above are found; rate tracking and motor saturation are assessed; GPS and the EKF2 test ratios are checked; every analysis has five items with a topic, a time and a number; in full in the self-check at the end
> - **Typical errors:** the motor mean is `NaN` because points without arming were not dropped; event times do not match Flight Review because time is counted from boot, not from arming; vibration WARN on a boat or fixed-wing because the limits are for multirotors; no logs in SITL because you are looking in the wrong folder
> - **Safety:** work without hardware (synthetic data, SITL, ready logs), no risk; the public Flight Review shows the home coordinates: for your own logs choose Share by Link (anyone with the link can open it) or PlotJuggler

### Step 1. Synthetic log and report
```bash
cd examples/px4-log-report
pip install pyulog numpy
python make_ulog.py demo.ulg                  # defects from 35 s
python make_ulog.py clean.ulg --clean         # the same flight without defects
python ulog_report.py demo.ulg; echo rc=$?    # rc=1, there is a FAIL
python ulog_report.py clean.ulg; echo rc=$?   # rc=0
ulog_info demo.ulg                            # Dropouts: count: 1, max: 420 ms
ulog_messages demo.ulg                        # 0:01:04.000 WARNING: GPS jamming detected
```
**What these commands are.** `examples/px4-log-report` is a folder of the course repository, so run the block from the repository root. `make_ulog.py` writes a fake flight log with planted defects (no simulator needed), and `ulog_report.py` is the course's checker that prints one line per finding. `ulog_info` and `ulog_messages` are not in the folder: they are command-line tools that come with pyulog. If pip answers `externally-managed-environment` (Ubuntu 24.04, Raspberry Pi OS Bookworm), make a virtual environment first, as in `tools-overview`: `python3 -m venv .venv`, then `source .venv/bin/activate`, and install again. Inside the virtual environment the command `python` exists; outside it, on Ubuntu, type `python3`. `echo rc=$?` prints the exit code of the command before it: 1 means the report found at least one FAIL, 0 means a clean flight. PlotJuggler is a separate desktop program (`sudo snap install plotjuggler` on Ubuntu); open `demo.ulg` with its Load Data button.

Compare the output with the worked example above. The times in `ulog_messages` are 20 s larger than in the report: the log starts 20 s after boot, and the report counts from the start of the log. Change one limit (`--set rate_rms_dps=12`) and see which line changes its status. Open `demo.ulg` in PlotJuggler and find by eye what the script found: clipping in `vehicle_imu_status`, saturation of `actuator_motors.control[2]`.

### Step 2. GPS failure in SITL
1. Build and start SITL: `make px4_sitl gz_x500`. In SITL `SDLOG_MODE` = 1 and `SDLOG_PROFILE` = 131 by default, so the log holds more data than on a vehicle.
2. In QGC upload a short mission and start it (or use `commander takeoff` in the console).
3. After 20–30 s, in the pxh console: `param set SIM_GPS_USED 0`; 15 s later, `param set SIM_GPS_USED 10`. Do not skip the second command: the value is saved for the next run. (`failure gps off` is accepted in Gazebo but changes nothing: `GZBridge.cpp`, v1.18.0.) Note the time on the console clock.
4. If the vehicle is still in the air after GPS is back, type `commander land`. Wait for landing and disarming. The log is in `build/px4_sitl_default/rootfs/log/<date>/`, the last file.
5. `python ulog_report.py <log>.ulg` and `ulog_messages <log>.ulg`; then upload the log to Flight Review (or open it in PlotJuggler) and compare: GPS Uncertainty, Estimator Flags, Logged Messages.

What you look for: the moment of the failure (satellites drop to 0 and `eph` rises to 100 m in `sensor_gps`, the `gps` line of the report), the reaction of EKF2 (test ratios, flags), the failsafe message and action (the `modes` line). Write down the time of each step from the first `param set` command and compare it with the console time.

### Step 3. A real log
Download your own flight log (QGC → Analyze Tools → Log Download) and run the same script. Start with `ulog_info`: duration, dropouts, whether the topics you need are there. On a vehicle that is not a multirotor, change the limits with `--set` or read only what applies to the vehicle. Check every WARN and FAIL line by eye in Flight Review or PlotJuggler: the script is a first pass, not a verdict.

### Step 4. Five-line analysis
Five items, each with a topic, a time and a number:
1. log integrity, the end and dropouts
2. vibration and clipping
3. control, rate tracking and motors
4. power
5. navigation and failsafe, the conclusion and what to change.
Save the analysis next to the log in the vehicle's folder with the date.

Self-check: the lab is done when on `demo.ulg` the report ended with exit code 1 and shows a 420 ms dropout, z clipping, an acceleration peak-to-peak above 3 m/s², motor 3 saturation, battery warnings, GPS jamming and `pos_test_ratio` above 1, and on `clean.ulg` exit code 0 with no WARN or FAIL; in the SITL log the moment of `param set SIM_GPS_USED 0`, the EKF2 reaction and the failsafe action are found, and the time of each matches the console after correcting for the log start; the real log is run through the script and every WARN and FAIL line is checked in Flight Review or PlotJuggler; for every log a five-item analysis with a topic, a time and a number is written.

**Reference for the self-check.** A correct result: every statement of the analysis can be found in the log by topic and time, as in the worked example. Typical wrong results:
1. "vibration is fine" because a metric of 6 m/s² is below ArduPilot's 30: PX4 uses a different metric, compare it with the start of the flight and look at clipping and peak-to-peak
2. "EKF2 is broken" when `pos_test_ratio` > 1 during jamming: EKF2 correctly rejected bad GPS, and the cause is the interference
3. event times from `ulog_messages` copied into the analysis as flight time: they are times since boot.

## diagnostics
- **Symptom:** the log ends in the air
  - Possible cause: loss of board power or a hard fault.
  - What to do: a `fault_*.log` file in the root of the SD card (STM32 boards), the supply voltage before the end, the BEC and connectors.
- **Symptom:** `ulog_info` shows logging dropouts
  - Possible cause: an SD card write pause of a few hundred milliseconds, the buffer overflowed.
  - What to do: copy all logs off the card, then format it, use a card recommended in the documentation, remove extra topics from `logger_topics.txt`.
- **Symptom:** `accel_clipping` is increasing, the raw acceleration peak-to-peak is above 2–3 m/s²
  - Possible cause: an unbalanced prop or motor, a hard-mounted flight controller.
  - What to do: do not fly until it is fixed. Take the propellers off before you touch the motors or the mount, then balancing, dampers, a frame check, before tuning and filters (`f-frame-mech`).
- **Symptom:** Flight Review has no Actuator Controls FFT, angular velocity looks "stepped"
  - Possible cause: the Default profile, angular velocity at 50 Hz.
  - What to do: for a tuning flight, `SDLOG_PROFILE` with bit 4 (High rate).
- **Symptom:** a failsafe in the log, and the pilot touched nothing
  - Possible cause: battery, RC or data link loss, low position accuracy.
  - What to do: the last WARNING or CRITICAL before the `nav_state` change, then `failsafe_flags` at that moment (`px4-safety-return`).
- **Symptom:** `pos_test_ratio` is above 1, fewer than 12 satellites
  - Possible cause: GPS interference (USB 3, a video transmitter), a poor antenna installation.
  - What to do: the jamming indicator and `jamming_state` at that moment, move the antenna away from the interference sources.

## references
- PX4 Guide v1.18: Log Analysis using Flight Review | https://docs.px4.io/v1.18/en/log/flight_review.html | primary | A
- PX4 Guide v1.18: Flight Log Analysis | https://docs.px4.io/v1.18/en/log/flight_log_analysis.html | primary | A
- PX4 Guide v1.18: Logging | https://docs.px4.io/v1.18/en/dev_log/logging.html | primary | A
- PX4 Guide v1.18: ULog File Format | https://docs.px4.io/v1.18/en/dev_log/ulog_file_format.html | primary | A
- PX4 Guide v1.18: Log Encryption | https://docs.px4.io/v1.18/en/dev_log/log_encryption.html | primary | A
- PX4-Autopilot v1.18.0: src/modules/logger/logged_topics.cpp | https://github.com/PX4/PX4-Autopilot/blob/v1.18.0/src/modules/logger/logged_topics.cpp | primary | A
- PX4-Autopilot v1.18.0: src/modules/logger/module.yaml | https://github.com/PX4/PX4-Autopilot/blob/v1.18.0/src/modules/logger/module.yaml | primary | A
- pyulog (PX4, GitHub) | https://github.com/PX4/pyulog | primary | A

## checklist
- I know when a log is written (`SDLOG_MODE`) and what is in it (`SDLOG_PROFILE`)
- I start the analysis with the end of the log, dropouts and messages
- I judge PX4 vibration by clipping and peak-to-peak, not by ArduPilot limits
- I enable High rate before a tuning flight
- My `pyulog` script reads my log, and the analysis is stored next to the log

## notes
- Logger parameters, topic sets and intervals are from `src/modules/logger/module.yaml` and `logged_topics.cpp` of the v1.18.0 tag; the vibration metrics are from `vehicle_imu_status.msg` and `VehicleIMU.cpp`; the plot limits are from the "Flight Review" page of the v1.18 documentation.
- The step 1 output was captured by running the course scripts with `pyulog` 1.4.0. SITL was not run in this pass: the effect of `SIM_GPS_USED` on `sensor_gps` is read from the code, and after how many seconds the failsafe fires is **not verified**, so step 2 says what to look for rather than giving ready numbers.
