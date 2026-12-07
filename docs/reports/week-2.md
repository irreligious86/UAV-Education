# Week 2 report, 5–7 December 2026

Plan: `docs/DEV-PLAN-4W.md`, slots 29–56, stage 2 "knowledge control" (dated 10–17 December). Done by 7 December
11:30 UTC, about ten days ahead of the dated schedule, because the hourly rolling plan (`docs/NEXT-STEPS.md`) runs a
step an hour. Daily detail: `docs/daily/2026-12-05.md`, `docs/daily/2026-12-06.md`. 60 commits since the week-1 report.

## Status of the week-2 slots

| Slots | What | Status |
|---|---|---|
| 29–38 | Lab standard (`docs/LABS.md`): a lab card, numbered steps and a self-check line in all 176 lessons, RU and EN; the rule is an error in publish and CI | done |
| 39–41 | Progress statuses ИЗУЧЕН / ВЫПОЛНЕН / ПРОВЕРЕН / ЗАЧТЁН; a lab criterion is verified only by a record or a grader file; measure specs for 25 criteria | done |
| 42 | Block control tests: specification and the practice test for all 13 blocks | done |
| 43–46 | 29 find-the-error items (log, config, calculation fragments) in RU, EN, UK | done |
| 47–48 | Configuration checker for Betaflight, INAV, ArduPilot, PX4 files, tested on real SITL exports | done; no real PX4 export |
| 49 | Final exams per direction: bank builder, fragments in exams (migration 0012) | done; graded banks wait for decision D6 |
| 50 | Practical qualification: gates, 0/1/2 rubric, defense, review page with a downloadable record | done |
| 51–52 | Competence map: 26 skills, levels ЗНАЕТ / УМЕЕТ / ПОДТВЕРЖДЕНО, page with record import (migration 0013) | done |
| 53–54 | English style pass: 23 Betaflight and 16 INAV lessons (`docs/EN-STYLE.md`, `en_style_guard.py`) | done; 12 lessons need a second read |
| 55 | Independent check of the week | done; two follow-up steps queued |
| 56 | This report | done |

## What a student gets that was not there a week ago

- A module shows how far the student really got. Ticks alone give ВЫПОЛНЕН; ЗАЧТЁН needs the quiz and a record
  or grader file for every lab criterion. Where the lesson states a limit, the page checks the entered value.
- A control test per block, a final exam per direction and a practical qualification with an acceptance rubric: the
  three layers of control above the module quiz.
- A page that reads a pasted `diff all` or parameter file and says what does not meet the lab criteria.
- A competence map: what the student knows, can do and has had accepted, with the next step for each skill.
- Betaflight and INAV lessons in English that read as English: 1887 lines rewritten, verbless dashes down from about
  3300 to 386 (source titles, empty table cells, macro lines).

## Checked

Every drafted batch got a check by a fresh agent. Each check found real errors:

| Batch | Found | Worst finding |
|---|---|---|
| Lab cards (A-089, A-090) | 131 fixes | cards had dropped other stages' safety rules |
| Find-the-error items (A-091) | 1 critical, 2 high | an item taught the elevon stabilization direction backwards |
| Configuration checker (A-092) | 3 critical, 5 high, 18 more | `ARMING_SKIPCHK = −1` (skip all checks) was only a warning |
| Practical qualification | 1 high, 5 medium | a failed defense question could not fail a safety gate |
| Competence map | 3 high, 5 medium | the proven level could be self-awarded by editing a record |
| Measure specs (A-093) | 4 groups fixed, 3 queued | a limit accepted the rounding error the lesson calls typical |
| Week check (A-094) | 1 medium | the exam page did not shuffle options: the right answer was second 53 % of the time |

Register: 94 findings, no open Critical or High; to do 5 medium and 8 low.

## Tests run

- CI on every push: build, i18n, links, rendering, JS, contrast, labs, measure specs, qualifications, competencies,
  register. Three failures early on 6 December, each fixed by the next commit; green since.
- Unit tests: 92 JavaScript (grading, merge, store, control test, configuration checker 75 cases, qualification,
  competencies), Python tests of the bank builder and the data checkers, 195 database tests (migrations 0010–0013).
- Browser tests added this week: statuses 14, control test 7, configuration checker 3, qualification 10,
  competencies 11; exams extended (fragments, option order).
- Configuration checker fixtures: a full ArduCopter SITL dump (1397 parameters), 31 frame files tried (2 kept as fixtures),
  INAV 9.1 and Betaflight 4.5.6 SITL exports before and after the lab.

## Still open

- **Waiting for Alex:**
  - `install-upkeep.sh` (applies migrations 0009–0013: profile photo, lab evidence, exam fragments and
    qualification records in the account do not work until it runs);
  - `refresh-web.sh`; the output of `review-backend.sh` (A-037);
  - the Brevo SMTP key (sign-up stays closed);
  - decisions D1–D6. D6 (who writes private exam items) decides whether final exams certify anything: banks built
    from public quizzes are a timed review.
- **Queued follow-ups of the checks:** measure specs round 3 (a source for every field, missing fields); a second
  read of 12 style-pass lessons against the Russian.
- **Limits stated honestly:** ЗАЧТЁН and ПОДТВЕРЖДЕНО rest on files the student keeps and could edit; acceptance a
  cohort relies on is the instructor's copy. The configuration checker has not seen a real PX4 export.
- **Carried from week 1:** six dead links and the Liu/Tattu sources (need fetches Alex approves); 19 of 176 lessons
  audited against all criteria of the brief.

## Next: week 3

Slots 57–84, engineering practice: a gap analysis of the brief's topics, then an end-to-end project (specification,
templates, a worked reference example).
