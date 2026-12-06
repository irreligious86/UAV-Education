# Next steps (rolling plan)

The working plan for the next hourly runs. **Every hourly run ends by rewriting this file** (Alex,
2026-12-04): it re-plans from what the run just found, from Alex's notes in `docs/PLAN-INBOX.md`, from the
audit register and CI, and from the backlog in `docs/DEV-PLAN-4W.md` (priority queue, then slot tables).
The next run executes the top row of the queue. The four-week plan stays the backlog and the record:
a finished step is still ticked there.

**Rule (2026-12-05, from A-085/A-086):** a lab sentence that says what a script or node does on a real vehicle is checked against the code in `examples/` in the same run; abort clauses name only switches the lab assigns or points to.

## How a run re-plans (last step of every run, after the commit of its work)

1. **Results of this run.** What was finished, what the checks found, what is left half-done. A
   half-done step stays on top; new findings of High severity or above go in right after it; an
   independent check that changed facts makes the next similar step include its own check.
2. **Alex's notes.** Every open note in `PLAN-INBOX.md` marked "next run" or with a slot number goes
   into the queue at the place it names; standing notes change the rules below.
3. **Blocked items.** Anything waiting for Alex (a command on the server, an answer to D1–D5, SMTP)
   moves to "Waiting for Alex" and never blocks the queue; when the answer arrives it goes on top.
4. **Health.** A red CI run or a failing check goes on top of the queue before any content work.
5. **Backlog.** The rest of the queue is filled from the priority queue, then the earliest open slots,
   keeping a check step after every content step that changes facts.
6. Rewrite the queue (6 rows), "Waiting for Alex", and add one entry at the top of the re-plan log
   (what changed and why; keep the last 12 entries). Commit with the run's work.

## Queue

| # | Step | From | Why now |
|---|---|---|---|
| 1 | Slot 53: English style pass, Betaflight (23 modules): copular dashes and calques from Russian, no change of facts | slot 53 | |
| 2 | Slot 54: English style pass, INAV (16 modules) | slot 54 | |
| 3 | Slot 55: independent check of week 2 content (quiz validity, answer balance, EN/RU parity), including the new final-exam, qualification and competence pages | slot 55 | a check step after the week's content |
| 4 | Slot 56: week 2 report (`docs/reports/week-2.md`) and a summary to Alex | slot 56 | |
| 5 | Slot 57: week 3 gap analysis: map the brief's engineering-practice topics against the course | slot 57 | |
| 6 | Slot 58: end-to-end engineering project, specification (stages from requirements to compliance check, artifacts) | slot 58 | |

Then: slot 57 onward (week 3); more measure specs where criteria give single values (most remaining numeric criteria are multi-value calculations, better served by graders); the ROS 2 square nodes' field mode against SITL inside the course Docker image (needs DDS and SITL in one job; the FSM and source guards are tested in CI); Liu 2018 and Tattu sources, and four links (OpenCV calib3d 5.x → 4.x, QGC video settings Stable_V5.0 → master, FETtec spike-absorber article, WMO 35713 → community.wmo.int/volume-i1) when Alex can answer fetch prompts: each replacement must be opened before it goes in.

**Decision recorded (settings storage, Alex asked about IndexedDB):** signed in, settings, language, theme, progress, bookmarks and notes live in the account database and are applied on any device after login; a guest's settings and language live in the browser. The browser store stays `localStorage`, not IndexedDB: the theme and the language must be read synchronously before the first paint (IndexedDB is asynchronous and would flash the default theme), the data is a few hundred bytes, and both stores are cleared together when a visitor clears site data, so IndexedDB would not survive longer. Revisit only if guests ever need large offline data.

## Waiting for Alex

| Item | What Alex does | Unblocks |
|---|---|---|
| Decision D6 | choose who writes the private items of graded control tests and final exams (`docs/CONTROL-TESTS.md`, three options) | real graded banks; until then `scripts/make_exam_bank.py` builds public-only final exams (a timed review, `docs/FINAL-EXAMS.md`) |
| Server upkeep | run `tools/vps/install-upkeep.sh` once (applies migrations 0009–0013) | **profile photo upload (fails now: no avatar column)**, lab evidence on the server, exam banks with find-the-error fragments (0012), qualification records synced with the account (0013), automatic migrations, nightly verified backups, health report |
| New Caddy headers | run `tools/vps/refresh-web.sh` | CORS only for the site, HSTS and framing protection live (A-038, A-039) |
| Live backend review | run `tools/vps/review-backend.sh`, send the output | queue P5 live part; Auth rate limits behind the proxy (A-037) |
| SMTP (the only thing that keeps sign-up closed) | 1. log in to Brevo (it asks for an SMS code: needs the phone); 2. SMTP & API → SMTP → generate an SMTP key; 3. on the server run `tools/vps/backend/set-smtp.sh` and paste the key there (never in chat); it sends a test mail | queue P8: `signupOpen: true`, sign-up, confirmation mail, password reset; matters more now that progress is shown only to signed-in users |

## Re-plan log

| When (UTC) | After | Change and reason |
|---|---|---|
| 2026-12-06 21:55 | slot 52 (competence map page) | `pages/competencies.html`: 26 skills by domain with level (ЗНАЕТ / УМЕЕТ / ПОДТВЕРЖДЕНО), counts, the next step and the reviewer behind a proof; qualification records imported on the page and kept in the progress document (`quals`: store, `normQuals` in sync and merge, migration 0013 with DB tests). Rules in `assets/competencies.js` (7 unit tests); `tests/e2e/competencies.e2e.js` (11 checks, in CI); accounts, statuses and exams e2e still green. EN/UK strings added. No separate agent review: the page implements the rules reviewed in slot 51, and the tests pin each rule. Slot 52 ticked. |
| 2026-12-06 20:50 | slot 51 (competence map data) | `data/competencies.json`: 26 skills in 6 domains, each with a `can` line, modules (all 176, each in one skill), 71 labs chosen against their criteria and 15 qualification gates; `docs/COMPETENCIES.md` defines ЗНАЕТ / УМЕЕТ (labs ПРОВЕРЕН) / ПОДТВЕРЖДЕНО (gates from imported peer or instructor records, honest limit stated); `check_competencies.py` in publish and CI; `api/v1/competencies.json` in RU/EN/UK. Fresh-agent check: 3 high (VTOL labs did not prove the claims, self-awarded proof, failed records counted), 5 medium, low; all applied. |
| 2026-12-06 19:45 | slot 50 part 2 (review page) | `pages/qualification.html`: list of directions; per direction the mode, names, one-of choice, VTOL variant, SITL-only switch, package rules, gates, 0/1/2 rubric (score under the row name so it stays visible on a phone), defense notes, live verdict and record download, printable. Rules in `assets/qualification.js` (9 unit tests); `tests/e2e/qualification.e2e.js` (10 checks, in CI) covers the verdicts, the record, English and 390 px. Linked from path pages, the engineer track and the progress page; EN/UK strings added by hand (the extractor would have rewritten unrelated catalogs). Slot 50 ticked. |
| 2026-12-06 18:45 | slot 50 part 1 (qualification spec) | `docs/QUALIFICATION.md` and `data/qualifications.json`: per direction the capstones it requires (ArduPilot: heavy/VTOL plus own logic or perception), 18 gates (safety and real-behaviour criteria that must be shown), 0/1/2 rubric per row with pass = all gates, no row at 0, ≥ 75 %; package rules, 3 defense questions each, review modes self / peer / instructor, record format; served as `api/v1/qualifications.json` in RU/EN/UK; `check_qualifications.py` in publish and CI. Fresh-agent check: 1 high (failed defense never failed a gate), 5 medium, 5 low, UK wording; all applied. Part 2 (review page) stays on top. |
| 2026-12-06 17:20 | slot 49 (final exams) | `docs/FINAL-EXAMS.md`: one exam per firmware path and the engineer track, bank = every find-the-error item + up to 2–3 questions per module (≥ 2× an attempt), 40 (30) per attempt, pass 80 %, 2 attempts, 2 min per question. `scripts/make_exam_bank.py` writes the admin upload file outside the repo only, checks items against the database limits, takes `--private` items (D6), drops 3 questions repeated across modules. Migration 0012 adds `fragment` to exam questions; the exam page shows it escaped. DB 189 tests, tests/py, exams e2e green. Slot 49 ticked; queue moves on to slot 50. |
| 2026-12-06 16:55 | slot 48 part 2 (independent review, A-092) | Built Betaflight 4.5.6 SITL and added its real `diff all` before and after the lab (matches the lesson's step 7 line for line). A fresh agent reviewed every rule against firmware source: 26 findings (3 critical: wrong STAGE2 reason, skip-all ARMING_SKIPCHK only warned, GPS Rescue error on boards with a default GPS port; 5 high), all applied with tests; 75 unit tests, e2e green. Slot 48 ticked. Lesson again: rules I wrote from memory of defaults and enums needed a source review; a PX4 export stays a gap. |
| 2026-12-06 15:45 | slot 48 part 1 (real files) | Ran the checker on a full ArduCopter SITL dump (1397 parameters, fetched over MAVLink), 31 ArduPilot frame parameter sets and INAV 9.1 SITL `diff all` before and after the lab configuration. Three false alarms fixed: partial files raised "motors not assigned" and "battery failsafe off" (absent ≠ 0), and racers' hover throttle below 0.2 was a warning (now info). Real findings kept (Solo's FENCE_TYPE 1 with a radius, Bebop's skipped checks). Real exports are fixtures with expected results (72 unit tests), plus `tests/e2e/config-check.e2e.js` (in CI). No Betaflight or PX4 binary here yet. |
| 2026-12-06 14:40 | slot 47 part 2 (INAV and PX4 rules) | INAV `diff all` (ARM not at rest, ANGLE/POSHOLD/RTH modes, failsafe RTH, RTH altitude mode CURRENT, DShot on hardware, battery calibration, four mmix lines, hover throttle, Serial RX twice; defaults from INAV 9.1 source) and PX4 `.params` (NAV_RCL_ACT Disarm and Hold-without-failsafe, cell count, low-battery action, geofence action, supply and USB circuit breakers, motor functions repeated or missing vs CA_ROTOR_COUNT); 68 unit tests; linked from all four setup labs; checked in the browser. Slot 47 ticked. Slot 48 runs it on real exports. |
| 2026-12-06 13:45 | slot 47 part 1 (configuration checker) | `pages/config-check.html` with `assets/config-check.js`: format detection (Betaflight, INAV, ArduPilot, PX4), Betaflight rules (ARM present and not on the resting position, ANGLE and FAILSAFE switches, STAGE2, DShot on hardware, GPS Rescue without a GPS port, Serial RX twice, a pin used twice; defaults from 2025.12 source) and ArduPilot rules (the lab's three arming failures, throttle and battery failsafe, hover throttle, motor functions repeated or missing, fence type); messages are translatable templates; linked from the two labs and the progress page; RU and EN checked in the browser. INAV and PX4 rules next, then the slot 48 check with real configuration files. |
| 2026-12-06 12:40 | measure specs, second batch | 12 criteria in 8 modules (ArduPilot, PX4, INAV, EdgeTX Lua): hardware acceptance of the setup-from-scratch labs (hover throttle, vibration, voltage and mAh errors, RTH landing distance), PX4 and payload output pulses, battery thresholds, VTOL speeds, Lua instruction budget; 25 criteria, 55 fields, every limit sourced in the lesson (`check_measure.py`). Checked in the browser on the English page: an out-of-limit value names the field. Remaining numeric criteria are mostly multi-value calculations; no further batch scheduled ahead of the week-2 slots. |
| 2026-12-06 11:40 | practice control test, part 2 (page) | `pages/control.html` (RU, EN; UK falls back): list of 13 blocks with the best result, a sitting of 20 (12) questions from the public quizzes, answers checked on submit with a review linking back to each lesson, result saved to `blocks`; linked from every track and from the progress page. `tests/e2e/control.e2e.js` (7 checks, in CI) at 1280 and 400 px and on the English page. Intro text fixed after looking at the page: it no longer promises a quarter of find-the-error items where the block has fewer. |
| 2026-12-06 10:40 | practice control test, part 1 | `assets/control-test.js`: draw by the spec (20 or 12 questions, ≤ 2 per module, ≥ 25 % application items or all there are, no same module twice in a row by the max-remaining greedy) and grade (pass 75 %); `blocks` key in the store, `norm()`/`merge()` and migration 0011 with Supabase tests; 56 unit and 188 DB tests pass. The page is part 2. |
