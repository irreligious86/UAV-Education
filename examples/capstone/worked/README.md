# Worked example — the end-to-end project

One real vehicle taken through the capstone `cap-end-to-end` (`docs/END-TO-END-PROJECT.md`), each stage ending in
its artifact. Part 1 (plan slot 60) is the design side, stages 1–7; part 2 (slot 61) is the verification side that
can be written before the vehicle exists: three bench protocols and the compliance matrix. It is the folder a
student would have before the first part is bought, filled in from the templates one level up
(`examples/capstone/`). Read it for the shape, not to copy the numbers.

**Stages covered:** 1–7, plus the paper half of 11 (protocols written, not run) and 15 (the matrix)

**The vehicle** is the one `des-sizing` converges on: a quadcopter on 4 × T-Motor MN4014 KV330 with 17×5.8
props, 6S3P Li-Ion (Molicel P45B), 1.0 kg payload, take-off mass 4.29 kg, 28.8 min of hover to a 20 % reserve,
T/W 2.05 on a sagged pack. Note: the templates' README calls their example "a 7″ 6S quad with a 1.2 kg payload";
that is not what the lesson's script produces — see `sizing.md`, item 5.

Every number comes from a course lesson, from the des-sizing output, or from arithmetic written next to it.
Where the course has no figure, the file says **datasheet needed** instead of guessing; parts are named as a class
and the figure the course uses for it.

## The stages and their artifacts

| # | Stage | Course module | Artifact here |
|---|---|---|---|
| 1 | Statement of work | `des-sizing` | [sizing.md — stage 1](sizing.md#stage-1-statement-of-work-mission-in-numbers) |
| 2 | Architecture | `eng-systems` | [architecture.md](architecture.md): block diagram, interfaces, ADR-001…004 |
| 3 | Requirements | `eng-systems`, `eng-method-101` | [requirements.csv](requirements.csv) and [tests.csv](tests.csv) |
| 4 | Component choice | `f-components-choice` | [bom.csv](bom.csv) — the mass groups of the sizing, 4293 g in all |
| 5 | Propulsion | `des-sizing` | [sizing.md — stage 5](sizing.md#stage-5-propulsion--the-script-output) |
| 6 | Energy | `des-sizing` | [sizing.md — stage 6](sizing.md#stage-6-energy-budget) |
| 7 | Power design | `el-power-design` | [power-budget.csv](power-budget.csv) |
| 8 | Electrical schematic | `el-wiring` (`eng-docs`, slot 63) | not yet |
| 9 | Controller and peripherals | `f-fc-sensors`, `el-peripherals` | not yet: `wiring.csv` needs the FC model |
| 10 | Assembly | `el-wiring` | not yet |
| 11 | Bench checks | `el-measure`, `des-thrust-stand`, `f-safety` | written, not run: [T-03](protocols/T-03.md) thrust stand, [T-07/T-08](protocols/T-07-T-08.md) 5 V ripple and main-lead drop, [T-10](protocols/T-10.md) failsafe without props |
| 12 | Software setup | `ap-setup-scratch` | not yet |
| 13 | Telemetry analysis | `ap-logs` | not yet (T-05, the hover log) |
| 14 | Simulation and ground tests | `ap-sitl` | not yet (T-09, T-11) |
| 15 | Compliance check | `eng-systems`, `eng-method-101` | [compliance-matrix.md](compliance-matrix.md): 3 met, 0 not met, 9 not proven |
| 16 | Documentation | `eng-systems` | this README and the link from the capstone page; the report (`technical-report.md`) after a real build |

## Where the matrix stands

Three tests are analyses and are closed: T-01 (the des-sizing run, reproduced 2026-12-15), T-06 (the power budget)
and T-12 (the link budget in ADR-004). No other analysis could be closed in part 2: T-04 needs an ESC model, and
the rest are measurements. The other nine tests keep an empty result and date — planned, not failed.

[compliance-matrix.md](compliance-matrix.md) gives every requirement its verdict: **3 met** (R-MIS-02, R-PWR-02,
R-LNK-01, all by analysis), **0 not met**, **9 not proven**. Among the nine: the 25 min endurance (R-MIS-01:
the analysis spans 24.5–28.8 min), T/W ≥ 2.0 (R-PRF-01: 1.84 ± 0.24 once the course's correction for table data
and the unweighed mass are applied — the no-mass-margin finding of `sizing.md` item 4), and the hover current
(R-PWR-01: 1.4 % of margin on paper).

```
python3 examples/capstone/check_package.py examples/capstone/worked
```

The line "Stages covered: 1–7" above tells the checker not to ask for the files of stages 8–16 yet
(`wiring.csv`, `test-protocol.md`, `technical-report.md`); everything that is present is checked in full. The
protocols live in `protocols/`, one file per bench session, as the templates' README lays the folder out.

## The protocols: what is computed and what is left to measure

There is no hardware run behind this folder, so no protocol contains a measured number. Each one carries what the
course lets you write before the run: the expected values with their arithmetic, the instruments and why, the
limits that follow from the requirement, the guard band of `eng-method-101` §6, and a verdict of **not proven**.

| Protocol | From the course | Left to measure |
|---|---|---|
| [T-03](protocols/T-03.md) thrust stand | MN4014 17×5.8 table rows; 2195 g at 20.4 V; hover 107.5 W / 4.84 A; 10 kg load cell, 25 A fuse; thresholds 2160 g (met) and 2133 g (not met) per motor with four motors measured | thrust, current, rpm, g/W on four motors at 22.2 and 20.4 V |
| [T-07/T-08](protocols/T-07-T-08.md) power path | 5 V load 0.69/0.84 A; course ripple range < 50–100 mV; loop 1.863 mΩ, 0.153 V hot at 68.7 A, limit R ≤ 2.614 mΩ; why 68.7 A is not run on the bench | ripple in three conditions; loop and connector resistance at 5–30 A |
| [T-10](protocols/T-10.md) failsafe, props off | parameters and why; the course's recorded SITL run (ground disarm in about 1 s, RTL after 0.99 s) as the expectation | reaction time, messages and log on this vehicle |

## What remains for a real build

- Stages 8–10, 12–14 and the report: wiring table (needs the FC model), assembly, `.param` file, hover log, SITL
  on this vehicle's parameters.
- Run the protocols (stage 11) and T-02, T-04, T-05, T-09, T-11; then re-run the matrix. With the figures above,
  expect R-PRF-01 and R-PWR-01 to be decided by a few percent of drive losses — and a design change, not a retest,
  if they fail.
- Still open from part 1: gimbal current and interface (datasheet needed, `sizing.md` item 1); P45B continuous
  current for the 0.6 peak rule (item 6); ESC, FC and frame models (`bom.csv`); prices left empty rather than
  invented.
