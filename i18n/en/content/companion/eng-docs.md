---
id: eng-docs
title: "Engineering documentation: schematics, tables, records, reports"
level: L3
readingTime: 20 min
firmware: any firmware
status: draft
added: 2026-12-15
tags:
  - documentation
  - wiring schematic
  - pinout
  - BOM
related:
  - eng-method-101
  - eng-systems
  - el-power-design
  - el-wiring
  - f-fc-sensors
  - bf-ports
  - des-sizing
next:
  - eng-systems
source: content/companion/eng-docs.md
source_hash: 1b42b6b9f058
---

## summary
In `eng-systems` the build package takes one line: "Build: a BOM with versions, a wiring diagram, photos…". This module unfolds that line into documents from which another person can build and check the same vehicle. Part one covers the three build documents: the vehicle wiring schematic and its conventions, the connection and pinout table with its check rule "every line has a row", and the bill of materials (BOM) with its columns, versions and link to the mass budget. The examples are the templates in `examples/capstone/` and the worked 17″ quadcopter from `des-sizing` (`examples/capstone/worked/`). Bench test protocols, the fault log and the technical report are part two of the module.

## theory
### Three documents of one vehicle
The block diagram already exists: in `eng-method-101` it is the "three layers on one sheet", where every data arrow carries its interface and port and every power arrow its current. It answers the question "what is connected to what, over which interface". The build documents answer the next question: which wire, from which pin to which, of what gauge, and which parts the whole thing is made of. The wiring schematic draws the wires, the connection table writes them down as rows, and the bill of materials lists the parts with their mass and the reason they were chosen. All three describe one build, so each is checked against the others.

{{lesson:eng-method-101|The three-layer block diagram (power, data, mechanics) and the rule "every arrow carries its interface, every power arrow its current" are in section "2. Architecture"; they are not repeated here.}}

### The vehicle wiring schematic
A wiring schematic sits between the block diagram and the board schematic. The block diagram of `eng-method-101` shows blocks and interfaces: "RX —CRSF→ FC (UART1)". A board schematic in KiCad (`el-kicad`, "The KiCad cycle") is symbols, nets and an ERC check for one printed circuit board. The wiring schematic shows every wire of the vehicle, from a pad or pin of one block to a pad or pin of another, with its gauge or colour, its connector and everything placed in the line: a fuse, a capacitor, a current sensor. This is the document the capstone "Onboard electrical system, with calculations" asks for: "buses, BECs, capacitors, fuses, wire gauges". The block diagram tells you which subsystem failed; the wiring schematic tells you which wire to test for continuity.

Convention one: two kinds of line. Power and ground are a thick line labelled with the gauge and the branch's peak current from the power budget (`power-budget.csv`, columns `wire_awg` and `i_peak_a`); with these two numbers and the length you check the gauge by the rule of `el-wiring`: the drop across the power pair at peak current is at most 1 % of the pack voltage (a course guideline). A signal is a thin coloured line with an arrow from the transmitter to the receiver and a protocol label. This is the same split as on the architecture sheet, but a line is now one conductor, not an interface: on the wiring schematic the CRSF interface is four lines (5 V, ground, TX → RX, RX ← TX).

Convention two: the ends of a line are labelled the way they are labelled on the hardware. That is the pad name from the board's silkscreen or the contact number of a connector from the manufacturer's pinout; how to read a pinout is worked through in `f-fc-sensors`, "Worked example: reading a pinout". For Pixhawk-standard connectors the pinout is set by the DS-009 standard (it is among the sources of `el-kicad`), and a reference to it is enough on the schematic. UART pairs are labelled from each device's side: the flight controller's `UART2 TX` goes to the receiver's `RX`, and the crossover shows in the labels instead of being guessed (step 6 of the build in `el-wiring`: "TX → RX crossed over"). Which UART serves which device was decided earlier, when the ports were allocated (`bf-ports`, "A worked example: distributing 5 devices over 4 UARTs on an F405"); the schematic only records that decision.

Convention three: ground, and everything placed in a line. Ground is drawn on every line that needs it, not as one symbol for the whole sheet. On board, ground is wires and copper pours with resistance, and a shared stretch of power and signal ground adds the drop from the motor current to the signal (`el-power-design`, "Ground and ground loops"); where the power negative and the signal grounds meet is visible on the schematic only if the grounds are drawn. The capacitor on the ESC power pads, a fuse, a current sensor, a connector between frame parts: each is a separate element on its line. Whatever sits only in the bench harness (in the template, the 60 A fuse in the battery positive) is drawn dashed and marked: the schematic describes one configuration, and the bench differs from flight.

{{diagram:eng-wiring-schematic|A schematic fragment drawn by the three conventions: the battery to PDB power pair in thick lines with gauge and peak current, the bench fuse dashed, the receiver line as four wires, the signal ones with a TX → RX arrow and the protocol; six lines are six rows of the connection table.}}

Read a schematic by power first: from the battery along each thick line to each consumer, and every branch must match a branch of the power budget in voltage, converter and gauge. Then by signals: every arrow carries a protocol and a port that matches the board map. Keep the schematic in the repository as a source file (the file of the editor it was drawn in) next to the exported picture, by the engineering folder's rule "source files, not pictures". The corner of the sheet carries the date and the revision, and the revision matches the baseline tag (`eng-systems`, "Baseline, reviews and interfaces"): a schematic with no revision describes nobody knows which build.

### The connection and pinout table
The schematic is for the eye, the table is for checking. A row of the table is one conductor, and its columns are those of the `wiring.csv` template: `from`, `from_pin`, `to`, `to_pin`, `signal`, `protocol`, `voltage_v`, `wire_awg_or_colour`, `note`. The interface table of `eng-systems` (from → to, physical layer, protocol and speed, power, owner, test) is one level up: its row "receiver ↔ FC, CRSF" unfolds into four rows here. The source for `from_pin` is the board map of `f-fc-sensors` ("Step 3. What to write down: the board map"): the board's resource and what it is used for.

Six rows of the template, the same six lines as in the figure above:

| `from` | `from_pin` | `to` | `to_pin` | `signal` | `protocol` | `voltage_v` | `wire_awg_or_colour` |
|---|---|---|---|---|---|---|---|
| battery | XT60 + | PDB | VBAT | main power | - | 22.2 | 12 AWG |
| battery | XT60 - | PDB | GND | ground | - | 0 | 12 AWG |
| FC | UART2 TX | ELRS RX | RX | control link | CRSF 420 kbaud | 3.3 | white |
| FC | UART2 RX | ELRS RX | TX | control link telemetry | CRSF | 3.3 | yellow |
| FC | 5V pad | ELRS RX | VCC | power | - | 5.0 | red |
| FC | GND pad | ELRS RX | GND | ground | - | 0 | black |

Pins are written as on the schematic: the way they are labelled on the hardware. The UART crossover reads straight from the row: `TX` in `from_pin` against `RX` in `to_pin`, and a row where TX goes to TX shows as an error without a continuity test. A bundle of identical wires may be written as one row if the pins are listed with `/` in the same order on both sides: `UART4 TX/RX` → `RX/TX` in the template is two wires, `M1..M4` is four. The `voltage_v` column is the level on that line; comparing it with the device's datasheet catches 5 V fed into an input rated for 3.3 V.

The check rule: every line of the schematic is exactly one row of the table, and every row is a line of the schematic. The key of a row is its pair of ends (`from`, `from_pin`, `to`, `to_pin`), and it does not repeat. Two cross-checks go with the rule: every row of the interface table has rows for its signal, power and ground; the gauge of a power row matches the `wire_awg` of its branch in `power-budget.csv`. The reference table of `eng-systems` states the same rule for cables ("every cable on the diagram has a row"); here it goes down to the wire, because build errors live in wires: a forgotten ground, swapped TX and RX. The first cross-check finds a forgotten ground even when it is missing from the schematic too: an interface in the `eng-systems` table has power, so it must also have a ground row.

The table is written after the bill of materials has named the models: no model, no pinout; no pinout, no `from_pin`. That is why the worked example (`examples/capstone/worked/`) has no table yet: the `avionics` row of its BOM names a class of flight controller, not a model, and stage 9 says "not yet: `wiring.csv` needs the FC model". After assembly the table is closed by a continuity test, row by row: the ends of the row are connected, and there is no short to neighbouring pads (`el-wiring`, "Checking", item 3); the record of that check is a test protocol, which is part two of the module.

### The bill of materials (BOM)
The columns of the `bom.csv` template: `part`, `role`, `manufacturer`, `model`, `qty`, `unit_mass_g`, `unit_price`, `source`, `why`, `alternative_rejected`. The first half says what to buy: manufacturer, model, quantity, price. The second half says why: where the number came from (`source`: a datasheet, the `des-sizing` calculation, an estimate "weigh yours"), the reason for the choice and the alternative that was dropped. `f-components-choice` ("Step 2. Specification") asks for the model, mass, price and data source; the template adds the decision record, and `check_package.py` rejects a part with no reason and no alternative, because a choice with no alternative is not a choice. A price nobody quoted stays empty: the checker allows that, and an invented price is worse than an empty cell.

The BOM of the worked 17″ quadcopter (`examples/capstone/worked/bom.csv`, some of the columns; the last column is computed here):

| `part` | `model` | `qty` | `unit_mass_g` | `source` | row mass, g |
|---|---|---|---|---|---|
| payload | camera and gimbal (SOW) | 1 | 1000 | `des-sizing` statement of work | 1000 |
| motor | T-Motor MN4014 KV330 | 4 | 171 | MN4014 datasheet | 684 |
| propeller | 17x5.8 | 4 | 20 | estimate: weigh yours | 80 |
| esc | 6S ESC class >= 37.5 A continuous (model: datasheet needed) | 4 | 30 | estimate: weigh yours | 120 |
| battery | Molicel 6S3P INR-21700-P45B (18 cells) | 1 | 1386 | 18 × 70 g + 10 % | 1386 |
| avionics | H7 FC + GPS/compass + ELRS RX + VTX and camera | 1 | 250 | group assumption | 250 |
| frame | 17 inch quad frame (model: datasheet needed) | 1 | 773 | 0.18 × 4293 g | 773 |
| **total** | | | | | **4293** |

The column sums to the take-off mass of the `des-sizing` calculation, and that is no coincidence: there the frame is set as a fraction of the take-off mass, so the BOM and the mass budget are one equation, m = (payload + avionics + motors + battery) / (1 − f_frame) = 3520 / 0.82 = 4293 g (`worked/sizing.md`). If you change a mass in a row, rerun the calculation instead of editing one cell. The course sets the mass-budget margin twice: 10 % in `eng-systems`, and 15 % for props, hardware, wires and repairs in `f-components-choice`, "Step 6". The worked BOM has no margin, and `sizing.md` (item 4) shows the cost: with 10 % more mass the T/W drops from 2.05 to 1.82, below the requirement. The same item names what is in no row at all: connectors, main leads, ESC capacitors, the GPS mast. This is where the schematic and the connection table meet the BOM: every connector and every wire of a given gauge and length on the schematic is a BOM row or explicitly part of the margin.

A BOM has versions of two kinds. The first is the version of a part: a row names exactly one part that can be bought again, so `MN4014 KV330`, not `MN4014` (with another KV the same motor turns another prop at another current). The firmware version of the flight controller, ESC and receiver lives not in the BOM but in the configuration record (the `config/` folder of the engineering folder, with date and firmware version, `eng-method-101`); the BOM names the hardware. The second is the version of the file itself: the BOM lives in git and belongs to the baseline together with the requirements, the config and the FMEA (`eng-systems`). Replacing a part is a change that goes through the change process: the row is edited, the commit carries a reason (`eng-ci-configs`, "What to store"), and the calculation and the tests the part touches are run again. A row with "model: datasheet needed" is an open item, not a finished row: in the worked example the ESC, the flight controller and the frame are open in this way, and they are what holds up the connection table.

### Place in the system

- **Receives:** the block diagram with interfaces (`eng-method-101`, "2. Architecture") and the interface table (`eng-systems`); branches, currents and gauges (`el-power-design`, `power-budget.csv`); the pinout and the UART allocation (`f-fc-sensors`, `bf-ports`); the group masses (`des-sizing`).
- **Provides:** the schematic and the connection table to assembly and continuity testing (`el-wiring`); the BOM with versions to the baseline and the handover package (`eng-systems`); the row masses to the recalculation in `des-sizing`.
- **If you get this wrong:** a signal line has no ground of its own, neither on the schematic nor in the table → the signal returns through the power negative, and the drop from the motor current adds to the signal (`el-power-design`, "Ground and ground loops"). The BOM has no rows for connectors and wires and no margin → the weighed vehicle is heavier than calculated, and T/W falls below the requirement (in the worked example 10 % more mass gives 1.82 instead of 2.05, `examples/capstone/worked/sizing.md`).

## references
- KiCad — documentation | https://docs.kicad.org/ | primary | A
- Dronecode — Pixhawk Connector Standard (DS-009) | https://github.com/pixhawk/Pixhawk-Standards/blob/master/DS-009%20Pixhawk%20Connector%20Standard.pdf | primary | A
- NASA-STD-8739.4 — Crimping, Interconnecting Cables, Harnesses, and Wiring | https://standards.nasa.gov/standard/nasa/nasa-std-87394 | primary | A
- NASA — Systems Engineering Handbook, NASA/SP-2016-6105 Rev2 (NTRS) | https://ntrs.nasa.gov/citations/20170001761 | primary | A
