---
id: ops-maintenance
title: "Maintenance and Reliability: Logs, Battery Life, Schedule, MTBF"
level: L2
readingTime: 30 min
firmware: any
status: published
added: 2026-11-08
image:
  src: ops-maintenance.webp
  kind: render
  alt: "A maintenance bench: an open flight log with a ruled table and a pen, a quad with its top plate off and the stack exposed, loose screws, a pack with a cell checker on its balance lead, and a row of hex drivers"
  caption: "Maintenance: a log entry, a look at the frame and the stack, a check of the pack's cells"
  license: CC BY-NC-SA 4.0
  license_url: https://creativecommons.org/licenses/by-nc-sa/4.0
  source_url: https://github.com/irreligious86/UAV-Education/blob/main/tools/img/render3d/scenes/ops-maintenance.js
tags:
  - maintenance
  - reliability
  - logbook
  - MTBF
related:
  - ops-field
  - ops-case-studies
  - el-battery-packs
  - ap-logs
  - el-redundancy
next:
  - diag-troubleshooting
---

## summary
A hobbyist repairs the aircraft after a crash; an operator doesn't let it get to a crash. The difference is the logbook and the schedule: every flight is recorded, every battery has a history of cell resistance, props are replaced by a rule rather than “when they crack”, and trends of vibration and motor balance from the logs warn about wear before it becomes a failure. The module gives you the aircraft and battery logbooks, battery retirement criteria, an inspection schedule by flight hours, acceptance criteria for a new aircraft and for incoming parts, log analysis as a maintenance tool with a wear trend extrapolated to its retirement limit, the parts that have a rated life, and the basics of reliability — failure rate, MTBF, series and redundant systems — with a calculation that shows why six motors instead of four.

## theory
### Logbooks
- **Aircraft logbook**: date, pilot, site, mission, flight time (min), battery, remarks, a link to the log; separately, repairs and replacements (what, why, serial numbers). The total flight time of the aircraft and its components (motors, ESCs, props) is the basis of the schedule.
- **Battery logbook**: battery number (a sticker), purchase date, cycles, voltage before/after the flight, the internal resistance of the cells by date, damage. A number on the battery is mandatory; otherwise the “bad battery” can never be pinned down.
- **Format**: a table or CSV in git next to the aircraft's parameters (the “Configs in CI” module), which gives you history and search for free.

### Battery life
- **Internal resistance (IR)** of each cell is the main indicator. It is measured with a charger that has an IR function (compare with the same instrument at the same temperature). Growing IR means less output under load and more heating.
- **Retirement criteria** (guidelines, check with the manufacturer): a cell's IR has grown about 1.5–2 times from new; cell imbalance after charging and resting of more than 0.05 V (watch it from 0.03 V; the script below flags above 0.04 V); swelling; capacity below ~80 % of the rating; mechanical damage after a crash. A swollen or damaged battery: do not fly it and do not charge it; dispose of it by the procedure from the “Power” module (discharge to ~0 V through a load outdoors, insulate the terminals, collection point).
- **Storage**: 3.80–3.90 V per cell (storage; Gens Ace safety manual, `f-power`), somewhere cool, in a fireproof bag or box; do not keep them fully charged for longer than a day (course guideline).
- **Operating regime**: do not discharge below the landing threshold (the “Power” module), do not charge them hot or cold, balance charging.

### Inspection schedule
| When | What | Criterion |
|---|---|---|
| Before every flight | props, prop and motor mounting, battery and connector, antennas, straps | cracks and chips, play, a hot connector |
| After every flight | motor and ESC temperature by touch, props, frame, logbook entry | investigate any motor noticeably hotter than the others |
| After any impact | props (all of them, not just the broken one), frame, motors for play and binding, calibration check | replace a prop after a strike |
| Every ~10–20 h | motor bearings (spin by hand for rustling and play), frame screws, soldering and connectors, flight controller dampers | rustling and play mean replacing the bearings or the motor |
| Every ~50 h or per season | full teardown: wiring, insulation, power connectors, firmware update as planned | traces of heat, chafing |

The intervals are starting values; your own are determined from the logbook: if bearings die in 30 h, the schedule is 20.

{{diagram:maint-inspection-timeline|A schedule by flight hours: checks before and after every flight and after an impact always happen, the scheduled ones go by hours, and the bearing interval is adjusted from the logbook (they die in 30 h — inspection every 20 h).}}

### Acceptance criteria
Acceptance is the decision “this aircraft, or this part, goes into service”. It is made against criteria written down before the check, one pass/fail line per check, in the same way a requirement gets a criterion in `eng-method-101`. The bathtub curve (in “Reliability: numbers instead of feelings” below) is the reason it is a separate step: early failures such as a cold joint or a defective part show up early, so a new or rebuilt aircraft is trusted on the ground first and then low and close. No new checks are needed. The build checks of `el-wiring` and the props-off recheck of the “Post-crash checklist” below are the acceptance test; on a new build the recheck has no “before” log to compare with, so its logs become the baseline that later trends and post-crash checks are compared against.

| Check | Where it is described | Pass criterion |
|---|---|---|
| Joints, visually and by pull | `el-wiring`, “Checking”, items 1–2 | a shiny cone of solder, no balls or bridges; no wire moves in a light pull |
| No short, correct polarity before the first battery | `el-wiring`, “5″ build order: steps and checks”, row 2, and “Step 2. Power soldering on the build” | continuity + to − does not beep continuously; the lead's polarity matches the XT60 markings |
| First power-up, props off | `el-wiring`, “5″ build order: steps and checks”, row 4: the battery through a smoke stopper | the bulb flashes briefly and goes out; the ESCs play their startup tones; if the bulb stays bright, disconnect at once and go back to the short check |
| Power connection resistance | `el-wiring`, “Step 3b. Connection resistance by the voltage-drop method”, with no battery anywhere in the bench-supply circuit | R = U / I below 1 mΩ: less than 5 mV across the connection at 5 A, less than 10 mV at 10 A |
| Props-off recheck, steps 1–4 | “Post-crash checklist” below | the horizon reads zero on a level bench; the failsafe triggers with the radio switched off (if the motors still spin after 3 s, disconnect the battery); all motors sound the same and run smoothly; after 20–30 s at low throttle, disarmed and with the battery disconnected, the motors and ESCs are equally warm |
| Vibration test | `el-wiring`, “Checking”, item 5 | 30 s at low throttle without props: nothing rattles or comes loose |
| First hover | recheck step 5, props on by the rules below, which replace its “near you” with the `f-safety` radius | 30–60 s at 1–2 m with log recording: no oscillation, no new motor sound, no drift with centered sticks; in the log no motor consistently higher than the others; after landing, disarming and disconnecting the battery, the connections are no warmer than the wire next to them |

Props go on only after every ground row has passed, and the first flights follow the pre-flight checklist of `f-safety`: nobody within 15 m (30 m for 7″ and larger and for an X8) of the takeoff point and the flight path, take off away from yourself; beyond the checklist, keep a finger on the disarm switch (a course guideline) and fly a battery charged by the rules of this lesson. Abort: land at once on oscillation, a new motor sound or a drift with centered sticks, and at the landing threshold of the “Power” module; if the aircraft does not answer the sticks or heads toward people or obstacles, take control back or disarm (on PX4 use the kill switch, `RC_MAP_KILL_SW`, assigned and checked beforehand without props; it drops the aircraft; leave it on: released within 5 s, it starts the motors again; in Altitude and Position PX4 refuses to disarm in the air). After landing the order is the one in `f-safety`: disarm, make sure the motors have stopped, disconnect the battery, and only then touch the motors, the ESCs and the connections. After the hover come short flights in line of sight, still low, with the same radius kept clear along the whole flight path, each one logged. Write down in advance (a course guideline) how many such flights acceptance takes and what they must show: the same numbers as the hover, with vibration, motor balance and temperatures that do not grow from flight to flight, and for ArduPilot `VIBE` mostly below 30 m/s/s, the level the ArduPilot vibration page calls acceptable.

Incoming inspection applies the same idea to a part before it goes onto an aircraft: check it on arrival against its datasheet or listing, one criterion per check.

| Part | Check on arrival | Pass criterion |
|---|---|---|
| Motor | the label and the model against the listing; spin by hand; bell play up-down and sideways; the shaft and its circlip or screw; the length of the screws you will use | matches the listing; no rustling, sticking or play (the “Motors” row of the post-crash checklist); the screws do not reach the windings (`el-wiring`, “5″ build order: steps and checks”, row 1) |
| ESC | the label against the listing (cell count, current, protocol); pads and components; on the bench with a motor and an FC or a programming link, props off: the first power-up through a smoke stopper, the firmware version read and written down (`f-esc-firmware`) | matches the listing; no damage; the bulb flashes briefly and goes out; if the bulb stays bright, disconnect at once |
| Battery | the label (cells, capacity, C rating) against the listing; the wrap, swelling, connector polarity; after a balance charge (1C, fireproof bag, non-flammable surface, under supervision, 10–45 °C) and 30 min of rest, the cell voltages and the IR of each cell | no damage or swelling (otherwise it is not charged but returned or retired); with the measured IR entered as both the current and the new value, the step 2 script prints `OK`, a spread of no more than 0.04 V (above 0.03 V, the level the retirement criteria say to watch, a note in the logbook); no retirement criterion of “Battery life” met already; the IR of each cell goes into the battery logbook as that pack's “new” value, the baseline of the retirement criterion and of step 3b; then fly the pack or bring it to storage voltage within a day |
| Connector and wire | the housing and the contacts; the gauge printed on the insulation | no cracks in the housing, no recessed contacts; the gauge matches the order; after soldering, `el-wiring` Step 3b |
| Props | size and pitch on the hub against the listing; blades and hub | no cracks, chips or molding flash; the hub sits on the shaft without play |

Every check, of an aircraft or of a part, leaves a line in the logbook: date, supplier, batch or serial number, the measured values and the verdict. The verdict has the three outcomes of the decision rule in `eng-method-101` (“6. Uncertainty and the error budget”): a value whose interval y ± U overlaps the limit is “not proven”, not “pass”. Example: 4.8 mV across a joint at 5 A, R = 0.96 mΩ against the 1 mΩ limit, read on a meter whose expanded uncertainty U on that range is more than 0.2 mV (a spec of ±a gives U = 2a/√3, so any spec coarser than about ±0.17 mV), is not proven. Measure again at a higher current within the supply's and the connector's rating and compare the resistance, the voltage divided by the current, with 1 mΩ (10 mV at 10 A): the voltage grows with the current, while the part of the meter's error that is a fixed number of digits does not (the current reading has an uncertainty of its own, which adds to that of R); or redo the joint. After acceptance the aircraft's state is the baseline, and every later change goes through change management: `eng-method-101`, “7. Change management”, and `eng-systems`, “Change process”. How repeatable a check is and how many repetitions a decision needs: `eng-method-101`, “6. Uncertainty and the error budget” and “8. Reproducibility”, practised in `bf-tuning-method` (“Why one flight proves nothing”, “A minimum of statistics”) and in `des-thrust-stand` (“Step 4. The uncertainty budget”).

### Post-crash checklist
The “after any impact” row of the schedule in expanded form. It is gone through in order, with an entry in the aircraft logbook; until the last row is done, the aircraft does not fly.

| Component | What to check | “Do not fly” criterion |
|---|---|---|
| Battery (first) | disconnect it; dents, cuts in the wrap, swelling, heat, smell; cell voltages immediately and after 30 min of rest | any damage to the wrap, swelling, heat; cell spread of more than 0.05 V; a cell below 3.0 V |
| Battery (quarantine) | apart from the others, on a non-flammable surface, outdoors or in a fireproof box; watch it for at least 15 minutes, charge it only after inspection and under supervision; an entry in the battery logbook marked “impact” | IR growth relative to the logbook, imbalance after the first charge, swelling during charging: retire it |
| Frame | plates and standoffs for cracks and carbon delamination (against the light and by bending), all frame screws for tightness | a crack, delamination, a stripped thread |
| Arms | each arm for bending and twisting by hand, the fit in the plates; compare the motor-to-motor diagonals with a tape measure | arm play, a crack at the base, diagonals differ by millimeters |
| Motors | spin by hand: rustling and sticking mean the bearings; bell play up-down and sideways; the bell for dents and runout; the shaft; the shaft circlip or screw; magnets for chips; mounting screws, whether they reach the winding | rustling, sticking, bell runout, a visible gap at the magnets, shaft play |
| Props | replace all of them, not just the broken one; check the nuts and the fit | a prop after a strike does not go back into the air |
| Wiring | phase wires at the base of the arm (chafing against the carbon), power wires, insulation, the capacitor on the power bus and its leads | a bare conductor, a break at the solder joint, a torn-off capacitor lead |
| Connectors | XT60/XT30: cracks in the housing, recessed or blackened contacts; the U.FL of the receiver and video antennas; the camera ribbon cable; stack and GPS connectors | the connector heats up, wobbles, a contact is recessed; the U.FL comes off without effort |
| Flight controller and gyro | stack mounting: the dampers are intact and identical, the board does not touch the frame or wires, the screws are not overtightened; nothing presses on the board | a torn damper, the board touches the frame, a taut harness |
| Antennas and GPS | antennas intact, the GPS module and compass mounting, their orientation unchanged | a broken antenna element, a shifted compass |

**Recheck with the props removed.** The first power-up after a repair goes through a smoke stopper (the “Troubleshooting tree” module). Then step by step:
1. Configurator or GCS: on a level table the horizon reads zero, the model on the screen repeats the tilts; if it is off, run accelerometer calibration, and compass calibration if the module or the wiring near it was touched.
2. Receiver: the channels move, the failsafe triggers when the radio is switched off.
3. The motors one at a time on the Motors tab (or the motor test in the GCS): the sound is smooth, the same for all four, without crunching; DShot errors and eRPM, if there is telemetry, without dropouts. Keep the battery connector within reach: on the Motors tab, if the app or USB hangs, the motors keep the last slider value until the battery is disconnected.
4. All motors at low throttle for 20–30 seconds: gyro noise no higher than in the logs before the crash; the motors and ESCs are equally warm.
5. Only after that, fit new props and fly a test hover of 30–60 seconds at 1–2 m near you, with log recording: compare vibration and motor balance with the trend before the crash.

The aircraft logbook entry: what happened, what was replaced (serial numbers), the result of the test hover, the number of the battery sent to quarantine.

{{diagram:post-crash-recheck-flow|After a crash the order matters: the battery first and into quarantine, then mechanics and wiring, then the check without props — and only then new props and a test hover.}}

### Logs as a maintenance tool
A log is not only “why it crashed” but also “what is wearing out”:
- **Vibration** (`VIBE` in ArduPilot, the gyro in Betaflight Blackbox): growth from flight to flight with the same props points to the bearings, a prop or loosened mounting.
- **Motor balance** (`RCOU` / `motor[n]`): one motor consistently higher than the others in hover means it is weaker (wear, prop) or the aircraft is unbalanced.
- **Compass** (`MAG`): growth of current-induced interference after a wiring repair.
- **Battery** (`BAT`): the voltage sag at the same current grows: the battery's resistance is growing.

The trend matters more than a single value: one point is noise, five points are wear.

### Remaining life: from a trend to a limit
A trend says that something is wearing out; a line through the trend says roughly when it will reach its limit. The NIST/SEMATECH e-Handbook (section 8.4.2.3) gives the method: pick a measured parameter that drifts toward a critical value, fit a least-squares line to one unit's readings, set the line equal to the critical value and solve for the time. The handbook does this for many units to estimate how failure times are distributed; here it is applied to one pack, to plan its replacement. For a battery the parameter is the IR of each cell against the cycle count, and the critical value is that cell's own new IR × 1.5, the lower end of “1.5–2 times” and the limit of the step 2 script. Every cell gets its own line, and the cell that crosses first decides, which is not always the cell with the highest IR, and the planning value is the earliest band end of any cell. The `VIBE` level against flight hours works the same way, with ArduPilot's “mostly below 30 m/s/s” as the limit. The voltage sag at the same current (“Logs as a maintenance tool”) is a second indicator, not a replacement: it rises with the resistance of the whole pack, all cells plus the leads and the connector, so it catches a pack that wears as a whole and a connector going bad; but one weak cell shows in it as a small rise (one cell at ×1.5 adds at most an eighth to the resistance of a 4S pack, a twelfth for 6S), and sag also holds a part that is not resistance (polarization, `el-battery-packs`) and depends on temperature and state of charge. Compare sag only at the same current, temperature and state of charge, and retire a pack by its cells, not by its sag.

How far to trust the crossing is the real question, and the handbook is blunt about it: trends “may vary erratically from unit to unit”, “measurement error may be significant and overwhelm small degradation trends”, and a straight line is an assumption (a logarithm or another transformation may be needed to make the trend linear). Least squares is “very sensitive to the presence of unusual data points” and linear models “may not be effective for extrapolating” (section 4.1.4.1). The lab script therefore prints three indications next to the crossing: the crossing after refitting without the newest point, the crossing for the slope ± 2 standard errors, and how far beyond the last reading the crossing lies, as a fraction of the data span. The band is rough: it turns the line about the mean of the data and leaves out the uncertainty of the line's level, it is not a 95 % interval (with seven points that interval is wider), and it assumes a straight line; if the plot bends upward, the real crossing comes earlier. Course guidelines: measure with the same instrument at the same temperature every time; re-fit after each new point; plan on the earlier end of the band; a crossing that lies further ahead than the data reach behind is only a trend, not a plan; and below five points there is no line at all (the script refuses to fit).

Some parts have a life stated by their maker, which the logbook should count. **Connectors.** The Amass XT30UPB and XT90H-M datasheets give a mating life of 100 times per GB/T 5095.1, and the Amass catalog gives “Mechanical Life 100” for the XT30, XT60, XT90 and AS150 families; the XT60H-M drawing (V1.2, undated) prints “USE TIMES 1000 TIMES”. None of them says what is measured after the cycles, and the maker's own documents differ by ten times, so take the lower figure as the point where checking starts, not as a guaranteed life. Each flight is one mating of the aircraft's connector and the pack's, and each charge through that connector one more for the pack. Course guideline: keep the count in the logbook, and once it passes 100, measure the connector at every scheduled inspection by the voltage-drop method of `el-wiring` Step 3b, with the same limit, R below 1 mΩ. On the aircraft side the lead is mated to a spare connector and the bench supply drives the current, with no battery anywhere in that circuit. A pack's own connector never goes into a bench-supply circuit: the pack drives the current itself, mated to a lead into a discharger set to about 5 A, or into a resistor sized for about 5 A and rated for the pack voltage × 5 A, for the few seconds of the reading, by the discharge rules of `el-battery-packs` (“Step 4. Test the pack”, item 2), with insulated probes of the millivoltmeter across the mated pair; or judge it by heat after a flight and by the fit. Replace a connector when it fails that check, heats up or no longer holds firmly.

**Aluminum electrolytic capacitors** (the low-ESR capacitor on the power bus) have a rated life in hours at their upper category temperature. Rubycon's ZLH series, for example, is rated 6000 h for a case diameter up to 6.3 mm, 8000 h for 8 mm and 10000 h for 10 mm and larger, at 105 °C with rated voltage and rated ripple current; after that test the capacitance must be within ±25 % of its initial value (±30 % for 6.3 V and 10 V parts) and tan δ no more than 200 % of the specified value. Rubycon's technical note estimates life at other temperatures by the “10 °C 2 times law”, L = L0·2^((Tmax − Ta)/10), where Ta is the ambient temperature around the capacitor: the life doubles for every 10 °C below the maximum category temperature. Ripple current heats the capacitor's core on top of the ambient, and Rubycon's formula for lead-wire and SMD parts adds it as a second factor: the core heat rise grows with the square of the ripple current, ΔTe = ΔT0·(I/I0)², where ΔT0 is the rise at the rated ripple current I0 and is given per series; the factor is 1 when the ripple current is at its rating and falls quickly above it, and above a 20 °C rise Rubycon asks to be consulted. The other limits, as Rubycon states them: the rule agrees well with the Arrhenius law between 70 °C and 90 °C and deviates from it below 60 °C and above 105 °C; it is meant for parts rated up to 105 °C; estimates are a reference, not a guarantee, and anything over 15 years is taken as 15 years. Worked example: a 10 mm ZLH part at an ambient of 85 °C with its ripple current at the rating counts 10000·2^2 = 40000 h (less ripple gives more), far beyond a drone's flight hours; as a course guideline, bench and ground time with power applied count too. A capacitor that is warm after a flight is the sign `el-power-design` gives for a ripple current above the rating: then the 40000 h no longer hold, and the fix is the one in `el-power-design`, a second capacitor in parallel. What this calculation cannot see is a voltage spike above the rating (the voltage rule is in `el-power-design`) or a lead broken by vibration, which is why the post-crash checklist looks at the capacitor and its leads.

**Props, servos, bearings.** Props come with no life figure in the sources this course uses; they go by the rule already in the schedule, replaced after a strike and inspected before every flight. For servos, the one hobby spec sheet read for this lesson (Hitec D89MW) prints “1M CYCLE LONG LIFE/INDIRECT DRIVE” without saying what a cycle is, which part the figure applies to, or under what conditions it was tested, so it cannot serve as a limit; track servos by hours in the aircraft logbook and by symptoms (a course guideline: jitter at rest, play in the output gears, a horn that no longer returns to the same position). Bearings already go by hours from the logbook (the “Every ~10–20 h” row of the schedule), and their interval is the one you correct from your own failures.

### Reliability: numbers instead of feelings
- **Failure rate** λ is failures per hour (roughly constant during normal operation). **MTBF** = 1/λ is the mean time between failures. An MTBF of 1000 h does not mean “1000 h without failures”: the probability of running t hours without failure is R(t) = e^(−λt), which for 1000 h is only 37 %.
- **The “bathtub” curve**: at first come early failures (defects, cold solder joints) → normal operation → wear-out. Hence acceptance of new aircraft (a ground test, the first flights low and close) and replacement by service life before the wear-out zone.
- **A series system** is one where a failure of any component = a failure of the system: R = R₁·R₂·…·Rₙ. For its motors, a quadcopter is a series system of four: R = r⁴.
- **Redundancy** means the system works as long as at least one of the duplicates is alive: R = 1 − (1 − r)². A hexacopter able to fly home on five motors is “5 out of 6 needed”: R = r⁶ + 6·r⁵·(1 − r). But the ability to survive a motor failure depends on the frame, the thrust-to-weight ratio and the firmware; it is tested, not assumed (the “Redundancy” module).
- **Example**: motor λ = 1/1000 h (illustrative). Over 100 h of flight time without replacement: quad R = e^(−0.4) ≈ 0.67, a hexa that survives one failure ≈ 0.90. Replacing motors by service life helps only in the wear-out zone, where the failure rate grows with time (Weibull β > 1); with the constant rate assumed above failures are memoryless, so this calculation cannot show that benefit.

{{diagram:chart-reliability|The probability of avoiding a loss due to a motor failure versus flight time: a quad (all four needed) versus a hexa that survives one failure.}}

### A one-page FMEA
For each component: how it can fail → what the pilot will see → what the aircraft will do → how to detect it in advance → what we do. Five rows for the motor, ESC, battery, receiver and GNSS give you a plan of the inspections and checks that really matter.

### Place in the system

- **Receives:** the sortie log: flight time, battery number, voltages (`ops-field`); trends of vibration, motor balance and sag from the logs (`ap-logs`, `bf-blackbox`); battery charging and disposal rules (`f-power`); the build checks for acceptance (`el-wiring`); the pre-flight checklist and the safe radius for first flights (`f-safety`); the decision rule with a guard band (`eng-method-101`).
- **Provides:** acceptance of a new aircraft and of incoming parts; clearance of the aircraft for flight after an inspection or a crash; a planned retirement point for a battery from the IR trend of its cells; the decision to retire a battery and to replace bearings and props; the failure rate to the redundancy calculation (`el-redundancy`); FMEA rows (`eng-systems`).
- **If you get it wrong here:** a prop was left in service after a strike → imbalance, gyro vibration grows from flight to flight (`f-frame-mech`). After an impact the compass position was not checked → interference and a wrong heading, “toilet bowling” in Loiter (`el-emi`, `nav-resilience`). The battery did not go through quarantine after an impact → a fire during charging (`f-power`).

## practice
> **Lab card**
> - **Goal:** start the aircraft and battery logbooks, assess batteries by IR and imbalance, plot a vibration trend from logs, extrapolate a battery's cell IR trends to the retirement limit and draw up a maintenance schedule and FMEA
> - **Equipment and software:** a charger with an IR function, a fireproof bag, stickers; Python (the step 2 and step 3b scripts, the step 3b one with the standard library only; pandas/matplotlib for the plot); ArduPilot `.bin` or Blackbox logs
> - **Input data:** `batteries.csv` with cell IR and rest voltages; for one pack, the IR of every cell at five or more cycle counts (or the data built into the step 3b script); 5+ logs of one aircraft; the logbook fields from the theory
> - **Steps:** 1 is paper and bench (logbooks; incoming checks by the acceptance tables), 2 bench (battery IR and voltages, script), 3 calculation from logs (trend), 3b calculation (IR trend of each cell to the retirement limit, script), 4 paper (schedule, FMEA, reliability)
> - **Expected result:** aircraft and battery logbooks; `OK` or `CHECK: …` for each battery; a trend plot with a conclusion; for the cell that crosses the IR limit first, the predicted crossing with its spread and a planning value; a schedule, an FMEA on 5 components, R for λ = 1/1000 and 1/3000 h
> - **Pass criteria:** decision recorded for each flagged battery (cell IR up 1.5–2 times, imbalance over ~0.03–0.05 V, swelling); trend from 5+ logs with a conclusion; theory example: quad R ≈ 0.67, hexa ≈ 0.90; step 3b on the built-in data: cell 3 crosses first, at 218 cycles, 226 without the last point, 204…235 for the slope ± 2 SE, a planning value of 203 from cell 1's band; in full in the self-check at the end
> - **Typical errors:** a “sudden” failure, because there was no logbook or trends and the warnings were not recorded; one battery drains faster, from IR growth of one cell or imbalance; a conclusion from one point, when one point is noise and five are wear; a retirement date read from a line extended far beyond the data, from one line for the cell with the highest IR instead of a line for each cell against its own new value, or from IR read in whole milliohms
> - **Safety:** balance charge at 1C in a fireproof bag on a non-flammable surface, under supervision, at 10–45 °C; a swollen or damaged pack is not charged but retired; incoming checks of an ESC or a build props off, with no short and the XT60 polarity checked before the first battery and the first power-up through a smoke stopper; the voltage-drop check with no battery in the bench-supply circuit, a pack's own connector measured only on the pack's discharge into a load (`el-battery-packs`); first flights after acceptance by the `f-safety` pre-flight checklist, nobody within 15 m (30 m for 7″ and larger and for an X8) of the takeoff point and the flight path; after landing or a powered bench run, disarm and disconnect the battery before touching anything

### Step 1. Logbooks
Start an aircraft logbook and a battery logbook (CSV or a table): the fields from the theory. Number the batteries with stickers. Enter the recent flights that can be reconstructed from the logs. Add a parts section: for every new motor, ESC, battery, connector and prop set, the incoming-inspection line from “Acceptance criteria” (date, supplier, serial or batch, measured values, verdict), done by the rules of the lab card's Safety row, and a mating count for each power connector.

### Step 2. Batteries
For each battery, measure the IR of each cell (a charger with an IR function, at room temperature), the cell voltages after charging (balance charge at 1C in a fireproof bag on a non-flammable surface, under supervision, at 10–45 °C; a swollen or damaged pack is not charged but retired) and 30 min of rest. Mark the batteries on the verge of retirement by the criteria. A script for the logbook:
```python
import csv
LIMIT_IR_RATIO, LIMIT_DV = 1.5, 0.04
for row in csv.DictReader(open("batteries.csv")):
    ir = [float(x) for x in row["ir_mohm"].split("/")]          # "3.1/3.0/3.4/3.2"
    ir_new = [float(x) for x in row["ir_new_mohm"].split("/")]
    v = [float(x) for x in row["v_rest"].split("/")]
    worst = max(a / b for a, b in zip(ir, ir_new))
    flags = []
    if worst >= LIMIT_IR_RATIO: flags.append(f"IR x{worst:.1f}")
    if max(v) - min(v) > LIMIT_DV: flags.append(f"imbalance {max(v) - min(v):.2f} V")
    print(row["id"], "OK" if not flags else "CHECK: " + ", ".join(flags))
```

**How to run it.** Save the block as `bat_check.py`; it needs only Python 3. Put `batteries.csv` in the same folder: one row per battery, with the cell values separated by `/` and in the same order in every column. `ir_mohm` is today's IR of each cell, `ir_new_mohm` is the IR the same cells had when new (from the logbook), and `v_rest` holds the cell voltages after 30 min of rest. A spreadsheet can save such a file (Save as CSV). For example:

```
id,ir_mohm,ir_new_mohm,v_rest
B1,3.1/3.0/3.4/3.2,3.0/3.0/3.1/3.0,4.18/4.17/4.18/4.18
B2,5.2/3.1/3.3/3.2,3.0/3.0/3.1/3.0,4.18/4.12/4.17/4.18
```

`python3 bat_check.py` then prints a line per battery: `B1 OK` and `B2 CHECK: IR x1.7, imbalance 0.06 V`. The worst cell of B2 has 1.7 times its new IR (the limit is 1.5), and its cells differ by 0.06 V (the limit is 0.04). `CHECK` tells you which pack to look at against the retirement criteria; it does not decide for you.

### Step 3. A trend from the logs
Take 5+ logs of one aircraft over a period (ArduPilot `.bin` or Blackbox). For each: the mean vibration in hover and the mean output of each motor in hover. Plot the trend (pandas/matplotlib, the “Data and Python” module). Is there a motor that is consistently higher? Is vibration growing?

### Step 3b. Remaining life from a trend
For one battery, take the IR of every cell from the battery logbook at each measurement, with the cycle count; the first row is the pack's “new” value from its incoming inspection. Until you have five points, run the script on its built-in data. For each cell it fits a least-squares line and finds where the line crosses that cell's own new IR × 1.5, the criterion of the step 2 script; for the cell that crosses first it prints three indications of how loose that crossing is, and any other cell whose band starts earlier. With fewer than five points it refuses to fit. Standard library only, Python 3:
```python
import csv, io, math

# Battery logbook for one pack: the IR of every cell (mOhm, cells separated by "/")
# at each measurement, with the cycle count. The first row is the "new" value
# written down at the pack's incoming inspection.
DATA = """cycles,ir_mohm
0,3.0/3.2/2.8/3.1
20,3.1/3.2/2.9/3.1
40,3.3/3.3/3.1/3.2
60,3.3/3.4/3.2/3.2
80,3.6/3.4/3.3/3.3
100,3.6/3.6/3.4/3.4
120,3.8/3.7/3.6/3.4
"""
RATIO = 1.5          # retirement: a cell's IR x1.5 of its own new value (step 2)
MIN_POINTS = 5       # below this there is no line, only a trend
WHOLE_MOHM = False   # True: every reading rounded to whole milliohms

def fit(x, y):
    n = len(x)
    mx, my = sum(x) / n, sum(y) / n
    sxx = sum((a - mx) ** 2 for a in x)
    b = sum((a - mx) * (c - my) for a, c in zip(x, y)) / sxx
    a = my - b * mx
    res = [c - (a + b * xi) for xi, c in zip(x, y)]
    s = math.sqrt(sum(r * r for r in res) / (n - 2))   # residual spread
    return a, b, s, s / math.sqrt(sxx)                 # slope standard error

def crossing(a, b, limit):
    return (limit - a) / b if b > 0 else float("inf")

def cyc(c):
    return "never (no rise)" if c == float("inf") else f"{c:.0f} cycles"

rows = list(csv.DictReader(io.StringIO(DATA)))
x = [float(r["cycles"]) for r in rows]
cells = [list(c) for c in zip(*[[float(v) for v in r["ir_mohm"].split("/")] for r in rows])]
if WHOLE_MOHM:
    cells = [[float(math.floor(v + 0.5)) for v in c] for c in cells]
if len(x) < MIN_POINTS:
    raise SystemExit(f"{len(x)} points, fewer than {MIN_POINTS}: trend only, no line")

results = []
for i, y in enumerate(cells, 1):
    limit = y[0] * RATIO
    a, b, s, se = fit(x, y)
    c = crossing(a, b, limit)
    results.append((c, i, y, limit, a, b, s, se))
    print(f"cell {i}: new {y[0]:.1f}, now {y[-1]:.1f} mOhm (x{y[-1] / y[0]:.2f}); "
          f"limit {limit:.2f}; crossing: {cyc(c)}")

c_all, i, y, limit, a, b, s, se = min(results)
if c_all == float("inf"):
    raise SystemExit("no cell's IR is rising: no crossing to plan on")
print(f"first to cross: cell {i}; fit: IR = {a:.3f} + {b * 100:.3f} per 100 cycles; "
      f"residual s = {s:.3f} mOhm")

a1, b1, _, _ = fit(x[:-1], y[:-1])
print(f"crossing, without the last point: {cyc(crossing(a1, b1, limit))}")

mx, my = sum(x) / len(x), sum(y) / len(y)    # the line pivots about the data mean
lo = mx + (limit - my) / (b + 2 * se)
hi = mx + (limit - my) / (b - 2 * se) if b - 2 * se > 0 else float("inf")
print(f"crossing, slope +/- 2 SE: {lo:.0f} ... " + (f"{hi:.0f} cycles" if hi != float("inf") else "no upper end (slope - 2 SE <= 0)"))
for c2, j, y2, lim2, a2, b2, s2, se2 in results:     # a cell that crosses later can start earlier
    if j != i and b2 + 2 * se2 > 0:
        lo2 = sum(x) / len(x) + (lim2 - sum(y2) / len(y2)) / (b2 + 2 * se2)
        if lo2 < lo:
            print(f"cell {j}: crossing {cyc(c2)}, but its band starts at {lo2:.0f}")
            lo = lo2

span = x[-1] - x[0]
ahead = c_all - x[-1]
print(f"last point at {x[-1]:.0f} cycles; extrapolation {ahead:.0f} cycles "
      f"= {ahead / span:.2f} x the data span")
if ahead <= 0:
    print("VERDICT: the line is past the limit already; check the cell by the step 2 criteria now")
elif ahead > span:
    print("VERDICT: trend only, too far ahead to plan on; re-fit after each new point")
else:
    print(f"VERDICT: plan a replacement pack before {lo:.0f} cycles; re-fit after each new point")
```
**How to run it.** Save the block as `ir_trend.py` in any folder, for example next to `bat_check.py` from step 2, and run `python3 ir_trend.py` in a terminal in that folder (in Windows PowerShell, `py ir_trend.py`). It needs only Python 3 and no input file: the readings are the `DATA` block at the top of the script, one row per measurement with the cycle count and the cell IRs separated by `/`, in the same cell order in every row. To check your own pack, replace the rows of `DATA` with the logbook values and run it again. `WHOLE_MOHM` a few lines below `DATA` stays `False`; set it to `True` to see what rounding the readings to whole milliohms does to the estimate, as the paragraph after the output asks.

Output on the built-in data (Python 3.13):
```text
cell 1: new 3.0, now 3.8 mOhm (x1.27); limit 4.50; crossing: 229 cycles
cell 2: new 3.2, now 3.7 mOhm (x1.16); limit 4.80; crossing: 387 cycles
cell 3: new 2.8, now 3.6 mOhm (x1.29); limit 4.20; crossing: 218 cycles
cell 4: new 3.1, now 3.4 mOhm (x1.10); limit 4.65; crossing: 553 cycles
first to cross: cell 3; fit: IR = 2.800 + 0.643 per 100 cycles; residual s = 0.034 mOhm
crossing, without the last point: 226 cycles
crossing, slope +/- 2 SE: 204 ... 235 cycles
cell 1: crossing 229 cycles, but its band starts at 203
last point at 120 cycles; extrapolation 98 cycles = 0.81 x the data span
VERDICT: plan a replacement pack before 203 cycles; re-fit after each new point
```
Cell 1 has the highest IR, 3.8 mΩ, but cell 3 has grown most against its own new value (×1.29), so it decides: its line reaches 4.20 mΩ at about 218 cycles. The line is only an estimate: without the newest point it says 226, and the slope's band gives 204…235. The crossing lies 98 cycles beyond the last reading, 0.81 of the data span, so it is good enough to plan an order on, not to promise a date: order the next pack before 203 cycles (cell 1's band starts there, half a cycle before cell 3's), measure again after the next 20 and re-fit. Then set `WHOLE_MOHM = True`, which rounds every reading to whole milliohms as a charger with whole-milliohm resolution shows them, and run it again: compare the cell that decides, its crossing and its band with the first run, and write down which instrument the battery logbook needs. Finally put your own pack's readings into `DATA`.

### Step 4. Schedule and FMEA
An inspection table for your aircraft with intervals by flight hours and an FMEA for 5 components. Calculate R for your frame over a season's flight time with a motor λ of 1/1000 and 1/3000 h.

Self-check: the lab is done when the aircraft and battery logbooks are started with the fields from the theory and the batteries are numbered; for each battery the step 2 script printed `OK` or `CHECK: …`, and for each flagged one a decision by the retirement criteria is written down (a cell's IR has grown 1.5–2 times from new, imbalance after charging and resting of more than ~0.03–0.05 V, swelling); the trend of vibration and the mean output of each motor is plotted from 5+ logs, and a conclusion is written under the plot about whether there is a motor consistently higher than the others and whether vibration is growing (one point is noise, five are wear); the schedule is drawn up, and in the FMEA for 5 components every row has all five columns filled in; before calculating your own frame, the reliability formula was checked on the example from the theory — λ = 1/1000 h, 100 h of flight time: quad R = e^(−0.4) ≈ 0.67, a hexa that survives one failure ≈ 0.90 — and for λ = 1/3000 h the result came out higher than for 1/1000; the step 3b script was run on the built-in data (cell 3 crosses first, at 218 cycles, 226 without the last point, 204…235 for the slope ± 2 SE, a planning value of 203 from cell 1's band, 0.81 of the data span ahead) and with `WHOLE_MOHM = True`, and for your own pack the cell that crosses first, its crossing, its band and the planning value are written into the battery logbook with the date of the next measurement, or, with fewer than five points or a crossing more than one data span ahead, the words “trend only”.

**Reference answer for self-check (step 3b).** On the built-in data cell 3 crosses first, not cell 1 with the highest IR: its fit is IR = 2.800 + 0.643 per 100 cycles with a residual spread of 0.034 mΩ, and the line reaches its 4.20 mΩ limit at 218 cycles, at 226 without the last point, and at 204…235 for the slope ± 2 SE; the extrapolation is 98 cycles, 0.81 of the data span, so the planning value is 203 cycles, the earliest band end of any cell (cell 1's band starts there, half a cycle before cell 3's). With every reading rounded to whole milliohms all four cells read 3 mΩ when new, so cell 3's lower baseline and its 4.20 mΩ limit are lost: cell 1 now crosses first, at 160 cycles (152 without the last point, band 126…267), cell 3 seems to cross last of the three cells that rise, at 313, and cell 4 shows no rise at all. The rounding is more than eight times the scatter of the 0.1 mΩ readings (a residual spread of 0.293 against 0.034 mΩ), the band is more than four times wider, and the line picks the wrong cell and says the pack is closer to retirement than the 0.1 mΩ readings say. Such a charger shows a large growth, but near the limit its readings are “not proven” by the decision rule, and it cannot say when the limit will be reached or which cell gets there first. Common wrong results: one line for the cell with the highest IR instead of a line for each cell against its own new value; a crossing read as a date without its band; a line through two or three points; a crossing far beyond the data accepted as a forecast; IR from different instruments or temperatures mixed in one line.

## diagnostics
- **Symptom:** after a crash the aircraft “seems intact”, but vibration has grown
  - Possible cause: a bent motor shaft or bell, a cracked arm, a damaged flight controller damper, a prop with a microcrack.
  - In the log/on the instrument: gyro noise and `VIBE` are higher than in the logs before the crash; one motor is louder in the test without props.
  - What to do: go through the whole post-crash checklist, replace all the props, spin each motor by hand and in the test without props.
- **Symptom:** one battery “dies” faster than the others
  - Possible cause: IR growth in one cell, imbalance.
  - What to do: per-cell IR, the logbook; if it exceeds the criteria, retire it.
- **Symptom:** vibration grows from flight to flight
  - Possible cause: bearing wear, a damaged prop, loosened mounting.
  - What to do: spin the motors by hand, replace the props, check the mounting, compare with the replacement log.
- **Symptom:** one motor is hotter than the others after a flight
  - Possible cause: motor wear, a heavy/damaged prop, an unbalanced aircraft.
  - What to do: the motor outputs in the log, replace the prop, check the CG, then the motor.
- **Symptom:** a “sudden” failure without warnings
  - Possible cause: no logbook and no trends; there were warnings, but nobody recorded them.
  - What to do: a logbook, trends from the logs, replacement by service life.
- **Symptom:** strange compass behavior after a repair
  - Possible cause: the power wires are routed differently, current-induced interference.
  - What to do: compare `MAG` against current before and after, recalibrate, restore the wire routing.
- **Symptom:** the predicted retirement point of a battery jumps by tens of cycles with every new IR reading
  - Possible cause: too few points; IR read with different instruments, at different temperatures or in whole milliohms, so the measurement error is as large as the growth; a line drawn for the cell with the highest IR instead of a line for each cell against its own new value; a trend that is not a straight line; a crossing far beyond the data.
  - In the log/on the instrument: the crossing without the last point differs a lot from the crossing with it; the slope ± 2 SE band is wide; the extrapolation is more than one data span; a different cell crosses first from one run to the next.
  - What to do: the same charger at the same temperature every time, more points, a plot before the line; plan on the earlier end of the band, and call it “trend only” until the crossing is within one data span.
- **Symptom:** a new aircraft or part reads right at an acceptance limit (4.8 mV at 5 A, 0.96 mΩ against 1 mΩ; a cell spread of 0.04 V, which the step 2 script still passes)
  - Possible cause: the reading is inside the guard band, so the result is “not proven”, not “fail” and not “pass”; or the criterion was set only after the measurement.
  - What to do: measure again with a smaller uncertainty (a higher test current within the ratings, compared as R = U / I with the same 1 mΩ; a better instrument; repetitions) or fix the part; write the criterion before the check (`eng-method-101`, decision rule).

## references
- ArduPilot — Measuring vibration | https://ardupilot.org/copter/docs/common-measuring-vibration.html | primary | A
- ArduPilot — Battery monitor and failsafe | https://ardupilot.org/copter/docs/common-powermodule-landingpage.html | primary | A
- NIST/SEMATECH e-Handbook — Reliability (exponential model, MTBF) | https://www.itl.nist.gov/div898/handbook/apr/section1/apr1.htm | primary | A
- Battery University — How to prolong lithium-based batteries | https://batteryuniversity.com/article/bu-808-how-to-prolong-lithium-based-batteries | secondary | B
- Team Associated — LiPo Safety Instructions and Warnings (damaged battery: observe for at least 15 minutes; accessed 2026-11-17) | https://img2.associatedelectrics.com/pdf/cars_and_trucks/shared/LiPo-Safety-Instructions-and-Warnings.pdf | primary | B
- Gens Ace — LiPo safety manual (do not use damaged and swollen cells, minimum 3.0 V; accessed 2026-11-17) | https://www.freeflysystems.com/wp-content/uploads/2021/11/Gensace_safety_manual.pdf | primary | B
- NIST/SEMATECH e-Handbook — 8.4.2.3 Fitting models using degradation data instead of failures | https://itl.nist.gov/div898/handbook/apr/section4/apr423.htm | primary | A
- NIST/SEMATECH e-Handbook — 4.1.4.1 Linear least squares regression (sensitivity to unusual points, extrapolation) | https://www.itl.nist.gov/div898/handbook/pmd/section1/pmd141.htm | primary | A
- Rubycon — Aluminum Electrolytic Capacitor Technical Notes 2C23-1e (section 5: life estimation, the 10 °C 2 times law, ripple heating and the limits of the estimate; accessed 2026-12-16) | https://www.mouser.com/pdfDocs/al-technical-note_en.pdf | primary | A
- Rubycon — ZLH series datasheet (endurance 6000/8000/10000 h at 105 °C by case diameter; copy hosted by CERN; accessed 2026-12-16) | https://sy-dep-epc-lpc.web.cern.ch/components/datasheets/epc-lpc%20(converters)/ZLH-Aluminium-Capacitor_Rubycon.pdf | primary | B
- Amass — XT90H-M datasheet (mating life 100 times, GB/T 5095.1) | https://atta.szlcsc.com/upload/public/pdf/source/20220706/D6369ADC773D7B5378E901BEE0D5B60C.pdf | primary | A
- Amass — XT30UPB datasheet (mating life 100 times, GB/T 5095.1) | https://atta.szlcsc.com/upload/public/pdf/source/20230412/7B5DFEF57C9EA5273853390C734B3AC5.pdf | primary | A
- Amass — XT60H-M drawing V1.2, undated ("USE TIMES 1000 TIMES", no test condition) | https://cdn.eicom.ru/media/PDF/XT60H-M.pdf | primary | A
- Amass — product catalog (Mechanical Life 100 for XT30, XT60, XT90, AS150) | https://www.rcscomponents.kiev.ua/datasheets/Amas-cat1.pdf | primary | B
- Hitec RCD — D89MW servo spec sheet ("1M CYCLE LONG LIFE", cycle not defined; accessed 2026-12-16) | https://hitecrcd.co.jp/material/spec_sheet/servo/36089.pdf | primary | B

## checklist
- I keep an aircraft logbook and a battery logbook with numbers
- I measure cell IR and retire batteries by the criteria
- I inspect the aircraft per the schedule and replace props after a strike
- After a crash I go through the whole checklist: battery into quarantine, motors and frame inspected, check without props
- I watch the trends of vibration and motor balance in the logs
- I calculate the reliability of a series and a redundant system
- I draw up an FMEA for the main components
- I accept a new or rebuilt aircraft and every incoming part against pass/fail criteria written before the check, and a reading inside the guard band is “not proven”, not “pass”
- I fly a new aircraft first by the pre-flight checklist and the safe radius of `f-safety`, and I disarm and disconnect the battery before touching anything after landing
- I fit a line for each cell's IR against its own new value, read where the first one crosses the retirement limit together with its spread, and re-fit after each new point
- I count connector matings and know which parts have a rated life and what that rating does not cover
