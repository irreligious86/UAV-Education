---
id: eng-docs
title: "Engineering documentation: schematics, tables, records, reports"
level: L3
readingTime: 40 min
firmware: any firmware
status: published
added: 2026-12-15
tags:
  - documentation
  - wiring schematic
  - pinout
  - BOM
  - test protocol
  - fault log
  - technical report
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
---

## summary
In `eng-systems` the build package takes one line: "Build: a BOM with versions, a wiring diagram, photos…". This module unfolds that line into documents from which another person can build and check the same vehicle. Part one covers the three build documents: the vehicle wiring schematic and its conventions, the connection and pinout table with its check rule "every line has a row", and the bill of materials (BOM) with its columns, versions and link to the mass budget. The examples are the templates in `examples/capstone/` and the worked 17″ quadcopter from `des-sizing` (`examples/capstone/worked/`). Part two covers the documents of checking: the test protocol and record with a verdict by the guard-band rule, the fault log with its statuses and its link to the FMEA, the technical report in which every number traces back to a protocol, a script or a log, and the revision line for a document that leaves git.

## theory
### Three documents of one vehicle
The block diagram already exists: in `eng-method-101` it is the "three layers on one sheet", where every data arrow carries its interface and port and every power arrow its current. It answers the question "what is connected to what, over which interface". The build documents answer the next question: which wire, from which pin to which, of what gauge, and which parts the whole thing is made of. The wiring schematic draws the wires, the connection table writes them down as rows, and the bill of materials lists the parts with their mass and the reason they were chosen. All three describe one build, so each is checked against the others.

{{lesson:eng-method-101|The three-layer block diagram (power, data, mechanics) and the rule "every arrow carries its interface, every power arrow its current" are in section "2. Architecture"; they are not repeated here.}}

### The vehicle wiring schematic
A wiring schematic sits between the block diagram and the board schematic. The block diagram of `eng-method-101` shows blocks and interfaces: "RX —CRSF→ FC (UART1)". A board schematic in KiCad (`el-kicad`, "The KiCad cycle") is symbols, nets and an ERC check for one printed circuit board. The wiring schematic shows every wire of the vehicle, from a pad or pin of one block to a pad or pin of another, with its gauge or colour, its connector and everything placed in the line: a fuse, a capacitor, a current sensor. This is the document the capstone "Onboard electrical system, with calculations" asks for: "buses, BECs, capacitors, fuses, wire gauges". The block diagram tells you which subsystem failed; the wiring schematic tells you which wire to test for continuity. How to read a board schematic, symbol by symbol and net by net, from the power input to the signals, is in `el-kicad`, "Reading a schematic before drawing one".

Convention one: two kinds of line. Power and ground are a thick line labelled with the gauge and the branch's peak current from the power budget (`power-budget.csv`, columns `wire_awg` and `i_peak_a`); with these two numbers and the length you check the gauge by the rule of `el-wiring`: the drop across the power pair at peak current is at most 1 % of the pack voltage (a course guideline). A signal is a thin coloured line with an arrow from the transmitter to the receiver and a protocol label. This is the same split as on the architecture sheet, but a line is now one conductor, not an interface: on the wiring schematic the CRSF interface is four lines (5 V, ground, TX → RX, RX ← TX).

Convention two: the ends of a line are labelled the way they are labelled on the hardware. That is the pad name from the board's silkscreen or the contact number of a connector from the manufacturer's pinout; how to read a pinout is worked through in `f-fc-sensors`, "Worked example: reading a pinout". For Pixhawk-standard connectors the pinout is set by the DS-009 standard (it is among the sources of `el-kicad`), and a reference to it is enough on the schematic. UART pairs are labelled from each device's side: the flight controller's `UART2 TX` goes to the receiver's `RX`, and the crossover shows in the labels instead of being guessed (step 6 of the build in `el-wiring`: "TX → RX crossed over"). Which UART serves which device was decided earlier, when the ports were allocated (`bf-ports`, "A worked example: distributing 5 devices over 4 UARTs on an F405"); the schematic only records that decision.

Convention three: ground, and everything placed in a line. Ground is drawn on every line that needs it, not as one symbol for the whole sheet. On board, ground is wires and copper pours with resistance, and a shared stretch of power and signal ground adds the drop from the motor current to the signal (`el-power-design`, "Ground and ground loops"); where the power negative and the signal grounds meet is visible on the schematic only if the grounds are drawn. The capacitor on the ESC power pads, a fuse, a current sensor, a connector between frame parts: each is a separate element on its line. Whatever sits only in the bench harness (in the template, the 60 A fuse in the battery positive) is drawn dashed and marked: the schematic describes one configuration, and the bench differs from flight.

{{diagram:eng-wiring-schematic|A schematic fragment drawn by the three conventions: the battery to PDB power pair in thick lines with gauge and peak current, the bench fuse dashed, the receiver line as four wires, the signal ones with a TX → RX arrow and the protocol; six lines are six rows of the connection table.}}

Read a schematic by power first: from the battery along each thick line to each consumer, and every branch must match a branch of the power budget in voltage, converter and gauge. Then by signals: every arrow carries a protocol and a port that matches the board map. Keep the schematic in the repository as a source file (the file of the editor it was drawn in) next to the exported picture, by the engineering folder's rule "source files, not pictures". The corner of the sheet carries the date and the revision, and the revision matches the baseline tag (`eng-systems`, "Baseline, reviews and interfaces"): a schematic with no revision describes nobody knows which build.

### The connection and pinout table
The schematic is for the eye, the table is for checking. A row of the table is one conductor, and its columns are those of the `wiring.csv` template:
- `from`
- `from_pin`
- `to`
- `to_pin`
- `signal`
- `protocol`
- `voltage_v`
- `wire_awg_or_colour`
- `note`
The interface table of `eng-systems` (from → to, physical layer, protocol and speed, power, owner, test) is one level up: its row "receiver ↔ FC, CRSF" unfolds into four rows here. The source for `from_pin` is the board map of `f-fc-sensors` ("Step 3. What to write down: the board map"): the board's resource and what it is used for.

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

The table is written after the bill of materials has named the models: no model, no pinout; no pinout, no `from_pin`. That is why the worked example (`examples/capstone/worked/`) has no table yet: the `avionics` row of its BOM names a class of flight controller, not a model, and stage 9 says "not yet: `wiring.csv` needs the FC model". After assembly the table is closed by a continuity test, row by row: the ends of the row are connected, and there is no short to neighbouring pads (`el-wiring`, "Checking", item 3); the record of that check is a test protocol (below, "The test protocol and the test record").

### The bill of materials (BOM)
The columns of the `bom.csv` template:
- `part`
- `role`
- `manufacturer`
- `model`
- `qty`
- `unit_mass_g`
- `unit_price`
- `source`
- `why`
- `alternative_rejected`
The first half says what to buy:
- manufacturer
- model
- quantity
- price
The second half says why: where the number came from (`source`: a datasheet, the `des-sizing` calculation, an estimate "weigh yours"), the reason for the choice and the alternative that was dropped. `f-components-choice` ("Step 2. Specification") asks for the model, mass, price and data source; the template adds the decision record, and `check_package.py` rejects a part with no reason and no alternative, because a choice with no alternative is not a choice. A price nobody quoted stays empty: the checker allows that, and an invented price is worse than an empty cell.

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

### The test protocol and the test record
A test in `tests.csv` is one row: `T-07,bench,pass,2026-12-05`. For that row to be checkable, a document stands behind it, and the document has two parts written at different times. The **protocol** is the plan before the run: what is checked, on what, with what instrument, what counts as a pass and when to stop. The **record** is what happened: the raw numbers, the comparison with the calculation, the verdict and who checked. The template `examples/capstone/test-protocol.md` keeps both parts in one file: the header down to the "Abort if" row is filled in before the run, "Result", "Verdict" and "Who checked" after it. A protocol with no record is a plan; a record with no protocol is a story fitted to the result.

The header fields:
- **Test id and requirement**: the test ID and the full wording of the requirement with its number. In T-07 that is `R-PWR-02`, a drop on the main lead of no more than 0.45 V at 80 A.
- **Vehicle, firmware, stage**: which unit (frame #3), which firmware version and target, which stage of the `eng-systems` test plan (analysis, SITL, bench, field). A result with no version belongs to nobody knows what.
- **Instruments**: the model, the range and the calibration date. The tolerance comes from the instrument's specification, and the uncertainty comes from the tolerance (below).
- **Conditions**: temperature, resting battery voltage, lead length and gauge, the connector: whatever changes the result.
- **Pass criterion**: the number and the moment of reading ("≤ 0.45 V at 80 A, read at 8 s of the step"), written before the run. A criterion invented afterwards is always met.
- **Abort conditions**: when the run is stopped and how: a lead or connector above 80 °C, a smell or smoke, a current above 85 A, a person in front of the bench; the load is cut at the load bank switch. Without this row the decision to stop is made at the moment when there is no time to think.

The record is a table of raw numbers (each current step, the drop, the lead temperature), a comparison with the calculation and a verdict. The comparison is not decoration: for T-07 the script `power_lab.py` gives 0.38 V, the measurement is 0.41 V, and the 8 % gap is explained with numbers: the connector pair (0.3 mΩ, 0.024 V at 80 A), which the calculation leaves out, and the lead warming to 50 °C (+12 % resistance). A gap with no explanation is an open question, and it goes into the fault log.

The verdict follows the guard-band rule of `eng-method-101` ("6. Uncertainty and the error budget"): for an "at most" requirement it is met if y + U ≤ L, not met if y − U > L, and not proven otherwise. U comes from the instrument tolerances. In T-07 the 0.42 V drop was read with a Fluke 115 on its 600.0 mV range, tolerance ±(0.5 % + 2 counts of the last digit), that is ±(2.1 + 0.2) = ±2.3 mV; the current is set through a shunt with a 0.5 % tolerance, and the drop is proportional to the current, so another ±2.1 mV (the error of the meter reading the shunt is neglected here). Both are type B with a uniform distribution: u = 2.3/√3 = 1.33 mV and 2.1/√3 = 1.21 mV, u_c = 1.80 mV, U = 2u_c = 3.6 mV. 0.420 + 0.004 = 0.424 V ≤ 0.45 V: **met**. The example shows where the risk really is: the instruments eat 0.004 V of the 0.03 V margin, and the conditions do not. The 7 % margin is below the 20 % that the design rule asks for, and at 60 °C ambient the drop would reach the limit. That is why a passed test still leaves the row `FL-02` in the fault log.

At the bottom of the record: who checked and when; if somebody else repeated the test, their name and date too. The record lives in the repository next to the log and the script that produced the numbers, under the baseline tag (`eng-systems`, "Baseline, reviews and interfaces"): a "pass" with no tag belongs to another version of the vehicle.

### The fault log
The fault log collects everything that went wrong from the first bench run to handover: a test that failed, a test that passed with a small margin, a screw that loosened after a drop, a gap with the calculation that nobody explained. A row is one fault, and the columns are those of the `fault-log.csv` template:
- `id`
- `date`
- `stage`
- `found_by`
- `symptom`
- `severity`
- `root_cause`
- `fmea`
- `action`
- `test`
- `status`
This is not the vehicle logbook of `ops-maintenance` ("Logbooks"): that one holds flight time, batteries and repairs; this one holds a fault as an engineering question with a cause, a fix and a check of the fix.

The status goes through four steps, and each one needs its own cells:

| `status` | What it means | What must be filled in |
|---|---|---|
| `open` | the fault is recorded, the cause is unknown | date, symptom, severity, FMEA row |
| `cause-found` | the cause is found and confirmed by a fact | plus `root_cause` |
| `fixed` | the fix is in | plus `action` and `test`, the test that will show the fix works |
| `verified` | the test after the fix passed | plus that test in `tests.csv` with the result `pass` |

Write `symptom` as an observation with a number ("RTL started after 2.4 s, `R-SAF-01` allows 1 s"), not as a diagnosis ("failsafe is broken"). `root_cause` is a fact found by a check, like the rows of the worked record in `diag-troubleshooting` ("A worked record of one case"): "the failsafe delay of the loaded preset was 2 s; nobody changed it after the preset". A guess in this cell moves the fault to `cause-found` too early. `severity` uses the same S scale of 1 to 10 as the FMEA of `eng-systems`, so that the fault and the FMEA row can be compared.

The link to the FMEA works both ways. If the fault fits an existing FMEA row, `fmea` holds its ID, and that is a sign that the row's O or D was underestimated: a fault the FMEA predicted happened anyway. The row is recalculated. If no row fits, write `new` and add a row: the FMEA missed a failure mode. A fault with no FMEA row and no `new` is an error that `check_package.py` catches. The course rule for serious faults is the same as in the FMEA: a row with S ≥ 9 is not closed without a repeat test, however obvious the fix.

The three template rows show three statuses:

| `id` | `symptom` (short) | `severity` | `fmea` | `status` |
|---|---|---|---|---|
| FL-01 | RTL after 2.4 s instead of 1 s | 9 | F-07 | `verified` by T-02 |
| FL-02 | 0.42 V drop at 80 A, 7 % margin instead of 20 % | 4 | new | `cause-found` |
| FL-03 | an arm clamp screw turned after a 0.5 m drop | 6 | new | `open` |

FL-01 is a fault of the row `F-07`, which `R-SAF-01` points at: the FMEA predicted it, so the detection (D) of `F-07` was rated too well. The fix in the log is a 0.8 s delay and the parameter file under the tag `cfg-v3`; recalculating D adds a second fix, a check of the failsafe delay after every preset load in the setup checklist. S = 9, so the row is closed only by the repeated T-02. The log lives until handover: it enters the technical report as the list of open faults (section 10), and faults found in the field are analysed in the format of `ops-field` ("Incident analysis format") and logged here as well.

### The technical report
The technical report is the handover document, template `examples/capstone/technical-report.md`: three to six pages, with one test: somebody who has never seen the vehicle repeats the build and the checks from the report and gets the same numbers. The ten sections of the template add up to four questions:
- **What and why** (sections 1–3): the vehicle and the mission, the mission in numbers with a link to `requirements.csv`, the architecture with three to five decisions and their cost.
- **How it was calculated and built** (4–6): the thrust and energy calculation, then the same number measured on the bench or from a log, and the difference with its reason; power and wiring (the budget, the connection table, what happens when the fuse and the connector fail); what departed from the schematic during the build and why, the firmware version and the configuration file.
- **What is proven** (7–8): the table of protocols (test ID, stage, requirement, verdict, link to the file); the compliance matrix with its verdicts and a paragraph on every "not met" and "not proven": the reason, the risk, and the test that would close it.
- **What is not allowed and what is left** (9–10): what was checked without propellers and in SITL before the first flight, what the first flight was limited to and what is still not allowed; open requirements, faults from the log and the next three steps.

The traceability rule: every number in the report traces back to a protocol, a script or a log under the baseline tag. "Hover time 28.8 min" with no reference is a claim; "28.8 min, `des-sizing` run T-01, tag `v0.3`" is a result. The writing rules are short: a number with its unit and uncertainty, a verdict as one of the three words, no "about" or "enough"; a table instead of a paragraph when there are more than three rows; the "What is left" section is never empty, because a report with nothing left open is usually a report that stopped looking.

The worked page is the compliance matrix of the 17″ quadcopter (`examples/capstone/worked/compliance-matrix.md`): 3 requirements met, 0 not met, 9 not proven. All three "met" are analyses (method A), because there is no hardware yet, and a requirement whose method includes T cannot be closed by its analysis alone. The most useful part of that page is not the score but the paragraphs under it: two "not proven" (`R-PRF-01` and `R-PWR-01`) are close to failing by the course's own numbers, and both have the same root: the BOM has no mass margin. That is how section 8 should work: it turns "not proven" into the next experiment.

### The revision of a document outside git
While a document lives in the repository, its version is the commit, and the version of the package is the baseline tag (`eng-systems`, "Baseline, reviews and interfaces"); how to store, review and roll back is covered in `eng-ci-configs` ("What to store", "Review", "Releases and rollback"), `tools-overview` ("Git for configs") and `eng-method-101` ("7. Change management"), and the path of a change in `eng-systems` ("Change process"). A separate revision line is needed only when a document leaves git: a PDF of the report, a printed schematic on the bench, a protocol sent to a customer.

Such a document carries a revision line on every page: the project, the document ID, the revision = the tag or the short commit hash, the export date, the status (`draft` or `released`): `project-01 · technical-report · v0.3 (a1b2c3d) · 2026-12-15 · draft`. The revision is in the file name too. When the document changes, it is exported again with a new revision; nobody edits the PDF by hand. A printout with no revision line is no good as evidence: it cannot tell you which build it describes.

### Place in the system

- **Receives:** the block diagram with interfaces (`eng-method-101`, "2. Architecture") and the interface table (`eng-systems`); branches, currents and gauges (`el-power-design`, `power-budget.csv`); the pinout and the UART allocation (`f-fc-sensors`, `bf-ports`); the group masses (`des-sizing`); the test plan, the FMEA and the decision rule y ± U (`eng-systems`, `eng-method-101`, "6. Uncertainty and the error budget").
- **Provides:** the schematic and the connection table to assembly and continuity testing (`el-wiring`); the BOM with versions to the baseline and the handover package (`eng-systems`); the row masses to the recalculation in `des-sizing`; protocols with verdicts to the compliance matrix; faults with new rows to the FMEA; the report to the handover of the capstone `cap-end-to-end`.
- **If you get this wrong:** a signal line has no ground of its own, neither on the schematic nor in the table → the signal returns through the power negative, and the drop from the motor current adds to the signal (`el-power-design`, "Ground and ground loops"). The BOM has no rows for connectors and wires and no margin → the weighed vehicle is heavier than calculated, and T/W falls below the requirement (in the worked example 10 % more mass gives 1.82 instead of 2.05, `examples/capstone/worked/sizing.md`). The verdict is set from the reading with no U → the report says "met" where the interval crosses the limit, and the first run in other conditions (heat, another unit) fails.

## practice
> **Lab card**
> - **Goal:** write a test protocol and record with a verdict by the guard-band rule, start a fault log and check it with the script, build sections 7–8 of the technical report and a revision line for export
> - **Equipment and software:** Python 3 and the `examples/capstone/` folder; no hardware needed (your own bench and multimeter are optional, for your own protocol)
> - **Input data:** the raw data of test T-06 in step 1; the templates `test-protocol.md`, `fault-log.csv`, `tests.csv`, `technical-report.md`; the worked example `examples/capstone/worked/` (`tests.csv`, `compliance-matrix.md`)
> - **Steps:** 1, the protocol and record of T-06 from the data; 2, two fault log rows and `check_package.py`; 3, sections 7 and 8 of the report for the worked 17″; 4, a revision line for export
> - **Expected result:** a T-06 protocol file with the verdict "not proven"; a fault log on which the script first finds two errors and, after the fix, none; sections 7–8 with the score 3 / 0 / 9; a revision line in the file name and in the footer
> - **Pass criteria:** step 1: U ≈ 0.030 V, y − U ≈ 4.84 V < 4.85 V, verdict "not proven"; step 2: the script's output matches the reference, after the fix `0 problem(s)`; step 3: 12 rows in the protocol table and 3 / 0 / 9 in the summary; in full in the "Self-check" at the end
> - **Typical errors:** the pass criterion added after the run; the verdict "met" because 4.87 > 4.85, with no U; the status `cause-found` with a guess instead of a cause; `verified` by a test that is not in `tests.csv`
> - **Safety:** on paper there are no risks. On your own bench: no propellers, a fuse in the battery positive, and the abort conditions in the protocol before the first power-on; the load is cut with the switch, not by pulling a connector under current

### Step 1. The protocol and record from the data
The template requirement `R-PWR-01`: the 5 V branch stays within 4.85–5.25 V at a peak load of 1.4 A. Test T-06, bench. Raw data: a Fluke 115 on its 6.000 V range (tolerance ±(0.5 % + 2 counts of the last digit), last digit 0.001 V), a 1.4 A load from an electronic load, read 30 s after switching on: 4.87 V.

Copy `test-protocol.md` to `T-06.md` and fill in the header the way it is filled in before the run:
- the requirement
- the instrument with its range
- the conditions
- the pass criterion ("4.85 V ≤ U5V ≤ 5.25 V at 1.4 A, read at 30 s")
- the abort conditions (the converter overheating, the voltage above 5.5 V to protect the consumers, a smell)
Then the record: the table of readings and the verdict with the calculation of U. The tolerance a = 0.005 × 4.87 + 0.002 = 0.0264 V, u = a/√3 = 0.0152 V, U = 2u = 0.030 V. The lower limit: y − U = 4.840 V < 4.85 V, y + U = 4.900 V ≥ 4.85 V: **not proven**. The reading is above the limit, but the interval crosses it. Write down what would close the verdict, an instrument with a smaller tolerance on this range or margin in the design (the converter set higher), and open a fault log row for it.

### Step 2. The fault log and the script check
Copy the `examples/capstone/` folder to a working one (for example `~/lab-docs`) and append two rows to `fault-log.csv`; somebody logged them after the bench and the field:

```
FL-04,2026-12-07,field,pilot,"OSD showed 0 % battery for 3 s after a full-throttle punch-out",5,,new,,,cause-found
FL-05,2026-12-07,bench,T-06,"5 V rail at 4.80 V with the VTX at full power",7,"VTX peak current above the 5 V converter rating",new,"VTX moved to the 12 V branch",T-13,verified
```
**Where to type this.** Not in a terminal: these are two rows of a CSV table. First copy the folder, from the root of the course repository: `cp -r examples/capstone ~/lab-docs`. Open `fault-log.csv` in the copy with a plain-text editor such as VS Code or Notepad++, not with Excel, which may rewrite the quotes and dates, and paste the two rows at the end, each on its own line. The cells follow the header in the first line of the file: `id`, `date`, `stage`, `found_by`, `symptom`, `severity`, `root_cause`, `fmea`, `action`, `test`, `status`; two commas in a row mean an empty cell. `check_package.py` lies in the same folder and needs only Python 3, no packages. Open a terminal in that folder (`cd ~/lab-docs`) and run the command below; on Windows type `py` instead of `python3` and the path of your folder instead of `~/lab-docs`. Before the two rows are added the script prints `0 problem(s)`.

Run `python3 check_package.py ~/lab-docs` and find both errors yourself before you read the output. Then fix them honestly, not just so that the script goes quiet: FL-04 has no cause, so its status is `open`; T-13 has not run yet for FL-05, so its status is `fixed` until T-13 has run and is in `tests.csv` with its result. Run the script again.

### Step 3. Sections 7 and 8 of the report
For the worked 17″ quadcopter, write two sections by the `technical-report.md` template. Section 7 is the protocol table: a row for each test in `worked/tests.csv` (ID, stage, requirement, verdict or "not run", a link to the protocol file if there is one in `worked/protocols/`). Section 8 is the summary of verdicts from `worked/compliance-matrix.md` and a paragraph on each of the two "not proven" closest to failing (`R-PRF-01`, `R-PWR-01`): the reason, the risk, the test that would close it. Every number gets a reference to the file it was taken from.

### Step 4. The revision line
Export section 8 to PDF or print it, and put a revision line in the footer and in the file name:
- the project
- the document ID
- the tag or commit hash
- the date
- the status
Change one cell in the source and check that the new export got a new revision.

### What you should end up with
- A T-06 protocol in which the criterion and the abort conditions are written before the number, and the verdict "not proven" stands with the calculation of U and with what would close it.
- A fault log in which every status has its own cells and every fault has an FMEA row or `new`.
- Sections 7–8 in which the score of verdicts matches the compliance matrix and every "not proven" is turned into the next test.

The reference output of step 2 before the fix (exit code 1):

```
  fault FL-04: status «cause-found» with no root cause
  fault FL-05: verified by T-13, which is not in tests.csv
/home/you/lab-docs: 2 problem(s)
```
**What this block is.** What the script prints for the two rows of step 2, to compare with your own run. Each indented line is one problem: the row it is in and what does not add up. The last line names the checked folder and the number of problems; `/home/you/lab-docs` is an example, and your run shows your own path. The exit code is the number a program hands back to the terminal when it ends: here 0 means no problems and 1 means there are some. On Linux or macOS, `echo $?` right after the run prints it.

After the fix the script prints `0 problem(s)` and returns code 0.

Self-check: the lab is done when the T-06 protocol gives U ≈ 0.030 V and the verdict "not proven" (y − U ≈ 4.84 V below 4.85 V with a reading of 4.87 V) with a note of what would close it; on the log with the two new rows `check_package.py` prints exactly the two errors of the reference and code 1, and after the status fix (FL-04 → `open`, FL-05 → `fixed`) it prints `0 problem(s)` and code 0; section 7 holds 12 rows from `worked/tests.csv`, and section 8 the summary 3 met / 0 not met / 9 not proven and the paragraphs on `R-PRF-01` and `R-PWR-01`; the export carries a revision line, and after an edit of the source the new export has a different revision.

## diagnostics
- **Symptom:** the test "passed", but nobody remembers what the criterion was
  - Possible cause: the criterion was written after the run or not at all.
  - What to do: the protocol header down to the "Abort if" row is filled in before power-on; the criterion has a number and a moment of reading.
- **Symptom:** the reading is above the limit, and the verdict is "not proven"
  - Possible cause: that is how it should be: the interval y ± U crosses the limit.
  - What to do: an instrument with a smaller tolerance on the range you need, repeated readings (type A) or margin in the design; do not round the verdict up to "met".
- **Symptom:** the run was stopped late: a lead or connector overheated
  - Possible cause: the protocol has no abort conditions, and the decision was made on the fly.
  - What to do: an "Abort if" row with numbers (temperature, current, voltage) and the way to cut the load, before the first power-on.
- **Symptom:** the fault log is all `cause-found`, and nothing closes
  - Possible cause: `root_cause` holds guesses, and the faults have no fix and no test.
  - What to do: a cause is only the fact found by a check; every `fixed` has a test, every `verified` has a test in `tests.csv` with `pass`.
- **Symptom:** a fault came back although the FMEA "had it covered"
  - Possible cause: the FMEA row was not recalculated after the fault: O or D is underestimated.
  - What to do: the `fmea` link in the log; for every fault on an existing row, recalculate O or D and add a fix.
- **Symptom:** nobody can repeat the numbers from the report
  - Possible cause: the numbers have no reference to a protocol, script or log and no baseline tag.
  - What to do: the traceability rule, a file and a tag for every number; the check is that somebody who never saw the vehicle reads the report.
- **Symptom:** a printed schematic hangs on the bench, and the repository has another one
  - Possible cause: the export has no revision line.
  - What to do: the revision (tag or hash, date, status) on every page and in the file name; remove the old printouts.

## references
- KiCad — documentation | https://docs.kicad.org/ | primary | A
- Dronecode — Pixhawk Connector Standard (DS-009) | https://github.com/pixhawk/Pixhawk-Standards/blob/master/DS-009%20Pixhawk%20Connector%20Standard.pdf | primary | A
- NASA-STD-8739.4 — Crimping, Interconnecting Cables, Harnesses, and Wiring | https://standards.nasa.gov/standard/nasa/nasa-std-87394 | primary | A
- NASA — Systems Engineering Handbook, NASA/SP-2016-6105 Rev2 (NTRS) | https://ntrs.nasa.gov/citations/20170001761 | primary | A
- NASA Systems Engineering Handbook, §5.3 Product Verification (verification procedures and reports) | https://www.nasa.gov/seh/5-3-product-verification | primary | A
- JCGM 100:2008 — Evaluation of measurement data: Guide to the expression of uncertainty in measurement (GUM) | https://www.bipm.org/documents/20126/2071204/JCGM_100_2008_E.pdf | primary | A
- JCGM 106:2012 — The role of measurement uncertainty in conformity assessment (guard bands) | https://www.bipm.org/documents/20126/2071204/JCGM_106_2012_E.pdf | primary | A
- Fluke 115 — specifications (DC mV and DC V accuracy ±(0.5 % + 2); accessed 2026-12-15) | https://www.fluke.com/en-ie/product/electrical-testing/digital-multimeters/fluke-115 | primary | A

## checklist
- The wiring schematic is drawn by the three conventions and carries a date and a revision
- The connection table has exactly one row for every line of the schematic, and every interface has a ground row
- Every BOM part has a model, mass, source, reason and rejected alternative
- The protocol has its pass criterion and abort conditions written before the run
- The verdict follows the guard-band rule, with U from the instrument tolerances
- In the fault log every status has its own cells and every fault has an FMEA row or `new`; a fault with S ≥ 9 is closed by a repeat test
- `check_package.py` prints `0 problem(s)`
- Every number of the technical report traces back to a protocol, a script or a log under a tag
- An exported document carries a revision line on every page and in its file name
