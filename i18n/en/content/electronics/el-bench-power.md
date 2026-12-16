---
id: el-bench-power
title: "Power on the bench: lab supply and electronic load"
level: L2
readingTime: 35 min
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
related:
  - el-power-design
  - el-measure
  - el-battery-packs
  - f-safety
  - el-wiring
next:
  - el-emi
source: content/electronics/el-bench-power.md
source_hash: 000000000000
---

## summary
`el-power-design` calculates the power tree and `el-measure` shows how to read it with a multimeter and a scope. This module adds the two bench instruments that create the conditions for those measurements: a lab power supply, which powers a new board with a known current limit instead of a battery that can deliver a hundred amps into a short, and a DC electronic load, which draws a set current from a BEC or a battery so you can measure regulation, efficiency and capacity at a known point instead of guessing in flight. What CV and CC mean and which one the supply is in, why the current limit is set before the board is connected, why motors do not run from a lab supply, the four load modes and which one fits a BEC, a battery or a charger, and the load's power envelope. The lab: a calculation of the bench with real script output, then a first power-up from the supply, a BEC under load steps and a capacity test.

## theory
### Lab supply: constant voltage and constant current
A bench supply has two set points: the voltage V_set and the current limit I_lim. It holds the voltage as long as the load draws less than the limit; this is constant-voltage mode (CV). When the load wants more, the supply holds the current at the limit and lets the voltage fall; this is constant-current mode (CC). Which mode you get is decided by Ohm's law, not by a switch. The boundary is the crossover resistance R_c = V_set / I_lim: a load above R_c gets the set voltage, a load below R_c gets the set current (Keysight, "Ten fundamentals").

- **12 V and 0.5 A:** R_c = 24 Ω. A flight controller with a receiver drawing 0.3 A at 12 V is 40 Ω and sits in CV at 12 V. A solder bridge of 0.1 Ω puts the supply in CC: 0.5 A and 0.05 V, and nothing burns.
- **The panel shows the mode** with a CV or CC lamp or label. On a first power-up, CC that lasts more than a moment is the fault signal (step 3 of the script).
- **Setting the limit.** On most supplies you set it from the panel with the output off; on some models you short the output terminals with a lead and turn the current knob (B&K, CV and CC note). Read your supply's manual.
- **Current limit and OCP are different things.** The limit holds the current and keeps the output on. Over-current protection (OCP) turns the output off when the current reaches the limit. Keysight notes that OCP is off when a supply leaves the factory, so check it on yours. For a short on a first power-up the limit alone is enough; OCP also stops a fault from sitting in CC and heating for minutes.
- **OVP** turns the output off above a set voltage. On most supplies it watches the output terminals, not the sense terminals.

Two traps that the display does not show.

**Lead drop.** The display shows the voltage at the terminals. Two leads of 1 m in 22 AWG are about 106 mΩ (52.9 mΩ/m each way): at 3 A the board sees 0.32 V less than the display. Measure at the board with a multimeter, use thicker and shorter leads, or use remote sense if the supply has it (twisted sense leads to the board's terminals, Keysight).

**A supply only sources current.** An ordinary bench supply is single-quadrant: it pushes current out and cannot take it back. A motor that brakes returns energy into the bus, and with nowhere to go the energy charges the supply's output capacitors and the voltage rises (the course's conclusion from Zollo, "Power supplies can absorb power, too": only a two-quadrant supply can sink current). This is one reason the course runs motor tests from the battery behind a smoke stopper (`f-safety`), and keeps the lab supply for flight controllers, receivers, VTX and BECs.

### First power-up of a board from the supply
A battery delivers tens to hundreds of amps into a short; the supply delivers what you allowed. The order:

1. **Before power:** a continuity check with the multimeter, + to − on the input and 5 V to GND (`el-measure`). A beep that does not fade is a short; a beep that fades is a capacitor charging.
2. **Voltage:** inside the board's input range, at its lower end for the first time (for a 3–6S board, about 12–15 V). Below the minimum the BEC may refuse to start and look like a fault.
3. **Limit:** about 1.5 times the current you expect (course rule), not below 0.1 A. FC with receiver and GPS: expected 0.30 A, limit 0.45 A. The expected current comes from the datasheets of the parts or from the same board measured before.
4. **Output off, connect, output on.** Connecting to an output that is already on discharges the supply's output capacitor into the board past the limit (course rule; Keysight also warns that "output off" may not disconnect the board completely).
5. **Watch for 5–10 s:** the mode, the current, the smell. A 1000 µF bus capacitor charging at 0.5 A to 16 V takes C·V/I = 32 ms in CC, so a blink of CC is normal. CC that stays, current that creeps up, a hot part or a smell: output off.
6. **Then** raise the voltage to the nominal value and measure the BEC outputs under their own load.

A smoke stopper (a lamp or a PTC fuse in series with the battery, `f-safety`) does the same job for a battery: it limits the current into a short. It gives no numbers, so the first power-up of a new board is better done from the supply, and the first battery connection then goes through the smoke stopper.

{{lesson:f-safety|The full bench order: multimeter, smoke stopper or current-limited supply, USB, motors without props, props last at the field.}}

### Electronic load: four modes
An electronic load is the reverse of a supply: it draws current from a source and turns it into heat. The Rigol DL3000 user guide defines the four static modes:

- **CC:** the load "will sink a current in accordance with the programmed value regardless of the input voltage". For a BEC or a battery: you know the current and measure the voltage.
- **CV:** the load "will sink enough current to control the input voltage to the set value". For a charger, a solar panel or a supply's own current limit: you set the voltage and see what current the source gives.
- **CR:** the current is proportional to the voltage, like a resistor. The guide adds that the source must be working in constant-voltage mode: CR with a source that is itself current-limited has no stable point.
- **CP:** the load draws constant power. An aircraft in cruise is close to a constant-power load: as the battery voltage falls, the current rises. CP discharge is the bench version of that.

Three more settings matter on the bench:

- **Von:** the load starts drawing only when the input voltage is above Von. For a battery test it stops the discharge at the cut-off voltage; set it before you start.
- **Transient (dynamic) mode:** the load switches between two levels A and B, continuously, as a pulse or on a toggle, at a set slew rate in A/µs. With a scope on the output it shows how far a BEC dips on a load step and how long it takes to recover.
- **Sense:** the guide says the sense terminals measure the voltage at the source's terminals when the current is large. Without them the load reads the voltage after its own leads.

**Power envelope.** Every load has three limits: voltage, current and power. The DL3021 is 150 V, 40 A and 200 W (datasheet), so the current is also limited by P/V: 40 A at 3.6 V, 11.9 A at 16.8 V, 7.94 A at 25.2 V (script, step 4). A full 6S pack cannot be tested at flight current on a 200 W load. The datasheet also gives a minimum voltage at full current (1 V at 40 A): below it the load cannot draw its full current, so at low voltages lead drop matters.

The load turns all of that power into heat. Its fan and vents stay clear, and the load is never left drawing from a battery while nobody watches.

### A BEC under load: what to measure
Feed the BEC from the supply, put the load on its output in CC, and step the current from zero to its rating (0, 25, 50, 75, 100 %). At each step write the output voltage and the supply's voltage and current.

- **Load regulation:** (V_no-load − V_full) / V_full. The script's 5 V 3 A BEC goes from 5.08 V to 4.97 V: 2.2 %, an output resistance of 37 mΩ. Compare with the BEC's datasheet and with what the parts behind it need (a receiver or a VTX that resets below 4.75 V does not care about the average).
- **Efficiency:** η = V_out·I_out / (V_in·I_in). At 3 A the script's BEC takes 17.36 W and gives 14.91 W: 85.9 %. The difference, 2.45 W, is heat in the BEC.
- **Ripple at full load:** the method from `el-measure` (AC coupling, ground spring, 20 MHz bandwidth limit) with the load at 100 %.
- **Load step:** transient mode between 10 % and 90 % of the rating, scope triggered on the edge: the depth of the dip and the recovery time.

The loss is the start of the thermal calculation: the BEC's temperature follows from that 2.45 W and the thermal resistance of its package and board.

### Battery capacity on the load
The pack goes on the load in CC (or CP) with Von at the cut-off: for Li-ion 3.0 V per cell under load, for LiPo the threshold from `f-power` (the course's thresholds by chemistry are in `el-battery-packs`). Capacity is current times time (Ah = I · t); energy is the sum of V·I over the samples (Wh). The script's 4S P42A pack at 4 A reaches 12.0 V in 59 min: 3.93 Ah, 58.8 Wh, 94 % of the 4.2 Ah typical capacity. A step from 4 A to 8 A for 10 s gives the DC resistance: ΔV/ΔI = 0.32 V / 4 A = 80 mΩ for the pack with its leads, 20 mΩ per cell (the P42A datasheet gives 16 mΩ typical at 10 A for 1 s, so the rest is the welds and leads).

The capacity depends on the current and the temperature: 4 A on a 4.2 Ah cell is about 1C, gentler than a flight. Write the current and the room temperature next to the result, and compare packs only at the same current.

A discharge test runs in a fireproof bag or box, on a non-flammable surface, with a thermometer on the pack and a person nearby for the whole run. The cut-off is set before the start, not watched by eye.

### Place in the system
- **Takes in:** the power tree and the expected currents of each branch (`el-power-design`); the measuring methods for ripple and sag (`el-measure`); the battery chemistry and its thresholds (`el-battery-packs`, `f-power`).
- **Gives out:** a board that has been powered once at a known current; the regulation, efficiency and loss of each BEC at its real current, which feed the thermal check and the BEC choice in `el-power-design`; the measured capacity and DC resistance of the pack, which feed the flight time calculation (`f-power`) and the pack choice (`el-battery-packs`).
- **If you get this wrong:** the first power-up comes straight from a battery and a solder bridge turns into a burnt ESC; the current limit is set after connecting and the output capacitor dumps into the board; the supply's display is trusted with long thin leads and the BEC "fails" at 0.3 V too low; motors run from the supply and the braking energy raises the bus voltage; the capacity of two packs is compared at different currents.

## practice
> **Lab card**
> - **Goal:** calculate the bench set points (crossover, current limit, load envelope), then power a new board from a lab supply for the first time, measure a BEC under load steps and, optionally, a battery's capacity on an electronic load
> - **Equipment and software:** Python 3 (`bench_lab.py`); for the hardware part a lab supply with a current limit, a multimeter, an electronic load (any DC load with CC mode) or a power resistor bank, an oscilloscope for the load step, a fireproof bag for the battery test
> - **Input data:** in the script: 12 V / 0.5 A supply, 1 m 22 AWG leads, three boards with expected currents, a DL3021-class load (150 V, 40 A, 200 W), a 5 V 3 A BEC table at 16.0 V input, a 4S P42A discharge log at 4 A; for the hardware part, your own board and BEC
> - **Steps:** 1 — calculation with the script; 2 — first power-up of your board from the supply; 3 — your BEC under CC steps and a load step; 4 — optional capacity test; 5 — the table
> - **Expected result:** the script's output matches the one below; the first power-up log (voltage, limit, mode and current after 10 s); a regulation and efficiency table for your BEC with the dip on a load step; for step 4, Ah, Wh and DC resistance with the current and room temperature
> - **Pass criteria:** the script output matches (R_c 24 Ω, 0.32 V drop, limits 0.45 / 0.68 / 0.22 A, 7.94 A at 25.2 V, 2.2 % and 85.9 %, 3.93 Ah and 58.8 Wh, 80 mΩ); your board came up in CV within 1 s; the BEC table has all five steps and a conclusion against the datasheet; in full in the "Self-check" at the end
> - **Typical errors:** the limit set after connecting; the board connected to an output that is already on; the voltage read on the supply's display with long thin leads; CR mode on a source that is itself in current limit; a full 6S pack at a current above the load's power limit; Von left at 0 V on a battery test
> - **Safety:** props off; motors are never run from the lab supply, their tests go from the battery behind a smoke stopper (`f-safety`); output off before you connect or disconnect; on CC that lasts more than a second, current that creeps up, heat or smell, output off at once; the load's vents clear; the battery test in a fireproof bag on a non-flammable surface, the cut-off set before the start, a thermometer on the pack, someone present for the whole run, stop if the pack swells or passes its datasheet discharge temperature

### Step 1. The bench by calculation
The main path of this step is the calculation without hardware. The script takes the numbers from the theory and prints every set point you will use in steps 2–4.

```python
# bench_lab.py — lab supply and electronic load on the bench: CV/CC crossover, lead drop,
# first power-up limit, load power envelope, BEC under load steps, battery capacity.  python3 bench_lab.py
# --- 1. Lab supply: which mode will it be in?  R_c = V_set / I_limit (Keysight 5990-8888EN)
V_SET, I_LIM = 12.0, 0.5
Rc = V_SET / I_LIM
print(f"1. CV/CC crossover: {V_SET} V / {I_LIM} A -> R_c = {Rc:.0f} Ohm")
for name, r in (("FC + receiver, 0.30 A at 12 V", 12.0 / 0.30), ("cold 5 Ohm heater", 5.0), ("solder bridge", 0.1)):
    if r > Rc:
        print(f"   {name:30s} R = {r:6.1f} Ohm -> CV, {V_SET:.2f} V, {V_SET / r:.2f} A")
    else:
        print(f"   {name:30s} R = {r:6.1f} Ohm -> CC, {I_LIM:.2f} A, {I_LIM * r:.2f} V")

# --- 2. Lead drop: 1 m of 22 AWG each way (52.9 mOhm/m), 3 A
R_LEAD = 2 * 1.0 * 0.0529
print(f"2. Leads 2 x 1 m 22 AWG = {R_LEAD * 1000:.0f} mOhm: at 3 A the board sees "
      f"{3 * R_LEAD:.2f} V less than the display")

# --- 3. First power-up: limit = 1.5 x expected current (course rule), not below 0.1 A
for name, i_exp in (("FC + receiver + GPS", 0.30), ("FC + analog VTX 25 mW", 0.45), ("AIO with 4-in-1 ESC, idle", 0.15)):
    lim = max(0.1, round(1.5 * i_exp, 2))
    print(f"3. {name:28s} expected {i_exp:.2f} A -> limit {lim:.2f} A")
C_BUS, V_UP = 1000e-6, 16.0
print(f"   1000 uF bus capacitor charged in CC at 0.5 A to {V_UP:.0f} V: t = C*V/I = "
      f"{C_BUS * V_UP / 0.5 * 1000:.0f} ms of CC at switch-on is normal; CC for 1 s is a fault")

# --- 4. Electronic load envelope: DL3021 150 V, 40 A, 200 W (Rigol DL3000 datasheet)
VMAX, IMAX, PMAX = 150.0, 40.0, 200.0
for name, v in (("1S Li-ion 3.6 V", 3.6), ("4S full 16.8 V", 16.8), ("6S full 25.2 V", 25.2)):
    print(f"4. {name:16s} -> max current {min(IMAX, PMAX / v):5.2f} A")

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

# --- 6. Battery: 4S1P 21700 (P42A), CC 4.0 A, stop at 3.0 V/cell = 12.0 V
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
```

Real output of `python3 bench_lab.py`:

```text
OUTPUT_PLACEHOLDER
```

How to read it. Part 1: the same supply settings give CV on a working board and CC on a short; that is why the limit is the protection. Part 2: a third of a volt is lost in ordinary leads at 3 A, so a BEC test reads the voltage at the board. Part 3: the limits are 1.5 times the expected current, and the bus capacitor explains the short CC blink at switch-on. Part 4: the load's power limit, not its 40 A, decides the test current of a full pack. Part 5: regulation 2.2 % and efficiency that falls from 89.2 % to 85.9 % at full current, with 2.45 W of heat in the BEC. Part 6: 3.93 Ah at 1C, 94 % of typical, and 80 mΩ of which the cells are about 64 mΩ (4 × 16 mΩ).

### Step 2. First power-up of your board
Props off, motors not connected or the ESC not powered. Continuity check first. Set the voltage at the lower end of the board's range and the limit at 1.5 times the expected current, output off; connect; output on. Write down: the voltage, the limit, the mode and the current after 10 s, and whether CC lasted longer than a moment. If the board stays in CC: output off, find the short with the multimeter, do not raise the limit.

### Step 3. Your BEC under load steps
Supply on the BEC input at the battery's nominal voltage, load on the BEC output in CC, sense or multimeter at the BEC's output pads. Steps 0, 25, 50, 75 and 100 % of the rating, 30 s each so the BEC warms up. At each step: V_out, V_in, I_in; then load regulation and efficiency as in part 5 of the script. At 100 %, ripple by the method of `el-measure`. Then transient mode between 10 % and 90 % with the scope on the output, triggered on the falling edge: the dip in mV and the recovery time in µs.

### Step 4. Capacity test (optional)
Only with a load and the safety rules from the card. CC at about 1C or the load's power limit, whichever is lower (part 4); Von at the cut-off for the chemistry; a sample of the voltage every minute or the load's own battery-test function. Ah, Wh, mean voltage; a 10 s step to twice the current for the DC resistance. Write the current and room temperature.

### Step 5. The table
One row per measurement: point, instrument, set value, measured value, norm (datasheet or course rule), conclusion.

### What should come out and what to write down
- **First power-up:** CV within 1 s, the current within the expected value; if not, where the short was.
- **BEC:** regulation, efficiency at each step, loss at 100 %, ripple p-p, dip and recovery on the load step; conclusion against the datasheet and against the minimum voltage of the parts on that branch.
- **Battery (step 4):** Ah, Wh, DC resistance, test current, room temperature; comparison with the datasheet and with the same pack measured earlier.

Self-check: the lab is done when the script in step 1 printed the output above (R_c 24 Ω; CV for the 40 Ω board and CC at 0.05 V for the bridge; 0.32 V lead drop; limits 0.45, 0.68 and 0.22 A; 32 ms of CC; 40.00, 11.90 and 7.94 A; 2.2 % and 37 mΩ; 88.5, 89.2, 88.0 and 85.9 %; 3.93 Ah, 58.8 Wh, 14.94 V, 94 %; 80 mΩ and 20.0 mΩ), and for hardware, when your board came up in CV within a second at the planned limit, and the BEC table has five steps, efficiency, ripple and the load step with a conclusion.

**Reference for self-check.** A common wrong result: the limit for "FC + receiver + GPS" taken as the expected 0.30 A itself (no margin: the board reaches CC on its first current peak and looks faulty); 11.9 A at 25.2 V (the 16.8 V row read for 6S); efficiency computed from the BEC's output current and the supply's voltage (V_out·I_out / (V_in·I_out) is just the ratio of voltages, 31 %); capacity in Wh taken as Ah × 16.5 V (the voltage at the start, 64.9 Wh instead of 58.8).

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
- **Symptom:** the load will not reach the set current on a full pack
  - Possible cause: the power limit: P/V is lower than the setting.
  - What to do: read the envelope (part 4 of the script); test at the lower current or use a larger load.
- **Symptom:** the bus voltage rises above the supply setting during a motor test
  - Possible cause: braking energy returned into a single-quadrant supply.
  - What to do: stop the test; motors run from the battery behind a smoke stopper.
- **Symptom:** two packs of the same type show capacities 15 % apart
  - Possible cause: different test currents or room temperatures, or a different cut-off.
  - What to do: repeat both at the same current, cut-off and temperature.

## references
- Keysight — Ten fundamentals you need to know about your DC power supply, 5990-8888EN (CV, CC, crossover, OCP, OVP, remote sense; copy at TestEquity) | https://assets.testequity.com/te1/Documents/pdf/10-DC-Power-Supply-Fundamentals.pdf | primary | A
- B&K Precision — How to switch between CV and CC mode on a DC power supply | https://www.bkprecision.com/knowledge/technical-notes/5/how-to-switch-between-constant-voltage-cv-and-constant-current-cc-mode-on-a-dc-power-supply | primary | A
- Rigol — DL3000 series electronic load, datasheet (DL3021: 150 V, 40 A, 200 W, minimum voltage, slew rate) | https://core-electronics.com.au/attachments/dl3000_datasheet_en.pdf | primary | A
- Rigol — DL3000 user guide (CC, CV, CR, CP, Von, transient, sense) | https://atom.ubbcluj.ro/alpar/manuals/DL3000_UserGuide_EN.pdf | primary | A
- B. Zollo — Power supplies can absorb power, too (Electronic Design, 2018; single- and two-quadrant supplies) | https://www.electronicdesign.com/technologies/power/article/21806098/power-supplies-can-absorb-power-too | secondary | B
- D. Monforte, M. Armstrong — Battery testing with an electronic load (Power Systems Design, 2018) | https://www.powersystemsdesign.com/articles/battery-testing-with-an-electronic-load/93/13386 | secondary | B

## checklist
- I know which mode a supply will be in from R_c = V_set / I_lim
- I set the limit with the output off and connect a new board only to an output that is off
- I measure the voltage at the board, not on the supply's display
- Motors never run from my lab supply
- I pick the load mode by the source: CC for a BEC or a battery, CV for a charger, CR only on a source in CV
- I check the load's power envelope before a battery test
- I measured my BEC's regulation, efficiency and load step
