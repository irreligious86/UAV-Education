# The end-to-end engineering project (plan slot 58)

The brief (`docs/reviews/2026-12-03/02-audit-and-development-brief.ru.md` §3.2) asks for one vehicle taken through
all sixteen stages of development, with an artifact at the end of each. The gap analysis (`docs/audit/GAPS.md`,
topic A) found the stages covered one by one across the course and never walked together: existing capstones take
slices (`cap-designer` requirements and sizing, `cap-electronics` the power side, `cap-foundation` the build
passport), and the words "test protocol", "fault log" and "technical report" appear nowhere as artifacts.

**It is a capstone, not a lesson.** There is nothing new to teach: every stage already has a module that teaches it.
What is missing is the thread — one vehicle, one folder, each stage handing its artifact to the next. A lesson would
have to repeat sixteen other lessons; a capstone points at them and asks for the result.

## Where it lives

`data/curriculum.json`, elective group `endtoend` → capstone `cap-end-to-end` ("Сквозной проект: от ТЗ до сдачи").
The group has no modules of its own: the project's prerequisite is the stage table, not a track. The page is built
by `render_capstone`, which now renders a `stages` table when the capstone has one (stage, where in the course, the
artifact). `cap-4-firmwares` stays what it was, the elective named on the home page.

## The sixteen stages

Each row is a stage of the brief, the module that teaches it, and the artifact the stage ends with. Two stages point
at modules that are still in the plan (`eng-docs`, slot 63, for the schematic standard; `el-bench-power` for the lab
supply and the electronic load); until those exist the row names the nearest module and says so in a note, so the
project is walkable today.

The three verdicts of the compliance matrix are the ones `eng-method-101` §6 already defines: **met**, **not met**,
**not proven**. The last one is the point of the stage: a requirement nobody tested is not met, and saying so is the
difference between an engineering folder and a photo album.

## What it reuses, deliberately

- **The acceptance package** (`data/qualifications.json`, `package`) is unchanged: one repository or archive, source
  files rather than screenshots, date and version on every log, video where the criterion is about behaviour, a
  safety statement. The capstone does not invent a second format.
- **Traceability** is `eng-systems` ("Verification and validation", `trace_lab.py`, which exits 1 on a hole) and
  `eng-method-101` ("Traceability"). The capstone asks for the matrix, it does not re-teach it.
- **The reference vehicle** is the one `des-sizing` already converges on (3.0 → 3.73 → 4.29 kg, the 17″ quad at
  28.8 min and T/W 2.05) — slot 60 writes the worked example around it rather than inventing a second aircraft.
- **The rubric** keeps the shape every capstone uses (criterion, bad, good) and ends with the "Системность" row that
  the other capstones carry, here as a change traced along the chain from a heavier motor to a failed requirement.

## What the next slots add

| Slot | What |
|---|---|
| 59 | **done**: `examples/capstone/` — requirements and tests in the `trace_lab.py` columns, bill of materials, power budget in the `power_lab.py` branch shape, wiring table, a filled test protocol, the report's skeleton, and `check_package.py` |
| 60 | **done**: `examples/capstone/worked/` — the `des-sizing` 17″ quad (4.29 kg, 1.0 kg payload, 6S3P) through stages 1–7: statement of work, architecture with four ADRs, 12 requirements and 12 tests (3 analyses closed, 9 planned), BOM as the sizing's mass budget, power budget, and `sizing.md` reconciling every figure with the lesson (on-board power 13.25 W against the assumed 10 W; endurance 24.5–28.8 min across the table's 5–10 % optimism; no mass margin); `check_package.py` now accepts a "Stages covered: 1–N" folder and an empty price |
| 61 | **done**: `worked/protocols/` — T-03 (thrust stand), T-07/T-08 (5 V ripple, main-lead drop), T-10 (failsafe without props) with expected values, limits and guard bands computed from the course and every measured cell left "to be measured" (no hardware run); `compliance-matrix.md`: 3 met, 0 not met, 9 not proven (25 min and T/W ≥ 2.0 not proven, no mass margin); the capstone page links the worked folder |
| 62 | **done**: independent check of the worked example — about 180 figures: ≈120 derived ones recomputed from their inputs (des-sizing `size()`, `power_lab.py` formulas, link budget, guard bands), ≈60 quotes checked or diffed against the lessons; fixed: link margins 20.5 / 10.4 → 20.3 / 10.2 dB (the lesson's script, not its rounded prose), gimbal budget 63 → 60 W, R-PWR-01 margin 1.2 → 1.4 %, T-03 calibration to 3000 g; ESC rule settled — R-ESC-01 stays 22.1 A (flight rule), the ESC is bought at ≥ 37.5 A because T-03 runs it on the stand |
| 63 | the `eng-docs` module, which stage 8 and the schematic templates point at |

## The templates (slot 59)

`examples/capstone/` holds the six files the capstone asks for and a checker. The template rows are a 7″ 6S quad
with a 1.2 kg payload (the branches of `power_lab.py`), only to show the shape of a row; the worked example of
slots 60 and 61 is the 17″ quad `des-sizing` converges on (corrected 15 Dec: the slot-59 text called the 7″ the
`des-sizing` vehicle).

The columns are not decoration. `requirements.csv` and `tests.csv` carry exactly the columns of `trace_lab.py`
(`id,text,method,source,test` and `id,stage,result,date`), so the script the student already ran in `eng-systems`
reads his own project unchanged; `power-budget.csv` follows the branch table of `power_lab.py`.
`tests/py/test_capstone_templates.py` asserts that those two header lines still match the lesson, so the templates
cannot drift away from the scripts.

`check_package.py` exits 1 and names what is wrong: a requirement with no test or pointing at a test that does not
exist, a test nobody requires, a requirement with no number or with a vague word (the INCOSE R7 list of
`trace_lab.py`), a result with no date, a part with no reason or no rejected alternative, a converter rated below
1.5 × peak, a wiring line with no protocol. It is the mechanical half of the capstone's "no empty cells in the
matrix" criterion; the half that needs a human is whether the test actually tests the requirement.

## Honest limits

- The project is **self-assessed**, like every capstone here (`docs/PROGRESS-STATUSES.md`): the criteria are written
  so that each one is a number, a log or a file, but nobody checks them for the student. A cohort that needs a
  verdict uses the practical qualification (`docs/QUALIFICATION.md`), where a reviewer signs the record.
- Two stages lean on modules that are not written yet (above). Until then stage 8 is a wiring table rather than a
  drawn schematic to a standard, and stage 11 is the bench measurements `el-measure` already teaches.
- Nothing here requires a real flight: stages 13 and 14 can be closed from SITL and bench records, and the criteria
  say so. A project closed that way is honest as long as the matrix says which requirements stayed "not proven".
