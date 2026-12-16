---
id: ap-quick-prearm
title: "ArduPilot in brief: why the copter will not arm"
level: L1
readingTime: 10 min
firmware: ArduCopter 4.7 · Mission Planner · SITL
status: published
added: 2026-12-16
tags:
  - ArduPilot
  - Mission Planner
  - arming
  - in brief
related:
  - ap-quick-calib
  - ap-setup-scratch
  - ap-safety-fs
next:
  - ap-setup-scratch
source: content/ardupilot/ap-quick-prearm.md
source_hash: fb19f8808806
---

## summary
The third short article of the beginners' series: what to do when the copter refuses to arm. Where to read the reason, how to tell `PreArm:` from `Arm:`, the most common messages of a first build grouped by cause, and why the checks must not be switched off. The full table of check groups and messages is in `ap-setup-scratch`. Lab: in SITL, trigger and clear two arming refusals and see what skipping a check really does; on a board, clear the messages of your own build.

## theory

### The copter tells you why, read it
Before every arm ArduPilot runs the pre-arm safety checks: calibrations, sensors, GPS, radio, battery, parameters. If one fails, the motors do not start. The firmware never refuses silently: it sends the reason as text. Where to look:

- **LED:** while a check is failing, the status LED flashes yellow (the patterns are in `ap-notify`). That tells you only that something is wrong.
- **HUD in Mission Planner:** connect over USB or telemetry and try to arm. The first reason is shown in red on the HUD.
- **Messages tab:** there you see all the reasons, not only the first one. The firmware runs every group of checks, so several messages can arrive at once. While disarmed, failing checks are repeated about every 30 s.

The prefix says when the check ran, not what failed. `PreArm:` comes from the background run while the vehicle is disarmed. `Arm:` is the answer to an arming attempt: the same checks plus a few that run only at that moment, such as throttle, lean angle and the safety switch. So `PreArm: Compass not calibrated` and `Arm: Compass not calibrated` mean the same problem.

To arm, hold throttle down and yaw right for about 5 seconds, but not longer than 15, or AutoTrim starts; a switch assigned with `RCx_OPTION` also works. Try with the propellers off until the messages are gone.

### The usual suspects
A first build almost always stops on the same few groups. Read the message, find its group, fix the cause:

| Group | Typical messages | First thing to do |
|---|---|---|
| Calibration | `3D Accel calibration needed`, `Compass not calibrated`, `… requires reboot` | do the calibration (`ap-quick-calib`) and reboot the board |
| Compass | `Compasses inconsistent`, `Compass offsets too high`, `Check mag field` | move away from metal, check the compass orientation, recalibrate |
| GPS and position | `GPS 1: Bad fix`, `High GPS HDOP`, `Need Position Estimate`, `AHRS: waiting for home` | go outdoors and wait for a fix, or arm in Stabilize, which needs no position |
| Radio | `RC not found`, `Throttle below failsafe`, `Throttle radio min too high` | switch the transmitter on, check the receiver, calibrate the radio |
| At the arm attempt | `Arm: Throttle too high`, `Arm: Leaning` | throttle fully down; put the vehicle on a level surface |
| Battery | `Battery 1 below minimum arming voltage`, `… low voltage failsafe` | charge the battery or check the voltage measurement |
| Board power | `Board (4.1v) out of range 4.3-5.8v` | on USB only: plug in the battery or try another cable |
| Safety switch | `Hardware safety switch`, `Arm: Safety Switch` | press the switch, usually on top of the GPS; with no switch, `BRD_SAFETY_DEFLT = 0` and a reboot |
| Switches | `Disarm Switch on`, `Duplicate Aux Switch Options` | flip the disarm switch to low; one function on one channel only |
| Logging | `Logging failed`, `No SD card` | insert or format the SD card, reboot |

Two habits save most of the time. First, read the whole message and act on its words: `Need Position Estimate` is not a GPS fault if you are indoors in Loiter. Second, fix messages from the top of Messages and check again after each fix: one cause, for example a missing compass calibration, can bring several messages.

{{lesson:ap-setup-scratch|Every check group with its bit, seventeen messages of a first build with causes, and what stays checked even with the checks skipped: the full setup module.}}

### Do not switch the checks off
`ARMING_SKIPCHK` is a bitmask of check groups to **skip**; the default is 0, nothing skipped. The wiki is blunt: never set it to anything else except for bench testing, and resolve every pre-arm or arming failure before you fly. Skipping a group removes the message, not the cause. With the compass group skipped, the copter still flies with a bad heading and can fly away in Loiter or RTL.

A value of −1 skips all checks that can be skipped, and on arming you see `Warning: Arming Checks Disabled`. Some checks remain even then, for example the position estimate for modes that need it and the motor setup. If you skipped a group to test something on the bench, set `ARMING_SKIPCHK` back to 0 straight away.

If the repeated messages get in the way, `ARMING_OPTIONS = 1` stops the background display, and the reasons arrive only when you try to arm. The checks themselves still run.

### Place in the system
- **Receives:** a calibrated board (`ap-quick-calib`); a connection to Mission Planner over USB or telemetry; a transmitter and receiver.
- **Provides:** a vehicle that passes every pre-arm check, ready for the remaining setup and the first flight (`ap-setup-scratch`); a list of what is still not set up.
- **If you get this wrong:** you set `ARMING_SKIPCHK` to make a message go away → the copter arms with an uncalibrated compass and circles or flies off in Loiter; you read only the red line on the HUD → you fix one cause, the next one appears, and the board seems to "never" arm.

## practice
> **Lab card**
> - **Goal:** find the reason for an arming refusal from the messages, remove it, and see that skipping a check hides the message but not the cause
> - **Equipment and software:** SITL with MAVProxy (`ap-sitl`); optionally a flight controller after `ap-quick-calib` with Mission Planner, a transmitter and receiver
> - **Input data:** the `copter.parm` defaults of SITL (`SIM_BATT_VOLTAGE` 12.6 V, `BATT_ARM_VOLT` 0); on a board, the `PreArm` list left after the calibrations
> - **Steps:** 1 clean arm in SITL; 2 battery refusal; 3 skip the battery group and put it back; 4 throttle refusal; 5 on a board, clear your own list
> - **Expected result:** in SITL, two refusals written down with their exact texts and both cleared; `ARMING_SKIPCHK` back to 0; on a board, no `PreArm` messages left
> - **Pass criteria:** each refusal message is matched to its group and cause; you can explain why the vehicle armed with the battery group skipped although the voltage was still too low; the final parameters have `ARMING_SKIPCHK = 0`
> - **Typical errors:** reading only the HUD and not Messages; taking `PreArm:` and `Arm:` for different problems; leaving `ARMING_SKIPCHK` non-zero after the test; trying to arm with propellers on
> - **Safety:** propellers off on a real board; on a board, arm only to check that the messages are gone and disarm at once; the first battery connection through a smoke stopper; disarm at once if a motor runs above idle

### Step 1. A clean arm in SITL
Start `sim_vehicle.py -v ArduCopter --console --map` and wait until the console reports that the EKF uses GPS. Enter `mode stabilize`, then `arm throttle`. The vehicle should arm. Enter `disarm`. If it does not arm, read the message first: that is already the exercise.

### Step 2. Battery refusal
Enter `param set BATT_ARM_VOLT 13`. The simulated battery has 12.6 V, so it is now too low to arm. Wait for the background message, then `arm throttle`. Write down both texts and note the prefix of each.

### Step 3. Skip the check and look again
Enter `param set ARMING_SKIPCHK 256` (bit 8, the battery group). The battery message disappears and `arm throttle` arms the vehicle, although the voltage is still below `BATT_ARM_VOLT`. Enter `disarm`, then `param set ARMING_SKIPCHK 0` and `param set BATT_ARM_VOLT 0`. Check that the vehicle arms again without messages and disarm.

### Step 4. Throttle refusal
Enter `rc 3 1500` to raise the throttle to mid stick, then `arm throttle` in Stabilize. Write down the message. Enter `rc 3 1000` and arm again; this time it should work. Disarm.

### Step 5. Your own board
Connect the board after `ap-quick-calib` with the transmitter on and the propellers off. Open Messages and write down every `PreArm` line. For each line find its group in the table above and fix the cause, starting from the top, checking Messages again after each fix. When the list is empty, arm with the throttle down and yaw right, check that the motors start at idle, and disarm with the throttle down and yaw left.

Self-check: the lab is done when both SITL refusals are written down with their exact texts and prefixes, you have explained why the vehicle armed in step 3, `ARMING_SKIPCHK` is back to 0, and, if you used a board, its `PreArm` list is empty.

**Reference for the self-check.** By the ArduCopter 4.7.2 code: in step 2 the background message is `PreArm: Battery 1 below minimum arming voltage`, and the arming attempt returns `Arm: Battery 1 below minimum arming voltage`. In step 3 the battery group is skipped, so the vehicle arms although the voltage is too low: the mask removed the message, not the cause. In step 4 the answer is `Arm: Throttle too high`: in Stabilize the throttle must be at zero, and this check runs only at the arm attempt, so it never appears as `PreArm:`. On a board, the list is empty and the motors start at idle.

## diagnostics
- **Symptom:** the LED flashes yellow and the copter will not arm, but the HUD shows nothing
  - Possible cause: the ground station is not connected, or you have not tried to arm yet.
  - What to do: connect, try to arm and open Messages.
- **Symptom:** you fix the message on the HUD and a new one appears
  - Possible cause: several checks fail at once and the HUD shows only the first.
  - What to do: read the whole list in Messages and fix it from the top.
- **Symptom:** `PreArm: Need Position Estimate` indoors
  - Possible cause: a mode that needs position (Loiter, PosHold, Auto) is selected without a GPS fix.
  - What to do: arm in Stabilize or AltHold, or go outdoors and wait for the fix.
- **Symptom:** `Arm: Throttle too high` although the stick is at the bottom
  - Possible cause: the radio is not calibrated or the throttle channel is reversed.
  - What to do: check the throttle bar on Radio Calibration and repeat the calibration (`ap-quick-calib`).
- **Symptom:** `PreArm: Board (4.1v) out of range 4.3-5.8v` on the bench
  - Possible cause: the board is powered from a weak USB port or cable.
  - What to do: another cable or port, or connect the battery with the propellers off.
- **Symptom:** the copter arms, but the messages were "made to go away" earlier
  - Possible cause: `ARMING_SKIPCHK` is not 0.
  - What to do: set it to 0 and fix whatever messages come back.

## references
- Pre-Arm Safety Checks — ArduPilot (accessed 2026-12-16) | https://ardupilot.org/copter/docs/common-prearm-safety-checks.html | primary | A
- Arming the motors — ArduPilot | https://ardupilot.org/copter/docs/arming_the_motors.html | primary | A
- ArduPilot source, Copter-4.7.2: AP_Arming.cpp, AP_Arming_Copter.cpp, AP_BattMonitor | https://github.com/ArduPilot/ardupilot/tree/Copter-4.7.2/libraries | primary | A
- SITL parameters: copter.parm, SITL.cpp (Copter-4.7.2) | https://github.com/ArduPilot/ardupilot/tree/Copter-4.7.2/Tools/autotest/default_params | primary | A

## checklist
- I read the reason in Messages, not only on the HUD
- I know that `PreArm:` and `Arm:` with the same text are the same problem
- I fix messages from the top and check again after each fix
- I keep `ARMING_SKIPCHK` at 0 and use a skipped group only on the bench
- I try arming with the propellers off until the list is empty

## notes
- This article retells in its own words the ArduPilot Wiki page Pre-Arm Safety Checks (listed in references). ArduPilot Wiki content is © ArduPilot Dev Team, licensed CC BY-SA 3.0 (https://creativecommons.org/licenses/by-sa/3.0/); as an adaptation, this article is distributed under CC BY-SA 4.0, not under the course's general license.
- Facts checked against the wiki source text (the ArduPilot/ardupilot_wiki repository, 2026-12-16) and the Copter-4.7.2 code: the `PreArm:` and `Arm:` prefixes and all groups running together (`AP_Arming.cpp`), the `ARMING_SKIPCHK` and `ARMING_OPTIONS` descriptions and `Warning: Arming Checks Disabled` (`AP_Arming.cpp`), `Throttle too high`, `Leaning` and `Safety Switch` as arm-time checks (`AP_Arming_Copter.cpp`), the `Battery 1 below minimum arming voltage` text (`AP_BattMonitor`), `SIM_BATT_VOLTAGE` 12.6 V (`SITL.cpp`). The SITL messages are derived from the code, not captured from a run.
- Language: the English version is written from the English primary sources above; the Russian and Ukrainian versions are translations of it. The build still keeps Russian in `content/` until the source flip described in `docs/I18N.md`.
