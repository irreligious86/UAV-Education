---
id: el-bench-power
title: "Power on the bench: lab supply, electronic load and temperature"
level: L2
readingTime: 55 min
firmware: any firmware
status: published
added: 2026-12-16
tags:
  - lab power supply
  - electronic load
  - CV/CC
  - BEC
  - battery capacity
  - first power-up
  - thermal resistance
  - junction temperature
  - thermocouple
related:
  - el-power-design
  - el-measure
  - el-battery-packs
  - f-safety
  - el-wiring
  - eng-method-101
next:
  - el-emi
---

## summary
`el-power-design` calculates the power tree and `el-measure` shows how to read it with a multimeter and a scope. This module adds the two bench instruments that create the conditions for those measurements, and the step that turns the measured watts into a temperature. A lab power supply powers a new board with a known current limit instead of a battery that can deliver a hundred amps into a short. A DC electronic load draws a set current from a BEC or a battery, so you measure regulation, efficiency and capacity at a known point instead of guessing in flight. Then the loss in watts becomes a junction temperature through thermal resistance, and a measured temperature rise decides whether a part stays inside its limit. The lab: a calculation of the bench and of the temperatures with real script output, then a first power-up from the supply, a BEC under load steps, a capacity test and a heat-up run to steady state.

## theory
### Lab supply: constant voltage and constant current
A bench supply has two set points: the voltage V_set and the current limit I_lim. It holds the voltage as long as the load draws less than the limit; this is constant-voltage mode (CV). When the load wants more, the supply holds the current at the limit and lets the voltage fall; this is constant-current mode (CC). Which mode you get is decided by Ohm's law, not by a switch. The boundary is the crossover resistance R_c = V_set / I_lim, which Keysight defines as "the ratio of the power supply voltage setting to the current limit setting": a load above R_c gets the set voltage, a load below R_c gets the set current. B&K says the same from the other side: "The current limit value is the crossover point between CV and CC mode."

- **12 V and 0.5 A:** R_c = 24 Ω. A flight controller with a receiver drawing 0.3 A at 12 V is 40 Ω and sits in CV at 12 V. A solder bridge of 0.1 Ω puts the supply in CC: 0.5 A and 0.05 V, and nothing burns.
- **The panel shows the mode** with a CV or CC lamp or label. On a first power-up, CC that lasts more than 1 s is the fault signal (part 3 of the script).
- **Setting the limit.** B&K: the limit is set through the supply's interface, and "in some cases users must short the positive and negative terminals to adjust the current limit value". Either way the course sets it before the board is connected (step 4 of the order below), and the manual of your supply says how.
- **Current limit and OCP are different things.** The limit holds the current and keeps the output on. Over-current protection (OCP) "turns the current limit setting into a trip value" and switches the output off. Keysight: "When a power supply is shipped from the factory, OCP is turned off", so check it on yours. For a short on a first power-up the limit alone is enough; OCP also stops a fault from sitting in CC and heating for minutes.
- **OVP** switches the output off above a set voltage. Keysight: "OVP responds to the voltage at the output terminals, not the sense terminals", so with remote sense set it high enough to cover the drop in the leads.

Two traps that the display does not show.

**Lead drop.** The display shows the voltage at the terminals. Two leads of 1 m in 22 AWG are about 106 mΩ (about 53 mΩ per metre at 20 °C, NBS Handbook 100): at 3 A the board sees 0.32 V less than the display. Measure at the board with a multimeter, use thicker and shorter leads, or use remote sense if the supply has it (Keysight: "Use two-wire twisted shielded cable for your sense leads").

**A supply is made to source current.** An ordinary bench supply pushes current out. It can take only a little back: Zollo describes a bleeder or an active down-programmer that "sinks the current from the capacitors back inside the power supply", and to absorb power continuously the supply has to "act like an electronic load". A motor that brakes returns energy into the bus. The course's conclusion: with a supply that cannot absorb it, the energy charges the output capacitors and the bus voltage rises above the setting. This is one reason the course runs motor tests from the battery behind a smoke stopper (`f-safety`), and keeps the lab supply for flight controllers, receivers, VTX and BECs.

### First power-up of a board from the supply
A battery delivers tens to hundreds of amps into a short; the supply delivers what you allowed. The order:

1. **Before power:** a continuity check with the multimeter, + to − on the input and 5 V to GND (`el-measure`). A beep that does not fade is a short; a beep that fades is a capacitor charging.
2. **Voltage:** inside the board's input range, at its lower end for the first time (for a 3–6S board, about 12–15 V). Below the minimum the BEC may refuse to start and look like a fault.
3. **Limit:** about 1.5 times the current you expect (course rule), not below 0.1 A. FC with receiver and GPS: expected 0.30 A, limit 0.45 A. The expected current comes from the datasheets of the parts or from the same board measured before.
4. **Output off, connect, output on.** Connecting to an output that is already on discharges the supply's output capacitor into the board past the limit (course rule). Keysight also warns that output off "does not guarantee that no current will flow into or out of your DUT".
5. **Watch for 5–10 s:** the mode, the current, the smell. A 1000 µF bus capacitor charging at 0.5 A to 15 V takes C·V/I = 30 ms in CC, so a blink of CC is normal. CC for more than 1 s, a current that keeps rising, a hot part or a smell: output off (the one abort rule for a first power-up in this module).
6. **Then** raise the voltage to the nominal value and measure the BEC outputs under their own load.

A smoke stopper (a lamp or a PTC fuse in series with the battery, `f-safety`) does the same job for a battery: it limits the current into a short. It gives no numbers, so the first power-up of a new board is better done from the supply, and the first battery connection then goes through the smoke stopper.

{{lesson:f-safety|The full bench order: multimeter, smoke stopper or current-limited supply, USB, motors without props, props last at the field.}}

### Electronic load: four modes
An electronic load is the reverse of a supply: it draws current from a source and turns it into heat. The Rigol DL3000 user guide defines the four static modes:

- **CC:** the load "will sink a current in accordance with the programmed value regardless of the input voltage". For a BEC or a battery: you know the current and measure the voltage.
- **CV:** the load "will sink enough current to control the input voltage to the set value". For a charger, a solar panel or a supply's own current limit: you set the voltage and see what current the source gives.
- **CR:** the load "changes the current linearly proportional to the input voltage", like a resistor. The guide adds: "please ensure that the input device works in the constant voltage mode." Rigol gives no reason. The course's explanation: a source in current limit and a load in CR are two regulation loops acting on the same voltage and current, and they can fight each other and oscillate, so the reading jumps.
- **CP:** "The load sinks a constant power".

**Never CV, or CR with a low resistance, on a battery.** A battery holds its voltage itself. In CV the load raises the current until the voltage falls to the setting, and a pack does not fall far: the load goes to its current or power limit (on the DL3021 on a full 4S pack, the 200 W envelope, 11.9 A). A low resistance in CR does the same. On a battery use CC or CP with a current you chose (course rule). An aircraft in cruise is close to a constant-power load: as the battery voltage falls, the current rises. CP discharge is the bench version of that.

Three more settings matter on the bench:

- **Von is a start threshold, not a cut-off.** The guide: "When the input voltage is greater than the set starting voltage (Von), the load starts to sink the current." With Von Latch on, the load "will not stop sinking the current" when the voltage falls back below Von. For a battery, use the battery-test function, where "you can set the termination conditions: cut-off voltage value, battery capacity value, and discharge time". Set the cut-off before you start.
- **Transient (dynamic) mode:** the load switches between two levels A and B, continuously, as a pulse or on a toggle, at a set slew rate in A/µs (on the DL3021 up to 2.5 A/µs in the high current range, with more than 5 V at the input). With a scope on the output it shows how far a BEC dips on a load step and how long it takes to recover. The load's own slew rate limits the edge (the DL3021 datasheet gives 0.001–0.25 A/µs in the low current range), so write the slew rate next to the measured dip: a slow edge gives a smaller dip than the real load would.
- **Sense:** "When the DUT outputs large current, the sense terminal can be used to accurately measure the voltage." Without it the load reads the voltage after its own leads.

**Power envelope.** Every load has three limits: voltage, current and power. The DL3021 is 150 V, 40 A and 200 W (datasheet), so the current is also limited by P/V: 40 A at 3.6 V, 11.9 A at 16.8 V, 7.94 A at 25.2 V (script, part 4). A full 6S pack cannot be tested at flight current on a 200 W load. The datasheet also gives a minimum operating voltage, "40 A at 1 V": below it the load cannot draw its full current, so at low voltages lead drop matters.

The load turns all of that power into heat. Its fan and vents stay clear, and the load is never left drawing from a battery while nobody watches.

### A BEC under load: what to measure
Feed the BEC from the supply, put the load on its output in CC, and step the current from zero to its rating (0, 25, 50, 75, 100 %). At each step write the output voltage and the supply's voltage and current.

- **Load regulation:** (V_no-load − V_full) / V_full. The script's 5 V 3 A BEC goes from 5.08 V to 4.97 V: 2.2 %, an output resistance of 37 mΩ. Compare with the BEC's datasheet and with what the parts behind it need (a receiver or a VTX that resets below 4.75 V does not care about the average).
- **Efficiency:** η = V_out·I_out / (V_in·I_in). At 3 A the script's BEC takes 17.36 W and gives 14.91 W: 85.9 %. The difference, 2.45 W, is heat in the BEC.
- **Ripple at full load:** the method from `el-measure` (AC coupling, ground spring, 20 MHz bandwidth limit) with the load at 100 %.
- **Load step:** transient mode between 10 % and 90 % of the rating, scope triggered on the edge: the depth of the dip and the recovery time.

The loss is the start of the thermal calculation below: the BEC's temperature follows from those 2.45 W and the thermal resistance of its package and board.

### Battery capacity on the load
The pack goes on the load in CC (or CP) with the cut-off set: for Li-ion 3.0 V per cell under load (course threshold, `el-battery-packs`), for LiPo 3.3 V per cell under load (the Betaflight critical default in `f-power`; 3.0 V is where the cell is damaged). Capacity is current times time (Ah = I · t); energy is the sum of V·I over the samples (Wh). The script's 4S P42A pack (a synthetic log) at 4 A reaches 12.0 V in 59 min: 3.93 Ah, 58.8 Wh, 94 % of the 4.2 Ah typical capacity. Molicel rates that capacity down to 2.5 V per cell, so at the course's 3.0 V cut-off a result under 100 % is expected. A step from 4 A to 8 A gives the DC resistance: ΔV/ΔI = 0.32 V / 4 A = 80 mΩ for the pack with its leads, 20 mΩ per cell. The P42A datasheet gives 16 mΩ typical DC at 10 A for 1 s; the difference is the welds and leads, and also the state of charge and how long after the step you read the voltage (the longer you wait, the more polarisation adds). Read ΔV 1 s after the step to compare with the datasheet.

The capacity depends on the current and the temperature: 4 A on a 4.2 Ah cell is about 1C, gentler than a flight, and the datasheet's 4.2 Ah is measured to 2.5 V at 23 °C. Write the current, the cut-off and the room temperature next to the result, and compare packs only under the same conditions.

**The test current has to leave room for the step.** The step doubles the current, so the base current is at most half of the load's envelope at full charge, and at most 1C (course rule): for a 4S 1P P42A pack 4.2 A, stepping to 8.4 A (141 W); for 6S 3.97 A, stepping to 7.94 A, exactly the DL3021's 200 W (script, part 4). The step current also stays below the cell's continuous rating.

**The pack voltage does not show a weak cell.** The cut-off sees the sum: one weak cell can go far below 3.0 V while the total still looks fine. So the pack is balance-charged first (cells within 0.02 V of each other, the same match as in `el-battery-packs`), a cell checker sits on the balance lead for the whole run, and the load input goes off when any cell reaches 3.0 V. A pack without a balance lead is not tested this way (course rules). After the test the pack goes back to storage charge.

**Between the pack and the load.** A pack delivers hundreds of amps into a reversed connection or a load that fails short (`f-safety`). Check the polarity with the multimeter before connecting, put a fuse in the positive lead sized by the rating-margins table in `el-power-design`: at least 1.33 × the step current (I / 0.75), rounded up to the next standard value (for the 8 A step of the example, 10.7 A, so 15 A in the common blade series), DC-rated for at least the full-charge pack voltage; use leads rated for at least the fuse's rating (not 22 AWG), and connect with the load input off.

A discharge test runs in a fireproof bag or box, on a non-flammable surface, with a thermocouple on the middle cell's wrap (never on a nickel strip or a terminal) and a person nearby for the whole run, with an ABC extinguisher or sand at hand (`f-safety`). The cut-off is set before the start, not watched by eye, and checked beforehand on the lab supply: set the supply above the cut-off, lower it, and see that the load stops and does not start again. Stop at once, load input off, if the pack reaches 45 °C (the pass limit of `el-battery-packs`; the datasheet maximum of 60 °C is a limit, not a working point), rises faster than 1 K per minute, swells, smells, hisses or smokes; then leave it in the fireproof bag and follow the fire steps of `f-safety` if it keeps heating.

### From watts to temperature: thermal resistance
A part that dissipates P watts heats up until the heat it loses equals P. Nexperia puts the steady state in one line: "the temperature rise is the product of the power and the Rth". For a semiconductor:

T_J = T_A + P · θ_JA

T_J is the junction (die) temperature, T_A the air around the board, θ_JA the junction-to-ambient thermal resistance in °C/W from the datasheet. Two catches decide whether that number means anything.

- **θ_JA belongs to a test board, not to yours.** TI (SPRA953): θ_JA "is a measure of the thermal performance of an IC package mounted on a specific test coupon", the JEDEC boards of JESD51-7 and JESD51-3. Using it to predict a real junction temperature "is a misapplication"; it is "best used as a comparison of package thermal performance". The LMR33630 datasheet says the same about its own 42.9 °C/W: it "can not be used for design purposes", and its application section works with an effective θ_JA of 30 or 50 °C/W for real boards. A real board can be better or worse than the JEDEC figure: more copper and airflow make it better, a small drone board with thin copper and no airflow often makes it worse. Only a measurement tells you which.
- **ψ_JT turns a measured package temperature into the junction temperature.** ψ_JT "is not a true thermal resistance"; it is a characterisation parameter for estimating T_J from the top of the package: T_J = T_top + ψ_JT · P. ψ_JT is small (2.9 °C/W for the LM1117 in SOT-223, 4.3 °C/W for the LMR33630), so the package top is a good measure of the die. This is the bridge from the calculation to the bench measurement in the next section.

**The design limit.** A datasheet gives two junction figures: the operating range, where the part is guaranteed to work (up to 125 °C for both chips above; the LMR33630 adds that running above 125 °C "degrades the lifetime"), and the absolute maximum, 150 °C, which is a stress limit, not a working point. ECSS counts from the absolute maximum. ECSS-Q-ST-30-11C, the European space derating standard, sets the junction limit for ICs and MOSFETs at "110 °C or Tj max - 40 °C, whichever is lower": 110 °C for a 150 °C part, 85 °C for a 125 °C part. NASA's PD-ED-1201 gives 100 °C for microcircuits and 110 °C for semiconductor devices. These are the conservative end; the course uses the ECSS rule because it is written down and checkable, and an aircraft that stands in the sun at 40 °C before take-off is not far from the conditions it was written for.

**What this does to the course's numbers** (script, part 7, ambient 40 °C inside a closed frame):

- **LM1117 in SOT-223 (θ_JA 61.6 °C/W), 12 V to 5 V at 0.15 A:** 1.05 W, T_J = 105 °C, just under 110 °C. The most it may dissipate at 40 °C is (110 − 40) / 61.6 = 1.14 W. The 25.2 V to 5 V case at 0.5 A would be 10.1 W, and it is not possible anyway: 25.2 V is above both the LM1117's 15 V recommended input and its 20 V absolute maximum.
- **A 5 V 3 A BEC on an LMR33630:** of the 2.45 W loss at full load, the course assumes 60 % (1.47 W) in the IC and the rest in the inductor and other parts. With the effective 30 °C/W, T_J = 84 °C; with the JEDEC 42.9 °C/W, 103 °C. Both pass, the second with 7 °C to spare; with TI's other example, 50 °C/W, it would be 113.5 °C (script, part 9). The measurement decides which one your board is.

**Temperature changes the parts, too.** The AOD4185's R_DS(on) is 12.5 mΩ typical at 25 °C and 19 mΩ at a junction of 125 °C: 52 % more heat at the same current, which heats the part further. An aluminium electrolytic capacitor's life halves for every 10 °C hotter (Nichicon: "the life doubles for each 10℃ drop in temperature", from 40 °C up to the rated temperature; Nippon Chemi-Con gives L_x = L_0 · B^((T_0 − T_x)/10) with B roughly 2 between 60 and 95 °C, and tells you to ask the maker for parts rated 105 °C and above and to add the ripple current's own heating). As a rule of thumb, with B = 2: a 105 °C, 2000 h capacitor lasts about 8000 h at 85 °C and 32 000 h at 65 °C. So the bus capacitor next to a hot ESC wears faster than its label says.

**Heat-up takes time.** The temperature rise follows roughly T(t) = T_A + ΔT · (1 − e^(−t/τ)). The time constant τ is the time to reach 63.2 % of the final rise (Vishay, Omega); after 5τ the rise is within 1 % of its final value (1 − e^(−5) = 0.993). Infineon gives heatsink time constants from about 10 s to several hundred seconds; a small BEC on a board is minutes. A measurement taken after one minute under load says little about the steady state.

### Measuring component temperature
The calculation says where to look; the measurement says what the part really does on your board. Four questions: with what, where, when, and against which limit.

**With what.**

- **Thermocouple, type K, with a meter.** The standard tolerance is "±2.2 °C or ±0.75% of the measured value" (Omega, quoting ANSI MC96.1; the standard limit is whichever is greater), so ±2.2 °C at bench temperatures, plus the meter's own error. Clean the surface with alcohol (Omega: "A general purpose solvent or alcohol will do"), put the bead on the hottest spot with a dab of thermal paste and fix it with polyimide (Kapton) tape (course method). Lay the first few centimetres of the wire flat on the part: Omega notes that "thermocouple wire conduct[s] heat, which can influence readings", and on a small part that pulls the reading down. Attach it with the power off. A bare bead is metal: near the switch node of a BEC or on an ESC it can short two pads, so put a layer of polyimide tape under it or use an insulated sensor, use a paste that does not conduct electricity (not a silver-filled one), and run the meter from its own battery, not from mains earth (course rules).
- **IR thermometer.** It measures an average over a spot whose size grows with distance (the D:S ratio, Fluke). The part must fill the spot: Fluke says the measured area must be "smaller than or equal to your target". On a 3 × 3 mm chip that means millimetres away, so an IR thermometer is mostly for packs, motors and connectors.
- **Thermal camera.** It shows where the hot spot is, which a thermocouple cannot. Both IR instruments assume an emissivity: polished copper is 0.01, polished aluminium 0.05, burnished tin 0.05, oxidised copper 0.65 (Fluke table). A bare shiny solder joint or a connector pin reads far colder than it is and reflects your own body heat. The fix is a piece of black electrical tape, 0.95 (Fluke table; FLIR: "Most high-quality electrical tape has an emissivity of 0.95"), put on with the power off, and the reading taken on the tape. FLIR advises against trusting a reading on a surface below emissivity 0.5, and Fluke says the reading is less accurate below 0.6. Ordinary PVC tape softens at high temperatures, so keep it off parts that run very hot and use a thermocouple there.

**Where.** On the part that the calculation says is hottest, and next to it the air: one thermocouple 10–20 mm above the board, out of the airflow of a fan if there is one. What you report is the rise ΔT = T_part − T_air, because the rise does not depend on the room. For an IC, the top centre of the package (that is where ψ_JT is defined); for a BEC, also the inductor; for an ESC, the MOSFETs, not the MCU; for a pack, the middle cell; for a connector, both halves.

**When.** At a constant load, until the temperature stops rising. IEC 62368-1 (Annex B.1.6, as quoted by TÜV Rheinland; the standard itself was not read) treats a part as at steady state when its temperature rise "does not exceed 3 K in 30 min" (it also allows 1 K in 5 min for a part well below its limit; the course uses the 30 min rule). With τ = 5 min that is about 45 min of logging (script, part 8), so log once a minute or every 2 min, plot it, and estimate τ from the first minutes to know how long to wait.

**Against which limit.** Each part has its own:

| Part | Limit | Source |
|---|---|---|
| IC, MOSFET junction | min(110 °C, T_J max − 40 °C) | ECSS-Q-ST-30-11C |
| Aluminium electrolytic capacitor | its rated temperature, 85 or 105 °C; life halves per 10 °C | Nichicon, Nippon Chemi-Con |
| X7R ceramic capacitor | −55 to 125 °C, ±15 % capacitance | Murata |
| Li-ion cell (P42A) | discharge −40 to 60 °C | Molicel datasheet |
| LiPo pack | "Never allow the temperature of Batteries to exceed 140° F during discharge" (60 °C) | Gens Ace / Tattu instructions |
| Motor magnets | N grade 80 °C, H 120 °C, SH 150 °C | K&J Magnetics specifications |
| Silicone wire | −60 to 200 °C | Letronic UL 3604 datasheet |

Two notes on the table. A neodymium magnet pushed past its maximum operating temperature loses part of its magnetisation, which cooling does not bring back, and for a thin magnet the safe temperature is lower than the grade figure (K&J, "Temperature and Neodymium Magnets"); the motor then needs more current for the same thrust and runs hotter still. Hobby motor makers rarely publish their magnet grade, so treat 80 °C on the motor bell as the limit until you know better. ESC firmware protection does not replace the measurement: BLHeli_S cuts power in steps from a threshold of 80–140 °C and reads the temperature inside the MCU; AM32 accepts a limit of 70–140 °C (its source code), read from the MCU or, on some boards, from a thermistor. Neither sits on the MOSFETs, so a thermocouple on the MOSFETs and the ESC's telemetry disagree.

**The decision.** A temperature measured at 24 °C on the bench is not the temperature in a 40 °C frame. Move it: T_hot = T_measured + (T_A,hot − T_A,bench), then compare with the limit by the guard-band rule of `eng-method-101` (section 6): pass if T_hot + U ≤ limit, fail if T_hot − U > limit, otherwise not proven. With two thermocouples (part and air), U ≈ 3.7 K: two 2.2 °C tolerances and about 2 °C for the attachment, combined as a root sum of squares (a course estimate; add your meter's own error). Shifting by ambient assumes the rise does not change with ambient; it grows a little in practice (hotter air, higher R_DS(on)), which is one more reason for the guard band.

### Place in the system
- **Takes in:** the power tree and the expected currents of each branch (`el-power-design`); the measuring methods for ripple and sag (`el-measure`); the battery chemistry and its thresholds (`el-battery-packs`, `f-power`); the guard-band decision rule (`eng-method-101`).
- **Gives out:** a board that has been powered once at a known current; the regulation, efficiency and loss of each BEC at its real current; the junction temperature of the hot parts, estimated and measured, with a verdict against the limit, which feeds the BEC choice and the margins table in `el-power-design`; the measured capacity and DC resistance of the pack, which feed the flight time calculation (`f-power`) and the pack choice (`el-battery-packs`).
- **If you get this wrong:** the first power-up comes straight from a battery and a solder bridge turns into a burnt ESC; the current limit is set after connecting and the output capacitor dumps into the board; the supply's display is trusted with long thin leads and the BEC "fails" at 0.3 V too low; motors run from the supply and the braking energy raises the bus voltage; the capacity of two packs is compared at different currents; the θ_JA of a JEDEC board is taken for the drone board; a shiny pin is measured with an IR thermometer at emissivity 0.95 and reads cold; the temperature is read after one minute instead of at steady state; a bench result at 24 °C is accepted for a 40 °C frame.

## practice
> **Lab card**
> - **Goal:** calculate the bench set points and the junction temperatures, then power a new board from a lab supply for the first time, measure a BEC under load steps, run it at full load to steady state and decide on its temperature; optionally measure a battery's capacity on an electronic load
> - **Equipment and software:** Python 3 (`bench_lab.py`); for the hardware part a lab supply with a current limit, OVP and OCP, a multimeter, an electronic load (any DC load with CC mode) or a power resistor bank, an oscilloscope for the load step, a type K thermocouple with a battery-powered meter (two channels or two meters), polyimide tape and a non-conductive thermal paste, black electrical tape for IR readings, safety glasses, an ABC extinguisher or sand; for step 5 also a fireproof bag, a cell checker for the balance lead and a DC-rated fuse
> - **Input data:** in the script: a 12 V / 0.5 A supply, 1 m 22 AWG leads, three boards with expected currents, a DL3021-class load (150 V, 40 A, 200 W), a 5 V 3 A BEC table at 16.0 V input, a synthetic 4S P42A discharge log at 4 A, LM1117 and LMR33630 thermal data, a synthetic heat-up log; for the hardware part, your own board and BEC
> - **Steps:** 1 — paper: calculation with the script; 2 — bench: first power-up of your board from the supply; 3 — bench: your BEC under CC steps and a load step; 4 — bench: your BEC at full load to steady state; 5 — bench, optional: capacity test; 6 — paper: the table
> - **Expected result:** the script's output matches the one below; the first power-up record (voltage, limit, mode and current after 10 s); a regulation and efficiency table for your BEC with the dip on a load step; a heat-up log with τ, the steady-state temperature, T_J moved to 40 °C and the verdict; for step 5, Ah, Wh and DC resistance with the current and room temperature
> - **Pass criteria:** the script output matches (R_c 24 Ω, 0.32 V drop, limits 0.45 / 0.68 / 0.23 A, 7.94 A at 25.2 V and a base test current of 3.97 A, 2.2 % and 85.9 %, 3.93 Ah and 58.8 Wh, 80 mΩ, T_J 104.7 / 84.1 / 103.1 °C, τ 5.1 min, steady at 44 min, verdict PASS); your board came up in CV within 1 s; the BEC table has all five steps and a conclusion against the datasheet; the heat-up log reaches steady state by the 3 K / 30 min rule and ends in a verdict; in full in the "Self-check" at the end
> - **Typical errors:** the board connected to an output that is already on, or the limit set afterwards (CC far above the expected current at switch-on); the voltage read on the supply's display with long thin leads (the BEC "fails" at 0.3 V too low); the bench temperature compared with the limit before steady state or without moving it to 40 °C (a pass that the frame on a hot day does not confirm); details in "Diagnostics"
> - **Safety:** bench only, props off: the 15 m / 30 m site radius of `f-safety` does not apply because nothing spins; safety glasses, an ABC extinguisher or sand on the bench; motors are never run from the lab supply, and on an AIO board, where the ESC is powered from the supply, the motors are unplugged and the configurator's motor tab is not used; their tests go from the battery behind a smoke stopper (`f-safety`), and the first battery connection after this lab also goes through one; output off before you connect or disconnect, and before you attach or move a thermocouple or tape; on CC that lasts more than 1 s, current that creeps up, heat or smell, output off at once; during the heat-up run, output off if any measured part passes its limit from the table, and nothing under load or just switched off is touched (the parts are hot enough to burn); the load's vents clear and the load never left running unattended; the battery test in a fireproof bag on a non-flammable surface, after a balance charge, with a cell checker on the balance lead, a fuse and a polarity check, the cut-off set and tested before the start, a thermocouple on the cell wrap and someone present for the whole run; stop at 3.0 V on any cell, at 45 °C, at a rise faster than 1 K per minute, or if the pack swells, smells, hisses or smokes

### Step 1. The bench by calculation
The main path of this step is the calculation without hardware. The script takes the numbers from the theory and prints every set point and temperature you will use in steps 2–5.

```python
# bench_lab.py — lab supply and electronic load on the bench: CV/CC crossover, lead drop,
# first power-up limit, load power envelope, BEC under load steps, battery capacity,
# junction temperature, heat-up to steady state, the limit decision.  python3 bench_lab.py
# --- 1. Lab supply: which mode will it be in?  R_c = V_set / I_limit (Keysight 5990-8888EN)
V_SET, I_LIM = 12.0, 0.5
Rc = V_SET / I_LIM
print(f"1. CV/CC crossover: {V_SET} V / {I_LIM} A -> R_c = {Rc:.0f} Ohm")
for name, r in (("FC + receiver, 0.30 A at 12 V", 12.0 / 0.30), ("cold 5 Ohm heater", 5.0), ("solder bridge", 0.1)):
    if r > Rc:
        print(f"   {name:30s} R = {r:6.1f} Ohm -> CV, {V_SET:.2f} V, {V_SET / r:.2f} A")
    else:
        print(f"   {name:30s} R = {r:6.1f} Ohm -> CC, {I_LIM:.2f} A, {I_LIM * r:.2f} V")

# --- 2. Lead drop: 1 m of 22 AWG each way (about 53 mOhm/m at 20 C, NBS Handbook 100), 3 A
R_LEAD = 2 * 1.0 * 0.0532
print(f"2. Leads 2 x 1 m 22 AWG = {R_LEAD * 1000:.0f} mOhm: at 3 A the board sees "
      f"{3 * R_LEAD:.2f} V less than the display")

# --- 3. First power-up: limit = 1.5 x expected current, rounded up (course rule), not below 0.1 A
import math
for name, i_exp in (("FC + receiver + GPS", 0.30), ("FC + analog VTX 25 mW", 0.45), ("AIO, motors unplugged", 0.15)):
    lim = max(0.1, math.ceil(round(1.5 * i_exp * 100, 6)) / 100)
    print(f"3. {name:28s} expected {i_exp:.2f} A -> limit {lim:.2f} A")
C_BUS, V_UP = 1000e-6, 15.0
print(f"   1000 uF bus capacitor charged in CC at 0.5 A to {V_UP:.0f} V: t = C*V/I = "
      f"{C_BUS * V_UP / 0.5 * 1000:.0f} ms of CC at switch-on is normal; CC for 1 s is a fault")

# --- 4. Electronic load envelope: DL3021 150 V, 40 A, 200 W (Rigol DL3000 datasheet)
VMAX, IMAX, PMAX = 150.0, 40.0, 200.0
for name, v in (("1S Li-ion 3.6 V", 3.6), ("4S full 16.8 V", 16.8), ("6S full 25.2 V", 25.2)):
    print(f"4. {name:16s} -> max current {min(IMAX, PMAX / v):5.2f} A")
# test current with room for a 2x step (course rule): base <= min(1C, envelope / 2); 1C of a 4.2 Ah P42A = 4.2 A
for name, v in (("4S full 16.8 V", 16.8), ("6S full 25.2 V", 25.2)):
    base = min(4.2, min(IMAX, PMAX / v) / 2)
    print(f"   {name}, 1P P42A: base current <= {base:.2f} A, step to {2 * base:.2f} A = {2 * base * v:.0f} W")

# --- 5. BEC 5 V 3 A fed from the supply at 16.0 V, load in CC steps 0-100 %
VIN = 16.0
steps = [(0.00, 5.08, 0.012), (0.75, 5.06, 0.268), (1.50, 5.04, 0.530), (2.25, 5.01, 0.801), (3.00, 4.97, 1.085)]
v_nl, v_fl = steps[0][1], steps[-1][1]
print(f"5. BEC load regulation (V_nl - V_fl) / V_fl = {(v_nl - v_fl) / v_fl * 100:.1f} %, "
      f"output resistance {(v_nl - v_fl) / 3.0 * 1000:.0f} mOhm")
for i_out, v_out, i_in in steps[1:]:
    p_out, p_in = v_out * i_out, VIN * i_in
    print(f"   {i_out:.2f} A: Pout {p_out:5.2f} W, Pin {p_in:5.2f} W, eff {p_out / p_in * 100:4.1f} %, "
          f"loss {p_in - p_out:4.2f} W")

# --- 6. Battery: 4S1P 21700 (P42A), CC 4.0 A, stop at 3.0 V/cell = 12.0 V (a synthetic log)
I_DIS = 4.0
samples = [(0, 16.50), (5, 15.80), (10, 15.62), (15, 15.45), (20, 15.30), (25, 15.16), (30, 15.02),
           (35, 14.90), (40, 14.78), (45, 14.62), (50, 14.30), (55, 13.55), (58, 12.70), (59, 12.00)]
t_end = samples[-1][0]
ah = I_DIS * t_end / 60
wh = sum((t2 - t1) / 60 * I_DIS * (v1 + v2) / 2 for (t1, v1), (t2, v2) in zip(samples, samples[1:]))
print(f"6. CC {I_DIS} A to 12.0 V in {t_end} min: {ah:.2f} Ah, {wh:.1f} Wh, mean {wh / ah:.2f} V "
      f"({ah / 4.2 * 100:.0f} % of 4.2 Ah typical)")
v1, v2 = 15.62, 15.30   # at 10 min: 4 A, then a 10 s step to 8 A
print(f"   DC resistance from the 4 -> 8 A step: ({v1} - {v2}) / 4 = {(v1 - v2) / 4 * 1000:.0f} mOhm "
      f"per pack with leads, {(v1 - v2) / 4 / 4 * 1000:.1f} mOhm per cell")

# --- 7. Junction temperature from power: TJ = TA + P * theta_JA (TI SPRA953)
#        design limit TJ,d = min(110 C, TJmax - 40 C) (ECSS-Q-ST-30-11C), TJmax = 150 C here
def tj_limit(tj_max):
    return min(110.0, tj_max - 40.0)
TA_HOT = 40.0                                   # inside a closed frame on a warm day (course assumption)
LIM = tj_limit(150.0)
for name, p, theta in (("LM1117 SOT-223, 12 V -> 5 V at 0.15 A", (12.0 - 5.0) * 0.15, 61.6),
                       ("LMR33630 BEC IC, 60 % of 2.45 W", 0.6 * 2.45, 30.0),
                       ("same IC, JEDEC theta 42.9 C/W", 0.6 * 2.45, 42.9)):
    tj = TA_HOT + p * theta
    print(f"7. {name:38s} P {p:4.2f} W -> TJ {tj:5.1f} C (limit {LIM:.0f} C) {'OK' if tj <= LIM else 'TOO HOT'}")
print(f"   LM1117 allowed power at {TA_HOT:.0f} C: ({LIM:.0f} - {TA_HOT:.0f}) / 61.6 = {(LIM - TA_HOT) / 61.6:.2f} W; "
      f"25.2 V -> 5 V at 0.5 A would be {(25.2 - 5.0) * 0.5:.1f} W (and 25.2 V is above its 15 V input)")

# --- 8. Bench heat-up of the BEC IC at full load: package top by thermocouple, room 24.0 C (a synthetic log)
T_ROOM = 24.0
log = [(0, 24.0), (2, 36.5), (4, 44.8), (6, 50.4), (8, 54.2), (10, 56.7), (12, 58.4), (14, 59.5), (16, 60.3),
       (18, 60.8), (20, 61.1), (22, 61.3), (24, 61.5), (26, 61.6), (28, 61.7), (30, 61.7), (32, 61.7),
       (34, 61.8), (36, 61.8), (38, 61.8), (40, 61.8), (42, 61.8), (44, 61.8), (46, 61.8)]
rise = log[-1][1] - T_ROOM
target = T_ROOM + 0.632 * rise
t63 = next(t1 + (target - v1) / (v2 - v1) * (t2 - t1) for (t1, v1), (t2, v2) in zip(log, log[1:]) if v2 >= target)
print(f"8. final rise {rise:.1f} K; 63.2 % of it reached at t = {t63:.1f} min (tau); 5 tau = {5 * t63:.0f} min")
temps = dict(log)
stable = next(t for t, v in log if t >= 30 and v - temps[t - 30] <= 3.0)
print(f"   steady state by 'rise <= 3 K over 30 min' (IEC 62368-1, B.1.6): first met at t = {stable} min "
      f"({temps[stable]:.1f} - {temps[stable - 30]:.1f} = {temps[stable] - temps[stable - 30]:.1f} K)")

# --- 9. The decision: TJ = T_top + psi_JT * P, moved to the hot ambient, against the limit with a guard band
P_IC, PSI_JT = 0.6 * 2.45, 4.3                  # LMR33630 DDA psi_JT (datasheet)
tj_room = log[-1][1] + PSI_JT * P_IC
tj_hot = tj_room + (TA_HOT - T_ROOM)
U = (2.2 ** 2 + 2.2 ** 2 + 2.0 ** 2) ** 0.5      # two type K tolerances (part, air) and attachment, course estimate
def decide(t): return "PASS" if t + U <= LIM else ("FAIL" if t - U > LIM else "NOT PROVEN")
verdict = decide(tj_hot)
print(f"9. TJ at {T_ROOM:.0f} C room = {log[-1][1]:.1f} + {PSI_JT} * {P_IC:.2f} = {tj_room:.1f} C; "
      f"at {TA_HOT:.0f} C = {tj_hot:.1f} C; U = {U:.1f} K -> {tj_hot:.1f} + {U:.1f} <= {LIM:.0f}: {verdict}")
tj_50 = TA_HOT + 50.0 * P_IC                     # the same IC on a board like TI's 50 C/W curve
print(f"   the same IC on a board with an effective 50 C/W: TJ at {TA_HOT:.0f} C = {tj_50:.1f} C: {decide(tj_50)}")
for t_cap in (105.0, 85.0, 65.0):                # 105 C / 2000 h electrolytic, life x2 per 10 C cooler
    print(f"   electrolytic 105 C / 2000 h at {t_cap:.0f} C: {2000 * 2 ** ((105.0 - t_cap) / 10):6.0f} h")
print(f"   AOD4185 RDS(on) 12.5 -> 19 mOhm from 25 to 125 C: x{19 / 12.5:.2f}, the same current gives "
      f"{19 / 12.5 * 100 - 100:.0f} % more heat")
```

**How to run it.** Save the block as `bench_lab.py` in any folder, in a plain-text editor such as VS Code or Notepad++, not Word, open a terminal in that folder and type `python3 bench_lab.py` (on Windows, `py bench_lab.py`). It needs only Python 3: no supply, no board and no libraries. The program prints nine numbered parts, and each one is a calculation you will repeat on real hardware in steps 2–5: where a load turns the supply from CV to CC, the voltage lost in the leads, the current limits, the largest test current at each pack voltage, the BEC figures, the capacity test, the junction temperatures, the heating time constant and the verdict at 40 °C. Your output must match the block below line for line; the paragraph after it reads the parts one by one. If a line differs, the block was not copied in full.

Real output of `python3 bench_lab.py`:

```text
1. CV/CC crossover: 12.0 V / 0.5 A -> R_c = 24 Ohm
   FC + receiver, 0.30 A at 12 V  R =   40.0 Ohm -> CV, 12.00 V, 0.30 A
   cold 5 Ohm heater              R =    5.0 Ohm -> CC, 0.50 A, 2.50 V
   solder bridge                  R =    0.1 Ohm -> CC, 0.50 A, 0.05 V
2. Leads 2 x 1 m 22 AWG = 106 mOhm: at 3 A the board sees 0.32 V less than the display
3. FC + receiver + GPS          expected 0.30 A -> limit 0.45 A
3. FC + analog VTX 25 mW        expected 0.45 A -> limit 0.68 A
3. AIO, motors unplugged        expected 0.15 A -> limit 0.23 A
   1000 uF bus capacitor charged in CC at 0.5 A to 15 V: t = C*V/I = 30 ms of CC at switch-on is normal; CC for 1 s is a fault
4. 1S Li-ion 3.6 V  -> max current 40.00 A
4. 4S full 16.8 V   -> max current 11.90 A
4. 6S full 25.2 V   -> max current  7.94 A
   4S full 16.8 V, 1P P42A: base current <= 4.20 A, step to 8.40 A = 141 W
   6S full 25.2 V, 1P P42A: base current <= 3.97 A, step to 7.94 A = 200 W
5. BEC load regulation (V_nl - V_fl) / V_fl = 2.2 %, output resistance 37 mOhm
   0.75 A: Pout  3.79 W, Pin  4.29 W, eff 88.5 %, loss 0.49 W
   1.50 A: Pout  7.56 W, Pin  8.48 W, eff 89.2 %, loss 0.92 W
   2.25 A: Pout 11.27 W, Pin 12.82 W, eff 88.0 %, loss 1.54 W
   3.00 A: Pout 14.91 W, Pin 17.36 W, eff 85.9 %, loss 2.45 W
6. CC 4.0 A to 12.0 V in 59 min: 3.93 Ah, 58.8 Wh, mean 14.94 V (94 % of 4.2 Ah typical)
   DC resistance from the 4 -> 8 A step: (15.62 - 15.3) / 4 = 80 mOhm per pack with leads, 20.0 mOhm per cell
7. LM1117 SOT-223, 12 V -> 5 V at 0.15 A  P 1.05 W -> TJ 104.7 C (limit 110 C) OK
7. LMR33630 BEC IC, 60 % of 2.45 W        P 1.47 W -> TJ  84.1 C (limit 110 C) OK
7. same IC, JEDEC theta 42.9 C/W          P 1.47 W -> TJ 103.1 C (limit 110 C) OK
   LM1117 allowed power at 40 C: (110 - 40) / 61.6 = 1.14 W; 25.2 V -> 5 V at 0.5 A would be 10.1 W (and 25.2 V is above its 15 V input)
8. final rise 37.8 K; 63.2 % of it reached at t = 5.1 min (tau); 5 tau = 26 min
   steady state by 'rise <= 3 K over 30 min' (IEC 62368-1, B.1.6): first met at t = 44 min (61.8 - 59.5 = 2.3 K)
9. TJ at 24 C room = 61.8 + 4.3 * 1.47 = 68.1 C; at 40 C = 84.1 C; U = 3.7 K -> 84.1 + 3.7 <= 110: PASS
   the same IC on a board with an effective 50 C/W: TJ at 40 C = 113.5 C: NOT PROVEN
   electrolytic 105 C / 2000 h at 105 C:   2000 h
   electrolytic 105 C / 2000 h at 85 C:   8000 h
   electrolytic 105 C / 2000 h at 65 C:  32000 h
   AOD4185 RDS(on) 12.5 -> 19 mOhm from 25 to 125 C: x1.52, the same current gives 52 % more heat
```

How to read it. Part 1: the same supply settings give CV on a working board and CC on a short; that is why the limit is the protection. Part 2: a third of a volt is lost in ordinary leads at 3 A, so a BEC test reads the voltage at the board. Part 3: the limits are 1.5 times the expected current, and the bus capacitor explains the short CC blink at switch-on. Part 4: the load's power limit, not its 40 A, decides the test current of a full pack, and the base current leaves room for the doubled step: on 6S the step lands exactly on 200 W. Part 5: regulation 2.2 % and efficiency that falls from 89.2 % to 85.9 % at full current, with 2.45 W of heat in the BEC. Part 6: 3.93 Ah at 1C, 94 % of typical, and 80 mΩ of which the cells are about 64 mΩ (4 × 16 mΩ). Part 7: the LM1117 is at the edge at only 1 W; the BEC IC passes on both θ_JA values, but the JEDEC one leaves 7 °C. Part 8: τ is 5 min, 5τ is 26 min, and the 3 K / 30 min rule is first met at 44 min. Part 9: the measured package top gives T_J 68.1 °C on the bench and 84.1 °C at 40 °C, the same as the estimate with the effective θ_JA, and PASS with the guard band; on a 50 °C/W board the same IC is not proven, so the next step would be a better measurement or more copper; the capacitor and R_DS(on) lines show why temperature is a lifetime question, not only a limit.

### Step 2. First power-up of your board
Props off, motors unplugged; on an AIO the ESC part is powered from the supply too, so do not open the configurator's motor tab. Continuity check first. Set the voltage at the lower end of the board's range and the limit at 1.5 times the expected current, output off; connect; output on. Write down: the voltage, the limit, the mode and the current after 10 s, and whether CC lasted longer than 1 s. If CC lasts more than 1 s: output off, find the short with the multimeter, do not raise the limit. CC with the voltage under about 1 V usually means a short or reversed polarity (course rule): check the connector first. The first connection of this board to a battery later goes through a smoke stopper.

### Step 3. Your BEC under load steps
Supply on the BEC input at the battery's nominal voltage, with the limit at 1.5 times the input current you expect at full load (for the script's BEC 17.36 W / 16 V = 1.09 A, so 1.6 A), OVP a few volts above the setting and below the BEC's maximum input, and OCP on. Load on the BEC output in CC, input off while you connect, sense or multimeter at the BEC's output pads. Steps 0, 25, 50, 75 and 100 % of the rating, 30 s each. At each step: V_out, V_in, I_in; then load regulation and efficiency as in part 5 of the script. At 100 %, ripple by the method of `el-measure`. Then transient mode between 10 % and 90 % with the scope on the output, triggered on the falling edge: the dip in mV and the recovery time in µs.

### Step 4. Your BEC at full load to steady state
Output off. Fix one thermocouple on the top of the BEC's IC with paste and polyimide tape, the wire laid flat along the board; fix the second 10–20 mm above the board as the air reference. If you also use an IR thermometer or a camera, put black tape on the inductor first. Output on, load at 100 % of the BEC's rating in CC, and from that moment write both temperatures every 2 min. Keep the setup still: no fan switched on or off, no hand near the board. Stop when the rise has changed by no more than 3 K over the last 30 min, or at once, output off, when a measured part passes its limit from the table, the BEC shuts down or the smell changes. Do not touch the board until it has cooled. Then: τ from the log (the time of 63.2 % of the final rise), the steady-state T_top, the loss in the IC (step 3 gives the whole BEC's loss; take the course's 60 % of it, or subtract the inductor's I²·DCR and say which you used in the record), T_J = T_top + ψ_JT · P from your chip's datasheet, T_J moved to 40 °C, and the verdict with U = 3.7 K or your own estimate. Compare with the estimate from θ_JA: which θ_JA matches your board?

### Step 5. Capacity test (optional)
Only with a load, a pack with a balance lead and the safety rules from the card. Balance-charge the pack to full. Check the polarity with the multimeter, fuse in the positive lead, cell checker on the balance lead, thermocouple on the middle cell's wrap, pack in the fireproof bag. Load in CC (never CV) at the base current from part 4: at most 1C and at most half the load's envelope at full charge. Set the cut-off for the chemistry in the load's battery-test function and test it first on the lab supply (Von alone does not stop the discharge when Von Latch is on). A sample of the voltage every minute or the load's own log. Ah, Wh, mean voltage; a short step to twice the current for the DC resistance (2C at a 1C base, so it must stay within the cell's continuous rating), read 1 s after the step. Stop on any of the card's abort signs. Write the current, the cut-off and the room temperature, then put the pack on storage charge.

### Step 6. The table
One row per measurement:
- point
- instrument
- set value
- measured value
- norm (datasheet or course rule)
- conclusion
For the temperatures:
- part
- sensor and where it sat
- air temperature
- steady-state temperature
- rise
- T_J at 40 °C
- limit
- U
- verdict

### What should come out and what to write down
- **First power-up:** CV within 1 s, the current within the expected value; if not, where the short was.
- **BEC:** regulation, efficiency at each step, loss at 100 %, ripple p-p, dip and recovery on the load step; conclusion against the datasheet and against the minimum voltage of the parts on that branch.
- **Temperature:** the heat-up log, τ, the time to steady state, T_J at 40 °C, the verdict, and which θ_JA your board behaves like.
- **Battery (step 5):** Ah, Wh, DC resistance, test current, room temperature; comparison with the datasheet and with the same pack measured earlier.

Self-check: the lab is done when the script in step 1 printed the output above (R_c 24 Ω; CV for the 40 Ω board and CC at 0.05 V for the bridge; 0.32 V lead drop; limits 0.45, 0.68 and 0.23 A; 30 ms of CC; 40.00, 11.90 and 7.94 A; base test currents 4.20 and 3.97 A; 2.2 % and 37 mΩ; 88.5, 89.2, 88.0 and 85.9 %; 3.93 Ah, 58.8 Wh, 14.94 V, 94 %; 80 mΩ and 20.0 mΩ; T_J 104.7, 84.1 and 103.1 °C; 1.14 W; τ 5.1 min, 26 min, steady at 44 min; T_J 68.1 and 84.1 °C, U 3.7 K, PASS; 113.5 °C and NOT PROVEN on a 50 °C/W board; 2000, 8000 and 32 000 h; ×1.52), and for hardware, when your board came up in CV within a second at the planned limit, the BEC table has five steps, efficiency, ripple and the load step with a conclusion, and the heat-up log reached steady state and ends in a verdict.

**Reference for self-check.** A common wrong result: the limit for "FC + receiver + GPS" taken as the expected 0.30 A itself (no margin: the board reaches CC on its first current peak and looks faulty); 11.9 A at 25.2 V (the 16.8 V row read for 6S); efficiency computed from the BEC's output current and the supply's voltage (V_out·I_out / (V_in·I_out) is just the ratio of voltages, 31 %); capacity in Wh taken as Ah × 16.5 V (the voltage at the start, about 65 Wh instead of 58.8); T_J taken as the package-top temperature (68.1 °C would read as 61.8 °C); the bench T_J compared with 110 °C without moving it to 40 °C (68.1 °C passes with a margin that is not real); steady state declared at 5τ = 26 min, when the 3 K / 30 min rule is met only at 44 min.

## diagnostics
- **Symptom:** the supply goes to CC the moment the board is connected and stays there
  - Possible cause: a short or a reversed part on the input; or the limit is below the board's real current.
  - What to do: output off; continuity check + to − and 5 V to GND; compare the expected current with the datasheets before raising the limit.
- **Symptom:** the BEC output is fine on the display, but the receiver resets under load
  - Possible cause: lead drop or a dip on load steps that the average does not show.
  - What to do: measure at the board's pads with sense or a multimeter; transient mode with a scope on the output.
- **Symptom:** the electronic load in CR mode oscillates or shows a jumping current
  - Possible cause: the source is itself in current limit (a supply in CC, a BEC in its own protection).
  - What to do: CR only on a source in CV; use CC for current-limited sources.
- **Symptom:** the load jumps to its maximum current the moment a battery is connected
  - Possible cause: the load is in CV (or CR with a low resistance): the battery holds its voltage, so the load raises the current to hold the setting.
  - What to do: input off at once; CC or CP with a chosen current on a battery.
- **Symptom:** the load will not reach the set current on a full pack
  - Possible cause: the power limit: P/V is lower than the setting.
  - What to do: read the envelope (part 4 of the script); test at the lower current or use a larger load.
- **Symptom:** the battery test runs past the cut-off voltage
  - Possible cause: Von was set as the cut-off; with Von Latch on the load keeps drawing below it.
  - What to do: stop the test; set the cut-off in the battery-test function and repeat.
- **Symptom:** the bus voltage rises above the supply setting during a motor test
  - Possible cause: braking energy returned into a supply that cannot absorb it.
  - What to do: stop the test; motors run from the battery behind a smoke stopper.
- **Symptom:** two packs of the same type show capacities 15 % apart
  - Possible cause: different test currents or room temperatures, or a different cut-off.
  - What to do: repeat both at the same current, cut-off and temperature.
- **Symptom:** the BEC shuts down after several minutes at full load and comes back when it cools
  - Possible cause: the IC reaches its thermal shutdown (165 °C on the LMR33630): the board has a much worse θ_JA than the datasheet's.
  - What to do: measure the package top at a lower load; more copper, airflow or a BEC with a higher rating; recalculate with the measured θ_JA.
- **Symptom:** the IR thermometer shows a connector at room temperature after a high-current run, but it smells hot
  - Possible cause: the emissivity of shiny metal (0.01–0.05): the thermometer reads the reflection, not the pin.
  - What to do: output off, black tape on the pin, repeat the run and read on the tape, or use a thermocouple.
- **Symptom:** ESC telemetry shows 60 °C, a thermocouple on the MOSFETs shows 95 °C
  - Possible cause: the firmware reads the temperature inside the MCU, not on the MOSFETs.
  - What to do: trust the thermocouple for the limit; use the telemetry only as a trend.

## references
- Keysight (Agilent) — Ten fundamentals you need to know about your DC power supply, 5990-8888EN (CV, CC, crossover, OCP, OVP, remote sense); copy of the 2012 edition | https://www.unitest.com/pdf/5990-8888EN.pdf | primary | A
- B&K Precision — How to switch between CV and CC mode on a DC power supply | https://www.bkprecision.com/knowledge/technical-notes/5/how-to-switch-between-constant-voltage-cv-and-constant-current-cc-mode-on-a-dc-power-supply | primary | A
- Rigol — DL3000 series electronic load, datasheet (DL3021: 150 V, 40 A, 200 W, minimum voltage, slew rate) | https://core-electronics.com.au/attachments/dl3000_datasheet_en.pdf | primary | A
- Rigol — DL3000 user guide (CC, CV, CR, CP, Von, transient, sense, battery test) | https://atom.ubbcluj.ro/alpar/manuals/DL3000_UserGuide_EN.pdf | primary | A
- B. Zollo — Power supplies can absorb power, too (Electronic Design, 2018; bleeders, down-programmers, regenerative supplies) | https://www.electronicdesign.com/technologies/power/article/21806098/power-supplies-can-absorb-power-too | secondary | B
- NBS Handbook 100 — Copper wire tables (resistance per length by AWG) | https://nvlpubs.nist.gov/nistpubs/Legacy/hb/nbshandbook100.pdf | primary | A
- Molicel — INR-21700-P42A datasheet (capacity to 2.5 V, DC resistance 10 A / 1 s, discharge temperature) | https://www.molicel.com/wp-content/uploads/INR21700P42A-V4-80092.pdf | primary | A
- Texas Instruments — Semiconductor and IC package thermal metrics, SPRA953D (θ_JA, θ_JC, ψ_JT, ψ_JB) | https://www.ti.com/lit/SPRA953 | primary | A
- Texas Instruments — LM1117 datasheet (θ_JA, ψ_JT, input voltage, junction temperature) | https://www.ti.com/lit/gpn/lm1117 | primary | A
- Texas Instruments — LMR33630 datasheet (θ_JA, ψ_JT, thermal shutdown, effective θ_JA in the application section) | https://www.ti.com/lit/gpn/lmr33630 | primary | A
- ESA — ECSS-Q-ST-30-11C Rev.2, Derating of EEE components (junction temperature, power) | https://ecss.nl/standard/ecss-q-st-30-11c-rev-2-derating-eee-components-23-june-2021/ | primary | A
- NASA GSFC — PD-ED-1201, EEE parts derating | https://extapps.ksc.nasa.gov/Reliability/Documents/Preferred_Practices/1201.pdf | primary | A
- Nexperia — AN11261, RC thermal models (temperature rise = power × Rth) | https://assets.nexperia.com/documents/application-note/AN11261.pdf | primary | A
- Nichicon — Application guidelines for aluminium electrolytic capacitors (life and temperature) | https://www.nichicon.co.jp/english/products/pdf/aluminum.pdf | primary | A
- Alpha and Omega — AOD4185 datasheet (R_DS(on) at 25 and 125 °C) | https://www.aosmd.com/pdfs/datasheet/AOD4185.pdf | primary | A
- Omega — Type K thermocouple tolerance; SA1 surface thermocouple manual (surface preparation) | https://dwyeromega.com/en-ca/resources/k-type-thermocouples | primary | A
- Fluke — Emissivity values of common materials | https://media.fluke.com/ca3f2267-f5c9-4232-85db-b10600675dbb_original%20file.pdf | primary | A
- Fluke — How to get great results with an infrared thermometer (D:S, target size) | https://www.fluke.com/en-us/learn/blog/temperature/how-to-get-great-results-with-an-infrared-thermometer | primary | A
- TÜV Rheinland (PSMA 2018) — product compliance standards, quoting IEC 62368-1 Annex B.1.6 (steady state 3 K in 30 min) | https://www.psma.com/sites/default/files/uploads/files/2%20PSMA%20PTR%202018_01_25%20Navigating%20the%20present%20and%20future%20trajectories%20of%20product%20compliance%20standards%20Bock,%20Meyer,%20Wang%20(TUV%20Rheinland).pdf | secondary | B
- K&J Magnetics — Neodymium magnet specifications (maximum operating temperature by grade) | https://kjmagnetics.com/specs.asp | primary | A
- Gens Ace / Tattu — Lithium polymer battery operating instructions | https://www.genstattu.com/content/Ordinary.pdf | primary | A
- BLHeli_S manual, SiLabs Rev16.x (temperature protection) | https://bluerobotics.com/wp-content/uploads/2018/10/BLHeli_S-manual-SiLabs-Rev16.x.pdf | primary | A
- Omega — Thermocouple installations (wires conduct heat); thermocouple response time (63.2 %) | https://www.dwyeromega.com/en-ca/resources/thermocouple-installations | primary | A
- Omega — SA1 surface thermocouple manual, M0503 (surface preparation) | https://assets.omega.com/manuals/M0503.pdf | primary | A
- Vishay — Thermistor thermal time constant (63.2 %) | https://www.vishay.com/docs/47198/_ms40904720-2605-did-you-know-thermistor-thermal-time-constant.pdf | primary | A
- Infineon — AN 2015-10, Transient thermal measurements and thermal equivalent circuit models (heatsink time constants); distributor copy | https://www.mouser.lt/pdfDocs/TransientThermalMeasurementsandthermalequivalentcircuitmodels.pdf | primary | B
- Nippon Chemi-Con — FAQ, lifetime of aluminium electrolytic capacitors (life formula and its limits) | https://www.chemi-con.co.jp/en/faq/detail.php?id=29BDBH5 | primary | A
- FLIR — Use low-cost materials to increase target emissivity (electrical tape 0.95, surfaces below 0.5) | https://flir.com/discover/rd-science/use-low-cost-materials-to-increase-target-emissivity | primary | A
- Fluke — Fixing thermography issues on reflective surfaces (emissivity below 0.6) | https://www.fluke.com/en-us/learn/blog/thermal-imaging/fixing-thermography-reflectivity | primary | A
- Murata — GRM series MLCC datasheet (X7R: −55 to 125 °C, ±15 %); distributor copy | https://www1.futureelectronics.com/doc/MURATA/GRM188R72A821KA01D.pdf | primary | B
- Letronic — Silicone wire UL 3604 datasheet (−60 to 200 °C) | https://letronic.de/en/produkte/datenblatt/1751/silicone-ul-3604-2000c-awg-10-21 | primary | A
- K&J Magnetics — Temperature and neodymium magnets (loss above the maximum operating temperature, shape dependence) | https://kjmagnetics.com/blog/temperature-and-neodymium-magnets | primary | A
- AM32 ESC firmware — `Src/main.c` (temperature limit 70–140 °C) | https://github.com/am32-firmware/AM32/blob/55c96847/Src/main.c | primary | A

## checklist
- I know which mode a supply will be in from R_c = V_set / I_lim
- I set the limit with the output off and connect a new board only to an output that is off
- I measure the voltage at the board, not on the supply's display
- Motors never run from my lab supply
- I pick the load mode by the source: CC for a BEC or a battery, CV for a charger, CR only on a source in CV
- I set a battery test's cut-off in the battery-test function, not by Von
- I check the load's power envelope before a battery test
- I turn watts into a junction temperature and know why the datasheet's θ_JA is not my board's
- I measure temperature with a thermocouple or on black tape, wait for steady state and move the result to the hot ambient before the verdict
- I measured my BEC's regulation, efficiency, load step and temperature at full load

## notes
- Written in English first, from English sources (instrument manuals, datasheets, application notes, the ECSS and NASA derating documents); Russian and Ukrainian are translated from this text.
- The supply and load parts were drafted by the main course helper and checked against the sources by an independent reader on 16 Dec 2026; corrections taken in: Von is a start threshold (the battery-test function sets the cut-off), Zollo's article describes bleeders and down-programmers (the motor-braking conclusion is the course's), the CR explanation is the course's, 22 AWG is about 53 mΩ/m. A second and a third reader then checked the thermal and measurement parts and the lab safety; their corrections are in this text.
- The BEC table, the discharge log and the heat-up log in the script are synthetic, made to be consistent with the datasheets cited; the 60 % share of the BEC loss in the IC and U = 3.7 K are course assumptions; the synthetic board behaves like TI's 30 °C/W example. No hardware run of steps 2 to 5 was done for this text.
- Not verified from the primary text: the IEC 62368-1 steady-state wording (read only as quoted by TÜV Rheinland); the LMR33630 effective θ_JA of 30 and 50 °C/W are TI's values from its own boards, not from a drone board; the Rigol battery-test and Von Latch wording was read in the user guide but not on a unit; ESC firmware temperature defaults are not published.
