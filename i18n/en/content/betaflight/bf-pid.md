---
id: bf-pid
title: "Tuning PID from data"
level: L2
readingTime: 30 min
firmware: Betaflight 2025.12 (checked against 2025.12.5)
status: published
added: 2026-11-07
tags:
  - PID
  - tuning
  - Blackbox
related:
  - bf-pid-reg-in-bf
  - bf-filters
  - bf-blackbox
  - bf-tuning-method
  - bf-motor-balance
next:
  - bf-cli
---

## summary
“Sharper”, “softer”, “it wobbles” and “it runs hot” are a pilot's impressions, and they can be turned into numbers from the log so that profiles are compared fairly. Here you learn to do that in a fixed order: filters first, then PID; one change per step, one flight program for all profiles, and five metrics computed per maneuver make the decision. The case is an experiment on two identical 7" quads: four profiles, what matched the impressions and what did not, and why the outcome was not a new PID but new filters. The lab needs a tuned aircraft that already flies and a field: four profiles, four short flights in a row, and the numbers pick the winner.

## theory
### The order: filters first, then PID
PID amplifies everything that comes from the gyro, including noise. Choosing PID gains with bad filters is like tuning an amplifier against background interference. So first make sure the RPM filter and the dynamic notch are working and the spectrum is clean (`bf-filters`, `bf-rpm-filter`), and only then tune PID. A clean spectrum means that the motor peaks are attenuated after the RPM filter and no other peak stands out far above the noise floor.

{{lesson:bf-filters|How to read the gyro spectrum from Blackbox and which thresholds tell you that the filtering is sufficient.}}

{{lesson:bf-motor-balance|Even before the filters come the mechanics: the motor medians from the log reveal an offset center of gravity, a weak motor and a yaw imbalance that PID only “holds with current”.}}

### The Betaflight 4.3+ sliders
The letters in parentheses next to the sliders below name the parts of the controller. P reacts to the current error, I accumulates the steady-state error, D damps fast changes, and FF (feedforward) adds to the motor command directly from stick movement, before any error appears.

{{lesson:bf-pid-reg-in-bf|What P, I, D and feedforward do, how they interact and how the firmware computes them, in detail.}}

The simplified tuning mode moves groups of parameters at once:

- **Damping** (D): resistance to fast movements, damps overshoot; higher values make the motors run hot.
- **Tracking** (P and I): how accurately the aircraft follows the stick and rejects disturbances; higher values cause oscillations.
- **Stick Response** (FF): the reaction to fast stick movements; higher values cause overshoot at the end of a flip.
- **Dynamic Damping** (D max): how much D may rise on fast movements.
- **Drift - Wobble** (I): holding in turns and at zero throttle.
- **Master Multiplier**: everything at once; adjust it when the others run out of travel.

In the CLI these are `simplified_pi_gain`, `simplified_d_gain`, `simplified_feedforward_gain`, `simplified_d_max_gain` (`simplified_dmax_gain` before 2025.12), `simplified_i_gain`, `simplified_master_multiplier` plus `simplified_tuning apply`.

There are four PID profiles and four rate profiles. Only the rate profile can be switched in flight (the `RATE PROFILE` adjustment). The PID profile is changed only on the ground while disarmed: with the sticks, through the OSD menu, in Betaflight App or in the CLI with the `profile N` command (N = 0–3); there is neither a mode nor an adjustment for it.

{{widget:pid-sim}}

### Symptoms
- P too high: twitchy, overcorrects, fast oscillation. Too low: sluggish, slow wobble.
- I too high: “robotic”, low-frequency oscillation. Too low: drifts, “slides as if on ice”.
- D too low: bounce-back after flips, propwash in descents. Too high: hot motors, a mushy response.
- FF too high: overshoot at the start and at the end of a flip, shake on stick movements.

Check the motor temperature after every change to D or the filters: fly briefly, land, put a finger on a motor. If you cannot hold it there, roll back.

The symptoms above are a pilot's words. In the next section each of these impressions gets a number from the log.

### Five metrics per maneuver
A maneuver is a segment where |setpoint| is above a threshold (for example, 200 °/s) for longer than 50 ms. For each one:

| Impression | Metric | How to compute it |
|---|---|---|
| runs hot | **motor noise** | the std of the motor commands above 40 Hz, averaged over the motors |
| shakes in descents | **propwash RMS** | the gyro RMS in the 20–70 Hz band over the descent segments |
| wobbles after a stop | **bounce-back** | the gyro peak of the opposite sign within 150 ms after the stop / the maneuver amplitude, % |
| slow on the stick | **entry lag** | the time from the start of the setpoint movement to 50% on the gyro, ms |
| undershoots / overshoots | **peak tracking** | max gyro / max setpoint, % |

What each metric means in plain words:

- motor noise: the noise in the motor commands (std is the standard deviation, i.e. the noise); the higher it is, the hotter the motors run.
- propwash RMS: how strong the shaking is when the drone flies into its own turbulent downwash, usually during descent.
- bounce-back: how far the gyro rebounds in the opposite direction after the stick stops.
- entry lag: the time from the start of a setpoint move until the gyro reaches 50% of it.
- peak tracking: whether the gyro peak reaches the setpoint peak, falls short of it or goes past it.

{{lesson:data-python|How to get the response numbers from a log in Python (overshoot, lag and bounce-back), with a picture of what each function measures.}}

The median over 10–20 maneuvers is robust; the mean is spoiled by one bad snap. The classic step response (Blackbox Explorer; PID-Analyzer, unmaintained since 2019; PIDscope) is good on long freestyle logs, but on short logs of 1–2 minutes per profile it is noisy up to ±40%, so direct metrics are more honest.

### A case: four profiles on two 7" quads
Two almost identical 7" quads (the same frame, motors, props, FC), brought to a common baseline. The four profiles differed only in the sliders, with identical filters; each profile had its own short flight, four flights in a row with one program:

| | COOL | SHARP | WASH | FLOAT |
|---|---|---|---|---|
| Tracking | 1.00 | **1.15** | 1.00 | 1.00 |
| Damping | 1.00 | 1.00 | **1.20** | **0.85** |
| D max | 1.00 | 1.00 | **1.20** | 1.00 |
| Feedforward | 1.00 | **1.15** | 1.00 | **0.80** |

The result (drone A, four flights, medians):
- motor noise 16.1 / 23.3 / 18.0 / 14.6
- bounce-back 6.0 / 8.5 / 9.4 / 14.9%
- entry lag 38 / 31 / 40 / 44 ms

- **SHARP “sharper”**: yes, the lag is 7 ms shorter. The price is +45% motor noise. That is P: it raises the gain at all frequencies.
- **FLOAT “softer”**: yes, the quietest. But bounce-back is almost 15%: after a stop the drone rolls back by 1/7 of the amplitude. That is bad for filming.
- **WASH “felt no difference”**: the numbers confirmed it: propwash is 0.97 of COOL, within the noise. At 1.4 kg on 7" props, propwash is a matter of aerodynamics, not underdamping. The profile was dropped.
- **Two “identical” drones gave a different bounce-back for SHARP** (2.9% versus 8.5%): on the second one the pilot flew more sharply, and D max had time to kick in. The lesson for the method: compare profiles only within one series of flights (one pilot, one program, one charge window) or normalize by the maneuver amplitude.

**The outcome:** COOL is the best compromise. Sharpness was restored not through P but through the filters: `simplified_gyro_filter_multiplier` 1.00 → 1.10 and `dyn_notch_q` 400 → 450, with PID as in COOL. That is how the CRISP profile came about. The first proposal was more aggressive (1.25 and one notch); it was rejected in favor of small steps: 1.10 → a flight → 1.20 on success.

### The tuning protocol (from data, not from impressions)
1. **Baseline**: start from the 2025.12 defaults (D: `d_roll` 30 is the base, `d_max_roll` 40 the peak), with the filters set up according to the “Filters” module, a clean spectrum and cool motors. Record log A: 30 s of hover + 10 maneuvers with a sharp stop in roll/pitch + 3 descents with propwash.
2. **The metrics**: compute them from log A (`data-python`: `step_metrics`, `bounce_back`, motor noise, propwash RMS) and put them into a table.
3. **One slider per flight**: move Damping by ±0.1, record a log, compute the metrics; then do the same with Tracking ±0.1; then with Stick Response. The acceptance criterion: the target metric improved, the others did not get worse, the motors are no hotter.
4. **A profile for the task**: keep a racing one (higher Tracking, higher Stick Response) and a calm one (higher Damping) in different `profile` slots; the choice is made on the ground (with the sticks while disarmed, the OSD menu, `profile N`): the PID profile is not switched in flight.
5. **Recording**: put `diff all` and a table with “what”, “why” and “metrics before/after” columns into the repository (the “CI” module).
One change per flight. Two changes per flight make the log useless.

A note on versions: in 4.5 the D numbers from the first item were called `d_min_roll` (the base) and `d_roll` (the peak).

{{lesson:bf-tuning-method|How to prove that profile B is better than A and that it did not just seem so: the ABBA order, how many flights are needed and a permutation test on the logs.}}

### Metric guidelines for a 5" 6S
| Metric | Good | Tolerable | Problem |
|---|---|---|---|
| overshoot | 3–10% | 10–20% | > 20% (P/FF) |
| bounce-back | < 8% | 8–15% | > 15% (D, delay) |
| entry lag (to 50%) | 20–35 ms | 35–50 | > 50 (FF, filters) |
| settle (±5%) | < 80 ms | 80–150 | > 150 |
| motor noise (std > 40 Hz) | low, stable | grows with D | “grass” on the motor traces |
| motor temperature | warm | hot to the touch for 5 s | you cannot keep a finger on it |
For 7–10", all the times are ×1.5–2, overshoot is lower (inertia), and bounce-back is more sensitive to delay (a course estimate: the moment of inertia grows faster than the torque from the motors, `f-mechanics`; no source gives numbers). For whoops and X8, there are no guidelines: the reference is the aircraft's own best log, and the “±0.1 of a slider per flight” rule compares against it.

TPA (Throttle PID Attenuation) is a reduction of the PID gains at high throttle: D is attenuated above `tpa_breakpoint` (1350 by default). On a heavy aircraft that hovers above 1350 (a hover throttle of more than 35 %), D is attenuated even in hover: at 1500 it is ×0.85 with the defaults (for the formula and the guideline, see `bf-pid-reg-in-bf`, “TPA”).

If there is not enough D in hover and small maneuvers (bounce-back, propwash) and there are no oscillations at high throttle, raise `tpa_breakpoint` above the hover throttle (a course guideline). To check, `debug_mode = TPA` (2025.12; `debug[0]` is the factor × 1000) should read ≈ 1000 in hover. Betaflight 4.5 has no such debug mode: compare the hover throttle in the log (`rcCommand[3]`) with `tpa_breakpoint`.

### What not to do
Do not tune in wind > 5 m/s (I and the position metrics lie); do not change PID and the filters in one flight; do not copy someone else's `diff all` wholesale (different motors, props, mass, delays); do not “cure” mechanics with the D term.

{{diagram:bf-tuning-loop|Tuning from data: filters first, then one change → a flight with the program → the metrics → a decision or a rollback.}}

### Place in the system

- **Receives:** a clean spectrum after the filters and the RPM filter (`bf-filters`, `bf-rpm-filter`); a log with the setpoint, the gyro and the motors (`bf-blackbox`); the metric functions (`data-python`).
- **Provides:** the slider values and PID profiles for the controller (`bf-pid-reg-in-bf`); the table with “what”, “why” and “metrics before/after” columns and `diff all` for the repository (`eng-ci-configs`).
- **If you get it wrong here:** you raised Tracking for sharpness → the noise of the motor commands grew (by 45 % in the case), and the motors run hot; the right path turned out to be the filters (`bf-filters`). You set Damping too high → hot motors and a mushy response; check the temperature after a short flight and `axisD` in the log (`bf-blackbox`). You changed PID and the filters in one flight → the log is useless, and the cause of the change cannot be found.

## practice
> **Lab card**
> - **Goal:** compare four PID profiles with one flight program by log metrics and pick the winner, then change one step at a time
> - **Equipment and software:** a tuned aircraft with a working RPM filter, Blackbox, Betaflight App or CLI, Python (`orangebox`, `scipy`), batteries from one batch
> - **Input data:** the control profile (sliders at 1.00, a dated `diff all`); the “Metric guidelines for a 5" 6S” table from the theory
> - **Steps:** 1–2: preparation on the ground (baseline, four profiles, switching only while disarmed); 3: a series of four flights in the field; 4: metrics at the computer; 5: the next step
> - **Expected result:** four logs of one program; entries in `session_notes.md` (order, wind, impressions, motor temperature); metric medians per profile
> - **Pass criteria:** a profile wins if the target metric improved, the others did not get worse and the motors are no hotter; bounce-back < 8%, overshoot 3–10%; a difference within the noise is no win; in full in the self-check at the end
> - **Typical errors:** the step response “jumps” between maneuvers (a short log, a smooth style, ANGLE); hot motors after a high-D profile; identical drones give different numbers (in fact, a different flight program)
> - **Safety:** nobody within 30 m, sharp inputs, punch-outs and drops at least 15 m up; land and drop the profile on oscillation, a stuttering motor or a motor too hot to hold for 5 s; check the profile number before every takeoff

### Step 1. The baseline
Prepare the control profile:

1. Make sure the filters are clean and the RPM filter is working.
2. Set the sliders to 1.00.
3. Save `diff all` with the date: the **CLI** tab → enter `diff all` → **Save to File**.

{{lesson:bf-cli|A full backup through the CLI, and why it has to be `diff all`: only it holds all four PID profiles, not just the active one.}}

### Step 2. Four profiles
In profiles 1–4 set variants that differ in one or two sliders. The numbers 1–4 here and below are in the App numbering, that is, `profile 0`…`profile 3` in the CLI. The profiles cannot be selected with a switch: there is an adjustment for the rate, OSD and LED profiles but none for the PID profile, and there is no such mode either (`fc/rc_adjustments.c`, 4.5 and 2025.12). The PID profile is changed only on the ground while disarmed:

- **with the sticks** (Mode 2: the left stick at throttle down and yaw left, plus the right stick): roll left for profile 1, pitch forward for profile 2, roll right for profile 3 (`fc/rc_controls.c`); the confirmation is as many beeps as the profile number. There is no stick command for profile 4;
- **the OSD menu** (throttle in the middle + yaw left + pitch forward): PROFILE → PID PROF; this works for profile 4 too;
- Betaflight App or the CLI `profile 0`…`profile 3`.

A choice made with the sticks or through the menu without SAVE lasts until the battery is reconnected: after power-up the saved profile returns, so check the number (the beeps or the OSD element with the PID profile name) before every takeoff.

If the comparison has to be made in one flight, the honest alternative is rate profiles: they are switched in the air by the `RATE PROFILE` adjustment (function 12 in `adjrange`). But a rate profile holds only the rates, expo, the throttle curve and `throttle_limit`; PID, the sliders, D max and FF live in the PID profile and cannot be moved there.

### Step 3. The flight program
It is the same for all profiles:
- 20 s of hover
- 10 sharp snaps in roll
- 10 in pitch
- three descents at zero throttle
Fly in an open area, with nobody within 30 m, at least 15 m up for sharp inputs, punch-outs and drops. Land and drop the profile if you hear oscillation, a motor stutters, or a motor is too hot to hold a finger on for 5 s after landing. Four short flights in a row, one per profile:
1. land
2. disarm
3. switch the profile
4. check the number
5. take off
One charge window: every flight on a fresh battery from one batch, charged the same way, landing at the same voltage per cell. Shift the order of the profiles in the next series (1-2-3-4 → 2-3-4-1), so that wind and motor heating do not always fall on the same profile. After every flight, make an entry in `session_notes.md`. This is an ordinary text file that you create yourself next to the logs, in any text editor or in the notes on your phone; without it you will not remember in the evening which log is which. Write down:
- the order
- the wind
- the impressions
- the motor temperature

### Step 4. The metrics
Analyze the log in Python (`orangebox` for reading, `scipy` for the spectra). Clean the data first:

- cut off the first and last 3 s;
- compute the noise on segments with 25–60% throttle;
- do not use logs with more than 1% of frames lost.

{{lesson:data-python|Where to take the `step_metrics` and `bounce_back` functions and how they compute the response metrics.}}

**How to get the numbers.** Copy the four `.BFL` files from the flight controller into one folder on the computer and turn each into a CSV table with `blackbox_decode` (`bf-blackbox`, step 6). Name the tables after the profiles, `P1.csv` to `P4.csv`. Two ready pieces of the course do the arithmetic:

1. **Overshoot, propwash, noise.** Save `ab_compare.py` from `bf-tuning-method`, step 2, in the same folder and run `python3 ab_compare.py --a P1.csv --b P2.csv`, then the same with P3 and P4. The first two lines of the output hold the metrics of each flight. `headroom` will be `nan`, because this program has no punch-out. Its `noise` is the gyro noise in hover, a stand-in for the motor noise of the table.
2. **Bounce-back and entry lag.** Put three blocks from the theory of `data-python` into one file, `metrics.py`: the reading of a Betaflight CSV (with your file name in it), `step_metrics` and `bounce_back`. Add two lines at the end: `print(step_metrics(t, df["setpoint[0]"].to_numpy(), gyro_roll)[["overshoot_pct", "lag_ms"]].median())` and `print(np.median(bounce_back(t, df["setpoint[0]"].to_numpy(), gyro_roll)))`. The program needs `pandas` and `numpy`; `python3 metrics.py` prints the medians for roll, with the lag in milliseconds and the bounce-back in percent.

Write the results into one table, a row per profile: this is what you choose the winner from.

Compare the medians. Check yourself against the table “Metric guidelines for a 5" 6S” in the theory (bounce-back < 8% is good, > 15% is a problem; overshoot 3–10% is good, > 20% is a problem). A profile wins if the target metric improved, the others did not get worse, and the motors are no hotter. A difference within the noise (like WASH's 0.97 in the worked case) does not count as a win.

### Step 5. One step at a time
The winning profile is the new baseline. The next change is a single, small one, with a flight and a log. Going back takes one stick command on the ground: the control profile stays in its slot.

Self-check: the lab is done when:

- four logs of one flight program are recorded (logs with more than 1% of frames lost do not count);
- there are entries in `session_notes.md`;
- the metric medians are computed without the first and last 3 s;
- the noise is computed on 25–60% throttle;
- the winning profile improved the target metric, did not worsen the others and did not heat the motors more;
- the winner has bounce-back < 8% and overshoot 3–10%;
- a difference within the noise is not a win.

## diagnostics
- **Symptom:** the step response “jumps” between neighboring maneuvers
  - Possible cause: a short log, a smooth flying style, ANGLE mode.
  - What to do: use direct metrics per maneuver and medians, and fly ACRO for the test.
- **Symptom:** the motors are hot after a profile with high D
  - Possible cause: D amplifies the residual noise.
  - What to do: restore D, improve the filters, then repeat.
- **Symptom:** propwash does not go away with D
  - Possible cause: the aerodynamics of a heavy drone under small props.
  - What to do: change the props/weight, use TPA, and do not push D up.
- **Symptom:** two identical drones give different numbers
  - Possible cause: in fact, a different flight program.
  - What to do: compare profiles within one series of flights with one program and one charge window, normalize by the amplitude.

## references
- PID Tuning Guide — Betaflight Documentation | https://betaflight.com/docs/wiki/guides/current/PID-Tuning-Guide | primary | A
- PID Tuning tab — Betaflight App | https://betaflight.com/docs/wiki/app/pid-tuning-tab | primary | A
- Betaflight settings reference (settings.c, GitHub) | https://github.com/betaflight/betaflight/blob/master/src/main/cli/settings.c | primary | A
- PID-Analyzer — step response tool (legacy, unmaintained since 2019) | https://github.com/Plasmatree/PID-Analyzer | secondary | C

## checklist
- The filters are set up before PID, the spectrum is clean
- The control profile is saved and stays in its slot
- The profiles differ in one or two sliders
- One flight program for all the profiles, entries in session_notes
- The metrics are medians over the maneuvers, not means
- One step at a time, with a log
