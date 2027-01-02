---
id: el-kicad
title: "Board design in KiCad: from schematic to order, layout for EMC"
level: L3
readingTime: 45 min
firmware: KiCad 8+ · ArduPilot 4.7 (checked against 4.7.3) (board testing)
status: published
added: 2026-11-08
tags:
  - KiCad
  - PCB
  - layout
  - EMC
related:
  - el-power-design
  - el-emi
  - el-measure
  - emb-protocols
next:
  - ap-heavy
---

## summary
A top-level engineer is not limited to what is on sale: when you need a 100 A current sensor on I2C, a power board for a specific frame, or a companion adapter with the right connectors, you draw the board yourself. This module walks you through the full KiCad cycle on a real example, a current sensor board built around an INA226 with a shunt: calculating the shunt and the calibration register, the schematic and the ERC check, footprints, layout for current (trace width per IPC-2221) and for electromagnetic compatibility, DRC against the fab's capabilities, the manufacturing output files, and testing the finished board on a flight controller.

## theory
### When to make your own board
- The board you need does not exist, or it does not fit in size, connectors or current.
- Many identical aircraft: your own power and distribution board removes hand-soldered wiring, the main source of failures in the field (the "Wiring" module).
- Learning value: layout forces you to understand where interference on the compass and gyro comes from.

What not to do: a flight controller from scratch as your first project; that means high-speed layout, an IMU, certified firmware. Start with peripherals.

### Reading a schematic before drawing one
The wiring schematic of `eng-docs` draws every wire between the blocks of a vehicle; a board schematic draws what is inside one block: every part as a symbol with a reference designator and a value, every connection as a net. You read schematics long before you draw one: the typical application circuit in a datasheet, an open flight-controller design, the schematic of the BEC that just burned. Five conventions carry most of the meaning.

- **Symbols.** Resistor, capacitor (a curved plate or a "+" marks a polarised one), inductor, diode (current flows the way the triangle points, the bar is the cathode), Zener and TVS (a bar with bent ends; they are often drawn with the same symbol, and a bidirectional TVS has two triangles; when the symbol is the same, the value tells them apart: SMBJ26A is the TVS of `el-power-design`), MOSFET (the small diode drawn across it is its body diode), regulator (a box with named pins: VIN, EN, FB, SW, BST, VOUT, GND). A box is read by its pin names and its part number, not by its shape.
- **Reference designators and values.** A designator is a letter for the kind of part plus a number: R for a resistor, C for a capacitor, U for an IC. Until the schematic is annotated, KiCad shows `?` in place of the number (`R?`). The value is written next to it in schematic shorthand: `22u/25V` is 22 µF rated 25 V, `10K/0.1%` is 10 kΩ with a 0.1 % tolerance, `4k7` is 4.7 kΩ. The designator ties the symbol to its row in the BOM (`eng-docs`) and to its footprint on the board. One package can be drawn as several units: on the FMUv2 sheet below, U1102-PMOS1 and U1102-PMOS2 are the two transistors of one part.
- **Nets and net labels.** A net is one circuit node: all pins on it are electrically connected. Wires are not the only way to join pins. A local label joins pins of the same name within one sheet; a global label joins them anywhere in the schematic, on any sheet; a hierarchical label connects a child sheet to a sheet pin on its parent. When several names sit on one net, KiCad picks the net name in the order global label, power symbol, local label, hierarchical label, sheet pin; a net with no label gets a name generated from its pins. For reading this means: two pins far apart on the page under the same label are one wire.
- **Power symbols and the power flag.** A power symbol (GND, +5V, +3V3) is a connection to a power net, and two power symbols with the same value connect anywhere in the schematic, on any sheet. That is why every capacitor in a datasheet ends in a ground symbol and no ground wire is drawn. `PWR_FLAG` tells ERC that a power net really is fed by a source; without it a net fed only from a connector gives "Input Power pin not driven by any Output Power pins".
- **No-connect flags and DNP.** A no-connect flag says that the pin is left open on purpose, and ERC stops warning about it; an open pin without a flag is an unfinished drawing. "Do not populate" (DNP) means that the footprint is on the board but the part is not fitted; KiCad draws a DNP symbol desaturated, with a red X. The MP1584 datasheet marks the same thing NS: in its typical application C6 is drawn and marked NS, and Table 3 lists C6 as "None" for every output voltage.

**Reading order.** Follow the energy: power input (the connector and what it accepts) → protection (fuse, reverse-polarity element, TVS) → regulators (which rail each one makes and what sets its voltage) → loads (who sits on which rail), and only then the signals. Each stage answers one question you cannot skip: what comes in, what happens on a fault, which voltage comes out, who draws it. A signal fault on a board whose rail is wrong is not a signal fault.

**Worked example 1: the MP1584 typical application circuit.** The datasheet is marked "not recommended for new designs" (MPS refers to MP2338), so read it as an example, not as a part to design in.
- Input: VIN with C1, the input capacitor (ceramic preferred, electrolytic or tantalum allowed). The IC accepts 4.5–28 V, absolute maximum 30 V: no part on the sheet changes that.
- Protection: none. A typical application circuit leaves the fuse, the reverse-polarity element and the TVS to you (`el-power-design`, "Protection").
- Regulator: SW drives L1 and D1, a low-forward-drop Schottky diode to ground (the datasheet's examples are 40 V, 3 A parts); C4 (100 nF) between BST and SW feeds the floating high-side driver; R3 and C3 on COMP set stability and transient response (current-mode control); C6 is NS; a resistor from FREQ to ground sets the switching frequency (100 kΩ gives 900 kHz in the electrical characteristics).
- Output: C2 (22 µF for 3.3 V in Table 3), which mainly sets the output ripple, and the divider R1 (output to FB) and R2 (FB to ground) to the 0.8 V reference.
- U_out from R1/R2: U_out = 0.8 V · (R1 + R2) / R2. For 3.3 V the datasheet takes R2 = 40.2 kΩ and R1 = 127 kΩ: 0.8 · (127 + 40.2) / 40.2 = 3.33 V. The reference is 0.776–0.824 V over the 4.5–28 V input range, so the same divider gives 3.23–3.43 V before the resistor tolerances are added. For 5 V with the same R2: R1 = R2 · (U_out / 0.8 − 1) = 40.2 · 5.25 = 211 kΩ. R2 must be under 40 kΩ (the datasheet: "keep R2 under 40KΩ"). Its own 40.2 kΩ table value sits right at that edge, so in your design pick a standard value below 40 kΩ, never 47 kΩ, because the divider has to absorb the about 20 µA that the bootstrap circuit leaks to the output at no load.
- Which part sets each number of a buck datasheet check: the output voltage — R1/R2 and the reference; the switching frequency — the FREQ resistor; the inductor ripple — L1 at that frequency; the output ripple — C2; loop stability — R3/C3; the input range and the absolute maximum — the IC alone.

**Worked example 2: the power input of the Pixhawk FMUv2.** The PX4 reference-design page lists FMUv2 (STM32F427, 1 MB flash) and FMUv3 (2 MB flash) as open hardware, with schematics in the pixhawk/Hardware repository. This example reads sheet 11 of 12, "Power source selector", of `PX4FMUv2.4.5.pdf` (EAGLE, dated 13.12.14), in the same order.
- Input: J601, a 6-pin DF13 connector for the power module. Two pins go to VDD_5V_BRICK; two carry BATT_CURRENT_SENS and BATT_VOLTAGE_SENS, each through a 10 kΩ 0.1 % resistor (R1101, R1102); the rest is ground. Two more sources arrive by label from other sheets: VDD_SERVO (the servo rail) and VBUS (USB). The text after the slash in a label, as in VBUS/3.1A, points to the sheet and grid zone where the net continues: sheet 3 is the USB sheet.
- Supervision: each input has a 22 µF 25 V capacitor (C1101–C1103) and a chain of 453 kΩ, 56 kΩ and 105 kΩ to the UV and OV pins of a three-input power-path controller (V1 brick, V2 servo, V3 USB). The note on the sheet: undervoltage lockout starts at 4.0 V, overvoltage lockout at 5.75 V, use 1 % resistors or better. Read it back: the UV pin sees (56 + 105) / 614 of the input, 1.05 V at 4.0 V; the OV pin sees 105 / 614, 0.98 V at 5.75 V. The controller's own threshold is in its datasheet, which the sheet does not name.
- Switch: between each input and the common rail VDD_5V_IN sit two P-MOSFETs NTHD4102PT1G in series, drawn with their body diodes facing each other. When the pair is off, one of the two body diodes is always reverse-biased, so it blocks current both ways and the USB port cannot feed the power module's rail, or the other way round.
- Output: VDD_5V_IN with C1104 (100 µF), and the outputs VALID1–VALID3 as the nets VDD_BRICK_VALID, VDD_SERVO_VALID and VBUS_VALID. Another note: the controller enables an output only after its input has been valid for 256 ms without a break.
- What is not on the sheet: which source wins when several are valid. That is the controller's rule, in its datasheet; the sheet only shows which source is wired to V1, V2 and V3. This is the "three sources with priority" of `el-redundancy`.

### The KiCad cycle
1. **Schematic** (Schematic Editor): symbols, connections, net names, values. **ERC** (electrical rules check) catches unconnected pins, two outputs on one net, a forgotten power source (`PWR_FLAG` flags).
2. **Footprints**: every symbol gets a package (0603, SOT-23-6, MSOP-10, a JST-GH connector). A footprint error is the most expensive kind: the board arrives and the chip does not fit.
3. **Layout** (PCB Editor): board outline, layer stackup, component placement, traces, zones, vias.
4. **DRC** (design rules check): the fab's rules: minimum trace width and clearance, holes, edge clearances.
5. **Output**: Gerber files for the layers, a drill file, a BOM (bill of materials), a component placement file for automated assembly; the 3D viewer to check packages and connectors.

{{diagram:kicad-design-flow|Each check (ERC, DRC, the 3D viewer) sends you back to the step where the error was made when it fails; the fab's rules are loaded into Board Setup before layout.}}

### Example: a current sensor on the INA226
The INA226 is a digital current and voltage monitor on I2C: it measures the drop across a shunt (range ±81.92 mV, LSB 2.5 µV) and the bus voltage (up to 36 V, i.e. up to 8S), and calculates current and power.
- **Shunt.** Maximum current 100 A with a range of 81.92 mV → R ≤ 0.82 mΩ; take 0.5 mΩ: 50 mV at 100 A, with margin. Power in the shunt, I²R: 5 W at 100 A, 0.8 W at 40 A continuous, so use a 2512 package or two shunts in parallel, with wide copper pads to carry the heat away.
- **Resolution.** An LSB of 2.5 µV / 0.5 mΩ = 5 mA; it will not get any finer. Calibration register: CAL = 0.00512 / (Current_LSB · R_shunt) = 0.00512 / (0.005 · 0.0005) = 2048.
- **Support components.** 100 nF at the supply pin, I2C pull-ups (usually already on the flight controller, so do not duplicate them without need), the address set by pins A0/A1, a TVS diode on the battery bus, an I2C connector with the Dronecode pinout (JST-GH).
- **In the flight controller.** ArduPilot: `BATT_MONITOR` set to the INA2xx type, the I2C bus and address (`BATT_I2C_BUS`, `BATT_I2C_ADDR`), the maximum current and shunt resistance set with the INA2xx driver parameters of your version; verify by comparing with a clamp meter (the "Measurements" module).

### Layout for current
- Trace width for current per IPC-2221: I = k·ΔT^0.44·A^0.725 (external layer k = 0.048, A is the cross-section in mil²). For 1 oz copper (35 µm) and a +10 °C rise: 2 A needs ~0.8 mm, 5 A ~2.8 mm, 10 A ~7.2 mm. Tens of amps are not carried by a trace: use zones on both sides, 2 oz copper, rows of vias, and wires and busbars soldered to the pads.
- **Kelvin connection of the shunt**: the sense traces to the INA226 leave from the middle of the shunt pads as a separate pair, not from the power trace; otherwise the drop in the copper is added to the measurement.

{{diagram:chart-trace-width|External trace width versus current per IPC-2221: 1 oz and 2 oz copper at a 10 °C rise and 1 oz at 20 °C.}}

### Layout for EMC
- **Solid ground.** On a 4-layer board: signal, ground, power, signal. The return current flows in the ground under its own trace; a slot in the zone under a trace makes an antenna.
- **Keep high-current loops short.** In a buck converter the input capacitor sits right next to the switch and the diode/low-side switch: the loop with the fast current is the main radiator on the board.
- **Keep sensitive circuits separate.** IMU, compass, analog measurements go away from converters and power buses; a compass on a board that carries current is a bad idea (the "Interference" module).
- **Differential pairs** (CAN, USB): two traces side by side, of equal length, over solid ground; the 120 Ω CAN terminator goes on the node at the end of the bus.
- **Connectors**: ESD protection at external connectors, a keyed connector against reverse polarity, standard pinouts.

### Fab capabilities
Cheap two-layer boards: trace and clearance from ~0.127–0.15 mm, holes from ~0.3 mm, 1 or 2 oz copper. Load the specific fab's rules into Board Setup before layout, so that DRC checks exactly those.

### Place in the system

- **Receives:** the maximum current and bus voltage (`el-power-design`); the I2C and CAN pinouts (`el-peripherals`, `el-dronecan`); placement rules for interference sources and sensitive circuits (`el-emi`).
- **Provides:** battery current and voltage over I2C to `BATT_MONITOR`, from which the consumed mAh is calculated and the battery failsafe is triggered (`f-power`, `ap-safety-fs`); a board that replaces hand-soldered wiring (`el-wiring`).
- **If you get this wrong:** sense traces not taken Kelvin-style, or the wrong shunt resistance set → the current reading is wrong, the mAh in the log differs from the charger by more than ±10 %, and the flight time is calculated wrongly (`f-power`; clamp-meter check in `el-measure`). A large converter loop or a slotted ground → the board radiates, and the compass and GPS suffer (`el-emi`).

## practice
> **Lab card**
> - **Goal:** calculate and lay out in KiCad an INA226 current-sensor board with a shunt, pass ERC and DRC and produce the output files for the fab
> - **Equipment and software:** KiCad (ERC, DRC, Gerber Viewer), the chosen fab's rules; if the board is built — a bench supply with current limit, a smoke stopper, a load, a clamp meter, a flight controller
> - **Input data:** maximum and continuous current and battery voltage of your vehicle; for checking — the theory example numbers (100 A and 0.5 mΩ)
> - **Steps:** 1 — paper: shunt, calibration and trace calculation; 2–4 — KiCad: schematic and ERC, layout and DRC, Gerber and BOM; 5 — bench: checking the built board (if built); 6 — paper: reading a drawn input stage (can be done first)
> - **Expected result:** shunt, resolution, calibration register and trace width calculation; a project with a schematic free of ERC errors and a board free of DRC errors; Gerber, drill, BOM, placement file; current error against the clamp meter
> - **Pass criteria:** the example gives its numbers (50 mV, 5 W, 5 mA step, CAL = 2048); shunt drop at maximum current below 81.92 mV; ERC and DRC without errors; error at three loads recorded; in full in the self-check at the end
> - **Typical errors:** CAL off by a factor of a thousand — shunt entered in milliohms, not ohms; ERC complains about power — `PWR_FLAG` forgotten; current reads high against the clamp — not a Kelvin pair from the shunt pads
> - **Safety:** before the battery — continuity check for shorts and a bench supply with current limit; first connection to the flight battery — through a smoke stopper; a load rated for pack voltage × current, or a motor test without props; the highest load within the shunt's power rating and the clamp meter's DC range

### Step 1. Calculation
For your aircraft: the maximum and continuous current, the battery voltage. Choose the shunt (INA226 range, power, package), calculate the resolution and the calibration register, and the width of the power traces (or decide that the current runs through wires soldered to the shunt pads).

### Step 2. Schematic and ERC
A new KiCad project. INA226, shunt, 100 nF, TVS, a power connector and an I2C connector (JST-GH, 4 pins: +5 V, SCL, SDA, GND). Choose the address. ERC with no errors; explain or fix every warning.

### Step 3. Layout and DRC
A two-layer board: the shunt power pads on both sides with vias, a Kelvin pair to the INA226, a ground zone on the bottom, the I2C connector at the edge. Load the chosen fab's rules, DRC with no errors. Check the 3D viewer.

### Step 4. Output files
Gerbers and drill file, BOM, placement file. Open the Gerbers in KiCad's built-in viewer (Gerber Viewer) and check every layer:
- outline
- mask
- silkscreen
- holes
Ordering the board is optional.

### Step 5. Testing the finished board (if assembled)
Before connecting a battery: check for shorts, and test the supply from a bench power supply with current limiting. Connect it to the flight controller, find the device on the I2C bus, set up the battery monitor, compare the current with a clamp meter at three loads. The first connection to the flight battery goes through a smoke stopper; the loads are a resistor bank or electronic load rated for the pack voltage × the current, or a motor test with the props off; the highest load stays within the shunt's power rating and the clamp meter's DC range. Record the error. Keep the battery connector within reach: on the Motors tab, if the app or USB hangs, the motors keep the last slider value until the battery is disconnected. On smoke or a burning smell from the shunt or a trace, disconnect the battery at once.

### Step 6. Reading a drawn input stage
{{diagram:schematic-input-stage|A power input stage drawn the way KiCad draws it: designators and values, the local label VBUS, the global label VBAT_SENS, power symbols, a no-connect flag on PG and a DNP capacitor. The roles of the parts are not written on it.}}

Read the sheet before the reference answer:
1. go through it in the reading order and name each stage with its parts
2. mark the reverse-polarity protection and the TVS of `el-power-design` ("Protection") and say on which net each sits
3. find the no-connect flag and the DNP part and say what the board gets for each
4. work out the share of VBUS that reaches VBAT_SENS, and its voltage on a full 6S pack (25.2 V).

Self-check: the lab is done when the shunt, calibration and trace calculation, with the inputs from the example plugged in, gives its numbers (100 A and 0.5 mΩ → 50 mV, 5 W, a 5 mA step, CAL = 2048), and for your aircraft the shunt drop at maximum current is below 81.92 mV; the schematic passes ERC with no errors, the board passes DRC with no errors under the loaded fab rules, and every layer of the output files has been checked in the Gerber Viewer; if the board is assembled, the current error against the clamp meter has been measured at three loads and recorded.

**Reference answer for self-check.** Check the trace widths against the IPC-2221 guideline values from the theory (1 oz, +10 °C): 2 A needs ~0.8 mm, 5 A ~2.8 mm, 10 A ~7.2 mm; tens of amps go through zones on both sides or wires soldered to the pads, not through a trace. The current resolution cannot be better than the 2.5 µV LSB / shunt R. Common wrong results: CAL differs from the expected value by a factor of a thousand, meaning the shunt resistance was entered in milliohms instead of ohms; ERC complains about power, meaning a forgotten `PWR_FLAG`; on the assembled board the current reads high against the clamp meter, meaning the sense traces were taken from the power trace instead of a Kelvin pair from the shunt pads, or the driver has the wrong shunt resistance set. Step 6:
- input J1 (pin 1 positive, pin 2 ground) and the fuse F1
- the reverse-polarity protection is Q1 with D1 (12 V Zener, source to gate) and R1 (10 kΩ, gate to ground), the P-MOSFET circuit of `el-power-design` (the sheet draws Q1 without a channel arrow, so its type comes from the value: AOD4185 is a P-channel MOSFET)
- the TVS is D2, SMBJ26A, from VBUS to ground
- C1 is the bus capacitor
- U1 is the regulator, with EN tied to VIN
- the load is the +5V net with C2
PG is left open on purpose (no-connect flag); C3 is DNP: pads on the board, no part fitted. VBAT_SENS is 4.7 / (47 + 4.7) = 0.091 of VBUS, 2.29 V at 25.2 V. The common wrong reading: D1 taken for the TVS because it is drawn the same way; the values tell them apart (12V against SMBJ26A).

## diagnostics
- **Symptom:** the current reading has a constant error that grows with current
  - Possible cause: not a Kelvin measurement; the drop in the copper gets into the reading.
  - What to do: sense pair from the shunt pads; refine the calibration against a reference.
- **Symptom:** the device is not found on I2C
  - Possible cause: wrong address on A0/A1, no pull-ups, SDA/SCL swapped in the connector.
  - What to do: check the address, the pull-ups, and the pinout against Dronecode.
- **Symptom:** the shunt or the traces get very hot
  - Possible cause: I²R power underestimated, narrow traces, too little copper.
  - What to do: a higher-power package or parallel shunts, zones, 2 oz, wires to the pads.
- **Symptom:** after installing the board the compass jumps or the gyro is noisy
  - Possible cause: power currents and a converter next to the sensors, a slotted ground.
  - What to do: separate them, short current loops, solid ground, compass on a mast.
- **Symptom:** the chip does not fit the board
  - Possible cause: the wrong footprint (package, pin pitch).
  - What to do: check the footprint against the datasheet before ordering; print the board 1:1 and lay the components on it.

## references
- KiCad — documentation | https://docs.kicad.org/ | primary | A
- Texas Instruments — INA226 datasheet | https://www.ti.com/lit/ds/symlink/ina226.pdf | primary | A
- Dronecode — Pixhawk Connector Standard (DS-009) | https://github.com/pixhawk/Pixhawk-Standards/blob/master/DS-009%20Pixhawk%20Connector%20Standard.pdf | primary | A
- ArduPilot — Power monitors and battery setup | https://ardupilot.org/copter/docs/common-powermodule-landingpage.html | primary | A
- Texas Instruments — PCB layout guidelines for switching power supplies (SNVA021) | https://www.ti.com/lit/an/snva021c/snva021c.pdf | primary | B
- KiCad 10.0 — Schematic Editor manual (power symbols, labels and net names, reference designators and annotation, no-connection flags, DNP; accessed 2026-12-17) | https://docs.kicad.org/10.0/en/eeschema/eeschema.html | primary | A
- MPS — MP1584 datasheet (typical application, Table 3, setting the output voltage, VFB 0.776–0.824 V; marked not recommended for new designs; accessed 2026-12-17) | https://www.monolithicpower.com/pub/media/document/MP1584_r1.1.pdf | primary | A
- PX4 — Pixhawk reference designs (FMUv2 and FMUv3 open hardware, links to the schematics; accessed 2026-12-17) | https://docs.px4.io/main/en/hardware/reference_design | primary | A
- Pixhawk — FMUv2 design files, PX4FMUv2.4.5.pdf, sheet 11 "Power source selector" (accessed 2026-12-17) | https://github.com/pixhawk/Hardware/tree/master/FMUv2 | primary | A

## checklist
- I know when to make my own board and when to buy a ready-made one
- I read a schematic: designators and values, nets and labels, power symbols, no-connect flags and DNP, in the order input → protection → regulators → loads → signals
- I go through the KiCad cycle: schematic, ERC, footprints, layout, DRC, output files
- I calculate the shunt, resolution and calibration for the INA226
- I choose the trace width for current and make a Kelvin connection
- I lay out the board with EMC in mind: ground, current loops, sensitive circuits
- I test the finished board before connecting it to the aircraft
