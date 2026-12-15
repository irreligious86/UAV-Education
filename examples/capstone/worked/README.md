# Worked example — the end-to-end project, part 1

One real vehicle taken through the first seven stages of the capstone `cap-end-to-end`
(`docs/END-TO-END-PROJECT.md`), each stage ending in its artifact. It is the folder a student would have after
stage 7, filled in from the templates one level up (`examples/capstone/`). Read it for the shape, not to copy the
numbers.

**Stages covered:** 1–7 (part 2, plan slot 61, adds the rest of the verification side)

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
| 11 | Bench checks | `el-measure` | slot 61: protocols for T-03, T-07/T-08, T-10 |
| 12 | Software setup | `ap-setup-scratch` | not yet |
| 13 | Telemetry analysis | `ap-logs` | not yet (T-05, the hover log) |
| 14 | Simulation and ground tests | `ap-sitl` | not yet (T-09, T-11) |
| 15 | Compliance check | `eng-systems`, `eng-method-101` | slot 61: the compliance matrix |
| 16 | Documentation | `eng-systems` | slot 61: the project page; the report later |

## Where the matrix stands after stage 7

Three tests are analyses and are closed now: T-01 (the des-sizing run, reproduced 2026-12-15), T-06 (this power
budget) and T-12 (the link budget in ADR-004). The other nine have an empty result and date: they are planned,
and every requirement that depends only on them is **not proven** — not met, not failed. The checker accepts an
empty result; `trace_lab.py` would count each one as a hole, which is the honest reading at this stage.

```
python3 examples/capstone/check_package.py examples/capstone/worked
```

The line "Stages covered: 1–7" above tells the checker not to ask for the files of stages 8–16 yet
(`wiring.csv`, `test-protocol.md`, `technical-report.md`); everything that is present is checked in full.

## Open items handed to part 2

- Gimbal current and interface — datasheet needed (sizing.md, item 1).
- Endurance between 24.5 and 28.8 min depending on how optimistic the motor table is (item 3): T-03 and T-05 decide.
- No mass margin in the sizing (item 4): T-02, weighing by groups.
- P45B continuous current for the 0.6 peak rule (item 6); ESC, FC and frame models (bom.csv); prices are left
  empty rather than invented.
