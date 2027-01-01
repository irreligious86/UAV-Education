---
id: bf-failsafe
title: "Failsafe: stages, procedures and the switch test"
level: L1
readingTime: 20 min
firmware: Betaflight 2025.12 (checked against 2025.12.5)
status: published
added: 2026-11-07
tags:
  - failsafe
  - safety
related:
  - bf-modes-osd
  - link-elrs
  - bf-led-buzzer
next:
  - bf-rpm-filter
---

## summary
Failsafe is what the drone does when the link to the radio is lost. In Betaflight 4.3+ it is a two-stage process: a short “guard” Stage 1, then Stage 2 with the selected procedure (DROP, AUTO-LAND or GPS-RESCUE). This module explains how it works, how to choose a procedure for your drone and how to test failsafe safely with a switch, without turning the radio off in the air.

## theory
### How Betaflight decides the link is lost
After 150 ms without valid packets (100 ms in 4.5) the FC sets RXLOSS. The channels hold their last values for 300 ms from the last good packet (not from the detection of the loss), then get the `rxfail` values. That is Stage 1; Stage 2 is when there has been no signal for longer than `failsafe_delay` from the last good packet.

{{diagram:failsafe-stages|Failsafe timing diagram: loss detection, the short hold, Stage 1 and Stage 2.}}

{{lesson:link-elrs|Why an ELRS receiver simply goes silent on link loss, when it declares a disconnect itself, and what link margin each packet rate has.}}

### Stage 1: the guard period
It lasts `failsafe_delay` (in tenths of a second: 15 = 1.5 s; 1.5 s by default (the same in 4.3–4.4; what changed between 4.4 and 4.5 is `failsafe_recovery_delay`: 1.0 → 0.5 s)). By default the sticks are centered, the throttle is at zero and the switch positions are held. The value for each channel is set in Betaflight App (Stage 1 - Channel Fallback Settings) or with the `rxfail` command. If the signal returns during Stage 1, control is restored instantly.

**How to choose `failsafe_delay`.** Stage 1 is a fall: after the 300 ms hold the throttle gets its `rxfail` value, and by default that is minimum (`RX_FAILSAFE_MODE_AUTO` in `rx/rx.c`); only airmode keeps stabilization going. A free fall over t seconds is h = ½·g·t²: with the default 1.5 s (1.2 s at minimum throttle) the aircraft loses up to 7 m, and with 1.0 s (0.7 s), up to 2.4 m (ignoring air resistance, hence “up to”). A shorter delay means less altitude lost before the Stage 2 procedure, but then a dropout longer than the delay (antenna orientation, foliage, the edge of coverage) triggers Stage 2: with DROP that is a disarm in the air, and with AUTO-LAND and GPS Rescue control comes back only after `failsafe_recovery_delay` (and, for Rescue, only after the sticks are also moved). The course rule (an estimate):
- **DROP, a 5" within visual range**: the default 15, because the margin against a false disarm matters more than a few meters of fall;
- **AUTO-LAND and GPS Rescue at altitude**: 10 (1 s), as in “A worked example: 7" long range” below; at 250 Hz that is 250 lost packets in a row, but at 50 Hz only 50, so on the slow packet rates do not go below 10;
- **the check**: in the radio's telemetry (`RQly`, `link-edgetx`) find the longest LQ dropout to zero in ordinary flights; the delay should be at least twice as long (a course guideline). Otherwise fix the link first (`link-elrs`, “Link margin”), not the delay.

### Stage 2: the procedure
It is selected with the `failsafe_procedure` setting:

- `DROP` (the default): an immediate disarm, and the motors stop. Re-arming is possible after `failsafe_recovery_delay` of a stable signal (0.5 s by default in 4.5 and 2025.12) and with the ARM switch turned off.
- `AUTO-LAND`: the sticks are centered, the throttle is set to `failsafe_throttle`, the Stage 1 modes are applied, and after `failsafe_landing_time` seconds (before 2025.12, `failsafe_off_delay`, in tenths of a second, default 10 = 1 s) the aircraft disarms. Re-arming is possible after `failsafe_recovery_delay` of a stable signal, as with DROP.
- `GPS-RESCUE`: needs GPS; the drone flies home and lands. To regain control you need a signal for `failsafe_recovery_delay` and a stick deflection greater than `failsafe_stick_threshold` (30% of stick travel). The firmware must be built with the GPS option: in a build without it the CLI still accepts `GPS-RESCUE`; from 4.5.4 on it is replaced with `DROP`, and in 4.5.3 and older the board hangs on link loss (`bf-custom`).

A subtlety: if the throttle was at minimum for ≥10 s before Stage 2, a simple disarm happens (except for GPS Rescue). Stage 2 is not possible for the first 5 s after boot.

Video after a disarm: `vtx_low_power_disarm` (ON or UNTIL_FIRST_ARM) lowers the VTX power on the ground, but **not while failsafe is active** (`vtxGetSettings()` in `io/vtx.c` checks `!failsafeIsActive()`). After DROP the aircraft is disarmed, but failsafe stays active until the signal is recovered, so the VTX keeps transmitting at flight power and a crashed aircraft can be found by its picture (link-vtx).

`failsafe_landing_time` is in seconds, default 60, range 0–250 (in 4.5 its place is taken by `failsafe_off_delay`: tenths of a second, default 10, range 0–200). If the build has altitude hold and there is an altitude source (baro or GPS), AUTO-LAND descends through ALT_HOLD (`flight/alt_hold_multirotor.c`): faster when high, slower near the ground. A new PID profile setting, `landing_disarm_threshold` (0–250, default 0 = off), disarms on ground impact: after takeoff, with the sticks centered and zero throttle **or** in ALT_HOLD (and therefore in AUTO-LAND as well, but only when it runs through ALT_HOLD; with a fixed `failsafe_throttle` the throttle is not zero, and this disarm does not trigger), if the accelerometer jerk is greater than the threshold × 10 (`disarmOnImpact()` in `flight/pid.c`; the comment on the default in `pid.c:243` says “relatively safe values are around 100”, while the comment at the check itself, `pid.c:968`, says “eg around 10”; the source comments contradict each other, so the threshold is chosen from a log, as below). Without it AUTO-LAND disarms when `failsafe_landing_time` runs out (or earlier, if crash recovery has triggered). 4.5 does not have this setting. How to check the threshold: `debug_mode = EZLANDING` logs jerk × 1000 in debug[7] (`flight/pid.c`); the disarm triggers when the jerk is greater than `landing_disarm_threshold` × 10, that is, in log units, when debug[7] is greater than the threshold × 10,000 (near the ground in ALT_HOLD the jerk is multiplied by 1.5, and the boundary in the log is the threshold × 10,000 / 1.5). In a log of several landings and sharp throttle chops in flight, debug[7] at touchdown must be above this boundary, and its maximum in the air must be below it. If the aircraft disarms in the air on a throttle chop, raise the threshold; if it does not disarm after touchdown, lower it.

### What to choose
DROP is the honest choice for freestyle over a safe area: the drone falls nearby instead of flying away. AUTO-LAND with the throttle slightly below hover gives a controlled descent, which is sensible for heavy 7–10" builds and flights over people/equipment, but it requires choosing `failsafe_throttle` for each specific drone. In Stage 2 (AUTO-LAND and GPS Rescue) Betaflight enables ANGLE itself if there is an accelerometer; the fallback value of the ANGLE channel affects only Stage 1. How many seconds to give AUTO-LAND, and when GPS-RESCUE is needed instead, is covered in the next subsection.

### AUTO-LAND time: how to choose `failsafe_landing_time`
**What happens when the time is up.** The timer starts on entering Stage 2: `failsafe.c` records the end moment as “now + `failsafe_landing_time` × 1000 ms”. When that moment arrives, the `FAILSAFE_LANDED` phase disarms (`DISARM_REASON_FAILSAFE`), whatever altitude the aircraft is at. AUTO-LAND ends early only if crash recovery has triggered, the disarm on impact has triggered (`landing_disarm_threshold`, only in ALT_HOLD) or the aircraft is already disarmed. **Too short a time is a DROP from altitude, only later:** the motors stop in the air, and the aircraft falls from whatever altitude it has descended to, possibly farther from you and right over what you did not want it to fall on. For example, with 10 s at a descent of 1 m/s, an aircraft descending from 50 m disarms at about 40 m.

**What sets the descent rate.** It depends on whether the build has an altitude source (`fc/core.c`: ALT_HOLD in failsafe is enabled when there is an accelerometer, an altitude from baro or GPS, and the throttle has already been raised after arming):

| Build | What holds the throttle | Descent rate | What happens after touchdown |
|---|---|---|---|
| no baro and no GPS altitude | a fixed `failsafe_throttle`: `rx/rx.c` substitutes it for the throttle channel; the default is 1000, that is, throttle to zero | not regulated by anything: it depends on the weight, the battery charge and the wind, so it can only be measured | the throttle is not zero, so the disarm on impact does not work: the motors spin at `failsafe_throttle` until the timer ends |
| baro or GPS altitude and an accelerometer | the ALT_HOLD altitude controller from `ap_hover_throttle` (default 1275); `failsafe_throttle` is not involved | the target in `flight/alt_hold_multirotor.c`: `alt_hold_climb_rate` (default 50 = 5 m/s) × (0.9 + h / 20 m), but no less than 1×: 5 m/s near the ground, 9.5 m/s at 20 m; the comment at the same place in the source gives other numbers (about 1 m/s near the ground), so the rate must be measured from a log | `landing_disarm_threshold` disarms if it is enabled; otherwise the timer does |

**The rule.** `failsafe_landing_time` ≥ (h_max / v_descent) × 1.5, where h_max is the greatest altitude at which you fly this aircraft (from the OSD or logs), and v_descent is the measured descent rate in Stage 2. The 1.5 margin is a course estimate: toward the end of the discharge and in wind the rate at a fixed throttle changes, and h_max is not known exactly. There is an upper bound on the time only for builds without an altitude source: every extra second after touchdown means motors spinning on the ground, so approach the aircraft only after the disarm. The limit of the setting is 250 s; if the rule gives more, AUTO-LAND is the wrong choice for this aircraft.

{{diagram:chart-failsafe-landing-time|AUTO-LAND time by the rule h_max / v × 1.5: at 1 m/s from 30 m you need 45 s, and from 150 m — 225 s, almost the 250 s limit of the setting, which is why a 7" long range flies with GPS-RESCUE; the slower the descent, the sooner you hit the limit.}}

**What the aircraft class changes.** The altitudes in the table are a course estimate; take your own h_max from your flights.

| Class | Working altitude | Stage 2 | `failsafe_landing_time` |
|---|---|---|---|
| A whoop indoors | 1–3 m | DROP: a fall of a light whoop from 2 m is safer than a minute of motors running on the floor; without a baro AUTO-LAND is not controllable in a room | not used |
| 5" freestyle over a safe area | any | DROP (subsection “What to choose”) | not used |
| 5–7" within line of sight, no GPS, over something you care about | up to 30 m | AUTO-LAND | 30 / 1 × 1.5 = 45 s at a measured 1 m/s |
| 7" long range beyond line of sight | 50–150 m | GPS-RESCUE | AUTO-LAND is no good here: 150 / 1 × 1.5 = 225 s, almost the 250 s limit, and all that time the aircraft, with no position hold, drifts with the wind and lands where the link was lost, far from you |
| Heavy 7–10" over people and equipment | per the job | AUTO-LAND within line of sight, GPS-RESCUE beyond it | by the rule; with a baro, measure the ALT_HOLD descent |

**When Stage 2 is GPS-RESCUE and not AUTO-LAND.** When the place where the link is lost is far away or out of sight: the aircraft has to be brought back, not landed wherever it happens to be. The conditions are listed in the subsection “GPS Rescue: what it needs”: a fix before arming, home recorded, preferably a compass. Without them Rescue is useless, and what remains is AUTO-LAND by the rule above or DROP.

**The procedure.**
1. Write down h_max for the aircraft.
2. Measure v_descent at your `failsafe_throttle` (step 4 of the practice): at 10 m, after the two settings of that step are checked, hold the FAILSAFE switch for 5 s longer than `failsafe_delay`, release it no lower than 4 m and take over. From the log, use the `baroAlt` field (with a baro) or `GPS_altitude`: v = Δh / Δt over the Stage 2 section; in the goggles, use the `NUMERICAL_VARIO` OSD element or the altitude before and after. Without a baro or GPS, use a stopwatch against an object of known height; such an estimate is rough, so take a margin of 2 instead of 1.5 (an estimate).
3. Calculate the time by the rule, round up, and write it in the drone's log together with h_max and v.
4. The check: after any change of battery, props or weight, repeat step 3 of the practice (hover throttle) and this measurement, because the hover throttle and the descent rate are then different.

### The switch test: failsafe_switch_mode
The FAILSAFE mode on an AUX channel lets you trigger failsafe without turning the radio off:

- `STAGE1`: Stage 1 at once, and the AUX channels stay active. Hold the switch longer than `failsafe_delay` and it moves to Stage 2. Release it and control is back. This is the most honest test: it reproduces a real link loss.
- `STAGE2`: the selected Stage 2 procedure starts immediately; releasing the switch returns control.
- `KILL`: an immediate disarm. One channel glitch means a crash. Not for flying.

### The full set of settings (CLI)
`failsafe_delay` (tenths of a second, Stage 1), `failsafe_landing_time` (seconds, the AUTO-LAND time before the disarm, default 60), `failsafe_throttle` (the AUTO-LAND throttle, 750–2250, default 1000), `failsafe_throttle_low_delay` (tenths: if the throttle was below minimum for longer than this, the aircraft simply disarms; default 100 = 10 s; 0 means a disarm at any low throttle at the moment of link loss), `failsafe_procedure` (DROP / AUTO-LAND / GPS-RESCUE), `failsafe_switch_mode` (STAGE1 / KILL / STAGE2), `failsafe_recovery_delay` (tenths, how long the signal must be stable before control is returned), `failsafe_stick_threshold` (%, the stick deflection for exiting GPS Rescue). The channel values in Stage 1 are set with `rxfail <channel> <mode> [value]`: `a` (auto: center/minimum throttle), `h` (hold: keep the last value), `s <value>` (set: a fixed value, for example 1700 on the ANGLE channel). The check: `rxfail` without arguments prints the table.

### Failsafe and the beeper
- **RX_LOST** (0.5 s of sound, 0.5 s of pause) starts together with Stage 2 (when there has been no signal for longer than `failsafe_delay`, not at the moment of RXLOSS) and repeats until the signal returns and holds for `failsafe_recovery_delay`. In 2025.12 it sounds on any link loss if the FC does not see USB (a VCP connection or the detect pin), including while disarmed. In 4.5 it sounds only while armed or if there has been an arm since power-up: the `WAS_EVER_ARMED` flag is set on disarm and cleared by an FC reboot.
- In AUTO-LAND and GPS Rescue, while the aircraft is armed, SOS (`RX_LOST_LANDING`) sounds instead of RX_LOST; after the disarm, RX_LOST sounds again. With DROP it is RX_LOST at once.
- `rxfail` acts on AUX channels even without an active failsafe. `rxfail <3 + n> s 2000` on the channel of the BEEPER switch (AUXn) turns the beeper on 0.3 s after link loss, even while disarmed and after an FC reboot.
- On link loss the motors (DShot beacon) beep with `beacon RX_LOST` (off by default; it needs DShot, starts no sooner than 1.2 s after the disarm and, in 2025.12, only when the FC does not see USB). `beacon RX_SET` does not work on link loss in 2025.12; in 4.5 it works as well, with `rxfail` on the BEEPER channel.

{{lesson:bf-led-buzzer|The exact RX_LOST code, the priorities of the beeper conditions, rxfail for the BEEPER switch and the procedure for finding a crashed aircraft.}}

### GPS Rescue: what it needs to work
A GPS with a fix of ≥ `gps_rescue_min_sats` (8 by default) **before arming** (home is recorded on arming), `gps_rescue_min_start_dist` (the minimum distance; closer than that, the plain landing/DROP logic applies), the return altitude `gps_rescue_alt_mode` (MAX_ALT / FIXED_ALT / CURRENT_ALT) and `gps_rescue_return_alt`, the speeds `gps_rescue_ground_speed`, `gps_rescue_ascend_rate/descend_rate`, the descent and landing `gps_rescue_descent_dist` (the distance from which the descent begins), `gps_rescue_descend_rate`, `gps_rescue_disarm_threshold` (disarm on impact), `gps_rescue_initial_climb`; without a compass the heading is taken from GPS while moving, which is why Rescue first climbs and flies, “feeling out” the heading; with a compass (`mag_hardware`) it is more reliable. The sanity checks (`gps_rescue_sanity_checks`) abort Rescue if the distance is growing or the aircraft is falling. Test only in an open area, with the GPS RESCUE switch, at a moderate altitude and distance, with a finger on the mode switch and a spotter; leave `gps_rescue_allow_arming_without_fix` OFF, because otherwise Rescue has no home and is useless.

**Where to start.** The Betaflight 2025.12.5 defaults (`pg/gps_rescue_multirotor.c`):
- `gps_rescue_min_start_dist` 15 m
- `gps_rescue_alt_mode` MAX_ALT
- `gps_rescue_initial_climb` 10 m
- `gps_rescue_return_alt` 30 m
- `gps_rescue_ground_speed` 750 (7.5 m/s)
- `gps_rescue_ascend_rate` 750 (7.5 m/s)
- `gps_rescue_descent_dist` 20 m
- `gps_rescue_descend_rate` 150 (1.5 m/s)
- `gps_rescue_disarm_threshold` 30
- `gps_rescue_min_sats` 8
Change them for the site (a course guideline): set the return altitude above the tallest obstacle on the route with a margin, and the return speed below what the aircraft can hold against the wind (`ops-weather`); leave the rest until a switch test shows a reason. The next subsection gives an example of the changes for a 7".

### A worked example: 7" long range
`failsafe_procedure = GPS-RESCUE`, `failsafe_delay = 10` (1 s: at 250 Hz that is 250 lost packets, an unmistakable loss), `gps_rescue_min_sats = 8`, `gps_rescue_alt_mode = MAX_ALT` (return at the maximum altitude of the flight + a margin), `gps_rescue_return_alt = 50`, `gps_rescue_ground_speed = 1000` (10 m/s), `gps_rescue_descend_rate = 150`, `rxfail 5 s 1700` (the ANGLE channel), ELRS: over CRSF the receiver itself stops sending channels on link loss; on an SBUS output both modes are suitable, `No Pulses` (no frames) and `Last Position` (frames keep coming with the failsafe flag, and Betaflight reads it in `rx/sbus_channels.c`); “No Pulses” is mandatory only where there is no flag (PWM/PPM outputs), otherwise Stage 1 will not start; the LQ warning in the OSD. The check: on the ground without props, turn the radio off (without arming, failsafe does not start, and the OSD shows only `RXLOSS`); test the stages with the FAILSAFE switch while armed without props; in the field, test with the switch at 30 m of altitude and 60 m from home, with a spotter, ready to take over.

### Place in the system

- **Receives:** the absence of valid RC packets (over CRSF the receiver stops sending frames on link loss, `link-elrs`); the FAILSAFE mode switch (`bf-modes-osd`); home and the satellite count for GPS Rescue (`bf-gps-setup`); the hover throttle as a reference for `failsafe_throttle` (`bf-setup-scratch`).
- **Provides:** a disarm, a descent or a return home; the `FAILSAFE` and `RXLOSS` flags for the arming block (`bf-arming-safety`); the “failsafe is active” condition under which the VTX does not lower its power (`link-vtx`); the link state from which the beeper gives RX_LOST (`bf-led-buzzer`). On link loss `rxfail` (`rx/rx.c`) substitutes the AUX values, even without failsafe.
- **If you get it wrong here:** you chose GPS-RESCUE but home is not recorded (an arm without a fix) → on link loss Rescue is useless; look for the cause in `bf-gps-setup` and `bf-arming-safety`. You left the FAILSAFE switch in KILL mode → one glitch of the AUX channel gives an immediate disarm in the air; in the log this shows up as the disarm event and `failsafePhase` (`bf-blackbox`).

## practice
> **Lab card**
> - **Goal:** set up AUTO-LAND with a switch test, choose `failsafe_throttle` from a log, measure the descent rate and recalculate `failsafe_landing_time`
> - **Equipment and software:** your aircraft (the example is a 7", the failsafe switch on AUX6) with a calibrated accelerometer, CLI, the Modes tab, Blackbox, OSD
> - **Input data:** current values from `get failsafe` and `rxfail`; the step 2 config (`failsafe_delay = 15`, `failsafe_throttle = 1250`, `failsafe_landing_time = 45`); a working altitude of up to 30 m
> - **Steps:** 1–2: CLI and the Modes tab (values, AUTO-LAND); 3: a flight with a log in the field; 4: the test (item 1, the bench without props; items 2–3, a controlled field test; item 4, the log entry)
> - **Expected result:** the hover throttle from the log; the measured descent rate v; the recalculated `failsafe_landing_time`; a log entry: date, settings, h_max and v
> - **Pass criteria:** a hold under `failsafe_delay` (1.5 s) gives only Stage 1, `RXLOSS`; a longer one gives `!FS!`, a descent of about 1 m/s and a disarm after 45 s; time ≥ h_max / v × 1.5; the full criteria are in the self-check at the end
> - **Typical errors:** a time shorter than h_max / v gives a disarm in the air; if the drone climbs, `failsafe_throttle` is not below hover; if it tumbles or drifts sideways, the accelerometer is disabled or not calibrated
> - **Safety:** item 1 without props, the receiver on No Pulses; fly only after item 1, with nobody within 30 m, an observer, a full battery, at 10 m over a soft surface; items 2–3 only with the Stage 1 throttle on Hold (`rxfail 3 h`) and, with a baro, `alt_hold_climb_rate` = 10; throttle stick at hover before you release the switch; abort if there is no reaction within 2 × `failsafe_delay`, if the aircraft heads toward people or obstacles, or if the battery is at reserve; after a Stage 2 touchdown release the switch and disarm; with DROP skip items 2–3

### Step 1. Look at the current values
Do not memorize the defaults; read them from your specific controller:

```
get failsafe
rxfail
```

**Where to type this.** In the CLI tab of Betaflight Configurator, with the flight controller connected over USB and the props off. Both commands only read, nothing is changed or saved. `get failsafe` prints every setting with `failsafe` in its name together with its current value, and `rxfail` prints, channel by channel, what the firmware substitutes in Stage 1: `a` for auto, `h` for hold, `s` with a number for a set value. Copy the output into your notes: these are the values of your own controller, and you compare them with step 2 and with the log entry of step 4.

### Step 2. Set up AUTO-LAND with a switch test
An example from practice (a 7", the failsafe switch on AUX6):

```
set failsafe_procedure = AUTO-LAND
set failsafe_switch_mode = STAGE1
set failsafe_delay = 15
set failsafe_throttle = 1250
set failsafe_landing_time = 45
save
```

**Where to type this.** In the same CLI tab, with the props off: paste the lines and press Enter; `save` writes them and reboots the board. These are the values of the example aircraft, not numbers to copy blindly: `failsafe_procedure` picks what Stage 2 does, `failsafe_switch_mode = STAGE1` makes the switch act like a lost link, `failsafe_delay = 15` is 1.5 s because the unit is a tenth of a second, `failsafe_throttle` is the throttle during the landing, and `failsafe_landing_time` is the seconds until the disarm. After the reboot read them back with `get failsafe`. Nothing here counts as tested until item 1 of step 4, on the bench without props.

45 s follows from the rule in the theory for this aircraft: a working altitude of up to 30 m and a step 3 target of about 1 m/s give 30 / 1 × 1.5 = 45. This is a starting value: after the measurement in step 4, recalculate it from your own descent rate and your own h_max. A value of 10 at 1 m/s gives a disarm after 10 m of descent; from 30 m, that is a fall from 20 m.

`failsafe_delay = 15` here is a test value, not a departure from the theory's rule “AUTO-LAND at altitude: 10”. In item 2 of step 4 you hold the switch for about 1 s, and that has to be clearly shorter than the delay so Stage 1 shows up separately from Stage 2; at 10 (1 s) you would have to hold it for less than 0.5 s, which you cannot time by hand. The criteria below (1.5 s) are for this test value. For working flights at altitude, set 10 after step 4 and repeat item 1 on the bench without props: `!FS!` now appears after 1 s.

Then, in the Modes tab, assign FAILSAFE to a switch, and in Stage 1 - Channel Fallback Settings set the ANGLE channel to a value that enables ANGLE. This is needed only for Stage 1: in Stage 2 ANGLE is enabled automatically (a calibrated accelerometer is required).

### Step 3. Choose the failsafe throttle from a log
1. Only after step 4 item 1 has passed, with nobody within 30 m: make a flight with a hover and a Blackbox log.
2. Find the median hover throttle (the `rcCommand[3]` field or the motor average).
3. Set `failsafe_throttle` slightly below hover; the target is a descent of about 1 m/s. For a heavy 10" that may be 1350, and for a light 7", 1250: the value is individual.

### Step 4. The test
The order follows the four stages from `f-safety` («Testing failsafe: four stages»): item 1 is the bench, items 2–3 are the controlled flight test. Move on to flying only once item 1 has passed on this aircraft and the site has the safe radius along the whole flight path, an observer, wind within your limits and a full battery. **Abort** (release the switch and take control, or disarm) if the reaction has not started within 2 × `failsafe_delay`, the aircraft heads toward people or obstacles, or the battery reaches its reserve. With `failsafe_procedure = DROP`, skip items 2–3: DROP in the air is a fall.

**Check two settings before items 2 and 3, otherwise there is no time to abort.** The Stage 1 throttle: with the default `rxfail 3 a` the switch drops the throttle to zero at once, without the 300 ms hold. That is a fall of up to 5 m in 1 s and up to 11 m in 1.5 s, so from 10 m the aircraft hits the ground before Stage 2 begins. Fly these items only with Hold on the throttle channel (Stage 1 - Channel Fallback Settings, or `rxfail 3 h` in the CLI): in a switch test the throttle stick then stays live through Stage 1 (`getRxfailValue()` in `rx/rx.c`), and on a real loss the last throttle is held until Stage 2. The descent rate: in 2025.12, with a baro or GPS altitude, the altitude controller flies Stage 2, and with the default `alt_hold_climb_rate = 50` its target at 10 m is 7 m/s: the ground in less than 2 s. For the test set `alt_hold_climb_rate = 10`, which gives 1.4 m/s at 10 m. Read both back with `rxfail` and `get alt_hold_climb_rate`, then do item 1. Both settings stay in the config after the test: with `rxfail 3 h` a real link loss holds the last throttle for the whole `failsafe_delay`, so after item 3 either set `rxfail 3 a` back or keep Hold as your own choice.

1. Without props: arm, raise the throttle slightly above `min_check` (with the throttle at zero since arming the firmware disarms instead of starting AUTO-LAND), flip the failsafe switch, make sure the OSD shows `RXLOSS` and, once `failsafe_delay` has passed, `!FS!` in the flight-mode element (read from the source, not bench-verified), the motors behave as expected, and control returns after the switch is released. Then repeat with the transmitter switched off (stage 3 of `f-safety`): the motors stop or Stage 2 starts within `failsafe_delay`. Before this, write in the log that the receiver is set to No Pulses (stage 1).
2. With props, at an altitude of 10 m over a soft surface: in ANGLE turn the switch on for about 1 s (shorter than `failsafe_delay`), release. Repeat, holding it longer than `failsafe_delay`. In Stage 2 the sticks are not read, and on release control returns at once with the throttle wherever the stick is: keep it at the hover position the whole time.
3. The descent rate: at 10 m hold the switch for 5 s longer than `failsafe_delay`, release it and take over control; if the altitude reaches 4 m sooner, release it at once. From the log (`baroAlt` or `GPS_altitude`) or from the OSD, calculate v = Δh / Δt and recalculate `failsafe_landing_time` = h_max / v × 1.5 (subsection “AUTO-LAND time”). If you let the aircraft land in Stage 2, release the switch after touchdown and disarm: without a baro the motors spin at `failsafe_throttle` until the time runs out.
4. Write the test date, the settings, h_max and the measured v in the drone's log.

Self-check: the lab is done when, without props, the switch gives `RXLOSS` in the OSD and, after `failsafe_delay`, `!FS!`, and control returns after release; in the field a hold shorter than `failsafe_delay` (1.5 s) gives only Stage 1 with `RXLOSS`, and a longer one gives Stage 2 with `!FS!`, a descent of about 1 m/s and a disarm after `failsafe_landing_time` = 45 s; the descent rate v is measured, `failsafe_landing_time` is recalculated to no less than h_max / v × 1.5, and the date, the settings, h_max and v are written in the drone's log.

**Reference for self-check.** With the config from step 2 the correct result is as follows. While the switch is on for less than `failsafe_delay` (1.5 s), only Stage 1 runs: the OSD Warnings element shows `RXLOSS`, and control returns immediately after release. If you hold it longer than 1.5 s, Stage 2 starts: the flight-mode element shows `!FS!`, and after the failsafe disarm the warnings add `FAILSAFE` (the OSD texts are read from `osd/osd_warnings.c` and `flight/failsafe.c`, not bench-verified); the sticks are centered, ANGLE is on, the throttle is at `failsafe_throttle`, the descent is about 1 m/s (about 5 m over the 5 s of holding in item 3 of step 4), and the disarm comes after `failsafe_landing_time` = 45 s; after it, arming is possible only by turning ARM off and on again. The time is consistent if the value written in the log is no less than h_max / v × 1.5 by your measurements: at v = 1 m/s and h_max = 30 m it is 45 s; at v = 1.5 m/s, 30 s is enough; at v = 0.7 m/s you need 65 s. A wrong result is a time shorter than h_max / v: at the working altitude the aircraft disarms in the air. If the drone climbs or hovers, `failsafe_throttle` is not below hover throttle; go back to step 3. If the drone tumbles or drifts off to the side, the accelerometer is disabled or not calibrated.

## diagnostics
- **Symptom:** after a failsafe the drone does not arm, the OSD shows `NOT_DISARMED`
  - Possible cause: the ARM switch was left on.
  - What to do: turn ARM off and on again after `failsafe_recovery_delay`.
- **Symptom:** in AUTO-LAND the drone tumbles or drifts off to the side
  - Possible cause: the accelerometer is disabled or not calibrated (ANGLE in Stage 2 is enabled automatically only with an ACC), or `failsafe_throttle` is not tuned.
  - What to do: set up Channel Fallback Settings / `rxfail` for the ANGLE channel.
- **Symptom:** in AUTO-LAND the drone climbs
  - Possible cause: `failsafe_throttle` is above hover throttle (for example, after a change of battery or props).
  - What to do: recalculate the hover throttle from a fresh log.
- **Symptom:** RXLOSS / failsafe in ordinary flight
  - Possible cause: a weak link (the receiver antenna, the packet rate, TX power).
  - What to do: check RSSI/LQ in the log and see the module on ExpressLRS.
- **Symptom:** when the radio is turned off the aircraft keeps flying on the last stick positions
  - Possible cause: on link loss the receiver holds the last values and does not report the loss (neither “no pulses” nor a failsafe flag in the SBUS frame), so Stage 1 does not start.
  - What to do: configure the receiver's failsafe (ELRS over CRSF always goes silent; for an SBUS output `No Pulses` and `Last Position` are both suitable, since in the second case the frame carries the failsafe flag, which Betaflight reads; for PWM/PPM, only “no pulses”; on FrSky, select it), and test without props.
- **Symptom:** GPS Rescue does not fly home / “goes crazy”
  - Possible cause: home was recorded with a poor fix, there is no compass and too little speed for a GPS heading, magnetic interference.
  - What to do: arm after a fix with 8+ satellites, put the compass on a mast, check `gps_rescue_sanity_checks`.
- **Symptom:** after the signal returns, control does not come back
  - Possible cause: `failsafe_recovery_delay` + the requirement to move the sticks (`failsafe_stick_threshold`).
  - What to do: deflect a stick beyond the threshold; reduce recovery_delay moderately.

## references
- Failsafe — Betaflight Documentation | https://betaflight.com/docs/wiki/guides/current/Failsafe | primary | A
- Failsafe tab — Betaflight App | https://betaflight.com/docs/wiki/app/failsafe-tab | primary | A
- Betaflight 2025.12.5 — source: `flight/failsafe.c` (the AUTO-LAND timer and disarm), `rx/rx.c` (substitution of `failsafe_throttle`), `flight/alt_hold_multirotor.c` (the descent in failsafe), `flight/pid.c` (`disarmOnImpact`) | https://github.com/betaflight/betaflight | primary | A

## checklist
- A Stage 2 procedure is chosen, and it is clear why that one
- FAILSAFE is assigned to a switch with `failsafe_switch_mode = STAGE1`
- For AUTO-LAND: the fallback enables ANGLE, the throttle is chosen from a log
- For AUTO-LAND: the descent rate is measured, `failsafe_landing_time` ≥ h_max / v × 1.5
- The test without props is passed
- The test in the air at a safe altitude is passed
- The failsafe settings are written in the drone's log
