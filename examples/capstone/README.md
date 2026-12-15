# Capstone templates — the end-to-end project

Seven templates and one checker for the capstone `cap-end-to-end` ("Сквозной проект: от ТЗ до сдачи",
`docs/END-TO-END-PROJECT.md`). Copy this folder into your own project repository, replace the example rows with
your own, and run the checker before you call a stage finished.

The example rows describe a 7″ 6S quadcopter with a 1.2 kg payload (its 5 V and 12 V branches are the ones of
`power_lab.py` in `el-power-design`). They are there to show the shape of a filled row, not to be kept. The full
worked example — the 17″ quad that the sizing script of `des-sizing` converges on — is in `worked/`.

| File | Stage of the project | What it is |
|---|---|---|
| `requirements.csv` | 3, 15 | requirements with IDs, the method (I/A/D/T), the source and the test that closes each one |
| `tests.csv` | 11, 14, 15 | the tests those requirements point at: stage, result, date |
| `bom.csv` | 4 | the bill of materials: what, how much, how heavy, why this part and which alternative was dropped |
| `power-budget.csv` | 7 | the branches: voltage, typical and peak current, converter and its rating, wire, drop |
| `wiring.csv` | 9 | the connection table: from, to, signal, protocol, voltage, wire |
| `test-protocol.md` | 11 | one filled protocol, as an example of the shape: conditions, pass criterion, abort conditions, method, numbers, verdict, who checked |
| `fault-log.csv` | 11–15 | the fault log: one row per fault, with its severity, the FMEA row it belongs to, the fix and the test that shows the fix works (module `eng-docs`) |
| `technical-report.md` | 16 | the report's skeleton with the guidance for each section |

The CSV columns are not decoration: `requirements.csv` and `tests.csv` use the columns of `trace_lab.py` from the
module `eng-systems`, so the same script that lints requirements and builds the traceability matrix reads these
files unchanged. `power-budget.csv` follows the branch table of `power_lab.py` in `el-power-design`.

## The checker

```
python3 check_package.py            # this folder
python3 check_package.py ~/project-01
```

It exits 1 and prints what is wrong. What it looks for is what nobody notices by eye:

- a requirement with no test — the hole the traceability matrix exists to find;
- a test that no requirement asks for, or a requirement pointing at a test that is not in `tests.csv`;
- a requirement with no number in it, or with a vague word ("fast", "reliable", "long") — INCOSE R7 and R34, the
  same list `trace_lab.py` uses;
- a result with no date, a verdict that is neither `pass` nor `fail`;
- a part with no reason and no rejected alternative — a choice with no alternative is not a choice;
- a converter whose rating is below 1.5 × peak current, a peak below the typical, a wiring line with no protocol;
- a fault whose status its own cells do not support: a cause with no status change, a fix with no test, `verified`
  by a test that is not in `tests.csv` or did not pass, no FMEA row and no `new`.

To see it work, take the test id away from one requirement in `requirements.csv` and run it again:

```
  R-SAF-01: no test — the matrix has a hole
  T-02: a test no requirement asks for
```

The course's own `tests/py/test_capstone_templates.py` runs this checker on these files on every build, so the
templates cannot drift away from the checker or from the columns of the two lab scripts.

## What a filled folder looks like

```
project-01/
  README.md                 <- what this is, and a link to each artifact of the 16 stages
  requirements.csv
  tests.csv
  bom.csv
  power-budget.csv
  wiring.csv
  protocols/T-04.md         <- one file per test, from test-protocol.md
  protocols/T-07.md
  logs/2026-12-06-hover.bbl <- the source file, not a screenshot
  config/bf-4.5.6-2026-12-05.txt
  report.md                 <- from technical-report.md
```

Dates, firmware versions and what was checked belong on every log and configuration file
(`data/qualifications.json`, the acceptance package).
