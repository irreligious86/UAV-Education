# Week 3 gap analysis (slot 57)

Maps the topics of `archive/plans-2026-12/DEV-PLAN-4W.md`, "Week 3, Stage 3: engineering practice" (slots 58 to 81), onto the
176 existing lessons, so that week 3 writes only what is missing. Source of the topic list: the slot
descriptions and the brief, `docs/reviews/2026-12-03/02-audit-and-development-brief.ru.md`, sections 3.2 to 3.6
and the navigation list.

Method. Russian sources (`content/`) and English mirrors (`i18n/en/content/`) were searched with grep for the
Russian and English terms. The sections named below were then read in the English mirror. The mirrors have the
same number of `###` headings as the Russian sources for all 24 modules cited, so every heading named here has
a Russian counterpart at the same position. Headings are quoted in English.

Decisions: **COVERED** (theory plus numbers, and a lab or task where stated), **ADD** (a section in an existing
module), **NEW** (belongs in a new module). A passing mention was not counted as coverage.

## 1. Summary

| Topic | Sub-topics | COVERED | ADD | NEW |
|---|---|---|---|---|
| A. End-to-end project | 6 | 2 | 4 | 0 |
| B. Engineering documentation | 9 | 3 | 0 | 6 |
| C. Electronics | 12 | 6 | 3 | 3 |
| D. Hardware diagnostics | 10 | 8 | 1 | 1 |
| E. Reliability | 6 | 2 | 4 | 0 |
| F. Navigation accuracy | 7 | 3 | 4 | 0 |
| **Total** | **50** | **24** | **16** | **10** |

About half of the brief's list is already in the course with numbers and labs. The 10 NEW sub-topics fall
into two modules. The four ADD rows of topic A do not go into a lesson: their home is a capstone entry and
the `examples/capstone/` folder, which do not exist yet.

### New modules: 2 of the 4 allowed

| Id | Section, track | Title | Sub-topics |
|---|---|---|---|
| `eng-docs` | `companion`, `engineer` | Engineering documentation: diagrams, tables, records, reports | B1, B3 to B7 |
| `el-bench-power` | `electronics`, same | Power bench tests: lab supply, electronic load, thermal | C5, C8, C9, D4 |

**`eng-docs`** (L3, placed before `eng-systems`; prerequisites `eng-method-101`, `el-power-design`).
Why a module and not a section: six document types need a definition, a worked example and a lab, about
25 paragraphs in total. `eng-systems` already runs to 370 lines at L4 and lists these documents in one line
each ("Build: a BOM with versions, a wiring diagram, photos"). `cap-electronics` asks for a power schematic
at L2, before any lesson teaches how to draw one. Learning objectives:

1. Draw a vehicle wiring schematic and keep a connection and pinout table and a BOM consistent with it.
2. Write a bench test protocol and a test record (instruments, pass criteria, abort conditions, verdict) and
   keep a fault log whose entries link to FMEA rows.
3. Write a technical report in which every number traces to a log, a script and a baseline tag.

**`el-bench-power`** (L2, placed after `el-measure`; prerequisites `el-power-design`, `el-measure`).
Why a module and not a section: "electronic load" appears three times in the whole course, each time as an
item in an equipment list; a lab supply is used in one step (`el-wiring`, step 3b); thermal resistance and
junction temperature appear in no electronics module. `el-measure` (286 lines) is about the multimeter, the
oscilloscope and the logic analyzer and has six lab steps already; `el-power-design` (317 lines) is the design
calculation. The same module carries the controlled-load part of topic D, so slots 68, 71 and 72 feed one
lesson. Learning objectives:

1. Use a lab supply (constant voltage, constant current, current limit) for a first power-up and a DC
   electronic load to measure regulation, ripple and sag against current.
2. Estimate component temperature from dissipated power and thermal resistance and apply derating.
3. Measure temperature rise under load, compare it with the estimate and decide by the guard-band rule of
   `eng-method-101`.

Not a module: the end-to-end project. It is a capstone (proposed id `cap-end-to-end`, next to
`cap-4-firmwares` in `capstoneElective` of `data/curriculum.json`) with files in `examples/capstone/`.

### The three biggest gaps

1. **Bench instruments and thermal calculation.** No lab with an electronic load or a lab supply, and no
   thermal calculation anywhere: `el-power-design` computes 17 W in an LDO and up to 19 W in a worn connector
   but never turns watts into a temperature or a limit.
2. **Documents as artifacts.** "Technical report", "test protocol" and "fault log" give zero hits as terms in
   both languages. The course says what a test record must contain (`eng-systems`) but has no template, no
   worked example and no `examples/capstone/` folder. The 16-stage cycle exists only as separate track
   capstones.
3. **Fault tree analysis and the navigation error budget.** FTA gives zero hits in the lessons; single point
   of failure is one sentence in `el-redundancy`. In navigation, `est-gnss` lists error sources as a table of
   ranges, but nothing combines them into a budget, for standalone GNSS or for RTK.

## 2. Tables by topic

Columns: sub-topic, decision, where (module, section heading), what to add, size (par. = paragraphs).
Evidence, quotes and labs are in the notes under each table. Where a note says "script", the addition
includes extending the lesson's existing script; that is not repeated in the size column.

### A. End-to-end engineering project (slots 58 to 62)

| # | Sub-topic | Decision | Where | What to add | Size |
|---|---|---|---|---|---|
| A1 | 16 stages, artifact per stage | ADD | capstone `cap-end-to-end` (new) | stage table, rubric | 12 par. + table |
| A2 | Requirement traceability | COVERED | `eng-systems`, "Verification and validation" | cross-link only | 0 |
| A3 | Six templates | ADD | `examples/capstone/` (new folder) | six template files | 6 files |
| A4 | Example: propulsion, energy | COVERED | `des-sizing`, "Step 3. Output (a real run)" | reuse vehicle | 2 par. |
| A5 | Example: bench test protocols | ADD | `examples/capstone/` | 3 filled protocols | 3 files |
| A6 | Example: compliance matrix | ADD | `examples/capstone/`, project page | filled matrix | 4 par. + table |

Notes.

- **A1.** The stages are listed in the brief, section 3.2. Nothing in the course walks all of them on one
  vehicle. Existing capstones cover slices: `cap-designer` ("Аппарат под ТЗ": requirements in numbers, sizing
  script, stand data, comparison with a measurement), `cap-electronics` (power schematic, branch currents,
  ripple measurement, link budget), `cap-foundation` (build passport). The specification should point at
  these instead of repeating them and should say which of their deliverables count toward which stage. Stage
  map for slot 58:

| Stage (brief 3.2) | Existing home | Artifact |
|---|---|---|
| 1 Statement of work | `des-sizing`, "Requirements in numbers" | mission in numbers |
| 2 Architecture | `eng-systems`, "Architecture and interfaces" | block diagram, ADRs |
| 3 Requirements | `eng-systems`, "Requirements" | requirements table with IDs |
| 4 Component choice | `f-components-choice`, steps 0 to 6 | BOM |
| 5 Propulsion calculation | `des-sizing`, "Hover power: momentum theory and FM" | sizing script output |
| 6 Energy calculation | `des-sizing`, "Energy: Wh/kg, depth of discharge, reserve" | energy budget |
| 7 Power design | `el-power-design`, "Load map" to "Wire gauges" | power tree, power budget |
| 8 Electrical schematic | `eng-docs` (new) | wiring schematic |
| 9 Controller and peripherals | `f-fc-sensors`, `el-peripherals` | pinout and connection table |
| 10 Assembly | `el-wiring`, "5″ build order: steps and checks" | build record |
| 11 Bench checks | `el-measure`, `el-bench-power` (new) | bench test protocols |
| 12 Software setup | the "setup from scratch" lesson of the firmware | tagged config |
| 13 Telemetry analysis | `ap-logs`, "Order of analysis" (or `bf-blackbox`) | log report |
| 14 Simulation and lab tests | `ap-sitl`, "What SITL proves, and what needs a bench..." | test records |
| 15 Compliance check | `eng-systems`, traceability matrix; `eng-method-101`, section 6 | compliance matrix |
| 16 Documentation | `eng-systems`, "Documentation you can hand over" | package, technical report |

- **A2.** `eng-systems`, "Verification and validation": "The traceability matrix: requirement ↔ test ↔
  result. Empty cells are open requirements". Practised in "Step 4. A script: requirements linter, matrix and
  FMEA ranking" (`trace_lab.py`, exit code 1 on a hole) and in the worked example "requirement, test,
  traceability". Also `eng-method-101`, "Traceability", and the last criterion of four track capstones
  ("Каждое требование прослеживается до теста или измерения").
- **A3.** Formats are described in prose (`eng-systems`, "Reference: the package artifacts and how to check
  them"; `eng-method-101`, "4. Documentation and the change log" with a folder tree) but there are no files
  to copy. Requirements: reuse the CSV columns of `trace_lab.py`. Power budget: reuse the branch table of
  `power_lab.py` in `el-power-design`. BOM, wiring table, test protocol and technical report are new. The
  same files serve `eng-docs`, so write them once.
- **A4.** `des-sizing` already holds a worked vehicle with a reproducible script: the self-check quotes
  "convergence in three iterations, mass 3.0 → 3.73 → 4.29 kg; the 17″ quad at 28.8 min and T/W 2.05", and
  "Moving to real hardware" compares hover power from a log with the prediction within ±15 %. Use this
  vehicle as the reference example. Slot 60 then writes requirements, architecture and component choice and
  links the calculation.
- **A5, A6.** The method is covered (A2); the filled example is not. The compliance matrix is the traceability
  matrix with a verdict column; use the three-way verdict of `eng-method-101`, section 6 ("met", "not met",
  "not proven").

Cross-link, do not rewrite: `data/qualifications.json` (`package`, `levels`, `gates`) already defines what a
submitted package must contain and how it is scored; the new capstone should reuse `package` unchanged.

### B. Engineering documentation (slots 63 to 65)

| # | Sub-topic | Decision | Where | What to add | Size |
|---|---|---|---|---|---|
| B1 | Schematics | NEW | `eng-docs` | vehicle wiring schematic, conventions | 5 par. + figure |
| B2 | Block diagrams | COVERED | `eng-method-101`, "2. Architecture" | cross-link only | 0 |
| B3 | Connection and pinout tables | NEW | `eng-docs` | wire-level table, check rule | 4 par. + table |
| B4 | BOM | NEW | `eng-docs` | columns, versions, link to mass budget | 3 par. + table |
| B5 | Bench test protocols | NEW | `eng-docs` | protocol and record structure | 5 par. + example |
| B6 | Fault logs | NEW | `eng-docs` | log fields, link to FMEA row | 3 par. + table |
| B7 | Technical reports | NEW | `eng-docs` | structure, worked page | 5 par. |
| B8 | Document versioning | COVERED | `eng-systems`, "Baseline, reviews and interfaces" | cross-link only | 0 |
| B9 | Git and change control | COVERED | `eng-ci-configs`, "What to store" | cross-link only | 0 |

Notes.

- **B1.** `el-kicad`, "The KiCad cycle" and "Step 2. Schematic and ERC", teach drawing a schematic for a PCB.
  Nothing teaches the wiring schematic of a whole vehicle or how to read one. `cap-electronics` requires it.
- **B2.** `eng-method-101`, "2. Architecture": "three layers on one sheet" (power, data, mechanics), with the
  diagram `eng-architecture-layers`; lab "Step 3. Architecture" and the self-check "every arrow is labeled
  with its interface, and the power arrows with their current". Also `eng-systems`, "Architecture and
  interfaces", and the power tree in `el-power-design`, "Load map".
- **B3.** Partial today. `eng-systems` defines one row of an interface table ("from → to, physical layer...,
  protocol and speed..., power..., owner, test"); `f-fc-sensors` has "Worked example: reading a pinout" and
  "Step 3. What to write down: the board map"; `bf-ports` distributes five devices over four UARTs. Missing:
  the wire-level table (connector, pin, colour, signal, from, to) and the rule that every wire on the
  schematic has a row. `eng-docs` should link to these three, not repeat them.
- **B4.** Mentions only: `eng-systems` ("a BOM with versions"), `el-kicad` (BOM as a fab output file),
  `f-components-choice`, "Step 2. Specification".
- **B5.** `eng-systems` states the content of a record ("a record with the date, the config (a tag!), the log
  and the verdict") and the lab card standard gives labs their structure, but there is no protocol document:
  purpose, set-up, instruments with accuracy, steps, pass criteria, abort conditions, raw data, verdict.
- **B6.** Related material to link: `diag-troubleshooting`, "A worked record of one case" (check, fact,
  conclusion table) and `troubleshooting.md`; `ops-maintenance`, "Logbooks" (repairs and replacements);
  `ops-field`, "Incident analysis format". None is a fault log with an ID, status, root cause and FMEA link.
- **B7.** No material.
- **B8.** `eng-systems`: "a baseline is a git tag under which all the artifacts of the package live, not just
  the firmware"; ADR statuses ("superseded with a link to the new ADR"); practised in "Step 5. Package and
  handover". `eng-docs` needs at most two paragraphs on a revision line for documents exported out of git.
- **B9.** `eng-ci-configs`, "What to store" ("one commit is one change with a reason"), "Review", "Releases
  and rollback"; `tools-overview`, "Git for configs", lab "Step 2. First commit"; `eng-method-101`,
  "7. Change management"; `eng-systems`, "Change process". Labs exist in all four.

### C. Electronics (slots 66 to 70)

| # | Sub-topic | Decision | Where | What to add | Size |
|---|---|---|---|---|---|
| C1 | Reverse-polarity protection | ADD | `el-power-design`, "Protection" | P-MOSFET circuit, gate limit | 3 par. |
| C2 | Over-voltage protection | ADD | `el-power-design`, "Protection" | TVS choice, one script block | 5 par. |
| C3 | Short-circuit protection | COVERED | `el-power-design`, "Protection" | cross-link only | 0 |
| C4 | Linear regulators vs DC-DC | COVERED | `el-power-design`, "Linear vs switching BEC" | cross-link only | 0 |
| C5 | Thermal calculation | NEW | `el-bench-power` | thermal resistance, derating | 7 par. + calc |
| C6 | Supply filtering and ripple | COVERED | `el-power-design`, "Ripple and the capacitor" | cross-link only | 0 |
| C7 | Oscilloscope lab | COVERED | `el-measure`, "Oscilloscope", steps 2 to 4 | cross-link only | 0 |
| C8 | Electronic-load lab | NEW | `el-bench-power` | load modes, BEC and battery tests | 5 par. + lab |
| C9 | Lab power supply lab | NEW | `el-bench-power` | CV/CC, current limit, first power-up | 4 par. + lab |
| C10 | Connectors, contact quality | COVERED | `el-wiring`, "The contact..." | cross-link only | 0 |
| C11 | Assembly quality | COVERED | `el-wiring`, "Checking" | cross-link only | 0 |
| C12 | Components by ratings | ADD | `el-power-design`, new reference section | margins table | 3 par. + table |

Notes.

- **C1.** Present as one bullet with numbers ("On a 2 A branch a Schottky with a 0.4 V drop dissipates 0.8 W,
  a 10 mΩ MOSFET 0.04 W") and script block 6 of `power_lab.py`. The text limits the MOSFET to "low-voltage
  branches" and stops there. Add the circuit and the gate-voltage limit that makes it unsafe on a 6S bus
  without a clamp. No hardware lab; a calculation task is enough.
- **C2.** Not covered. The only TVS in the course is a part on the INA226 board (`el-kicad`). Voltage spikes
  are treated through the bus capacitor ("U = L·dI/dt", 50 V capacitor on 6S), which stays as is. Add: TVS
  stand-off and clamp voltage against the absolute maximum input of the BEC.
- **C3.** `el-power-design`, "Protection": fuse "≥ 1.33 × the branch's maximum continuous current", DC voltage
  and interrupting rating, smoke stopper; `el-redundancy`, "Powering a heavy aircraft" (fuse per battery and
  branch, with the Littelfuse source). Practised: first power-up through a smoke stopper and the continuity
  check in `el-power-design`, "Moving to real hardware", item 2; `diag-troubleshooting`, "Tree 4".
- **C4.** "from 6S (25 V) to 5 V at 0.5 A it dissipates 10 W"; script output "LDO instead from 25.2 V: 17.0 W
  of heat (buck loss 0.57 W)"; lab "Step 2. Choosing BECs and wire gauges".
- **C5.** Not covered: no thermal resistance, junction temperature or derating in any electronics module
  (grep hits are in `comp-raspberry` and `comp-jetson-nano`, about heatsinks). The inputs already exist in
  watts, so the new text can start from the 17 W LDO and the connector heat column.
- **C6.** "Ripple and the capacitor" (spike orders of magnitude, capacitor table by class), "LC filter for
  video" ("For 22 µH and 470 µF, f₀ = 1565 Hz", resonance and ESR trade-off). Measured in `el-measure`,
  "Step 3. BEC ripple", with the criterion "5 V ripple < 100 mV p-p".
- **C7.** `el-measure`: timebase and coupling settings, "t_r ≈ 0.35 / BW", probe ground loop, aliasing
  ("24 kHz ESC ripple is drawn as 4 kHz"); lab steps "Sag under load", "BEC ripple", "DShot and UART with
  the analyzer".
- **C8, C9.** `f-electricity-101` lists "an electronic load or a power resistor" as equipment; `el-wiring`,
  "Step 3b", uses "a bench power supply in current-limit mode at 5 A"; `el-kicad`, step 5, powers a new board
  from one. No lesson explains either instrument.
- **C10.** `el-wiring`: "A bad solder joint or an old connector is 1–5 mΩ instead of a fraction of a mΩ";
  "Crimping versus soldering"; "Connectors". `el-power-design`: connector table from the Amass datasheets
  with heat at 0.3, 1 and 3 mΩ. Lab: `el-wiring`, "Step 3b. Connection resistance by the voltage-drop
  method", pass criterion "less than 5 mV across the joint at 5 A".
- **C11.** `el-wiring`, "Checking" (visual, mechanical, electrical, under load, vibration test) and "5″ build
  order: steps and checks" (nine steps, each closed by a check); lab steps 1 to 4.
- **C12.** The margins exist but are scattered: BEC "≥ 1.5 × the branch's peak total", fuse 1.33 ×, capacitor
  voltage 1.98 × full charge (`el-power-design`); ESC "≥ 1.3 × the maximum motor current"
  (`f-components-choice`); battery rules (`el-battery-packs`, `f-power`). Add one reference table that
  collects them with their source and conditions, plus the difference between absolute maximum and
  recommended operating values in a datasheet. Temperature derating goes to C5.

Already covered and outside the slot list, link only: EMC (`el-emi`), PCB design (`el-kicad`).

### D. Hardware diagnostics (slots 71 to 74)

| # | Sub-topic | Decision | Where | What to add | Size |
|---|---|---|---|---|---|
| D1 | Supply under load | COVERED | `el-measure`, "Step 2. Sag under load" | link to `el-bench-power` | 0 |
| D2 | Current measurement | COVERED | `el-measure`, "Current sensors: shunt and Hall" | cross-link only | 0 |
| D3 | Voltage sag | COVERED | `el-power-design`, "Sag and internal resistance" | cross-link only | 0 |
| D4 | Component temperature | NEW | `el-bench-power` | method, limits by component, lab | 5 par. + lab |
| D5 | Vibration analysis | COVERED | `ap-logs`, "Step 1. Script: vibration and clipping..." | cross-link only | 0 |
| D6 | Sensor checks | COVERED | `est-sensors`, practice steps 1 to 4 | cross-link only | 0 |
| D7 | Connection faults | COVERED | `el-wiring`, "Step 3b..." | cross-link only | 0 |
| D8 | Assembly quality control | COVERED | `el-wiring`, "5″ build order: steps and checks" | see E3 | 0 |
| D9 | Safe fault-finding method | COVERED | `diag-troubleshooting`, "Troubleshooting rules" | cross-link only | 0 |
| D10 | Simulation vs bench | ADD | `ap-sitl`, practice | one comparison step and table | 4 par. + task |

Notes.

- **D1, D3.** `el-power-design`: "U = E − I·R_int... at 60 A the sag is 1.8–3.6 V" and the consequence ("the
  BEC on the flight controller gets an input voltage below its threshold"); `f-power`, "Sag and internal
  resistance in numbers"; `f-electricity-101` lab (R_int from open-circuit and loaded voltage). Practised from
  a hover log or a strapped stand in `el-measure`, step 2. A repeatable version with a controlled load is
  part of `el-bench-power` (C8); no separate text is needed.
- **D2.** `el-measure`: shunt, Hall and clamp meter; "Calibrating the flight controller's voltage and current
  sensors" for four firmwares; lab step 5 (`calib_lab.py`, pass criterion "current at three points within
  3 % of the clamp").
- **D4.** Scattered rules only: "a thermal camera or a finger (carefully) on each connection: a warm one is a
  bad one" (`el-wiring`), "motors < 50–60 °C" (`bf-filters`), ESC protection thresholds (`f-esc-firmware`),
  "one motor noticeably hotter than the others" (`ops-maintenance`). No method: where to measure, with what,
  after how long under load, and against which limit.
- **D5.** `ap-logs` ("Vibration (`VIBE`). Nothing else means anything while it is high"; script with median,
  p95 and clipping); `f-frame-mech`, "Step 3. Measure, don't feel" (spectrum before and after, difference in
  dB); `ops-maintenance`, "Step 3. A trend from the logs"; spectra in `bf-filters` and `ctl-signals` (the
  last two found by grep, not read).
- **D6.** `est-sensors` lab: "|bias| < 0.1 °/s and std 0.05–0.3 °/s", warm-up shift, level check, "|B|
  constant within ±5 %"; `f-fc-sensors`, "Step 2. Checking the sensors after assembly"; compass and airspeed
  bench checks in `ap-sensors`.
- **D7.** Voltage-drop method with a worked number ("8 mV → 1.6 mΩ, redo it"); `diag-troubleshooting`,
  trees 2 and 4; `ops-maintenance`, "Post-crash checklist", rows "Wiring" and "Connectors".
- **D8.** The checks exist and are practised. What is missing is the acceptance record, handled in E3.
- **D9.** Five rules ("Fact first, then hypothesis", "From cheap to expensive", "Safety at every step",
  "Record the path" and one change per check), six trees, a lab with three faults where "every Fact cell holds
  a number or verbatim firmware message"; `f-safety`, "A bench without props: the power-up order".
- **D10.** The qualitative half is covered: `ap-sitl`, "What SITL proves, and what needs a bench, real
  sensors or a flight" (table by check type), and `eng-systems` ("SITL is analysis, not test"). The model
  against measurement half is covered for sizing (`des-sizing`, ±15 % on hover power). Missing: a task where
  the student takes one quantity from a SITL run and the same quantity from a props-off bench run (failsafe
  timing is the safest choice) and records both with the difference and its cause.

### E. Reliability (slots 75 to 77)

| # | Sub-topic | Decision | Where | What to add | Size |
|---|---|---|---|---|---|
| E1 | Fault tree analysis | ADD | `eng-systems`, after "The S, O, D scales..." | gates, cut sets, lab step | 7 par. |
| E2 | Single point of failure | ADD | `el-redundancy`, "Step 1. Failure table" | method and a column | 3 par. |
| E3 | Acceptance criteria | ADD | `ops-maintenance`, after "Inspection schedule" | build and part acceptance | 4 par. |
| E4 | Change management | COVERED | `eng-method-101`, "7. Change management" | cross-link only | 0 |
| E5 | Repeatability of tests | COVERED | `eng-method-101`, sections 6 and 8 | cross-link only | 0 |
| E6 | Remaining service life | ADD | `ops-maintenance`, "Logs as a maintenance tool" | trend to limit, parts | 5 par. |

Notes.

- **E1.** FMEA itself is well covered and must not be rewritten: `eng-systems` ("System-level FMEA", worked
  three-row example, anchored scales, RPN defects, the S ≥ 9 rule, script ranking), `ap-safety-fs`,
  `ops-maintenance` ("A one-page FMEA"). FTA is absent. Build the tree for a top event that the FMEA example
  already has (loss of control after RC loss or 5 V BEC failure) so the two analyses share rows. A small
  minimal-cut-set function can extend `trace_lab.py`.
- **E2.** One sentence today: "a single power bus from the battery is a single point of failure". The lab's
  failure table is close to a SPOF list but does not ask the question for every block. Add the method (walk
  the power tree and the data diagram, mark every block whose loss alone ends controlled flight) and one
  column. The order-one cut sets from E1 are the same list, so link the two.
- **E3.** Requirement-level acceptance is covered by the decision rule of `eng-method-101` (guard band,
  "not proven"). Acceptance of hardware is one clause: "Hence acceptance of new aircraft (a ground test, the
  first flights low and close)". Add criteria for a new build and for an incoming part. Reuse the checks of
  `el-wiring` and the recheck sequence of "Post-crash checklist" instead of new ones.
- **E4.** `eng-method-101`: baseline, five fields of a change, "One change per experiment", "A freeze before
  the field trip", regression scope by change class. `eng-systems`, "Change process". `eng-ci-configs`
  automates it and has the lab.
- **E5.** `eng-method-101`: Type A uncertainty "u = s/√n", and "Repeatability: a new flight gives a different
  number, but within the uncertainty", kept apart from reproducibility of processing. Practised in
  `bf-tuning-method` (sections "Why one flight proves nothing" and "A minimum of statistics"; headings read,
  text not) and in `des-thrust-stand` (uncertainty budget; not read).
- **E6.** Partly covered. Batteries have criteria and a lab ("a cell's IR has grown about 1.5–2 times from
  new", "capacity below ~80 % of the rating", script in step 2). Bearings go by hours from the logbook. The
  reliability section explains MTBF and the bathtub curve. Missing: extrapolating a logged trend (IR, sag at
  equal current, vibration) to the limit, and parts with a rated life that are not mentioned as such
  (connector mating cycles, electrolytic capacitors, props, servos).

### F. Navigation accuracy (slots 78 to 81)

| # | Sub-topic | Decision | Where | What to add | Size |
|---|---|---|---|---|---|
| F1 | Accuracy from logs, statistics | ADD | `est-gnss`, "Moving to real hardware" | metrics, truth | 5 par. |
| F2 | Dilution of precision | COVERED | `est-gnss`, "DOP: geometry", step 1 | cross-link only | 0 |
| F3 | GNSS vs RTK comparison | COVERED | `nav-rtk`, "Step 5. Fix type against accuracy..." | cross-link only | 0 |
| F4 | Error budget | ADD | `nav-rtk`, after "Fix states and correction age" | two budgets, one task | 6 par. + table |
| F5 | Influence of sensor errors | ADD | `ap-ekf`, theory and a SITL step | error to drift numbers | 6 par. + step |
| F6 | Comparing sources, innovations | COVERED | `est-kalman`, "Innovations and gates" | cross-link only | 0 |
| F7 | Limits of each system | ADD | `nav-resilience`, "Designing for resilience" | comparison table | 3 par. |

F1 and F2 share slot 78 in the plan; they are split here because one is covered and the other is not.

Notes.

- **F1.** `est-gnss` already has a log script that prints "median..., p95..., max..., worst HDOP..., min
  sats" for three places, and the lab compares a field, a wall and trees. Two things are missing. First, the
  named metrics (CEP, DRMS, 2DRMS, R95) and how they relate; the text uses "CEP" from datasheets without
  defining it. Second, the difference between scatter about the mean (what the script measures) and error
  against a known point. Extend the script; for a truth reference use a surveyed mark or the `SIM` truth
  messages that `examples/sitl-nav-labs/analyze.py` already reads.
- **F2.** "10 satellites across the whole sky give HDOP 0.82. A wall blocks the southern half... HDOP rises
  to 3.48"; step 1 solves position by least squares and checks "horizontal RMS 10.40 m vs HDOP*UERE =
  10.45 m"; firmware thresholds for ArduPilot and PX4.
- **F3.** `nav-rtk`, step 5: table of fix type against hAcc (3D 1.435 m, float 0.250 m, fixed 0.014 m), time
  to fixed, correction age; `est-gnss`, "RTK and PPK", the decision tree and "Step 3. Do you need RTK?".
  Limit: the data set is generated ("The course has no real F9P log") and hAcc is the receiver's own
  estimate, not a measured error.
- **F4.** `est-gnss`, "Errors and their size", is a table of ranges per source with a total; the lab uses a
  single UERE of 3 m. Nothing shows the root-sum-square step from sources to UERE to position error, and
  there is no RTK budget (baseline length, correction age, antenna offsets, multipath). Reuse the budget
  vocabulary of `eng-method-101`, section 6, instead of introducing a second one.
- **F5.** Partial. `est-sensors` measures the errors (IMU passport); `est-kalman`, "Where the scalar model
  stops working", explains what an unmodelled bias does; `ap-ahrs-choice` has a GPS-loss run ("11 m against
  96 m in a minute"; lesson not read in full). No section turns a sensor error into a navigation error with
  numbers (accelerometer bias to position drift, gyro bias to tilt, compass error to cross-track error).
  `ap-ekf` is the natural home: it is the thinnest of the estimation lessons (133 lines) and its lab already
  injects faults through `SIM_*` parameters.
- **F6.** `est-kalman`: innovation, NIS test, gates; `ap-ekf`, "Reading EKF health in a log" ("`SV`, `SP`,
  `SH`, `SM` are the square root of the test ratio... < 0.5 is healthy"); `ap-ahrs-choice`, "Logs: what to
  open"; `nav-resilience`, "Types of degradation and their log signature" ("The main tool is disagreement
  between sources"). Labs: `ap-ekf`, step 2 (GPS glitch to failsafe); `est-kalman`, step 3; `nav-indoor`
  (SITL runs with `analyze.py`).
- **F7.** The limits are stated per lesson (`est-gnss`, `est-alt-sources`, `nav-indoor`, `nav-resilience`,
  `nav-rtk`; by grep also `per-visual-nav`, `nav-vtrn`, `nav-terrain`), and `nav-resilience` has the table of
  degradation signatures. No single table compares the systems (typical accuracy, drift, what breaks it, how
  it shows in the log). One table with links is enough.

## 3. Changes to the week-3 plan

| Slot | Verdict | Reason and new content |
|---|---|---|
| 58 | keep | Write the spec as capstone `cap-end-to-end`, starting from the stage map in A1. |
| 59 | keep | Six templates; they are shared with `eng-docs`, so slot 63 does not write its own. |
| 60 | shrink | Propulsion and energy are in `des-sizing` (A4); adopt its vehicle, write the rest. |
| 61 | keep | Protocols and matrix are new (A5, A6); takes the time freed in slot 60. |
| 62 | keep | New numbers only; `des-sizing` figures need reconciling, not recomputing from scratch. |
| 63 | keep | Becomes the theory of new module `eng-docs` (B1, B3, B4), built on slot-59 templates. |
| 64 | shrink | B8 and B9 are covered; write B5 to B7 and the lab, link versioning and Git. |
| 65 | keep | Fact-check, quiz and task bank for one module. |
| 66 | shrink | The list of sections is section C above; use the slot to collect datasheets for C2, C5. |
| 67 | shrink | C4 is covered: write C1, C2 in `el-power-design` and C5 as theory of `el-bench-power`. |
| 68 | shrink | C6, C7 are covered: write only the C8 and C9 labs of `el-bench-power`. |
| 69 | shrink | C10, C11 are covered: write the C12 reference table; the rest is cross-links. |
| 70 | keep | Fact-check of C1, C2, C5, C12 against datasheets. |
| 71 | merge into 68 | D1 to D3 are covered; the controlled-load lab is the C8 lab. Slot is freed. |
| 72 | shrink | D5, D6 are covered: write D4 only, as the last part of `el-bench-power`. |
| 73 | shrink | D7 to D9 are covered: write the D10 step in `ap-sitl` and the links. |
| 74 | shrink | Check `el-bench-power` labs and D10 only. |
| 75 | keep | E1 in `eng-systems`, E2 in `el-redundancy`; FMEA text stays untouched. |
| 76 | shrink | E4, E5 are covered: write E3 and E6 in `ops-maintenance`. |
| 77 | keep | Fact-check of E1 to E3, E6. |
| 78 | shrink | F2 is covered: extend the `est-gnss` script and add the metrics (F1). |
| 79 | shrink | F3 is covered: write the two budgets in `nav-rtk` (F4). |
| 80 | shrink | F6 is covered: write F5 in `ap-ekf` and the F7 table in `nav-resilience`. |
| 81 | keep, rescope | See the note on SITL below. |

No slot is dropped outright; slot 71 is absorbed. Slots 60, 64, 66, 69, 72, 73, 74, 76, 78 and 79 each lose
roughly half of their planned writing. Suggested use of the freed time, in this order: a hardware or recorded
data run of the `el-bench-power` labs (see section 4), then slot 82, which grows because two new modules and
a capstone need text in both languages, quizzes and task banks.

Three points that change scope, not size:

1. **Slot 81 cannot verify accuracy in SITL as planned.** Both lessons state it: the SITL u-blox simulator
   "always reports HDOP 1.21" and always sets the carrier-solution-fixed flag, so "`fix 6` (RTK fixed) is a
   SITL quirk". DOP and RTK accuracy therefore cannot be checked by SITL runs. SITL can check F5 (sensor
   error injection) and the truth comparison of F1. F4 has to be checked by calculation and against
   receiver datasheets, and a real dual-frequency log is still missing from the course.
2. **Slots 83 and the curriculum.** Two modules and one capstone are added: lesson count 176 to 178. Both
   modules need `data/curriculum.json` entries with objectives and lab criteria, and `eng-docs` should be
   added to the `eng-practice` skill, `el-bench-power` to `power`, in `data/competencies.json`.
3. **Module growth.** After week 3, `eng-systems` and `el-power-design` each gain 7 to 11 paragraphs and
   become the longest lessons of their tracks. If either reads as too long after slot 70 or 77, move the
   reference tables out to `eng-docs` and `el-bench-power` instead of opening a third module.

## 4. Not checked

- **Russian text.** The Russian sources were searched by grep only. Sections were read in the English
  mirrors; whether each mirror is current against its `source_hash` was not verified.
- **Lessons cited from headings or grep hits without reading the text:** `des-sizing` theory sections,
  `des-thrust-stand`, `bf-tuning-method`, `bf-filters`, `ctl-signals`, `bf-blackbox`, `ap-sensors`,
  `ap-safety-fs`, `el-battery-packs`, `el-emi` (headings only), `per-visual-nav`, `nav-vtrn`, `nav-terrain`,
  `est-alt-sources`. `ap-ahrs-choice`, `nav-resilience`, `nav-indoor` and `est-kalman` were read in part.
  The stage map in A1 relies on headings for stages 4 to 6, 9, 12 and 13.
- **INAV and PX4 lessons** were not searched for parallel coverage of topics D and F.
- **Quizzes and task banks** (`content/quiz/`, `tasks/`) were not searched; a sub-topic may have tasks that
  this file does not credit, or a covered sub-topic may have none.
- **Capstone pages and qualifications.** Capstones were read from `data/curriculum.json` (four of them in
  full: foundation, electronics, designer, estimation), not from `cap/*.html`. Only the top of
  `data/qualifications.json` was read. `data/projects.json` and `projects/*.html` were not read.
- **Code.** No script in the lessons or in `examples/` was run, and SITL was not started. Quoted outputs are
  the lessons' own.
- **Technical content of the proposed additions** (TVS selection, P-MOSFET gate limits, thermal resistance
  values, RTK budget terms) is not verified here; that is the job of slots 70, 74, 77 and 81.
- **Sizes** are estimates in paragraphs, not measured against the lesson length limits of the project.
- **The count of 16 stages** is my count of the list in section 3.2 of the brief; the brief does not number
  them.
- **Hardware availability.** Whether an electronic load, a lab supply and a thermal camera are available for
  checking the `el-bench-power` labs was not established. Without them the labs need a recorded data set, as
  `nav-rtk` does for its rover log.
