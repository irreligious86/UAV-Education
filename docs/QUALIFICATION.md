# Practical qualification per direction (slot 50)

The final exam (`docs/FINAL-EXAMS.md`) checks knowledge; the practical qualification checks that the student can
build, configure and prove a working system. Each direction (four firmware paths and the engineering direction)
has one qualification task made of the course's capstone projects. Data: `data/qualifications.json`, checked by
`scripts/check_qualifications.py` (publish and CI) and served translated as `api/v1/qualifications.json`.

## Task per direction

The capstones keep their deliverables, criteria and two-column rubric in `data/curriculum.json` (one source; the
capstone pages show them). The qualification adds which capstones are required, which criteria are **gates**, a
scored rubric, package rules and defense questions.

| Direction | Required | One of | Gates (criteria that must be shown with evidence) |
|---|---|---|---|
| betaflight | cap-first-quad, cap-tune-by-logs | | arming only from its own switch, PREARM with heavy props; failsafe tested in STAGE1 and visible in OSD; tuning decision backed by numbers |
| inav | cap-inav-gps | | configuration restores from `diff all` on a blank board; failsafe RTH seen in the log |
| ardupilot | cap-heavy-or-vtol | cap-own-logic or cap-perception | pre-arm passes without disabled checks; radio, GCS and battery failsafes set before autonomy; VTOL variant: arming only from a switch, tilt checked on the ground; plus the chosen project's safety criteria (safe default state, dangerous actions guarded on both sides, companion failure; or hover on target loss and geofence with a pilot) |
| px4 | cap-px4-scratch | | every failsafe-matrix row confirmed by a log; motor test matches the Actuators geometry |
| engineer | cap-own-logic | | undefined state is safe; dangerous actions guarded on both sides; companion failure does not affect the FC |

Gates of the one-of capstone count only for the capstone the student chose; a gate marked with a variant (VTOL) counts only
for that variant.

PX4: a SITL-only submission (the capstone's "no hardware yet" item) gives provisional acceptance; the
qualification completes when the hardware part passes the same criteria.

## Package (required artifacts)

Besides each capstone's deliverables, the submission is one repository or archive with a README at the root that
lists and links every artifact; source files, not screenshots (`diff all` or parameter file, flight logs, test
records); date, firmware version, aircraft and purpose for every log and configuration; video where a criterion is
about behaviour in the air or on the bench; a safety statement (what was checked without props or in SITL first).

## Acceptance rubric

- Every rubric row of every capstone in the task is scored **0** (not shown: closer to the "poor" column, or no
  artifact), **1** (partly: the artifact exists but the evidence lacks a number, log or test) or **2** (accepted:
  as in the "good" column, the reviewer sees the evidence first-hand).
- **Accepted** when all three hold: every gate is confirmed with evidence; no row is 0; the total is at least
  **75 %** of the maximum (betaflight and ardupilot: 8 rows, max 16, pass 12; inav, px4 and engineer: 4 rows, max 8,
  pass 6).
- **Defense:** the reviewer asks the direction's 3 questions (in `data/qualifications.json`), live or in writing,
  and notes the answers. A question the student cannot answer from their own artifacts: if it is about a gated
  criterion (arming, failsafe, configuration restore, companion failure, motor geometry), that gate is not
  confirmed and the task is not accepted; otherwise the rubric row the question is about drops to 1 at most. The questions point at the student's own files, so they cannot be answered from the lessons alone.
- Gates come only from capstone criteria about safety or evidence of real behaviour, so a high score cannot buy
  an unsafe setup.

## Who reviews

| Mode | Who | What it counts for |
|---|---|---|
| self | the student | readiness to submit; never acceptance |
| peer | another student who has passed this qualification (an instructor accepts a direction's first submissions) | acceptance in self-study |
| instructor | the cohort's instructor | acceptance for the cohort; with the final exam it completes the direction |

The reviewer works from the student's package, not from the student's ticks on the capstone page (those are
self-study marks, `docs/PROGRESS-STATUSES.md`).

## Record

A review produces an acceptance record the student keeps in the package (and an instructor may keep in the cohort's
folder):

```json
{"format": "uav-qualification/1", "direction": "ardupilot", "capstones": ["cap-heavy-or-vtol", "cap-perception"],
 "mode": "peer", "reviewer": "name", "student": "name", "date": "2026-12-20",
 "scores": {"cap-heavy-or-vtol": [2, 2, 1, 2], "cap-perception": [2, 1, 2, 2]},
 "gates": {"cap-heavy-or-vtol:0": true, "cap-heavy-or-vtol:1": true, "cap-perception:1": true, "cap-perception:2": true},
 "defense": ["answer notes"], "verdict": "accepted"}
```

`verdict` is `accepted`, `not-accepted`, or `provisional` (PX4 submitted in SITL only).

## Review page

`pages/qualification.html` (`assets/qualification.js` for the rules, unit-tested in `tests/js/qualification.test.js`;
`assets/qualification-page.js`): without a parameter, the list of directions; with `?dir=<id>`, the form: mode,
student, reviewer, date, the one-of choice, the variant (VTOL) and the SITL-only switch (PX4, `provisionalSitl`), the
package rules, each capstone's deliverables, its gates and its rubric with 0/1/2 per row, the defense questions with
note fields, a live verdict and a download of the record. Printable. Nothing is sent or stored on the server; storing
records for cohorts belongs with the staff tools, after D6. Linked from every firmware path page (below its capstones)
and from the engineer track on the course map, and from the progress page. `tests/e2e/qualification.e2e.js` (in CI).

## Work that follows

- Slot 51: the competence map links each skill to the modules, labs, final exam and qualification that confirm it.
