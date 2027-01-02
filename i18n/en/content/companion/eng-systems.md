---
id: eng-systems
title: "Systems engineering: requirements, FMEA, documentation, tests"
level: L4
readingTime: 40 min
firmware: any firmware
status: published
added: 2026-11-08
tags:
  - systems engineering
  - requirements
  - FMEA
  - documentation
  - tests
related:
  - eng-method-101
  - ap-safety-fs
  - eng-ci-configs
  - el-redundancy
next:
  - eng-ci-configs
---

## summary
"Engineering method 101" introduced the requirements → architecture → tests → documentation cycle on a single build. This module is the same cycle at full scale, for a vehicle or system that someone else will carry on: how to write requirements that can be verified (with an ID, a criterion and a method), how to trace them to tests, how to run a system-level FMEA with mitigations and their verification, how to build a verification plan (SITL → bench → field), and how to document so that a handover takes an hour instead of a month. The lab is a complete documentation package for your own project.

## theory
### Requirements
A good requirement is **unambiguous, verifiable and has a source**. Structure: `ID | statement | acceptance criterion | verification method (analysis/simulation/bench/flight) | source (task, rule, standard) | priority`.

- Bad: "The drone shall fly for a long time." Good: `R-PWR-03 | Hover endurance with a 500 g payload of at least 25 min at 20 °C | log: hover current, capacity calculation ≥ 25 min; flight: ≥ 25 min until BATT_LOW | flight | customer task §2`.
- Classes: functional (what it does), performance (how much), constraints (mass, budget, law), safety (failsafe, zones), interfaces (MAVLink, payload power), operational (battery swap ≤ 2 min without tools).
- Safety requirements are **derived from the FMEA and the rules**, not made up out of thin air.
- Every requirement has an owner and a status (draft/approved/verified/not met).

### How to check the wording: INCOSE and EARS
The INCOSE Guide to Writing Requirements (v4, 2023) defines nine characteristics of an individual requirement: necessary, appropriate (for its level), unambiguous, complete, singular (one thought), feasible, verifiable, correct, and conforming (to the project's patterns) (C1–C9). A set of requirements has its own characteristics: complete, consistent, feasible, comprehensible, able to be validated, and correct (C10–C15). Of the guide's 42 rules, five catch almost every beginner mistake:
- **R7, vague terms:** replace "fast", "reliable", "user-friendly", "enough", "long" with a number.
- **R8, escape clauses:** "where possible", "if necessary", "as a rule"; a requirement you are allowed not to meet is not a requirement.
- **R18, single thought:** "shall hold altitude and return on link loss" is two requirements and two tests.
- **R26, absolutes:** "always", "never", "100 %" cannot be verified; give a probability, a condition or a time.
- **R33–R34, range of values and measurable performance:** "±2 m in winds up to 8 m/s", not "holds altitude accurately".

To keep the condition from getting lost, the EARS syntax (Easy Approach to Requirements Syntax; Mavin et al., Rolls-Royce, RE'09 conference, 2009) is handy. Five patterns, with an example on a vehicle:

| Pattern | Keyword | Example |
|---|---|---|
| Ubiquitous | — | The vehicle shall record a flight log on board. |
| State-driven | WHILE | While the vehicle is in AUTO mode, it shall hold altitude within ±2 m in winds up to 8 m/s. |
| Event-driven | WHEN | When the RC signal has been absent for more than 1 s, the vehicle shall switch to RTL. |
| Unwanted behavior | IF … THEN | If the voltage stays below 3.5 V per cell for more than 10 s, then the vehicle shall switch to RTL. |
| Optional feature | WHERE | Where an airspeed sensor is fitted, the autopilot shall use it in TECS. |

The unwanted-behavior pattern is a direct bridge from the FMEA: every FMEA row with a "detection + response" mitigation becomes an IF … THEN requirement with a number in both the condition and the response. Combining WHILE + WHEN gives the complex pattern: "While the vehicle is airborne, when the geofence is breached, …".

### Architecture and interfaces
The system diagram: blocks (FC, companion, power, RC, video, payload), **the interfaces between them** with protocol, power and direction (the interface table is the main document during integration), and budgets: mass (with a 10% margin), power (per branch, from the power module), link (the link budget), compute (companion CPU). Decisions are recorded with their alternatives and the reason for the choice (an ADR, architecture decision record: context, options, decision, consequences) so that a year from now you do not argue it all over again.

### System-level FMEA
The difference from the failsafe module: it covers not only in-flight failures but also integration failures (a firmware bug after an update, an incorrect build, human error during preparation), and for each one a **mitigation** (elimination, redundancy, detection, procedure) and **how the mitigation was verified** (a link to the test). The RPN is recalculated after the mitigations. The table is a living document, updated after every incident (review → a new row or an updated mitigation).

### Worked example: a three-row FMEA
Ratings on a 1–10 scale: S is the severity of the effect, O the likelihood of occurrence, D how hard it is to detect before harm is done (10 means we will not detect it). RPN = S·O·D gives the order in which to close risks; it is not an absolute measure.

| Failure | Effect | S | O | D | RPN | Mitigation | Requirement / test |
|---|---|---|---|---|---|---|---|
| RC loss at a distance | uncontrolled flight | 9 | 4 | 2 | 72 | `FS_THR_ENABLE` = RTL, RTL altitude above obstacles | R-SAF-01 / SITL `SIM_RC_FAIL` |
| Cold solder joint on a motor phase | crash (quad), yaw departure (X8) | 8 | 3 | 7 | 168 | load check and vibration test in the build checklist | R-MFG-04 / voltage-drop test |
| A new firmware renamed parameters | failsafe silently stops working | 9 | 3 | 8 | 216 | invariants in CI, parameter diff after an update | R-PRC-02 / `check_params.py` |

The surprise in this example is typical: the risk that feels "scariest" (link loss) is the best covered, and the highest RPNs belong to the build and the process, where detection is poor. That shift of attention is exactly what makes an FMEA valuable.

{{diagram:eng-trace-chain|The FMEA row with RPN 216 goes through the chain mitigation → requirement R-PRC-02 → test check_params.py → record → matrix; the test result comes back to the FMEA as a recalculated RPN.}}

### The S, O, D scales and the weak spots of the RPN
Ratings mean nothing until the scale has anchors. The course scale (a course guideline; write it at the top of your own FMEA so that a year from now you rate the same way):

| Score | S: effect | O: likelihood | D: detection before harm |
|---|---|---|---|
| 9–10 | uncontrolled flight or a crash outside the field, a risk to people | almost every flight; a known widespread problem | not detected by anything before the flight |
| 7–8 | a crash on the field, loss of the vehicle | once in tens of flights | only in flight, from the log afterwards |
| 4–6 | an aborted mission, an emergency landing | once in hundreds of flights | by a manual check, if someone remembers it |
| 1–3 | an inconvenience, an extra flight | not observed, prevented by design | automatically: pre-arm, CI, a test |

RPN = S·O·D has three known defects. First, the product of three numbers from 1–10 takes only 120 distinct values out of 1000 possible. Second, a single value hides different risks: RPN 72 comes from 24 different triples, from "S 9, O 4, D 2" to "S 2, O 4, D 9" (both counts are computed by the practice script). Third, high severity drowns when detection is good: a battery strap failure with S 10, O 2, D 3 gives RPN 60 and ends up at the bottom of the list. Hence the course rule: rows with S ≥ 9 are reviewed and closed with a mitigation regardless of RPN, and RPN sorts the rest. Industry took the next step: the AIAG & VDA FMEA Handbook (2019) replaced RPN with Action Priority tables (AP: high, medium, low) and introduced a seven-step approach. For a solo developer the S ≥ 9 rule plus recalculating RPN after the mitigations is enough.

### Fault tree analysis: from one top event down
An FMEA walks the parts one by one and asks what each failure does: it is an inductive, bottom-up method, and it looks at single faults, not at combinations of them. Fault tree analysis (FTA) goes the other way. It starts from one undesired state of the system, the **top event**, and works down to the combinations of events that are necessary and sufficient to cause it (NASA Fault Tree Handbook, §1.1–1.2 and §2.3–2.4; NUREG-0492, chapter I). That answers a question the FMEA table leaves open: row `F-07` has the effect "uncontrolled flight" and row `F-14` has S 9, but the table does not say that `F-07` needs a second failure (the failsafe not acting) and that `F-14` needs one only if a backup supply is fitted. A fault tree is a qualitative model that can also be evaluated with numbers, and it models the causes of its own top event, not every possible failure of the vehicle (same handbook, §1.2). The method is standardized in IEC 61025, which also gives its rules and symbols.

Five elements are enough for every tree in this course (NUREG-0492, chapter IV):

| Element | Meaning |
|---|---|
| Intermediate event (rectangle) | an event developed further by a gate below it; in this course the top event is drawn the same way |
| Basic event (circle) | a fault that needs no further development: the bottom of the tree |
| House event (house shape; NUREG-0492 calls it an external event) | an event that is normally expected to occur; here it describes a configuration, such as "no backup 5 V fitted", and is set on or off, as SAPHIRE sets house events TRUE or FALSE (NUREG/CR-5964, §5.7) |
| OR gate | the output occurs if one or more of the inputs occur |
| AND gate | the output occurs only if all the inputs occur |

The same chapter also defines the diamond (an undeveloped event, a fault not developed further), the ellipse (a conditioning event, a condition that applies to a gate), the INHIBIT gate (an input causes the output only when a qualifying condition is met), the EXCLUSIVE OR gate (the output occurs only if exactly one input occurs), the PRIORITY AND gate (the output occurs only if all inputs occur in a specified order) and the transfer triangles. The trees in this module do not need them.

Building the tree follows the eight steps of the NASA handbook (§3.1): objective, top event, scope, resolution, ground rules, construction, evaluation, interpretation. Three of them decide whether the tree is useful. The top event is defined by the criteria of its occurrence (§3.4); here "loss of controlled flight" means that neither the pilot nor a failsafe mode controls the vehicle's path any more, from arming to disarming (a course definition). The resolution is the level of detail where the best failure data are available (§3.1, step 4); for a solo project that is the level of the FMEA rows, so every basic event is an FMEA row with the same ID (a course guideline). Construction goes down one level at a time. Under each event, write the necessary and sufficient immediate events that cause it (§3.2) and choose the gate: OR when any one of them is enough, AND when all of them are needed. The tree for this module's FMEA (a quad; the six gates are the `TREE` dictionary in block 5 of the step 4 script):

| Gate | Type | Inputs | Meaning |
|---|---|---|---|
| `TOP` | OR | `G-RC`, `G-5V`, `F-11`, `F-15` | loss of controlled flight |
| `G-RC` | AND | `F-07`, `G-FS` | the RC link is lost and the failsafe does not act |
| `G-FS` | OR | `F-12`, `F-16` | an update renamed the failsafe parameters, or the RC failsafe was never set up |
| `G-5V` | OR | `G-BEC`, `CC-1` | the FC and the receiver lose 5 V |
| `G-BEC` | AND | `F-14`, `G-BKP` | the main BEC fails and there is no working backup |
| `G-BKP` | OR | `F-17`, `NO-BKP` | the backup BEC (ORed to the FC and the receiver, as in `el-redundancy`) fails, or no backup is fitted (house event) |

`F-11` goes straight into the top gate because this tree is for a quad: there a motor phase that opens ends controlled flight (`el-redundancy`, "What each layout survives"). An X8 needs a tree of its own: whether one open phase ends controlled flight there depends on the thrust margin, so the FMEA effect "yaw departure (X8)" has to be checked against the X8's own failure table. Three basic events have no FMEA row: `F-16` (the RC failsafe never set up, an error during preparation), `F-17` (the backup BEC fails) and `CC-1` (an open contact in the one connector through which both BECs, after the ORing, feed the FC and the receiver). Building the tree found them, and that is the first payoff of running both analyses: give each of them an FMEA row.

A **minimal cut set** is the smallest combination of basic events that causes the top event; the NASA handbook also calls it a minimal failure set (§1.3). Its **order** is the number of events in it, and cut sets are sorted by order (§3.1, step 7). An order-one cut set is a single failure that alone causes the top event (§1.3): a single point of failure. For the same top event and the same blocks, the failure table of `el-redundancy` should give the same list; a block that is on one list and not on the other is a gap in one of them. An order-two cut set needs two failures together, which is what redundancy buys. The sets are found from the top down with MOCUS (NUREG/CR-0670, §1.6.1): write the top gate as one row and replace each gate by its inputs, where an OR gate adds rows and an AND gate adds events to a row, until only basic events are left; then discard every row that contains another row, because it is not minimal (the absorption law, A + A·B = A). In the script a house event that is on drops out of its rows and one that is off removes them. With the backup fitted the tree above has three order-one sets (`CC-1`, `F-11`, `F-15`) and three order-two sets (`F-07+F-12`, `F-07+F-16`, `F-14+F-17`); without the backup, `F-14` becomes order one and absorbs `F-14+F-17`.

With a probability for each basic event, the tree gives P(TOP). For independent events two rules do all the work: the probability of an AND is the product of the input probabilities (NUREG/CR-5964, eq. 4-8), and the probability of an OR follows the union formula (eq. 4-6), which for two events reads P(A) + P(B) − P(A)·P(B), the same as 1 − (1 − P(A))·(1 − P(B)). The usual shortcut, often called the rare-event approximation (the title of NUREG/CR-5964, §6.2.1), takes P(TOP) as the sum of the probabilities of the minimal cut sets (NASA handbook, §1.3; NRC Module F, slide F-24). The sum is a safe estimate under two conditions: the basic events are independent, and each cut-set probability is computed correctly, which the product of its event probabilities does only for independent events. Then the sum is never below the exact value, because a sum of probabilities is never smaller than the probability of their union (Boole's inequality), and the excess is made only of the cases in which two or more cut sets occur together, which stay rare while the cut sets themselves are rare. A common cause breaks the first condition, which is the next paragraph. The exact value comes from the same union formula applied to the cut sets (inclusion–exclusion): add the probability of every cut set, subtract that of every pair of sets occurring together, add that of every triple, and so on; the probability that a group of sets occurs together is the product of the probabilities of all the events in it, each counted once, so `F-07`, which is in both `F-07+F-12` and `F-07+F-16`, enters their pair only once. Block 5 of the script does this for six cut sets, 63 terms. The number of terms doubles with every set, so above 16 cut sets the script prints the sum only and says that it skipped the exact value. The assumptions are stated with the result: the basic events are independent (as the NRC's SAPHIRE manual assumes for basic events, NUREG/CR-5964, §3.2), every probability is per flight, and the numbers in the script are illustrative, not data. With the backup fitted the sum gives 1.3310e-03 per flight and the exact value is 1.3306e-03.

**Common cause** is the trap that breaks an AND gate. `G-BEC` promises 1e-3 × 1e-3 = 1e-6, but only if the two BECs fail independently. If both feed the FC and the receiver through one connector, one bad contact cuts both at once, and that is an order-one cut set (`CC-1`, 2.0e-04 in the script), two hundred times as likely as the redundant pair. The NASA handbook warns that a minimal cut set of events with identical characteristics indicates a susceptibility to common cause that can negate a redundancy (§1.3); `F-14+F-17` is two identical BECs, so look for everything they share: the connector, the harness, the input bus, the heat, the production batch. Model the shared cause as a basic event of its own, as SAPHIRE does with common cause events (NUREG/CR-5964, §3.2), under an OR gate above the AND gate, not as one more input of the AND gate: an AND input would demand the shared fault and both BEC faults together. ORing the shared event into each input of the AND gate instead is also correct, because (A + C)·(B + C) reduces to A·B + C, the same order-one set. Then remove it from the vehicle where you can: separate connectors and separate paths turn `CC-1` back into two independent events. For every AND gate, ask which single thing would make all its inputs fail at once (a course guideline).

Read the result together with the FMEA. With the backup fitted, the three order-one sets give 1.3e-03 of the 1.331e-03, and the whole RC branch adds 3.0e-05. Without the backup, `F-14` moves to order one and the exact P(TOP) rises to 2.3283e-03, 1.75 times as high. A backup that feeds only the receiver counts as no backup in this tree: the FC still loses 5 V, so `F-14` stays order one; that is why the BEC row of the worked example in the practice section gives the backup to the FC and the receiver. The row with the highest RPN, `F-12` (216), sits in an order-two set, because it causes harm only together with a link loss; the FMEA puts it first because it is hard to detect. The largest order-one contributor, `F-11`, has S 8, below the S ≥ 9 rule, yet alone it ends controlled flight. Both tools are right: the FMEA orders the rows for action, and the tree shows which single events and which combinations reach the top event. The course rule that combines them (a course guideline): every order-one cut set, whatever its S, gets an FMEA row and is closed either with a mitigation that adds redundancy (turning it into an order-two set, checked for a common cause) or lowers its probability, or with an explicit acceptance that gives the reason and says how the probability is kept low, as for a motor of a quad; rows with S ≥ 9 are still reviewed regardless of RPN; and every basic event of the tree has an FMEA row.

### ADR: a decision you can reread
An Architecture Decision Record is a short file for each irreversible decision. Template:
```
# ADR-003: Li-Ion 6S2P instead of LiPo for the survey airframe
Status: accepted (2026-11-08)
Context: requirement R-PWR-03 (25 min hover with 500 g); hover current 16 A (R-PWR-01); LiPo 6S 5000 gives 15 min at 80 % DoD.
Decision: 6S2P P42A, 8.4 Ah: 6.7 Ah usable at 80 % DoD / 16 A = 25 min.
Consequences: +180 g, sag under punch ~1.5 V, no aggressive manoeuvres; BATT_* thresholds for Li-Ion.
Alternatives: LiPo 6S 8000 (heavier, hover ~18 A, 21 min at 80 % DoD), hybrid (out of budget).
```
Six months later, the question "why Li-Ion here?" is answered by a file, not by memory. The format was proposed by Michael Nygard (2011):
- title
- context
- decision
- status
- consequences
Statuses: proposed, accepted, deprecated, or superseded with a link to the new ADR. An old ADR is not rewritten or deleted but marked as superseded: the history of the decisions is the value. The files live in the project repository, one per decision, numbered (`doc/arch/adr-003.md` in Nygard's layout).

### Verification and validation
- **Verification** asks "did we build it right?": every requirement → a test with a method; the test plan goes in stages: analysis/calculation → SITL → bench (no props) → tethered/low flight → flight. The result of every test is a record with the date, the config (a tag!), the log and the verdict.
- **Four methods** (NASA Systems Engineering Handbook, §5.3): **inspection** (I), the visual examination of a realized end product; **analysis** (A), a mathematical model or calculation predicts the suitability of the design; **demonstration** (D), showing that the product meets the requirement, without detailed data gathering; **test** (T), operating the product to obtain detailed data. SITL is analysis, not test: it verifies a model running the firmware, not your vehicle (this follows from the definitions). So a safety requirement closed only by SITL is not closed yet: it needs a stage on hardware. The method is a column in the requirements table, with the letters I/A/D/T.
- **Validation** asks "did we build the right thing?": running the real task with the customer/user; it often reveals requirements nobody had written down.
- The traceability matrix: requirement ↔ test ↔ result. Empty cells are open requirements; tests without requirements are either unnecessary or a requirement has been forgotten.
- Regression: after any change, a set of mandatory tests (the SITL autotest from the CI module + a short flight checklist).

{{diagram:eng-verify-method-tree|The verification method is chosen by three questions: is the property visible without operating the product, can it be run safely, and is a number with a tolerance needed; SITL falls under analysis, so it cannot close a safety requirement on its own.}}

Part of the analysis is already written for you. ArduPilot 4.7.3 has a set of SITL autotests (`Tools/autotest/`), and for a requirement like `R-SAF-01` there is a ready-made test, `ThrottleFailsafe` (`Tools/autotest/arducopter.py:897`). Among other things, it sets `SIM_RC_FAIL` = 1 and checks how the firmware reacts. You run a single test like this: `./Tools/autotest/autotest.py build.Copter test.Copter.ThrottleFailsafe` (the name is parsed at `autotest.py:534–545`). Citing such a test in the matrix is legitimate if the firmware tag and your parameter file are recorded. The upstream test checks the logic with its own test values of `FS_*` (it cycles through several `FS_THR_ENABLE` values itself in subtests) and on the stock SITL model, not with your parameter file. So you add your own SITL run with your own parameters, as in `eng-ci-configs`.

### Baseline, reviews and interfaces
A **baseline** is a frozen set:
- the requirements
- the tagged config
- the BOM
- the FMEA as of a date
After it, every change goes only through the change process below; otherwise the traceability matrix lies, because a "pass" refers to a different version. In practice a baseline is a git tag under which all the artifacts of the package live, not just the firmware.

**Review gates.** In large programs, moving between phases goes through reviews: requirements, preliminary design, critical design, test readiness. A solo developer needs two gates, each with its questions on paper. Before the build: every requirement has a method and a test, and the top FMEA risks have mitigations. Before the first flight: all tests of the "analysis" and "bench" stages have passed, the failsafe has been checked, and the baseline is tagged.

The **interface table** is a lightweight ICD (interface control document). A row of the table:
- from → to
- physical layer (connector, wire, 3.3/5 V level)
- protocol and speed (CRSF at 420 000 baud, MAVLink 2 at 921 600)
- power (who supplies it, current)
- owner
- test
Most integration failures are an interface without a row or a row without a test.

### Reference: the package artifacts and how to check them

| Artifact | What is inside | Format | How to check it yourself |
|---|---|---|---|
| Requirements | ID, EARS wording, I/A/D/T method, source, test | CSV/table in the repo | the practice script: no R7 words, a number present, a test present |
| ADR | context, decision, status, consequences | `doc/arch/adr-NNN.md` | every irreversible decision has a file; superseded ones are marked |
| Interface table (ICD) | from → to, physical layer, protocol, power, test | table | every cable on the diagram has a row |
| Budgets | mass +10 %, power per branch, link, CPU | table + calculation | the total agrees with the scales/log within ±10 % |
| FMEA | failure, S/O/D, RPN before/after, mitigation, requirement, test | CSV | rows with S ≥ 9 are closed with a mitigation; RPN recalculated |
| Test plan and test log | stage, date, tag, log, verdict | CSV + logs | every "pass" has a tag and a log |
| Traceability matrix | requirement ↔ test ↔ result | generated by a script | 0 holes |
| Config and baseline | parameters, firmware, tag | git | the `git tag` points at all the artifacts |
| CHANGELOG | date, what, why, link to a requirement/test | Markdown | every entry has a link |

{{lesson:eng-ci-configs|How to run these checks (parameter invariants, the SITL failsafe test, the trace script) automatically on every commit.}}

### Documentation you can hand over
The minimal package:
1. `README`: what it is, what it is for, its status, how to get it running in 15 minutes.
2. Requirements (the table) and ADRs.
3. Architecture: the diagram, the interface table, the budgets.
4. Build: a BOM with versions, a wiring diagram, photos, torque values where they matter.
5. Configuration: a tagged config repository (the CI module).
6. The FMEA and the failsafe settings with their rationale.
7. The test plan and test log, the traceability matrix.
8. Operations: checklists (preflight/postflight), the flight log, procedures (battery swap, calibrations, firmware update with rollback).
9. The changelog and known issues.
Quality criterion: another engineer can rebuild the vehicle from the package and fly it without asking the author anything. The test for this is to ask someone to try.

### Change process
Request → impact assessment on the requirements/FMEA → change in a branch → tests (regression) → review → tagged release → documentation updated in the same PR. Documentation updated "later" never gets updated.

{{diagram:v-model|The V-model: each level of requirements and design has its own level of verification, from unit tests to validation in the field.}}

### Place in the system

- **Receives:** the "requirements → architecture → tests → documentation" cycle (`eng-method-101`); the list of failsafes as FMEA rows (`ap-safety-fs`); the power and link budgets (`el-power-design`, `rf-link-budget`).
- **Provides:** requirements with a number and a criterion, to vehicle sizing (`des-sizing`); FMEA mitigations, to invariants and regression in CI (`eng-ci-configs`); redundancy decisions and the order-one cut sets of the fault tree, which are the list of single points of failure (`el-redundancy`).
- **If you get this wrong:** a requirement without a number ("it flew a long time") → the battery and motors are picked at random, and the short endurance shows up in the field; recalculation is in `des-sizing`. An interface without a row in the table (payload power, levels, protocol) → during integration a BEC gets overloaded or a port burns out (`el-peripherals`).

## practice
> **Lab card**
> - **Goal:** build a traceable package for your vehicle: requirements with verification methods, architecture with ADRs, an FMEA with mitigations, a test plan with a matrix, checked by a script and a handover test
> - **Equipment and software:** paper or an editor, Python 3 for `trace_lab.py`; no hardware needed
> - **Input data:** your own vehicle; the module's worked example (`R-SAF-01`, `T-12`, an FMEA with RPN 216/168/162/72), the fault tree for "loss of controlled flight" on the same FMEA IDs, and the script's built-in CSV blocks and `TREE` dictionary are in the text
> - **Steps:** 1–3 are paper (20–40 requirements, architecture and 3 ADRs, an FMEA of 15+ rows, a fault tree for one top event and a test plan); 4 is the `trace_lab.py` script on the built-in data, then on your tables; 5 is the package and handover after a week
> - **Expected result:** requirements with an ID, a number, an I/A/D/T method and a test; a traceability matrix; an FMEA with the recomputed RPN of the top three risks; a fault tree with its minimal cut sets sorted by order; the script output; README, CHANGELOG and the questions from a reading a week later
> - **Pass criteria:** ≥ 5 safety requirements; on the built-in data, `holes: 4`, exit code 1, FMEA 216 → 168 → 162 → 72 → 60, block 4 gives 120 values and 24 triples, and block 5 gives the order-one cut sets `CC-1`, `F-11`, `F-15` (and `F-14` without the backup 5 V) with an exact P(TOP) of 1.3306e-03 and 2.3283e-03; on your tables, `holes: 0` and code 0; the full list is in the self-check at the end
> - **Typical errors:** a requirement without a number, so the test is “by feel”; the script gives `holes: 3` because test `T-40` with an empty result was counted as passed; a serious failure “lost” at the bottom of the FMEA because of sorting by RPN only, without the S ≥ 9 rule; two BECs under an AND gate with no common-cause event above it, so a shared connector never shows as an order-one cut set
> - **Safety:** no hardware, so no physical risk; the example field test `T-12` only after the bench stage with props off, at 20 m altitude, with an observer; nobody within 15 m (30 m for 7″ and larger and for an X8); RTL not started in 2 s: transmitter on, throttle stick in the middle, move the mode switch (LOITER → ALT_HOLD), land by hand

### Step 1. Requirements
20–40 requirements for your own vehicle in this structure; ≥ 5 safety requirements from the FMEA (the EARS "IF … THEN" pattern); each with a verification method (the letter I/A/D/T) and without the words from rule R7.

### Step 2. Architecture
The block diagram, the interface table, the mass/power/link budgets, 3 ADRs using the template above (for example: Li-Ion vs LiPo; ELRS 900 vs 2.4; a Pi vs a Jetson companion).

### Step 3. FMEA and test plan
A system FMEA (≥ 15 rows) in the format of the worked example: S/O/D/RPN, mitigation, a link to the requirement and the test; close the three risks with the highest RPN first and show how their O or D changed. Then draw one fault tree for the top event "loss of controlled flight" on the rows of your FMEA, as in the section "Fault tree analysis": list its minimal cut sets by order, check every AND gate for a common cause, give every basic event without an FMEA row a row, and close every order-one cut set with a mitigation or an explicit acceptance. The test plan by stages; the traceability matrix.

### Step 4. A script: requirements linter, matrix and FMEA ranking
Checking the matrix by eye across 30 requirements is tedious and unreliable. The script below does it in a second and exits with code 1 if there is a hole, which means you can put it in CI. The data inside are the rows of the module's worked example (R-SAF-01, R-PWR-01, an FMEA with RPN 216/168/162/72) plus three deliberate mistakes: a vague requirement, a requirement without a test, and a test without a requirement. Block 5 holds the fault tree of the section "Fault tree analysis" on the same FMEA IDs, with illustrative probabilities per flight. You only need Python 3. Save it as `trace_lab.py`, run `python3 trace_lab.py; echo $?`, then replace the three CSV blocks, the `TREE` dictionary and the `P` probabilities with your own tables (or read them from files in the repo).

```python
#!/usr/bin/env python3
"""Traceability and FMEA checker for module eng-systems (stdlib only).

Keep requirements, tests, results and FMEA as CSV files in the project repo; this script is the
self-check: it lints requirement wording, finds holes in the trace matrix, ranks FMEA rows and
finds the minimal cut sets of a small fault tree built on the same FMEA IDs.
Exit code 1 when a hole is found, so the same script can run in CI (module eng-ci-configs).
Run: python3 trace_lab.py
"""
import csv
import io
import re
import sys

REQS = """id,text,method,source,test
R-SAF-01,When the RC signal is lost for more than 1 s the vehicle shall switch to RTL,T,FMEA F-07,T-12;T-31
R-PWR-01,Hover current with 500 g payload shall not exceed 16 A,T,power budget,T-05
R-PWR-03,Hover endurance with 500 g payload shall be at least 25 min at 20 C,A;T,customer 2,
R-OPS-02,Battery swap shall be fast and easy,D,operator,T-40
R-LNK-01,RC link margin at 3 km shall be at least 12 dB,A,mission 3 km,T-20
"""
TESTS = """id,stage,result,date
T-12,SITL,pass,2026-11-09
T-31,field,pass,2026-11-09
T-05,bench,pass,2026-11-10
T-20,analysis,pass,2026-11-10
T-40,bench,,
T-77,SITL,pass,2026-11-11
"""
FMEA = """id,failure,S,O,D,S_after,O_after,D_after
F-07,RC link lost far away,9,4,2,9,4,2
F-11,cold solder joint on motor phase,8,3,7,8,3,3
F-12,firmware update renamed failsafe parameters,9,3,8,9,3,2
F-14,BEC 5 V fails,9,3,6,9,3,3
F-15,battery strap fails in flight,10,2,3,10,2,3
"""

VAGUE = r"\b(fast|easy|quick|reliable|enough|good|user-friendly|as soon as possible|long)\b"
NUMBER = r"\d"


def rows(text):
    return list(csv.DictReader(io.StringIO(text)))


reqs, tests, fmea = rows(REQS), rows(TESTS), rows(FMEA)
test_ids = {t["id"]: t for t in tests}
holes = 0

print("1) Requirement lint (INCOSE R7 vague terms, R34 measurable, method in I/A/D/T):")
for r in reqs:
    issues = []
    if re.search(VAGUE, r["text"], re.I):
        issues.append("vague term")
    if not re.search(NUMBER, r["text"]):
        issues.append("no number")
    if not set(r["method"].split(";")) <= set("IADT"):
        issues.append("bad method")
    if not r["source"]:
        issues.append("no source")
    print(f"   {r['id']:<10} {'OK' if not issues else ', '.join(issues)}")
    holes += bool(issues)

print("2) Trace matrix:")
linked = set()
for r in reqs:
    ids = [x for x in r["test"].split(";") if x]
    linked.update(ids)
    if not ids:
        print(f"   {r['id']:<10} -> NO TEST")
        holes += 1
        continue
    res = [f"{i}:{test_ids[i]['result'] or 'not run'}" if i in test_ids else f"{i}:MISSING" for i in ids]
    print(f"   {r['id']:<10} -> {', '.join(res)}")
    holes += sum(1 for i in ids if i not in test_ids or test_ids[i]["result"] != "pass")
for t in tests:
    if t["id"] not in linked:
        print(f"   {t['id']:<10} -> test without requirement")
        holes += 1

print("3) FMEA ranking, RPN = S*O*D before -> after the measure:")
for f in sorted(fmea, key=lambda f: -int(f["S"]) * int(f["O"]) * int(f["D"])):
    before = int(f["S"]) * int(f["O"]) * int(f["D"])
    after = int(f["S_after"]) * int(f["O_after"]) * int(f["D_after"])
    flag = "  <- S>=9: review regardless of RPN" if int(f["S"]) >= 9 and before < 100 else ""
    print(f"   {f['id']} RPN {before:3} -> {after:3}  S={f['S']}{flag}")

distinct = {s * o * d for s in range(1, 11) for o in range(1, 11) for d in range(1, 11)}
print(f"4) RPN takes {len(distinct)} distinct values out of 1..1000; RPN 72 arises from "
      f"{sum(1 for s in range(1, 11) for o in range(1, 11) for d in range(1, 11) if s * o * d == 72)} (S,O,D) triples")

# 5) A fault tree that shares the FMEA IDs (section "Fault tree analysis"). Gate -> (AND|OR, inputs);
# an input that is not a gate is a basic event; NO-BKP is a house event, switched on or off per case.
TREE = {
    "TOP": ("OR", ["G-RC", "G-5V", "F-11", "F-15"]),   # loss of controlled flight
    "G-RC": ("AND", ["F-07", "G-FS"]),                 # RC link lost AND the failsafe does not act
    "G-FS": ("OR", ["F-12", "F-16"]),                  # parameters renamed OR failsafe never set up
    "G-5V": ("OR", ["G-BEC", "CC-1"]),                 # the FC and the receiver lose 5 V
    "G-BEC": ("AND", ["F-14", "G-BKP"]),               # main BEC fails AND no working backup
    "G-BKP": ("OR", ["F-17", "NO-BKP"]),               # backup BEC (to FC and receiver) fails OR none
}
P = {"F-07": 5e-3, "F-11": 1e-3, "F-12": 1e-3, "F-14": 1e-3, "F-15": 1e-4,  # illustrative, per flight
     "F-16": 5e-3, "F-17": 1e-3, "CC-1": 2e-4}


def prod(events):
    p = 1.0
    for e in events:
        p *= P[e]
    return p


def cut_sets(top, house):
    """MOCUS-style expansion from the top: an OR gate adds rows, an AND gate adds events to a row."""
    table = [[top]]
    while any(e in TREE for row in table for e in row):
        new = []
        for row in table:
            gate = next((e for e in row if e in TREE), None)
            if gate is None:
                new.append(row)
                continue
            kind, inputs = TREE[gate]
            rest = [e for e in row if e != gate]
            new += [rest + [i] for i in inputs] if kind == "OR" else [rest + inputs]
        table = new
    sets = {frozenset(e for e in row if e not in house)          # a house event that is on drops out
            for row in table if all(house.get(e, True) for e in row)}  # one that is off kills the row
    minimal = [s for s in sets if not any(o < s for o in sets)]  # absorption: A + A*B = A
    return sorted(minimal, key=lambda s: (len(s), sorted(s)))


MAX_SETS = 16  # inclusion-exclusion has 2^m - 1 terms for m cut sets; above this, the sum only


def p_exact(sets):
    """Exact P(TOP) for independent basic events, by inclusion-exclusion over the minimal cut sets:
    + every set, - every pair together, + every triple together, ...; a group of sets occurs together
    with the product of P over the union of its events (each event counted once). None if too many sets."""
    if len(sets) > MAX_SETS:
        return None
    total = 0.0
    for mask in range(1, 1 << len(sets)):
        group = [s for k, s in enumerate(sets) if mask >> k & 1]
        total += (-1) ** (len(group) + 1) * prod(frozenset().union(*group))
    return total


print("5) Fault tree, TOP = loss of controlled flight; minimal cut sets, P per flight (illustrative):")
for label, house in (("backup 5 V fitted (NO-BKP off)", {"NO-BKP": False}),
                     ("no backup 5 V (NO-BKP on)", {"NO-BKP": True})):
    mcs = cut_sets("TOP", house)
    print(f"   {label}")
    for order in sorted({len(s) for s in mcs}):
        row = ", ".join(f"{'+'.join(sorted(s))} {prod(s):.1e}" for s in mcs if len(s) == order)
        print(f"     order {order}: {row}")
    exact = p_exact(mcs)
    print(f"     P(TOP) rare-event sum {sum(prod(s) for s in mcs):.4e}, "
          + (f"exact {exact:.4e}" if exact is not None else f"exact skipped: {len(mcs)} cut sets > {MAX_SETS}"))
missing = sorted(set(P) - {f["id"] for f in fmea})
print(f"   basic events with no FMEA row yet: {', '.join(missing)}")

print(f"holes: {holes}")
sys.exit(1 if holes else 0)
```

**How to run it.** Any folder will do, for example the root of your project repository; save the block in a plain-text editor such as VS Code or Notepad++, not Word, and open a terminal in that folder. The part `echo $?` after the semicolon prints the exit code of the script: here it is 1, because holes are found: the three planted mistakes and one test that was not run. In Windows PowerShell type `py trace_lab.py; echo $LASTEXITCODE` instead. Your output must match the block below; the paragraph after it reads the five numbered parts. What you replace later with your own data is the three text blocks `REQS`, `TESTS` and `FMEA` at the top of the file and, in block 5, the `TREE` dictionary and the `P` probabilities; with your own data an exit code of 0 means that no hole was found.

The script output (Python 3, run while preparing the module; exit code 1):

```text
1) Requirement lint (INCOSE R7 vague terms, R34 measurable, method in I/A/D/T):
   R-SAF-01   OK
   R-PWR-01   OK
   R-PWR-03   OK
   R-OPS-02   vague term, no number
   R-LNK-01   OK
2) Trace matrix:
   R-SAF-01   -> T-12:pass, T-31:pass
   R-PWR-01   -> T-05:pass
   R-PWR-03   -> NO TEST
   R-OPS-02   -> T-40:not run
   R-LNK-01   -> T-20:pass
   T-77       -> test without requirement
3) FMEA ranking, RPN = S*O*D before -> after the measure:
   F-12 RPN 216 ->  54  S=9
   F-11 RPN 168 ->  72  S=8
   F-14 RPN 162 ->  81  S=9
   F-07 RPN  72 ->  72  S=9  <- S>=9: review regardless of RPN
   F-15 RPN  60 ->  60  S=10  <- S>=9: review regardless of RPN
4) RPN takes 120 distinct values out of 1..1000; RPN 72 arises from 24 (S,O,D) triples
5) Fault tree, TOP = loss of controlled flight; minimal cut sets, P per flight (illustrative):
   backup 5 V fitted (NO-BKP off)
     order 1: CC-1 2.0e-04, F-11 1.0e-03, F-15 1.0e-04
     order 2: F-07+F-12 5.0e-06, F-07+F-16 2.5e-05, F-14+F-17 1.0e-06
     P(TOP) rare-event sum 1.3310e-03, exact 1.3306e-03
   no backup 5 V (NO-BKP on)
     order 1: CC-1 2.0e-04, F-11 1.0e-03, F-14 1.0e-03, F-15 1.0e-04
     order 2: F-07+F-12 5.0e-06, F-07+F-16 2.5e-05
     P(TOP) rare-event sum 2.3300e-03, exact 2.3283e-03
   basic events with no FMEA row yet: CC-1, F-16, F-17
holes: 4
```

How to read it. Block 1 catches `R-OPS-02` "fast and easy": that is a violation of R7 from the theory section; rewrite it along the lines of "battery swap ≤ 2 min without tools". Block 2 finds three holes: a requirement without a test (`R-PWR-03`), a test that has not been run (`T-40`) and a test without a requirement (`T-77`). Block 3 sorts the FMEA by RPN and flags the rows with S ≥ 9 and RPN below 100 that the sorting would otherwise bury: the battery strap failure (`F-15`, S = 10) comes last but is reviewed regardless. Block 4 is the proof of the RPN weakness from the theory section. Block 5 expands the fault tree twice. With the backup 5 V fitted it finds three order-one cut sets (`CC-1`, `F-11`, `F-15`), the single points of failure, and three order-two sets; with the house event `NO-BKP` on, `F-14` joins the order-one list and absorbs `F-14+F-17`. The rare-event sum and the exact value differ by less than 0.1 % (1.3310e-03 against 1.3306e-03, 2.3300e-03 against 2.3283e-03): the sum overcounts only the cases in which two or more cut sets occur together, and here those add up to less than 2e-06. The exact value is computed by inclusion–exclusion over the cut sets, 63 terms for six sets; on your own tree with more than 16 cut sets the script prints `exact skipped` next to the sum, which then stays the estimate, from above for independent basic events. The last line lists the basic events that the tree needs and the FMEA does not have yet; it is a note, not a hole, so `holes` and the exit code do not change. The goal for your own project is `holes: 0` and exit code 0.

### Step 5. Package and handover
Assemble the package (items 1–9), put it aside for a week, then go through it yourself with the task "prepare the vehicle for flight from the documentation", looking at nothing but the package, and turn the list of questions that came up into fixes.

### Worked example: requirement, test, traceability
- **Requirement:** `R-SAF-01` says that when the RC signal is lost for more than 1 s, the vehicle performs RTL; it is verified by test. Source: FMEA row `F-07` "RC link loss".
- **Test:** `T-12` is a SITL test that switches off the RC input in LOITER 50 m from home; the expected result is RTL mode within 1.5 s and landing within 3 m of home. Stage 2 is a field test after the bench stage with the props off: at 20 m altitude with an observer, nobody within 15 m (30 m for 7″ and larger and for an X8) of the flight path, RTL first from a switch (`RCx_OPTION = 4` on a free channel, assigned and checked on the bench as in `ap-safety-fs`), then the transmitter off. Abort: if RTL has not started within 2 s, switch the transmitter on, put the throttle stick in the middle, move the mode switch to another position (from LOITER to ALT_HOLD) and land by hand; the firmware acts only on a change of position, so a switch that already stands on LOITER does not stop an RTL that starts late.
- **Traceability** (a fragment of the matrix):

| Requirement | Source | Test | Result |
|---|---|---|---|
| R-SAF-01 | FMEA F-07 | T-12 (SITL), T-31 (field) | pass 2026-11-09 |
| R-PWR-01 | power budget | T-05 (bench, hover current) | pass |

- **FMEA:** RPN = S × O × D (each 1–10). The row "5 V BEC failure: S 9, O 3, D 6 → RPN 162; mitigation: backup power for the FC and the receiver (a second BEC with ORing, as in `el-redundancy`), a voltage check in the preflight checklist → D 3, RPN 81".

### What you should end up with
- Every requirement has an ID, a statement with a number, a verification method and at least one test. A requirement without a test and a test without a requirement are two kinds of the same hole.
- The top three FMEA risks are closed with mitigations, and you can see how far their RPN dropped.
- The README answers "how do I prepare the vehicle for flight" without the author around. The CHANGELOG is by date: what changed and why, with a link to a requirement or a test.

Self-check: the lab is done when the requirements have IDs and are traced to tests in the matrix, the FMEA with 15+ rows and mitigations for the top three risks is ready, the fault tree for "loss of controlled flight" lists its minimal cut sets by order, every one of its basic events has an FMEA row and every order-one set has a mitigation or an explicit acceptance, and the README and the changelog have survived your own rereading a week later: every question that came up is recorded and closed with an edit to the document. For the step 4 script (the hardware-free path): on the built-in data the output matches the reference: `R-OPS-02` is flagged "vague term, no number", the matrix has exactly three holes (`R-PWR-03` without a test, `T-40` not run, `T-77` without a requirement), the FMEA is sorted 216 → 168 → 162 → 72 → 60 with flags on `F-07` and `F-15`, block 4 prints 120 values and 24 triples, block 5 prints the order-one cut sets `CC-1`, `F-11`, `F-15` with the backup 5 V fitted and adds `F-14` without it, with an exact P(TOP) of 1.3306e-03 and 2.3283e-03 and `CC-1, F-16, F-17` as basic events with no FMEA row, `holes: 4`, exit code 1. On your own tables: `holes: 0` and exit code 0.

**Reference answer for self-check.** Compare your rows with the worked example. A correct requirement looks like `R-SAF-01`:
- a number in the statement (signal lost for more than 1 s → RTL)
- a verification method
- a source (FMEA row `F-07`)
- a test with a numeric expectation (`T-12`: RTL within 1.5 s, landing within 3 m)
A correct FMEA row: RPN = S × O × D recalculated after the mitigation and lowered through O or D, as in 162 → 81 with D 6 → 3. Common mistake #1: a requirement without a number, so its test ends up being "by feel"; rewrite it with a number and a method. Common mistake #2: the matrix still has a requirement without a test or a test without a requirement; that is a hole, not a formatting nit. Common mistake #3: the script printed `holes: 3` on the built-in data: test `T-40` with an empty result was counted as passed; "not run" is a hole too. Common mistake #4: a safety requirement closed only by a SITL test; by the NASA methods that is analysis, and it still needs a test on hardware. A correct fault tree: every basic event is an FMEA row with the same ID, every order-one cut set is on the list of single points of failure and has a mitigation or an explicit acceptance whatever its S (`F-11` has S 8 and is still order one), and every AND gate has been checked for what its inputs share. Common mistake #5: the two BECs entered under an AND gate with nothing above it, so the tree shows only `F-14+F-17` at 1.0e-06 and misses the shared connector `CC-1` at 2.0e-04, which is order one.

## diagnostics
- **Symptom:** there are requirements, but the tests are "by feel"
  - Possible cause: the acceptance criteria are not numeric.
  - What to do: rewrite them with numbers and a method; a requirement without a method is not a requirement.
- **Symptom:** everything broke after a firmware update
  - Possible cause: no regression tests and no rollback.
  - What to do: set a tag before the update, keep a regression set, put a rollback procedure in the documentation.
- **Symptom:** handing the project over took weeks
  - Possible cause: the knowledge is in someone's head, not in the package.
  - What to do: run the handover test, write ADRs, keep an interface table.
- **Symptom:** a serious failure "got lost" at the bottom of the FMEA
  - Possible cause: sorting by RPN only; a row with S = 10 and good detection gives a small product.
  - What to do: apply the S ≥ 9 rule and review such rows regardless of RPN; the practice script flags them.
- **Symptom:** everything "passes" in SITL, but on the vehicle the failsafe behaved differently
  - Possible cause: SITL checked a model with default parameters (analysis), not your vehicle with your `FS_*` (test).
  - What to do: give safety requirements two tests in the matrix: SITL with your own parameters and a stage on hardware; the firmware tag and the parameter file go into the test record.
- **Symptom:** a test "passed", but after a config edit nobody knows whether it applies to the current version
  - Possible cause: there is no baseline; the test result was recorded without a tag.
  - What to do: every test record carries a git tag; after a change, run the mandatory regression set.
- **Symptom:** the FMEA was written once and went stale
  - Possible cause: there is no process for updating it after incidents.
  - What to do: an incident review ends with a row in the FMEA and a change to a mitigation.
- **Symptom:** the fault tree shows two BECs under an AND gate, yet one connector fault still cut power to the FC and the receiver
  - Possible cause: both BECs feed the FC and the receiver through one connector or harness, a common cause that the tree did not model.
  - What to do: add the shared part as its own basic event under an OR gate above the AND gate and recompute the cut sets; on the vehicle, give the two supplies separate connectors and paths, so that the shared part is no longer an order-one cut set.
- **Symptom:** the rare-event sum of the cut sets is far above the exact value, or above 1
  - Possible cause: the cut sets are not rare, for example because the probabilities are per season or per hundred flights instead of per flight; then cut sets often occur together, and the sum counts those cases more than once.
  - What to do: give the probabilities per flight and use the exact value that block 5 prints; if the script skipped it (more than 16 cut sets), report the sum as an estimate from above, valid for independent basic events, and name the cut sets that make up most of it.

## references
- INCOSE — Technical publications (Systems Engineering Handbook) | https://www.incose.org/publications/products/technical-publications | secondary | B
- NASA — Systems Engineering Handbook, NASA/SP-2016-6105 Rev2 (NTRS) | https://ntrs.nasa.gov/citations/20170001761 | primary | A
- ArduPilot — Developer: testing and autotest as an example of verification practice | https://ardupilot.org/dev/docs/the-ardupilot-autotest-framework.html | primary | A
- NASA Systems Engineering Handbook, §5.3 Product Verification (methods: inspection, analysis, demonstration, test) | https://www.nasa.gov/seh/5-3-product-verification | primary | A
- INCOSE Guide to Writing Requirements v4 (2023) — summary sheet: characteristics C1–C15, rules R1–R42 | https://www.incose.org/docs/default-source/working-groups/requirements-wg/guidetowritingrequirements/incose_rwg_gtwr_v4_summary_sheet.pdf | primary | A
- Easy Approach to Requirements Syntax (EARS) — patterns and origin | https://en.wikipedia.org/wiki/Easy_Approach_to_Requirements_Syntax | secondary | B
- AIAG — FMEA: AIAG & VDA FMEA Handbook (7-step approach, Action Priority instead of RPN) | https://blog.aiag.org/its-here...claim-your-copy-of-the-new-aiag-vda-fmea-handbook-today | primary | B
- Michael Nygard — Documenting Architecture Decisions (2011) | https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions | primary | A
- ArduPilot source, tag Copter-4.7.3: Tools/autotest/arducopter.py (ThrottleFailsafe) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.3/Tools/autotest/arducopter.py | primary | A
- NASA — Fault Tree Handbook with Aerospace Applications, Version 1.1 (Vesely, Stamatelatos et al., NASA OSMA, August 2002) | https://extapps.ksc.nasa.gov/reliability/Documents/Fault_Tree_Handbook_with_Aerospace_Applications_August_2002.pdf | primary | A
- US NRC — NUREG-0492 Fault Tree Handbook (Vesely, Goldberg, Roberts, Haasl, 1981), chapter I: FMEA and FTA; chapter IV: fault tree symbols | https://www.nrc.gov/docs/ML1007/ML100780465.pdf | primary | A
- US NRC — NUREG/CR-0670 A Modular Approach to Fault Tree Analysis (J. Olmos, L. Wolf, MIT, MITNE-209, 1979), §1.6.1: MOCUS | https://www.osti.gov/servlets/purl/6052603 | primary | B
- US NRC — NUREG/CR-5964 SAPHIRE Technical Reference Manual (Russell, Atwood, Sattison, Rasmuson; EG&G Idaho / INEL, 1993): probability of intersection and union, absorption, common cause events, house events | https://www.osti.gov/servlets/purl/10120495 | primary | B
- IEC 61025:2006 Fault tree analysis (FTA), ed. 2.0: abstract | https://webstore.iec.ch/publication/4311 | primary | B
- US NRC — Module F: Systems Analysis Using Fault Trees (training slides; cut sets, absorption, the cut-set sum on slide F-24) | https://www.nrc.gov/docs/ML1216/ML12160A316.pdf | secondary | B

## checklist
- Requirements with an ID, a criterion and a verification method
- Architecture with an interface table, budgets and ADRs
- A system FMEA with mitigations and links to tests
- A traceability matrix with no empty cells
- The requirements pass INCOSE rules R7/R8/R18 and follow the EARS patterns, each with a method letter I/A/D/T
- The trace script gives `holes: 0`; FMEA rows with S ≥ 9 are closed with a mitigation regardless of RPN
- A fault tree for "loss of controlled flight" with minimal cut sets by order; every order-one set has an FMEA row and a mitigation or an explicit acceptance, and every AND gate is checked for a common cause
- The documentation package passed the handover test
