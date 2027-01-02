---
id: ap-tuning
title: "Tuning ArduPilot: AutoTune, filters, ESC-driven notch"
level: L3
readingTime: 40 min
firmware: ArduPilot 4.7 (checked against 4.7.3)
status: published
added: 2026-11-08
tags:
  - AUTOTUNE
  - harmonic notch
  - tuning
  - ArduPilot
related:
  - ap-logs
  - bf-filters
  - ctl-signals
  - ctl-theory
  - ap-heavy
next:
  - ap-safety-fs
---

## summary
Tuning ArduCopter does not mean "run AutoTune". It means seven steps in the right order: parameters for the size of the vehicle → first stable flight → evaluation → harmonic notch on the motor noise → manual or QuikTune roll/pitch tune → AutoTune axis by axis → input shaping for feel. This module walks through them with the parameters and a log check for each (`ATT`, `RATE`, `VIBE`, spectra from batch sampling or raw IMU logging), explains what AutoTune does internally (and why it needs the noise to be below a threshold), and shows how to set up a notch that tracks ESC telemetry or throttle. The lab runs in SITL and in the field.

## theory
### Step 1. Parameters before the first flight
The starting values depend on the prop size (the "Setting the Aircraft Up for Tuning" page):
- `INS_GYRO_FILTER` (80 Hz for 5", 40 for 10", 20 for 20" and larger)
- `ATC_RAT_*_FLTD/FLTE/FLTT` (the D, error and target filters of the rate controllers; for D use half the gyro filter)
- `MOT_THST_EXPO` (0.65 for 10", 0.55 for 5")
- `MOT_SPIN_ARM/MIN`
- `MOT_THST_HOVER` (it is learned with `MOT_HOVER_LEARN = 2`)
- `ATC_THR_MIX_MAN`
- `PSC_D_ACC_P/I` (before 4.7 these were `PSC_ACCZ_P/I`; the scaling in 4.7 is 10 times smaller: 0.1 and 0.2 of the hover throttle instead of 1 and 2) matched to the hover throttle
- `ATC_INPUT_TC` (stick feel)
For large or heavy vehicles start with reduced PID gains (`ATC_RAT_RLL_P/I` 0.05–0.1 instead of 0.135, D 0.002–0.004): this is a cautious course guideline; the "Setting the Aircraft Up for Tuning" page gives no starting PIDs, and the documentation calls the 4.7 defaults (0.135, 0.135 and 0.0036) usually safe for first hovers.

### Steps 2–3. First flight and evaluation
Fly Stabilize or AltHold at minimum weight with a full battery (the "most agile configuration"). In the log: `RATE.RDes` vs `RATE.R` (desired vs achieved rate) should track without oscillation; compare `ATT.DesRoll` with `ATT.Roll`; `VIBE.VibeX/Y/Z` < 15–30 m/s² (30 is the general limit in the documentation, 15 is the goal for large props), `Clip` = 0; `CTUN.ThO` (hover throttle; a learned `MOT_THST_HOVER` of 0.2–0.5). If it oscillates right away, cut P and D by 30–50% and do not fly on.

### Step 4. Harmonic notch
Motor noise gets into the D term and heats the motors; a low-pass filter with a low cutoff adds delay (see the "Signals and spectra" module). A notch removes only the motor frequencies:

1. **Find the frequency**: batch sampling (`INS_LOG_BAT_MASK = 1` selects the first IMU; `INS_LOG_BAT_OPT`: 0 logs raw pre-filter data, 2 samples post-filtering, 4 samples pre- and post-filter at 1 kHz) or, on an H7 with 4.5+, raw IMU logging (`INS_RAW_LOG_OPT`); fly a hover with gentle maneuvers; view the spectrum in MAVExplorer, the Filter Review Tool, or your own Python.
2. **Enable it**: `INS_HNTCH_ENABLE = 1`, then reboot.
3. **Mode** (`INS_HNTCH_MODE`): 3 is ESC Telemetry (the best one: it tracks every motor and needs ESC telemetry or BLHeli bidirectional DShot); 1 is Throttle (`INS_HNTCH_REF` = hover throttle, `INS_HNTCH_FREQ` is the frequency in hover, and the center frequency is rescaled by √(throttle/ref); change REF when the payload changes); 4 is Dynamic FFT in flight (F7/H7; only one of `INS_HNTCH` and `INS_HNTC2` may use mode 4); 0 is Fixed.
4. **Bandwidth and depth**: `INS_HNTCH_BW` (about half of FREQ, in throttle mode and with ESC telemetry alike; much narrower, ≈ FREQ / number of motors, with Multi-Source), `INS_HNTCH_ATT` (40 dB is typical), `INS_HNTCH_HMNCS` (harmonics bitmask: 3 = 1st and 2nd, 7 = 1–3; "three harmonics are usually safe"), `INS_HNTCH_OPTS` (bit 1 is Multi-Source, one notch per motor; bit 2 recalculates the notch centre at the main loop rate instead of the default 200 Hz; bit 5 uses the minimum frequency on RPM source failure; do not combine bits 0 and 4 (double and triple notch), because with both set only the double notch is applied).
5. **Verify**: take a log with post-filter batch sampling (`INS_LOG_BAT_OPT = 2`); the motor peaks should drop by 20+ dB; the second set, `INS_HNTC2_*`, is for a frame resonance (fixed frequency).

### Step 5. Manual roll/pitch tune or QuikTune
This is mandatory before AutoTune: AutoTune starts from the current gains and aborts when the signal is noisy. QuikTune (the Lua applet `VTOL-quicktune.lua`, enabled with `QUIK_ENABLE`, with the switch set by `RCx_OPTION = 300` or `QUIK_RC_FUNC`) raises P and D until the first oscillation and backs them off by `QUIK_GAIN_MARGIN` %. By hand: raise D until it oscillates → −30%, raise P until it oscillates → −30%, I = P on roll and pitch.

### Step 6. AutoTune
What it does: in AltHold or Loiter it commands a series of short twitches on one axis, measures the response, and looks for the highest rate D, then rate P (I = P on roll and pitch, I = 0.1·P on yaw), then angle P that still give the target overshoot. Parameters:
- `AUTOTUNE_AXES` (bitmask: 1 roll, 2 pitch, 4 yaw, 8 yaw D; on large vehicles tune one axis per flight)
- `AUTOTUNE_AGGR` (0.05–0.10, default 0.075 since 4.6 (0.1 in 4.5 and earlier); higher is more aggressive and more tolerant of frame flex and disturbances, sometimes with gains that are too high; lower is weaker but more responsive to the sticks)
- `AUTOTUNE_MIN_D` (the lower bound for D, so it does not go to zero on a noisy vehicle)
- `AUTOTUNE_GMBK` (new in 4.7, default 0.25: the tuned P and D gains are reduced by this fraction for extra stability margin, so the result on 4.7 is softer than on 4.6; 0 applies no reduction)
Conditions:
- wind < 3 m/s
- 20+ m of altitude and clear space
- a full battery
- the notch already set up
The result is saved only if you disarm with the switch on or in AUTOTUNE mode (the message is "AutoTune: Saved gains for …"); `RCx_OPTION = 180` lets you switch between the original and the tuned gains to compare them. The `ATUN` (summary) and `ATDE` (detail of every twitch) log messages show where it stopped; the GCS progress messages, such as "AutoTune: Roll Rate D Up 25%", are in the log too. A sign of success: the final `ATC_RAT_*_D` values are above `AUTOTUNE_MIN_D` × (1 − `AUTOTUNE_GMBK`) (0.000375 by default), because the saved D is already reduced by GMBK.

### Step 7. Input shaping
`ATC_INPUT_TC` (0.15 is smooth → 0.05 is sharp; the Copter 4.7 default is 0.10, in 4.6 it was 0.15), `ATC_ACC_R/P/Y_MAX` (deg/s²; before 4.7 these were `ATC_ACCEL_R/P/Y_MAX` in cdeg/s²), `ATC_RATE_R/P/Y_MAX`, `ATC_ANG_*_P` (AutoTune sets them; you can soften them). None of this is about stability. It is about feel.

### What to look at afterwards
`RATE.RDes/R`: a response with no more than 10% overshoot; `RATE.ROut` (the PID output) without saturation; `VIBE` has not grown; motor temperature; a clean post-filter spectrum; `PIDR.P/I/D` (per-axis PID logging when PID is set in `LOG_BITMASK`) for the share of D-term noise.

{{diagram:ap-tuning-order|Tuning order: basic parameters → harmonic notch → QuikTune or manual tune → AutoTune → input shaping, with a log after every step.}}

### Place in the system

- **Receives:** the noise spectrum from batch sampling (`ctl-signals`, `data-python`); RPM from ESC telemetry or bidirectional DShot for the notch (`f-motors-esc`); the learned `MOT_THST_HOVER` and the first log (`ap-setup-scratch`).
- **Provides:** `ATC_RAT_*` and `ATC_ANG_*` to the rate and angle loops that the position modes run on top of; the harmonic notch to heavy vehicles (`ap-heavy`); QuikTune and AutoTune to the VTOL side of a QuadPlane (`ap-quadplane`).
- **If you get it wrong here:** you lowered the low-pass filter instead of adding a notch → the delay ate the phase margin → oscillation at the same P (`ctl-theory`). You ran AutoTune without a notch → noise in the D term → an aborted tune or D stuck at `AUTOTUNE_MIN_D` × (1 − `AUTOTUNE_GMBK`), hot motors; you can see it in `ATUN` and `PIDR` (`ap-logs`).

## practice
> **Lab card**
> - **Goal:** tune a copter: AutoTune in SITL with two `AUTOTUNE_AGGR` values, a notch from spectra, a manual tune and a field AutoTune with a before/after comparison
> - **Equipment and software:** SITL (`sim_vehicle.py -v ArduCopter -f quad`); a copter with 10" props, an AutoTune switch (`RCx_OPTION = 17`), the batch sampler, ESC telemetry if available
> - **Input data:** starting parameters for 10" props; `AUTOTUNE_AXES = 1`; `AUTOTUNE_AGGR` first at the default (0.075), then 0.05; `INS_LOG_BAT_MASK = 1`
> - **Steps:** 1 — SITL (AutoTune on roll twice), 2 — field (notch from hover spectra), 3 — field (QuikTune or manual), 4 — field (AutoTune)
> - **Expected result:** `ATC_RAT_RLL_P/I/D` and `ATC_ANG_RLL_P` before and after; frequency, peak in dB before and after, `INS_HNTCH_MODE`; oscillation onset value and the chosen one; maximum overshoot before and after
> - **Pass criteria:** with 0.05 D not higher, P/I and angle P lower; peak lower after the notch; chosen value 20–30% below the onset; `RATE.R` follows `RATE.RDes` without oscillation and with no more than 10–15% overshoot; in full in the self-check at the end
> - **Typical errors:** gains unchanged after AutoTune — not landed and disarmed with the switch on; peak remains — frame resonance or a harmonic outside `INS_HNTCH_HMNCS`; AutoTune won't start or "Failed to level" — wind, vibration, poor initial tune
> - **Safety:** nobody within 15 m (30 m for 7″+ and for an X8); manual — steps up to 10 %, 5–10 m, land on oscillation; notch — 30 s hover at 2–3 m in AltHold; AutoTune — only after steps 2–3, wind < 3 m/s, a full battery, AltHold steady for 1 min, from 20 m, one axis per flight; abort (oscillation, drift toward people, 'Failed to level') — AutoTune switch low, land in AltHold

### Step 1. SITL
SITL (Software In The Loop) is the ArduCopter firmware running on your computer instead of a flight controller, with a physics model of a quadcopter. Nothing flies, so you can run AutoTune here as often as you like. You need an ArduPilot copy built as in `ap-sitl`. The commands below go into the MAVProxy console: this is the ground station that `sim_vehicle.py` starts by itself, and its prompt shows the current mode (`STABILIZE>`).

1. In a terminal, in the `ardupilot` folder: `sim_vehicle.py -v ArduCopter -f quad --console --map -w`. `-f quad` is the "+" quadcopter model, and `-w` resets the parameters to defaults so both runs start the same. Wait about 30 s for the GPS and EKF messages in the console.
2. Parameters for the run:
```
param set AUTOTUNE_AXES 1
param set AUTOTUNE_AGGR 0.075
param set RC7_OPTION 17
param show ATC_RAT_RLL_*
param show ATC_ANG_RLL_P
```
`AUTOTUNE_AXES 1` is roll only, and `RC7_OPTION 17` makes channel 7 the AutoTune switch. Record "before": `ATC_RAT_RLL_P`, `ATC_RAT_RLL_I`, `ATC_RAT_RLL_D` and `ATC_ANG_RLL_P`. Do not set the 10" starting parameters in SITL: the model is not a 10-inch vehicle, and the reference below was taken on defaults.
3. Take off in AltHold. The command `rc <channel> <PWM>` stands in for a stick: channel 3 is throttle, 1000 is the bottom, 1500 the middle (in AltHold, hold altitude).
```
rc 1 1500
rc 2 1500
rc 4 1500
rc 7 1000
mode ALT_HOLD
arm throttle
rc 3 1800
```
After 15 s (about 16 m), enter `rc 3 1500`. Channels 1, 2 and 4 must be at 1500: otherwise AutoTune prints `AutoTune: pilot overrides active` and does not move on.
4. `rc 7 2000` puts the switch up. The mode changes to `AUTOTUNE`, then come `AutoTune: Started` and the stage lines (`Roll Rate D Up`, `Roll Rate P Up`, `Roll Angle P Up` with percentages). Wait for `AutoTune: Success`: in the 4.7.2 run it took about 2 min, and if you land earlier the gains are not saved.
5. With the switch still up, enter `rc 3 1000`. The vehicle lands and disarms by itself, and the console shows `AutoTune: Saved gains for Roll`. Run `param show ATC_RAT_RLL_*` and `param show ATC_ANG_RLL_P` again: this is "after".
6. Close SITL (Ctrl+C in the terminal), start it again with `-w` and repeat steps 2–5 with `param set AUTOTUNE_AGGR 0.05`.
7. The log: the `logs/` folder next to where you started holds `.BIN` files, and `logs/LASTLOG.TXT` holds the number of the latest one. `mavlogdump.py --types ATUN logs/00000001.BIN` (a pymavlink tool installed with MAVProxy) prints one line per search step: `TuneStep` is the stage, and `RP`, `RD` and `SP` are the current rate P, rate D and angle P. They show D falling first and P rising.

### Step 2. Notch in the field
Hover 30 s at 2–3 m in AltHold, nobody within 15 m (30 m for 7″ and larger and for an X8): pre-filter batch sampling → spectrum → frequency in hover → `INS_HNTCH_*` (ESC telemetry mode if you have telemetry) → post-filter batch sampling → before/after spectra with numbers in dB.

### Step 3. QuikTune or manual
Roll and pitch up to the first oscillation, then back off; check with the `RATE` log. Change one gain on the ground between flights, by no more than 10 % per step; fly in AltHold at 5–10 m with nobody within 15 m (30 m for 7″ and larger and for an X8); at the first oscillation land at once and go back to the last value that did not oscillate.

### Step 4. AutoTune in the field
Only after steps 2–3, wind < 3 m/s, a full battery, AltHold steady for 1 min. Nobody within 15 m (30 m for 7″ and larger and for an X8); 20 m or more of altitude. One axis per flight. Abort: on oscillation, a drift toward people or 'Failed to level', set the AutoTune switch low (the original gains return) and land in AltHold. Save; a check flight with a log; compare `RATE.RDes/R` before and after.

### What you should get and what to record
- **Step 1 (SITL).** AutoTune is switched on with an RC switch (`RCx_OPTION = 17`) in AltHold. The vehicle twitches the selected axis by itself until it finishes, and the result is saved if you land and disarm with the switch in the on position. Record `ATC_RAT_RLL_P/I/D` and `ATC_ANG_RLL_P` before and after. `AUTOTUNE_AGGR` is the bounce back accepted during the search (0.05–0.10, default 0.075; 0.1 in 4.5 and earlier): with 0.05 the tune is softer and the gains are lower. Compare the two pairs of numbers and describe the difference in behavior. Reference from an ArduCopter 4.7.2 SITL run (`-f quad`, defaults, real time): with 0.075 `ATC_RAT_RLL_P` and `_I` 0.135 → 0.1215, `_D` 0.0036 → 0.00052, `ATC_ANG_RLL_P` 4.5 → 27.75; with 0.05 P and I 0.1172, D 0.000375, angle P 23.70. D 0.000375 is not a tuned value but the floor `AUTOTUNE_MIN_D` × (1 − `AUTOTUNE_GMBK`) = 0.0005 × 0.75: in the 0.05 run the console prints `AutoTune: Min Rate D limit reached`, which is expected with this SITL model. With 0.075 D can land on the floor too (a sped-up run gave 0.00038), so equal D is not a failed lab: compare P/I and angle P as well, which come out lower with 0.05. On a real vehicle D at the floor is still the sign of a tune without a notch from the theory ("If you get it wrong here"). An angle P this high is a property of the SITL model; do not carry these numbers over to a real vehicle.
- **Step 2 (notch).** The batch sampler is enabled with `INS_LOG_BAT_MASK = 1`, and pre- and post-filter sampling is selected with the `INS_LOG_BAT_OPT` options as described for your version. The pre-filter spectrum shows the motor frequency in hover. After you set `INS_HNTCH_*`, the peak at that frequency should drop. Record the frequency, the peak height before and after in dB, and the mode you chose (`INS_HNTCH_MODE`: throttle or ESC telemetry).
- **Step 3 (manual).** Raise P and D until the first oscillation, audible or visible in `RATE` as `R` swinging around `RDes`, then back off by 20–30%. Record the value where the oscillation started and the value you chose.
- **Step 4 (field).** On the plot of `RATE.RDes` and `RATE.R` after the tune, the achieved rate follows the desired rate with no more than 10–15% overshoot and no oscillation. Record the maximum overshoot before and after on identical maneuvers.

Self-check: the lab is done when AutoTune on roll has run twice in SITL, with the default `AUTOTUNE_AGGR` and with 0.05, `ATC_RAT_RLL_P/I/D` and `ATC_ANG_RLL_P` are recorded before and after and with 0.05 the D gain came out no higher and P/I and angle P lower, the notch is set up from before/after spectra with the hover motor frequency, the peak height in dB before and after and `INS_HNTCH_MODE` recorded and the peak lower afterwards, the manual tune has the value where the oscillation started and the chosen value 20–30% below it recorded, and in the check flight `RATE.R` follows `RATE.RDes` with no oscillation and no more than 10–15% overshoot, with the maximum overshoot before and after recorded on identical maneuvers.

**Reference for the self-check.** A correct result: after every step you have a "before and after" pair of numbers, and "after" is better. Typical wrong results:
1. the gains did not change after AutoTune, because the result is saved only if you land and disarm with the switch in the on position
2. the peak is still in the spectrum after the notch, because it is a frame resonance and not a motor, or a harmonic outside `INS_HNTCH_HMNCS`
3. AutoTune does not start or aborts because of wind, high vibration, or a poor initial tune.

## diagnostics
- **Symptom:** AutoTune aborts with "AutoTune: Failed to level, please tune manually" or does not start
  - Possible cause: wind, high vibration, a poor initial tune.
  - What to do: calm air, a notch, a manual tune, AltHold stable for ≥ 1 min.
- **Symptom:** hot motors after AutoTune
  - Possible cause: high D with a noisy gyro.
  - What to do: notch and filters, `AUTOTUNE_MIN_D`, then repeat.
- **Symptom:** the throttle-based notch misses with a payload
  - Possible cause: `INS_HNTCH_REF` was set for a different weight.
  - What to do: recalculate REF or use ESC telemetry mode.
- **Symptom:** a peak is still in the spectrum after the notch
  - Possible cause: a frame resonance (not a motor) or a harmonic outside HMNCS.
  - What to do: a fixed `INS_HNTC2_*` notch on the resonance; HMNCS = 7.
- **Symptom:** a mushy response with a good tune
  - Possible cause: input shaping (`ATC_INPUT_TC` is high, `ATC_ACC_*_MAX` is low).
  - What to do: reduce TC, raise ACC and RATE_MAX.

## references
- ArduPilot — Tuning Process Instructions | https://ardupilot.org/copter/docs/tuning-process-instructions.html | primary | A
- ArduPilot — Managing Gyro Noise with the Dynamic Harmonic Notch Filters | https://ardupilot.org/copter/docs/common-imu-notch-filtering.html | primary | A
- ArduPilot — AutoTune | https://ardupilot.org/copter/docs/autotune.html | primary | A

## checklist
- I know the seven tuning steps and their order
- The starting parameters are set for the size of the vehicle
- The notch is set up and the before/after spectra are taken
- AutoTune has been run on an axis and the result checked in RATE
- I understand what AutoTune does and why it fails when the signal is noisy
