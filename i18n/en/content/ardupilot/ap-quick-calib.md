---
id: ap-quick-calib
title: "ArduPilot in brief: accelerometer, compass and radio calibration"
level: L1
readingTime: 12 min
firmware: ArduCopter 4.7 · Mission Planner
status: published
added: 2026-12-16
tags:
  - ArduPilot
  - Mission Planner
  - calibration
  - in brief
related:
  - ap-quick-firmware
  - ap-setup-scratch
  - ap-sensors
next:
  - ap-setup-scratch
source: content/ardupilot/ap-quick-calib.md
source_hash: 1acb591376d4
---

## summary
The second short article of the beginners' series: the three mandatory calibrations after flashing, accelerometer, compass and radio, in Mission Planner, in order and without extra theory. What to do before them, what can go wrong and how to tell that a calibration was accepted. Compass details, fitness and interference from the power wiring are in `ap-sensors`; the full setup is in `ap-setup-scratch`. Lab: calibrate the board (or, in SITL, trigger and clear three arming failures caused by missing calibrations) and save the parameters after the calibrations.

## theory

### What we calibrate and why
After flashing, the board knows neither how its sensors are mounted nor what your transmitter sends. The three calibrations are in Mission Planner under SETUP → Mandatory Hardware, and the copter will not arm without the first two:

| Calibration | Screen | What breaks without it | Message if it is not done |
|---|---|---|---|
| Accelerometer | Accel Calibration | the horizon and holding a tilt | `PreArm: 3D Accel calibration needed` |
| Compass | Compass | heading, and with it Loiter, RTL and missions | `PreArm: Compass not calibrated` |
| Radio | Radio Calibration | the sticks do not use their full travel, throttle and modes are off | the firmware only checks the limits, see below |

All three are done on USB, with no battery and no propellers, and none of them can be done while armed. One thing comes before them: the board orientation. If the arrow on the board does not point forward, set `AHRS_ORIENTATION` first; otherwise the accelerometer learns the wrong "up" and the compass built into the board may fail to calibrate at all.

### Accelerometer: six positions
Accel Calibration → **Calibrate Accel**. Mission Planner asks you to place the vehicle in turn: level, on its right side, on its left side, nose down, nose up and on its back. Place it, press **Click when Done**, go to the next one.

The main rule: the vehicle must be still at the moment you press. That matters more than the exact angle: apart from the first, level position, each position may be up to 20° off. Do not hold it in your hands; prop it up or lay it on the floor. The level position is the most important: the firmware will treat it as level in flight. It is better to calibrate the board already mounted in the frame.

At the end Mission Planner shows "Calibration Successful!", and Messages shows `PreArm: Accels calibrated requires reboot`: the new values take effect after a reboot.

**Calibrate Level** on the same screen does not replace the full calibration; it corrects the level position once the board is in the frame: put the vehicle in its level flying attitude and press the button. It corrects only roll and pitch, up to 10°, and works only after a full calibration. For very large vehicles there is **Simple Accel Cal**, one level position; it calibrates only the main offsets, so it is an acceptable compromise rather than the best result.

### Compass: rotate until the green bars fill
Calibrate the compass away from metal and anything that makes a magnetic field: not on a metal desk, not next to a laptop or a power supply, and with no phone in your pocket. The wiki asks for a good 3D GPS lock, so go outdoors if needed.

Compass → in the Onboard Mag Calibration section, **Start**. Then hold the vehicle in the air and rotate it so that each side (front, back, left, right, top and bottom) points down at the ground for a few seconds in turn. In practice that is six full turns, each with a different side down. The green bars extend to the right; on success you hear three rising tones and a window asks you to reboot the autopilot. Until the reboot, arming reports `PreArm: Compass calibrated requires reboot`.

If it does not work:
- Mission Planner retries by itself, so keep rotating.
- Move to another place and take the electronics out of your pockets: interference is the usual cause.
- Check `AHRS_ORIENTATION`: with a wrong board orientation the compass inside the board may fail to calibrate.
- Only then press Cancel and choose a more relaxed **Fitness**.
- If it still fails, raise `COMPASS_OFFS_MAX` (the default in 4.7 is 1800).
- If one compass keeps failing and you trust the others, disable it.

You do not need to recalibrate the compass at a new location: the firmware contains a model of the Earth's magnetic field.

{{lesson:ap-sensors|Why calibration fails, what fitness means and how to measure interference from the power wires: the sensors module.}}

### Radio: channels first, then the extremes
Check the transmitter first. Disconnecting the battery is a must: during radio calibration you can arm the vehicle by accident. The transmitter is on, any trims are centred. Radio Calibration shows green channel bars. If there are none, the receiver is not wired correctly, not configured (ELRS needs the serial port protocol, `ap-setup-scratch`) or not bound.

Check that the sticks land on the right channels. Copter defaults: 1 roll, 2 pitch, 3 throttle, 4 yaw, 5 flight modes, 6 an optional tuning knob, 7–12 auxiliary switches. Check the directions too. The roll, throttle and yaw bars move the same way as the stick, while the **pitch bar moves the opposite way**. That is correct, but many transmitters are set the other way by default. Reverse a wrong channel in the transmitter itself, so that logs and outputs stay consistent.

Then **Calibrate Radio** → OK on the warning → move every stick, switch and knob to its limits → **Click when Done** → sticks centred, throttle down → OK. Normal values are about 1100 at the bottom and 1900 at the top.

The firmware checks the radio lightly: it refuses to arm only if one of the four main channels has `RCn_MIN` above 1300 or `RCn_MAX` below 1700. The defaults, 1100 and 1900, pass this check. So an uncalibrated radio does not stop arming, and without a receiver you get a different message, `RC not found`. Calibrate the radio anyway: stick travel, hover throttle and the failsafe thresholds depend on it.

ESCs on DShot or CAN need no calibration. ESC calibration is only for PWM and is described in step 6 of the `ap-setup-scratch` module.

### Place in the system
- **Receives:** a flashed board that Mission Planner can see (`ap-quick-firmware`); the correct board orientation; a receiver that already sends channels.
- **Provides:** a calibrated accelerometer and compass to the attitude and heading estimate (EKF, `ap-ekf`) and to the arming checks; channel ranges to the modes, the throttle and the failsafe (`ap-setup-scratch`, `ap-safety-fs`); a parameter file after the calibrations.
- **If you get this wrong:** the vehicle was held in hand during the accelerometer calibration → the horizon is off and the copter drifts on takeoff; the compass was calibrated next to a metal desk → the heading is wrong and in Loiter the copter circles in a "toilet bowl"; the pitch channel is reversed → stick forward pulls the vehicle backwards.

## practice
> **Lab card**
> - **Goal:** do the three mandatory ArduPilot calibrations in the right order and confirm from the messages and parameters that the firmware accepted them
> - **Equipment and software:** a flight controller with ArduPilot (after `ap-quick-firmware`), a USB cable, Mission Planner, a transmitter and receiver; an external compass with GPS if you have one; without a board, SITL (`ap-sitl`)
> - **Input data:** the list of `PreArm` messages of a fresh board from `ap-quick-firmware`; the default parameter file; the direction of the arrow on the board
> - **Steps:** 1 orientation; 2 accelerometer and Calibrate Level; 3 compass; 4 radio; 5 save the parameters and compare the messages; for SITL, step 6
> - **Expected result:** the accelerometer and compass `PreArm` messages are gone; the ranges of the four main channels are below 1300 and above 1700; a `.param` file after the calibrations
> - **Pass criteria:** all three calibrations ended with a success message and a reboot; the horizon and heading on the HUD behave correctly; the pitch bar moves against the stick; the parameter file is saved
> - **Typical errors:** holding the vehicle during the accelerometer calibration; calibrating the compass near metal; Calibrate Level instead of a full calibration; radio calibration with the battery connected; no reboot after a calibration
> - **Safety:** battery disconnected, propellers off; the board is powered over USB; outdoors, rotate the vehicle by hand with no battery

### Step 1. Orientation
Look where the arrow on the board points. If not forward, set `AHRS_ORIENTATION` (for example `Yaw90`) and reboot the board. Check on Flight Data: tilt the vehicle nose down and the pitch on the HUD goes down; tilt it right and the roll goes right. If the directions are swapped, the orientation is wrong and it is too early to go on.

### Step 2. Accelerometer
SETUP → Mandatory Hardware → Accel Calibration → Calibrate Accel. Go through the six positions, pressing Click when Done each time with the vehicle still. Wait for "Calibration Successful!" and the `Accels calibrated requires reboot` message, then reboot the board. If the board is already in the frame, put the vehicle on a level surface in its flying attitude and press Calibrate Level.

### Step 3. Compass
Move away from metal and electronics. If you have GPS, go outdoors and wait for a 3D fix. Compass → Onboard Mag Calibration → Start, rotate the vehicle until all the bars are full and the three tones sound. Reboot the board. Point the vehicle's nose north by a phone compass: the heading on the HUD should show roughly north. An error of tens of degrees is a reason to check the orientation and calibrate again.

### Step 4. Radio
Battery disconnected, transmitter on. On Radio Calibration check channels 1–5 and the bar directions: pitch against the stick. Calibrate Radio, every control to its limits, Click when Done, throttle down, OK. Write down `RC1..4_MIN/MAX` from the summary.

### Step 5. Save and compare
Full Parameter List → Save to file, with a name like `2026-12-16_calibrated.param`. Write down the `PreArm` messages that remain and compare them with the fresh board's list. The accelerometer and compass messages should be gone. The ones left are about what is not set up yet, for example GPS or failsafe. They are covered in the article about PreArm.

### Step 6. Without a board: SITL
In SITL the calibrations are already in the simulator parameters (`copter.parm`: `INS_ACCOFFS_X/Y/Z = 0.001`, `COMPASS_OFS_X/Y/Z = 5, 13, −18`, `RC1..8 = 1000…2000`). So we check how the firmware catches their absence. In Full Parameter List set `INS_ACCOFFS_X/Y/Z = 0`, `COMPASS_OFS_X/Y/Z = 0` and `RC3_MIN = 1350`, then try to arm in Stabilize. Write down the messages in Messages. Then restore the values from `copter.parm` or load the saved parameter file and check that these three messages are gone.

Self-check: the lab is done when, on a board, all three calibrations are finished and confirmed by a reboot, the accelerometer and compass `PreArm` messages are gone, the ranges of channels 1–4 are written down and pass the 1300/1700 limits, the pitch bar moves against the stick and the `.param` file after the calibrations is saved; in SITL, when the three failure messages are written down and shown to clear after the parameters are restored.

**Reference for the self-check.** On a board: after a full accelerometer calibration you get `PreArm: Accels calibrated requires reboot`, and after the reboot `3D Accel calibration needed` no longer appears; after the compass calibration, `Compass calibrated requires reboot`, and after the reboot `Compass not calibrated` is gone, with the HUD heading close to north when the nose points north; the radio summary shows about 1100/1900, a little different on different transmitters. In SITL, with zero `INS_ACCOFFS`, zero `COMPASS_OFS` and `RC3_MIN = 1350`, the ArduCopter 4.7.2 code leads to `PreArm: 3D Accel calibration needed`, `PreArm: Compass not calibrated` and `PreArm: Throttle radio min too high`; after the parameters are restored they go away.

## diagnostics
- **Symptom:** the accelerometer calibration fails or the horizon is off after it
  - Possible cause: the vehicle moved at the moment of pressing or was held in hand; a wrong `AHRS_ORIENTATION`.
  - What to do: check the orientation (step 1), repeat the calibration with the vehicle propped up, the level position on a level surface; then Calibrate Level in the frame.
- **Symptom:** the compass does not calibrate, the bars fall back to the left
  - Possible cause: metal or electronics nearby, a wrong board orientation, a fitness setting that is too strict.
  - What to do: another place, no phone in your pocket; check `AHRS_ORIENTATION`; only then Cancel and a more relaxed Fitness; then a higher `COMPASS_OFFS_MAX`; disable a doubtful compass.
- **Symptom:** `PreArm: Compasses inconsistent`
  - Possible cause: the compasses show different headings, for example one of them is disturbed by nearby wiring or mounted differently from what the parameters say.
  - What to do: if this keeps appearing and the external compass is calibrated, disable the internal compass, as the wiki suggests; details in `ap-sensors`.
- **Symptom:** still `requires reboot` after the calibration
  - Possible cause: the board was not rebooted, so the new values are not applied yet.
  - What to do: reboot the board (reconnect USB) and connect again.
- **Symptom:** pitch stick forward, and the bar moves the same way
  - Possible cause: the pitch channel is not reversed in the transmitter for ArduPilot.
  - What to do: reverse the channel in the transmitter (or `RC2_REVERSED`) and repeat the radio calibration.
- **Symptom:** `PreArm: Throttle radio min too high` (or `… max too low`)
  - Possible cause: the radio calibration was saved without moving the sticks all the way.
  - What to do: repeat Calibrate Radio, moving every stick to its end stop.

## references
- Accelerometer Calibration — ArduPilot (accessed 2026-12-16) | https://ardupilot.org/copter/docs/common-accelerometer-calibration.html | primary | A
- Compass Calibration — ArduPilot | https://ardupilot.org/copter/docs/common-compass-calibration-in-mission-planner.html | primary | A
- Radio Control Calibration — ArduPilot | https://ardupilot.org/copter/docs/common-radio-control-calibration.html | primary | A
- Pre-Arm Safety Checks — ArduPilot | https://ardupilot.org/copter/docs/common-prearm-safety-checks.html | primary | A
- ArduPilot source, Copter-4.7.2: AP_Arming.cpp, AP_Arming_Copter.cpp, AP_Compass.cpp | https://github.com/ArduPilot/ardupilot/tree/Copter-4.7.2/libraries | primary | A

## checklist
- Before the calibrations I check the board orientation
- I calibrate the accelerometer without holding the vehicle and reboot the board
- I calibrate the compass away from metal, preferably with a 3D fix
- I check the channels and directions before the radio calibration: pitch moves against the stick
- I save the parameters after the calibrations

## notes
- This article retells in its own words the ArduPilot Wiki pages on calibration (listed in references). ArduPilot Wiki content is © ArduPilot Dev Team, licensed CC BY-SA 3.0 (https://creativecommons.org/licenses/by-sa/3.0/); as an adaptation, this article is distributed under CC BY-SA 4.0, not under the course's general license.
- Facts checked against the wiki source text (the ArduPilot/ardupilot_wiki repository, 2026-12-16) and the Copter-4.7.2 code: the 1300/1700 radio limits and the 1100/1900 defaults (`AP_Arming`, `RC_Channel`), the messages `3D Accel calibration needed`, `Accels calibrated requires reboot` and `Throttle radio min too high` (`AP_Arming`), `Compass not calibrated` with zero offsets and `COMPASS_OFFS_MAX` 1800 (`AP_Compass`; the wiki still names 850). The SITL messages are derived from the code, not captured from a run.
- Language: the English version is written from the English primary sources above; the Russian and Ukrainian versions are translations of it. The build still keeps Russian in `content/` until the source flip described in `docs/I18N.md`.
