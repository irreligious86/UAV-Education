---
id: bf-blackbox
title: "Blackbox: diagnostics and tuning from flight data"
level: L2
readingTime: 55 min
firmware: Betaflight 2025.12 (checked against 2025.12.5)
status: published
added: 2026-03-23
tags:
  - Blackbox
  - logging
  - tuning
  - diagnostics
  - PID
references:
  - title: "Blackbox flight data recorder — Betaflight Documentation"
    url: "https://betaflight.com/docs/wiki/guides/current/Black-Box-logging-and-usage"
    tier: primary
    stack: betaflight
  - title: "Blackbox logging internals"
    url: "https://www.betaflight.com/docs/development/Blackbox-Internals"
    tier: primary
    stack: betaflight
  - title: "How to Use Blackbox in Betaflight — Oscar Liang"
    url: "https://oscarliang.com/blackbox/"
    tier: secondary
    stack: betaflight
  - title: "How to Tune Filters & PID with Blackbox — Oscar Liang"
    url: "https://oscarliang.com/pid-filter-tuning-blackbox/"
    tier: secondary
    stack: betaflight
  - title: "Betaflight Blackbox Explorer"
    url: "https://github.com/betaflight/blackbox-log-viewer"
    tier: primary
    stack: betaflight
related:
  - bf-pid
  - bf-filters
  - bf-cli
  - bf-tuning-method
  - bf-motor-balance
  - bf-failsafe
  - diag-logs
next:
  - bf-custom
---

## summary

The quad “fell on its own”, “shut off in the air” or “went into failsafe”, and from memory you can no longer tell what happened. The flight controller knows more: Blackbox, the flight recorder in Betaflight, wrote down thousands of numbers every second. After this lesson you can record a log that is good enough to analyze, open it, find out who stopped the motors, and see the noise before and after the filters. Most of the lab needs no drone: it is arithmetic and a run of the course grader on synthetic logs; if you have the hardware, you also record and check a log of your own.

{{lesson:bf-motor-balance|The first thing worth extracting from a hover log is the balance of the four motors (center of gravity, a weak motor, a yaw offset), with a ready-made Python script.}}

## theory

### Purpose and architecture of Blackbox

After a flight you are left with a feeling: “it shook on the way down”, “it shut off by itself”. The flight controller is left with numbers: what you asked for with the sticks, what the gyro measured and what went to the motors, a thousand or more times every second. Blackbox is the part of Betaflight that writes these numbers down, so that afterwards you can go through the flight from data and not from that feeling.

A log is a table: one row per recorded moment, one column per signal. Blackbox can record the state of the controller on every control loop iteration (up to 8 kHz); how often it really writes a row and which columns it keeps are settings, and this lesson goes through them in order. The same table then serves three jobs: tuning, looking for noise, and failure analysis (what happened when the quad fell).

### The fields needed most often

Every column of the table is a field. These are the ones you will open most often: first what the field means in plain words, then its name in the log.
- time: the moment of each row;
- the sticks themselves: `rcCommand[0..3]`;
- the turn rate you asked for (the **setpoint**: the sticks after rates, the value the PID controller compares the gyro with): `setpoint[0..3]`;
- what the gyro measured: `gyroADC[0..2]` (after the filters) and `gyroUnfilt[0..2]` (before, when the field is enabled);
- the accelerometer: `accSmooth[0..2]`;
- the work of the PID controller, the P/I/D values and the summed output: `axisP/I/D/F[0..2]`;
- the commands to the ESCs: `motor[0..3]`;
- the motor RPM that the ESCs report over DShot telemetry: `eRPM[0..3]`;
- battery voltage and current: `vbatLatest`, `amperageLatest`;
- the signal level of the radio link (RSSI): `rssi`;
- eight debug values, chosen with `debug_mode`: `debug[0..7]`;
- modes, state and the failsafe phase: `flightModeFlags`, `stateFlags`, `failsafePhase` (see “Failure analysis” below);
- GPS frames (if present);
- events (E frames, see “How the log file is built”): the arming beep, disarm, flight mode change.

The log header contains about 190 key parameters in 4.5 and about 240 in 2025.12 (PIDs, rates, filters, motors), but not the whole `diff`: there is no `aux`, `serial`, OSD or failsafe, and only `diff all` is a full backup.

### Log format and storage devices

The controller has to put the log somewhere, and the place decides how long you can record. There are three options:
- onboard flash (usually 2–16 MB), a memory chip on the flight controller itself: it fills in minutes (16 MB lasts 2.7–4.6 minutes of a 2 kHz log with all fields);
- an SD card (preferable for long sessions): it holds hours of recording;
- an external logger over a UART, a serial port of the controller: “Recording parameters” below says how it is switched on.

For an SD card, FAT32 and a card with low write latency are recommended.

### How the settings affect log quality

The log rate is the number of rows written to the table every second. The rule: to judge how the quad follows the sticks a lower rate is enough, to see noise you need a higher one, and the higher the rate, the faster the memory fills.
- 1 kHz: basic PID analysis;
- 2 kHz (or 1.6 kHz for the BMI270, a gyro that Betaflight reads at 3.2 kHz): detailed noise/filter analysis.

If the looptime (the period of one run of the PID loop) is short, that is, the PID rate is high, you may need to raise the baud rate or lower the logging rate, otherwise frames can be dropped.

### The physical meaning of the noise spectrum

A spectrum splits the shaking of the gyro into frequencies and shows at which frequency it shakes hardest.

{{lesson:ctl-signals|What the axes of a spectrum mean and how to recognize a peak by the way it behaves with throttle.}}

Each band of the spectrum has its usual cause and its usual cure:
- `<20 Hz`: useful dynamics, the motion of the quad itself; it is not filtered;
- `20–100 Hz`: vibration, propwash (shaking when the quad drops into its own turbulent air, usually in a descent) or PID problems; more often solved by mechanics and PID;
- `100–250 Hz`: frame resonances/play; the dynamic notch zone;
- `>250 Hz`: motor/prop noise and harmonics; the RPM filter zone.

The goal of filtering is to suppress high-frequency noise without adding unnecessary delay in the useful band.

### Recording parameters
What is recorded, when and where is decided by a handful of settings. They are CLI settings (the CLI tab of Betaflight App) and are changed with `set`, for example `set blackbox_disable_gyrounfilt = OFF`:
- `blackbox_device`: where the log is written (SPIFLASH / SDCARD / SERIAL);
- `blackbox_sample_rate`: which share of the PID loop runs gets into the log (1/1, 1/2, 1/4, … of the PID rate: an 8 kHz PID rate with 1/4 gives a 2 kHz log);
- `blackbox_mode`: when recording runs (NORMAL: on arming; MOTOR_TEST; ALWAYS: on the ground too, for measuring gyro noise/bias);
- `blackbox_high_resolution`: finer gyro/setpoint resolution;
- `blackbox_disable_*`: disables groups of fields (`acc`, `rc`, `gyrounfilt`, `rpm`, `gps`…), which saves data rate; the groups are listed in the table below;
- `debug_mode`: which 8 debug values to log (`RPM_FILTER`, `D_LPF`, `DSHOT_RPM_TELEMETRY`, `FEEDFORWARD`, `GPS_RESCUE_*`, `AUTOPILOT_ALTITUDE`, `RTH`…).

{{lesson:bf-cli|How to open the CLI tab and how to view and change settings with `get` and `set`.}}

Differences between versions. From 2025.12 `blackbox_device` has one more value, VIRTUAL, for SITL, and in place of the debug mode `AUTOPILOT_ALTITUDE` versions before 2025.12 had `GPS_RESCUE_THROTTLE_PID`. The `GYRO_SCALED` mode, the raw gyro before the filters, does not exist in 2025.12, where the `gyroUnfilt` field replaces it; 4.5 has it.

An external logger uses the Blackbox logging function on a UART in the Ports tab (`serial <id> 128 …` with the blackbox baud rate); there are no separate `blackbox_uart`/`blackbox_baud` settings in 4.5 or 2025.12.

How fast the memory fills: 2 kHz with the full set of fields is on the order of 60–100 KB/s, so 16 MB of flash lasts 2.7–4.6 minutes (about 3.4 at 80 KB/s), while an SD card lasts hours.

{{diagram:chart-blackbox-flash-minutes|At 60–100 KB/s (2 kHz, all fields) 16 MB of flash lasts 2.7–4.6 minutes, 8 MB at 80 KB/s — 102 s, 2 MB — 26 s; long sessions need an SD card.}}

The table lists the groups of fields that `blackbox_disable_*` switches off. Everything is enabled by default (`fields_disabled_mask = 0`); a group without its sensor is not logged anyway. The number shows how many values each main frame holds (for a quadcopter with 4 motors):

| Parameter | What it disables | Values | When to disable |
|---|---|---|---|
| `blackbox_disable_pids` | `axisP`, `axisI`, `axisD`, `axisF` | up to 12 (`axisD` on yaw only with `d_yaw` ≠ 0) | almost never: without them the tune cannot be analyzed |
| `blackbox_disable_rc` | `rcCommand[0..3]` | 4 | if `setpoint` is there and the sticks are not needed |
| `blackbox_disable_setpoint` | `setpoint[0..3]` | 4 | never for tuning |
| `blackbox_disable_bat` | `vbatLatest`, `amperageLatest` | 2 | rarely: needed for sag |
| `blackbox_disable_mag` | `magADC[0..2]` | 3 (if there is a compass) | there is a compass, but it is not being analyzed |
| `blackbox_disable_alt` | `baroAlt`, `surfaceRaw` | 1–2 (baro/rangefinder) | no altitude-related work |
| `blackbox_disable_rssi` | `rssi` | 1 | — |
| `blackbox_disable_gyro` | `gyroADC[0..2]` (after the filters) | 3 | never |
| `blackbox_disable_gyrounfilt` | `gyroUnfilt[0..2]` (before the filters) | 3 | after the filters are tuned, to save data rate |
| `blackbox_disable_acc` | `accSmooth[0..2]` | 3 | the first candidate when data rate is short on an acro quadcopter |
| `blackbox_disable_debug` | `debug[0..7]` | 8 (only with `debug_mode` ≠ NONE) | `debug_mode = NONE` gives the same result |
| `blackbox_disable_motors` | `motor[0..3]` | 4 | never |
| `blackbox_disable_rpm` | `eRPM[0..3]` | 4 (only with DShot telemetry) | after the RPM filter has been verified |
| `blackbox_disable_gps` | the separate GPS frames (G/H) | — | no GPS analysis |

In 2025.12 two more settings were added to those listed in the table: `blackbox_disable_attitude` for the `imuQuaternion[0..2]` field, when an accelerometer is present, and `blackbox_disable_servos` for `servo[0..7]`, only with servos in the mixer. The settings themselves are in `cli/settings.c`, and the field conditions are in `testBlackboxConditionUncached()` in `blackbox/blackbox.c`.

Four commands look after the storage. Type them in the same CLI tab:
- `flash_info` shows the size and usage of the onboard flash
- `flash_erase` erases it (it prints dots until done; this is the same as the Erase flash button in the Blackbox tab or the BLACKBOX ERASE mode, id 31)
- `sd_info` shows the SD card state (`Not configured`, `None inserted`, `Startup failed`, or the card's manufacturer, capacity and manufacture date)
- `msc` reboots the FC into USB mass storage mode, where logs are copied as files from both flash and SD (if the storage is not ready, it prints `Storage not present or failed to initialize!`)

### How the log file is built
This is background: you can read a log without it. Two frame types are still worth remembering, S and E, because you need them right below, in the failure analysis.

Blackbox records the internal state of the flight controller at the highest possible rate so that control algorithms can be simulated offline, debugged and analyzed on data from real flights. A log is built from frames of several types:

- I frames (intra): complete frames that can be decoded independently.
- P frames (inter): delta frames that rely on prediction.
- G/H frames: GPS data.
- S frames (slow): state that changes rarely. The failsafe phase and the flight mode flags are written there.
- E frames (event): state transitions. The arming beep, a disarm with its reason code, a flight mode change and an in-flight adjustment each leave an event. Failsafe has no event of its own: look at `failsafePhase`.

Predictors and variable-length encoding are used for compression, which makes it possible to store a large amount of data at a moderate data rate.

Events in the log (E frames) include in-flight adjustments: a value change made through Adjustments is logged as an `INFLIGHT_ADJUSTMENT` event (the function number and the new value; in step and absolute mode this happens for all functions, and among the select functions only for the rate profile and HORIZON_STRENGTH, `fc/rc_adjustments.c`), so Blackbox Explorer shows the moment in the flight when D became 42. Slots and functions are covered in bf-adjustments.

### Failure analysis: disarm, failsafe and modes
A log is not only for tuning. After “it fell on its own”, “it shut off in the air” or “it went into failsafe”, the log answers three questions: who stopped the motors, when the link was lost, and what the controller was really doing. Everything below was checked against the Betaflight 2025.12.5 source and Blackbox Explorer 10.0.0.

**How a log ends.** On disarm the firmware writes a Disarm event with a reason code and closes the log (with `blackbox_mode = ALWAYS` it stays open). In Explorer it is a marker on the graph, `Disarm: <reason>`. A log that stops in the air without this marker means the board lost power, rebooted or ran out of flash. Look at `vbatLatest` over the last seconds and at `flash_info`.

| Code | Reason | When it fires |
|---|---|---|
| 0 | ARMING_DISABLED | arming was disabled over MSP (configurator, OSD menu) |
| 1 | FAILSAFE | failsafe stage 2: DROP or the end of a failsafe landing |
| 2 | THROTTLE_TIMEOUT | `auto_disarm_delay`: throttle at minimum, only with MOTOR_STOP and without airmode |
| 3 | STICKS | disarm with the sticks |
| 4 | SWITCH | the ARM switch |
| 5 | CRASH_PROTECTION | `crash_recovery = DISARM`, or an impact during GPS Rescue |
| 6 | RUNAWAY_TAKEOFF | runaway takeoff protection |
| 7 | GPS_RESCUE | an impact while landing in GPS Rescue |
| 8 | SERIAL_COMMAND | the code is reserved; nothing in 2025.12.5 uses it |
| 9 | LANDING | an impact after takeoff with centred sticks and zero throttle, threshold `landing_disarm_threshold` (default 0, off) |
| 10 | CRASHFLIP | leaving crash flip (turtle) mode |

Explorer 10.0.0 only knows the names up to 8, so it shows 9 and 10 as numbers: `Disarm: 9` means LANDING.

**The failsafe phase** is written in S frames as the `failsafePhase` field, next to `rxSignalReceived` (are packets arriving) and `rxFlightChannelsValid` (are the channels usable). Values in 2025.12:
- 0 IDLE
- 1 RX_LOSS_DETECTED
- 2 LANDING
- 3 LANDED
- 4 RX_LOSS_MONITORING
- 5 RX_LOSS_RECOVERED
- 6 GPS_RESCUE
Explorer names only 0–3 and shows the rest as numbers.

**How long failsafe takes.**
- When packets stop, the controller holds the last channel values for 300 ms, then substitutes the rxfail values (stage 1).
- When there has been no valid data for longer than `failsafe_delay` (default 15, that is 1.5 s), stage 2 starts according to `failsafe_procedure`; the default is DROP, which is a disarm with code 1.
- The exception: if the throttle was at minimum for longer than `failsafe_throttle_low_delay` (default 100, that is 10 s), the controller disarms at once, with no stage 1 (except with the GPS Rescue procedure).
- Leaving failsafe needs `failsafe_recovery_delay` of valid data (default 5, that is 0.5 s).

So in a log “the link dropped for 1 s and came back” looks like `rxSignalReceived = 0` with no change of `failsafePhase` to 2–3, and “it fell 1.5 s after the link was lost” looks like a Disarm with code 1.

**Switch versus mode.** The `flightModeFlags` field in S frames and the mode change event record the mask of modes switched on by the switches (`rcModeActivationMask`), not what the controller is doing. When failsafe starts GPS Rescue on its own, the mask will not show it; look for `failsafePhase = 6`. The other way round, ANGLE on the switch does not yet mean the mode was working.

**Syncing with video.** On arming, when the beeper sounds, the firmware writes a Sync beep event. That beep on the video's sound track lets you line the video up with the log.

### A method for reading a log in 5 minutes
1. Open the log in Blackbox Explorer and look at the whole flight first: are there gaps (dropped frames mean the storage could not keep up), how far `vbat` sags under load, and whether `rssi/LQ` dropped.
2. Open the gyro spectrogram (before/after) and find the motors and the resonances (see the module “Signals and spectra”): the “after” picture shows what got through the filters.
3. Overlay `setpoint` on `gyro` for roll and judge by eye. The bad signs are overshoot (the response flies past the setpoint) and bounce-back (the gyro swings back the other way after the stick stops). Then look at the noise in `axisD`.
4. Compare `motor[0..3]`: all four should run symmetrically (one above the others means imbalance/mechanics), and none should sit in saturation at 100%.
5. Get the numbers with Python (`data-python`) and enter them into the decision table.

{{lesson:bf-tuning-method|One log shows a state, two show the effect of a change: how to compare logs A and B by noise, tracking error and motor temperature, with a script.}}

### A worked example: “one motor runs hotter”
In the log, `motor[2]` is 8% above the others in hover and `eRPM[2]` is lower, so the motor produces less thrust: a damaged prop, a bearing or a twisted frame; the noise in `gyroUnfilt` at 2×RPM of this motor is higher. The fix is mechanical, not PID. Without the log this would have looked like “D needs tweaking”.

{{diagram:blackbox-chain|Where in the flight controller loop the main Blackbox fields are taken from and how the log gets into the analysis tools.}}

### Place in the system

- **Receives:** the gyro before and after the filters (`bf-filters`), the setpoint from the stick chain (`bf-rates-rc`), the P, I, D, F terms and the motor commands (`bf-pid-reg-in-bf`), eRPM from DShot telemetry (`bf-rpm-filter`).
- **Provides:** the “before/after” spectrum for filter tuning (`bf-filters`); the setpoint/gyro overlay and metric values for tuning (`bf-pid`, `data-python`); adjustment events for checking what was changed in flight (`bf-adjustments`).
- **If you get it wrong here:** the `gyroUnfilt` or `eRPM` field is disabled → there is nothing to compare the filtered gyro against and no way to check whether the RPM filter covers the real RPM; the filter decision is made blind (`bf-filters`, `bf-rpm-filter`). The log is recorded at 1 kHz instead of 2 kHz → it is enough for basic PID analysis but not for a detailed look at noise and filters (`bf-filters`).

## practice
> **Lab card**
> - **Goal:** calculate the log rate, the time to fill the flash and the frame contents, assign spectrum peaks to bands and run the course grader on synthetic logs and, with hardware, on your own
> - **Equipment and software:** Python 3 and `numpy`, the grader in `examples/blackbox-grader/`, Blackbox Explorer, PIDscope; for hardware, an FC with flash or SD and ESCs with Bidirectional DShot
> - **Input data:** PID rates and `blackbox_sample_rate`, flash sizes of 16, 8 and 2 MB; peaks at 15, 60, 180 and 320 Hz; `make_bf_fixture.py` synthetic logs (`good`, `noisy`, `imbalanced`, `saturated`, `no_rpm`)
> - **Steps:** 1: preparing the FC and the logging settings; 2: recording a log with maneuvers (in the field); 3–4: analysis in Blackbox Explorer and PIDscope; 5: filter tuning, with the `E` ≤ 1 % check (on the bench without props); 6: the grader on your own log; 7: without hardware (part 1, items 1–5, a paper calculation; part 2, the grader on synthetic data)
> - **Expected result:** rate, flash-time and frame-value calculations; the `imbalanced` prediction written before the run; grader output on five logs; your own log with `RESULT: PASS` or analyzed `[FAIL]` lines
> - **Pass criteria:** log rates of 1000, 2000 and 1600 Hz; 16 MB lasts 273, 205 and 164 s; a 40-value frame, 33 after disabling `acc` and `rc` (43 and 36 in 2025.12); the grader gives one PASS and four FAIL; on hardware, your own log gives `RESULT: PASS`, or every `[FAIL]` line has its value, limit and cause written down; the full criteria are in the self-check at the end
> - **Typical errors:** 41 or 48 values: yaw `axisD` or the `debug` fields were counted; a flash time 60 times too long: seconds were written as minutes; the grader exits with an import error: `numpy` is not installed
> - **Safety:** the calculation and the grader involve no hardware and no physical risk; the `E` ≤ 1 % check is done on the bench with props off and the battery connected; fly only after a first hover, with nobody within 30 m and sharp maneuvers at least 15 m up; on oscillation, desync or a motor too hot to hold for 5 s, land, disarm and go back to the last working setting


### Step 1. Preparing the hardware and software

Hardware:
- an FC with flash or an SD slot,
- ESCs with Bidirectional DShot (BLHeli_32/Bluejay),
- a well-made, mechanically stiff build.

Setup:
- enable `BLACKBOX`,
- set the `logging rate` (usually 2 kHz): this rate is set with `blackbox_sample_rate`, see “Recording parameters”,
- for noise analysis leave the `gyroUnfilt` field enabled, that is, `blackbox_disable_gyrounfilt` stays OFF (in 4.5, either that or `debug_mode = GYRO_SCALED`; 2025.12 does not have this mode),
- enable the RPM filter (`bf-rpm-filter`).

### Step 2. Recording a log and the maneuvers

Blackbox normally starts on arming and stops on disarming. Fly this only after a first hover (`bf-setup-scratch`, item 13), in an open area with nobody within 30 m, and at least 15 m up for sharp inputs, punch-outs and drops. Land and disarm, and go back to the last working setting, if you hear oscillation, a motor stutters (desync), or a motor is too hot to hold a finger on for 5 s after landing. For a good analysis, fly:
- a hover and straight-and-level flight,
- a throttle sweep `20% -> 100%`,
- sharp rolls/flips,
- throttle pumps,
- sharp turns (a propwash check).

### Step 3. Working with Blackbox Explorer

1. Download the `.bbl` (Mass Storage Mode): the `msc` command from “Recording parameters” reboots the FC into USB mass storage mode, and the logs are copied as files. Their names depend on the storage: on an SD card they are `LOG00001.BFL`, `LOG00002.BFL` and so on, from flash `BTFL_001.BBL`, `BTFL_002.BBL` and the combined `BTFL_ALL.BBL`. The format is the same; in the commands below, put in the name of your file.
2. Open the log in Blackbox Explorer. A log that was closed by a disarm ends with the `Disarm: <reason>` marker on the graph.
3. Check the header (`i`): it holds all the firmware parameters.
4. For analysis select `Gyro`, `Setpoint`, `P/I/D`, `Motor`, `Debug`.
5. Use `I/O` to mark sections of equal length.

Then go through the log with the list from “A method for reading a log in 5 minutes”.

### Step 4. PIDscope (formerly PIDtoolbox)

Since 2024 PIDtoolbox has been distributed as a paid subscription product; the open-source continuation is **PIDscope** (GPL-3.0, runs in the free GNU Octave, supports Betaflight 4.x and 2025.12 logs). It is useful for:
- estimating filter delay,
- comparing spectra in dB,
- step response analysis.

### Step 5. Step-by-step filter tuning

1. Record a log with the `gyroUnfilt` field (in 4.5, `debug_mode = GYRO_SCALED` also works) and a `throttle sweep`.
2. Assess the spectrum:
   - `<100 Hz` is more often solved by mechanics/PID,
   - `100–250 Hz` is the dynamic notch zone,
   - `>250 Hz` is the RPM filter zone.
3. Make sure bidirectional DShot works: props off, battery connected, Motors tab → I understand the risks → sliders at about 1100, read `E` (the share of DShot errors): no more than 1 %, and the RPM of every motor follows its slider. `E` alone is not enough: if the telemetry has gone silent, it can read 0 % with a frozen RPM.
4. Set the lowpass based on the spectrum.
5. Make changes iteratively: one parameter -> a new log -> a comparison.

### Step 6. Automatic log check
This step is for a log of your own from step 2; without hardware go straight to step 7, where the same grader runs on synthetic logs.

**What these programs are.** There are two, and both run on your computer, not on the quad. `blackbox_decode` is a separate program from Betaflight's blackbox-tools set: it turns the log file into a CSV, a table that Python can read. The course grader `check_bf_log.py` reads that CSV and checks the flight in four groups: `filters` (the noise left after the filters), `tracking` (how closely the gyro follows the setpoint), `motors` (saturation and imbalance) and `rpm` (whether RPM telemetry is in the log).

**Where to put it and what to install.** The grader is in the course files, in the `examples/blackbox-grader/` folder (this lesson's “Lab files” button, or a `git clone` of the course). It needs Python 3 and `numpy` (`pip install numpy`); without `numpy` the grader exits with an import error.

{{lesson:tools-overview|Python, a virtual environment and `pip install` for the course scripts are set up there.}}

**How to run it.** Open a terminal in the course folder, the one that holds `examples/`, and put the log file there.
1. Decode the log: `blackbox_decode LOG00001.BFL` gives `LOG00001.01.csv`.
2. Find the motor range: `grep -a motorOutput LOG00001.BFL` shows the `motorOutput` line of the log header, the low and the high end of the motor output. They go into `--motor-range`, for example `--motor-range 48,2047`.
3. Run the grader: `python examples/blackbox-grader/check_bf_log.py LOG.01.csv --lab all --motor-range <motorOutput from the log header>`. Put the name of your own CSV in place of `LOG.01.csv`.

**How to read it.** Every check is one line: `[PASS]` or `[FAIL]`, the group, what was measured, the value and the threshold; under a `[FAIL]` line the grader adds a line that says what the failure means. The last line is the verdict, `RESULT: PASS` or `RESULT: FAIL`, and the log rate in Hz. The thresholds are reference values for a 5", and they can be overridden with `--set` (for example, `--set noise_max_dps=6`) if you write down the reason.

**What to do with your result.** `RESULT: PASS` means the log is within the course thresholds. Otherwise write down the value, the threshold and the cause for every `[FAIL]` line; the grader names the possible causes in the line under it.

You can practice on synthetic data before using your own logs: `python examples/blackbox-grader/make_bf_fixture.py noisy.csv --kind noisy` (or `sluggish`, `oscillating`, `saturated`, `imbalanced`, `no_rpm`). Step 7 needs five kinds: `good`, `noisy`, `imbalanced`, `saturated` and `no_rpm`; `sluggish` (the gyro lags behind the setpoint) and `oscillating` (a 15 Hz wobble in hover) are not part of the lab.

### Step 7. An exercise without hardware: rate, flash and a grader run
You do not need a log of your own for this: the first part is arithmetic from the section “Recording parameters”, the second is running the course grader on synthetic logs with a defect known in advance.

**Part 1. Calculation.**
1. Log rate = PID rate × `blackbox_sample_rate`. In the theory section, 8 kHz and 1/4 give 2 kHz. Calculate it for 8 kHz and 1/8, for 4 kHz and 1/2, and for 3.2 kHz and 1/2.
2. Time until the flash is full = capacity / data rate. Calculate it for 16 MB at 60, 80 and 100 KB/s and for 8 MB and 2 MB of flash at 80 KB/s (1 MB = 1024 KB).
3. Using the field group table, count how many values the main frame has for a quadcopter under these conditions: `d_yaw` = 0, there is a barometer, no rangefinder and no compass, `debug_mode = NONE`, DShot telemetry works, all `blackbox_disable_*` = OFF. Then count how many remain after `blackbox_disable_acc = ON` and `blackbox_disable_rc = ON`.
4. The gyro spectrum has four peaks: 15, 60, 180 and 320 Hz. Assign each to a band from the section “The physical meaning of the noise spectrum” and write down how it is dealt with according to the section “Step-by-step filter tuning”.
5. From the list “PIDs, rates, filters, `aux`, `serial`, failsafe, OSD” write out what can be recovered from the log header.

**Part 2. The grader on synthetic data.** Here a second program from `examples/blackbox-grader/`, `make_bf_fixture.py`, writes a made-up log: a CSV in the `blackbox_decode` format with a defect known in advance. So you need neither a drone nor `blackbox_decode`, only what step 6 names: the course files, Python 3 and `numpy`. Work in a terminal opened in the course folder (it is the repository root, the one that holds `examples/`):
1. Before running anything, write down a prediction: which of the checks (`filters`, `tracking`, `motors`, `rpm`) should fail on an `imbalanced` log (the hint is in the worked example “one motor runs hotter”).
2. Make the log: `python examples/blackbox-grader/make_bf_fixture.py imbalanced.csv --kind imbalanced`. The command prints nothing; the file `imbalanced.csv` appears in the folder.
3. Grade it: `python examples/blackbox-grader/check_bf_log.py imbalanced.csv --lab all`. `--motor-range` is not needed here: the synthetic logs are written in the range that the grader takes by default.
4. Compare the output with your prediction and with the table below.
5. Repeat items 2–4 for `good`, `noisy`, `saturated` and `no_rpm`.

This is what you should get. The generator is deterministic: the numbers in the output must match the table (the output was captured with the grader from this repository).

| `--kind` | Result | `[FAIL]` lines and values |
|---|---|---|
| `good` | `RESULT: PASS (2000.0 Hz)` | none |
| `noisy` | `RESULT: FAIL` | `filters`: noise after the filters 12.94 °/s on roll and 12.95 on pitch (limit ≤ 4.0), attenuation 4.40 dB (limit ≥ 6.0); `tracking`: residual rate with the sticks centered 11.15 and 11.17 °/s (limit ≤ 6.0) |
| `imbalanced` | `RESULT: FAIL` | `motors` only: motor imbalance 0.1764 (limit ≤ 0.12) |
| `saturated` | `RESULT: FAIL` | `motors` only: saturation fraction 0.2001 (limit ≤ 0.02) |
| `no_rpm` | `RESULT: FAIL` | `rpm` only: `eRPM telemetry logged: None` |

Self-check: the lab is complete when:
- the log rates came out as 1000, 2000 and 1600 Hz;
- flash time: 16 MB lasts 273, 205 and 164 s (4.6, 3.4 and 2.7 min) at 60, 80 and 100 KB/s; 8 MB at 80 KB/s lasts 102 s, and 2 MB lasts 26 s; a difference of up to 3 % is acceptable if you used 1 MB = 1000 KB;
- the 4.5 main frame has 40 values, and 33 after disabling `acc` and `rc` (17.5 % fewer); in 2025.12 the three `imuQuaternion` values are added to both numbers, 43 and 36 (16.3 % fewer);
- the peaks are assigned like this: 15 Hz is useful dynamics and is not filtered; 60 Hz is vibration, propwash or PID, handled with mechanics and PID; 180 Hz is a frame resonance or play, in the dynamic notch zone; 320 Hz is motors and props, in the RPM filter zone;
- PIDs, rates and filters are recovered from the header; `aux`, `serial`, failsafe and OSD only from `diff all`;
- the prediction for `imbalanced` was written down before the run, and the grader output on the five logs matched the table: one PASS, four FAIL, with the values in the `[FAIL]` lines matching to the second decimal place;
- on hardware (if you have it): your own log gives `RESULT: PASS`, or every `[FAIL]` line has its value, limit and cause written down.

**Reference for self-check.** The count of values in the frame by the table (4.5), 40 in total; in 2025.12 with an accelerometer add 3 for `imuQuaternion`, which makes 43:
- PID 11 (P, I and F on three axes, D only on roll and pitch because `d_yaw` = 0);
- `rcCommand` 4;
- `setpoint` 4;
- battery 2;
- compass 0;
- altitude 1;
- `rssi` 1;
- `gyroADC` 3;
- `gyroUnfilt` 3;
- `accSmooth` 3;
- `debug` 0;
- `motor` 4;
- `eRPM` 4.

The correct prediction for `imbalanced` is that a single check, `motors`, fails: one motor works harder than the others while noise and tracking are normal; this is the same case as in the worked example, and the fix is mechanical.

Common wrong results:
- 41 or 48 values mean that `axisD` on yaw was counted with `d_yaw` = 0, or the 8 `debug` fields with `debug_mode = NONE`;
- if the flash time came out 60 times longer, seconds were written as minutes (16 MB at 80 KB/s is 3.4 minutes; the theory gives 2.7–4.6 minutes at 60–100 KB/s);
- if on `noisy` you expected only `filters` and `tracking` failed too, that is because noise that got through the filters also shows up as residual rate with the sticks centered, so there is no separate fault here;
- if the grader exited with an import error, `numpy` is not installed.

## diagnostics

- **Symptom:** a strong peak at `100–250 Hz` in the gyro log
  - Possible cause: a frame resonance/play.
  - What to do: check the mechanics and make sure the dynamic notch is active.

- **Symptom:** noise above `250 Hz` is not suppressed
  - Possible cause: the RPM filter is disabled or bidirectional DShot is set up incorrectly.
  - What to do: check that `E` is ≤ 1 % in Motors, enable the RPM filter (it exists only on the gyro, in both 4.5 and 2025.12; there is no separate D-term RPM filter).

- **Symptom:** spikes in `20–100 Hz`
  - Possible cause: insufficient P/D or excessive filtering (delay).
  - What to do: check the delay in PIDscope (or PIDtoolbox), adjust the filters and PIDs.

- **Symptom:** the drone became “mushy” after filtering
  - Possible cause: the cutoff frequencies are too low.
  - What to do: raise the gyro lowpass cutoff, check the D-term lowpass and the delay.

- **Symptom:** a log with gaps/artifacts
  - Possible cause: the write speed or the buffer.
  - What to do: use a good SD card, lower the logging rate if necessary.

- **Symptom:** nothing is recorded to onboard flash with Blackbox enabled
  - Possible cause: the memory is full.
  - What to do: `Erase Flash`, download the logs regularly.

- **Symptom:** incorrect frequencies in the spectrum
  - Possible cause: sections of different length are being compared.
  - What to do: mark equal intervals with `I/O`.
- **Symptom:** the log is cut short / “Log ends abruptly”
  - Possible cause: the flash is full or cannot keep up (DMA/speed), a weak SD card.
  - What to do: erase the flash, lower `blackbox_sample_rate`, disable unneeded fields, use an A1/U3 class card.
- **Symptom:** the log has no gyro before the filters
  - Possible cause: `blackbox_disable_gyrounfilt`, or an old version without the field.
  - What to do: enable the field (`set blackbox_disable_gyrounfilt = OFF`); on 4.5 `debug_mode = GYRO_SCALED` also works.
- **Symptom:** the log ends in the air with no `Disarm` marker
  - Possible cause: the board lost power, rebooted or ran out of flash.
  - What to do: look at `vbatLatest` over the last 2 s and at `flash_info`; check the BEC, the battery connector and the board's power soldering.
- **Symptom:** `Disarm: 1` 1–2 s after `rxSignalReceived` became 0
  - Possible cause: a link loss and the default failsafe (DROP).
  - What to do: find why the link was lost (antennas, range, LQ in the log); if you need a return home, set GPS Rescue as the failsafe procedure (`bf-failsafe`).

## references

- Blackbox flight data recorder — Betaflight Documentation | https://betaflight.com/docs/wiki/guides/current/Black-Box-logging-and-usage | primary | A
- Blackbox logging internals | https://www.betaflight.com/docs/development/Blackbox-Internals | primary | A
- Betaflight Blackbox Explorer | https://github.com/betaflight/blackbox-log-viewer | primary | A
- PIDscope: open-source GNU Octave continuation of PIDtoolbox | https://github.com/dzikus/PIDscope | secondary | B
- How to Use Blackbox in Betaflight — Oscar Liang | https://oscarliang.com/blackbox/ | secondary | B
- How to Tune FPV Drone Filters & PID with Blackbox — Oscar Liang | https://oscarliang.com/pid-filter-tuning-blackbox/ | secondary | B
