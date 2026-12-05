# Week 1 report, 3–5 December 2026

Plan: `docs/DEV-PLAN-4W.md`, slots 1–28 (dated 3–10 December). Done by 5 December 07:30 UTC, about five days
ahead of the dated schedule, because the hourly rolling plan (`docs/NEXT-STEPS.md`) runs one step an hour
instead of one every six hours. Daily detail: `docs/daily/2026-12-04.md`.

## Status of the week-1 slots

| Slots | What | Status |
|---|---|---|
| 1–3 | Housekeeping, home page counters, audit register | done |
| 4–12 | Brief topics: hover throttle limits, staged failsafe method (applied to Betaflight, INAV, ArduPilot, PX4), Kalman model limits, SITL limits table, battery rules, independent checks | done |
| 13–18 | 19 foundation lessons written before the primary-source rule: checked against primary sources in three batches, fixes applied | done |
| 19–24 | Lab safety sweeps: Betaflight, INAV and link, ArduPilot, PX4 and ROS 2, companion, electronics/design/estimation/tools/math | done |
| 25 | Numeric recommendations sweep (foundation, electronics, design) | done |
| 26 | PX4 references to v1.18, `added` dates, external link check | partly: six dead links left |
| 27 | No open Critical/High; RU/EN number parity of week-1 edits | done |
| 28 | This report | done |
| P1–P8 | Priority queue (settings for everyone, responsive guard, server upkeep, backend review, docs, light theme, SMTP) | P1–P4, P6, P7 done; P5 half (live part waits for Alex); P8 waits for Alex |

Added beyond the plan: foundation lab safety sweep (the planned sweeps skipped that section), a fresh-eyes check of the
safety inserts and a targeted re-check of the two error patterns it found, field variants of the example flight
scripts, the language switch fix, the account area changes Alex asked for on 4 December.

## Checked

- **Content against primary sources:** 19 foundation lessons (firmware source of Betaflight 2025.12.5, ArduPilot 4.7.x,
  INAV 9.1.0, PX4 v1.18.0, Bluejay, AM32; datasheets; FCC, EASA, IATA, SUST and AAIB reports).
- **Lab safety:** the practice section of every one of the 176 lessons against the `f-safety` standard (four-stage
  failsafe test, bench rules, site radii, abort rules). Seven reviewer reports in `docs/audit/reviews/`.
- **Independent checks of the checks:** a fresh-eyes sample of 12 edited lessons (1 high, 4 medium found), then a
  re-check of every lesson for the two patterns it exposed: lab text that describes a script as safer than its code,
  and abort clauses naming a switch the lab never assigns (7 high, 6 medium, 4 low found).
- **Numbers:** 38 lessons swept for rule-of-thumb numbers without an origin (32 found, none wrong or unsafe).

## Fixed

| | Critical | High | Medium | Low |
|---|---|---|---|---|
| Register rows fixed (`docs/audit/REGISTER.md`, A-001…A-088) | 5 | 14 | 27 | 12 |

Each sweep row stands for many items: the seven lab safety sweeps alone fixed 17 critical, 80 high and 107 medium
items in both languages. Highlights:

- First flights of autonomous modes (RTH, AUTO, AutoTune, QuadPlane and VTOL transitions, Offboard, companion
  control) now carry preconditions, heights, 15/30 m site radii and abort actions; a VTOL transition at 20 m, equal to
  the default quad-chute altitude, became 60 m with a 200 m corridor.
- Every failsafe test follows the four stages; the PX4 simulator stage no longer names a command that SIH does not
  implement and PX4 1.18 rejects.
- Props-on bench work (thrust stand, `compassmot`, measurements) requires a clamped stand, a guard, glasses and a
  disarm switch; charging and discharge tests require a fireproof bag, supervision and a temperature cut-off.
- Four example flight scripts got tested field variants (`follow_field.py`, `companion_field.py`, a field mode in both
  ROS 2 square nodes): they never arm, take off, write parameters or override the sticks, and refuse to run until the
  pilot has handed over. No lesson asks a student to cut code out of a script before a real flight any more.
- Site: one header entry «Кабинет» with tabs, language dropdown outside the gear, guests see no progress, account
  language and theme on every device, the language switch moves the page at once and never bounces back.

## Tests run

- CI on every push (`content-ci`): build, diagram, content, i18n, link, rendering, JS, contrast and register checks;
  Python tests of the example code (new this week: vision pipeline 7, ap-companion 3, ROS 2 field mode 8).
- Browser tests: responsive guard (108 page views, two themes), accounts 14, notes 24, exams 7, cohorts 6, languages 9
  (one new: the switch survives a server that refuses the update; it fails on the old code).
- `scripts/check_number_parity.py` (new): no RU/EN number mismatch in any line edited this week.
- External link check: 1342 URLs, 7 dead links replaced, 5 reported dead but live (the runner was blocked).

## Still open

- **Waiting for Alex:** `install-upkeep.sh`, `refresh-web.sh`, `review-backend.sh` output (A-037 Auth rate limits),
  Brevo SMTP key (sign-up stays closed), decisions D1 (licence) and D2 (CI commits the site).
- **Content:** six dead links; Liu 2018 and two Tattu figures unverified (need a fetch Alex can approve);
  the rates read-back script in `bf-rates-rc`.
- **Coverage:** every lab section is safety-reviewed, but only 19 of 176 lessons are audited against all criteria of
  the brief; week 2 (lab standard, rubrics) and the later audit slots continue that.
- **Not yet run against a simulator:** the four field variants are tested as logic and source only; a SITL run is
  queued.
