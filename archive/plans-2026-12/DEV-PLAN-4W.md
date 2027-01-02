# Four-week development plan, 3–31 December 2026

Requested by Alex on 2026-12-03. The plan answers four external reviews saved in
`docs/reviews/2026-12-03/` and an analysis of the repository made the same day.
Work runs in 112 slots, one every 6 hours (01:20, 07:20, 13:20, 19:20 UTC), each started
by a scheduled task without a reminder from Alex.

## Analysis: what the reviews got right and wrong

Checked against the repository at commit `6c337881`.

| Claim in the reviews | Verdict | Evidence |
|---|---|---|
| Stray files in the repository root | Confirmed | `0` (shell redirect leftover), `a.json`, `b.json` (firmware dumps), `sec11.png`; none is used by the build |
| "5 tracks" on the home page, 9 tracks below | Confirmed | hard-coded string in `scripts/build_site.py`; `data/curriculum.json` has 9 tracks |
| Path step counts differ between home and path pages (44/20/54/19 vs 60/35/87/53) | To verify in a browser (slot 2) | the built home page carries 60/35/87/53; the other numbers may come from script-side rendering |
| "Passed" badges pre-filled for a new visitor | Not a bug for people, a defect for text readers | badges are in static HTML with `hidden`; a text scraper reads them (slot 92) |
| Progress lives only in the browser, no export | Outdated | export, import and accounts already exist; the round trip gets a test (slot 91) |
| Zip backup inside `archive/` | Outdated | no zip in the tree |
| `ua/` duplicates `uk/` | Rejected | `ua/` holds redirect pages for old links (`oldDirs` in `i18n/languages.json`) |
| No `CONTRIBUTING.md`; two documents disagree on structure | Confirmed | slot 1 and slot 95 |
| Generated site committed to `main`; one CI job | Confirmed, a cost and not a fault | `.git` is 248 MB; changing deployment needs Alex (decision D2) |
| NC licence unsuitable for code | Open question for Alex | decision D1 |
| Hover throttle from T/W lacks limits | Partly addressed already | `f-physics` separates thrust share from throttle; applicability note still missing (slot 4) |
| Battery rules (1.5C, 0.6 of rated current) read as universal | Confirmed | `el-battery-packs`, `f-power` (slot 11) |
| In-air failsafe test without a staged method | Partly confirmed | ground steps exist, abort criteria and test-area rules do not (slots 5–7) |
| A checkbox counts as a passed lab | Confirmed | statuses are redesigned in week 2 |
| No external review of learners' work | Confirmed, by design | rubrics in week 2, instructor design in slot 101 |

Not raised by the reviews, found here: 33 lessons lack the `added` date; lessons carry no
`updated` date or change history; 19 foundation lessons were translated from Russian before
the primary-source rule and have not been checked against sources.

## Rules for every slot

0. Before anything else, read `docs/PLAN-INBOX.md`. Notes from Alex there override this plan:
   apply open notes aimed at this run (or "next run"), follow every standing note, and move
   applied one-off notes to "Done" with the slot number.
1. One slot, one step. Open this file, take the first open item of the priority queue
   ("Plan correction"), then the step whose time has come. If earlier
   steps are open, do the earliest open one first; the buffers in week 4 absorb the slip.
2. English first, from primary sources, whenever the original source is English; Russian and Ukrainian are
   translated from the English (the language rule in `docs/I18N.md`). Ukrainian was unfrozen on 8 Dec (D7) and is
   complete since 13 Dec; new content ships in three languages (each content row is followed by its translation row).
3. Facts are changed only with a verified source. A doubt goes to the audit register,
   not into the lesson.
4. New lessons are added only where the gap analysis (slot 57) shows a section is not enough.
5. Commit only verified work: `python3 scripts/publish.py` with no errors, then push.
6. Subagents run one at a time; authored content is checked by a separate checker.
7. After the step: tick the box in this file, add findings to `docs/audit/REGISTER.md`.
8. Nothing is deleted or restructured outside the step's scope. Steps marked with a
   decision are applied only after Alex approves; without an answer the safe default holds.
9. The last slot of each week writes the weekly report and a summary to Alex.
10. Before the step, keep the schedule armed (section "Schedule").

## Plan correction, 2026-12-03 evening

Alex's requests during the first day changed what matters next. Analysis of the state at commit `1fb091cd`:

| Area | State | What is missing |
|---|---|---|
| Site on the VPS (`learn.voron-cloud.uk`) | live; pulls `main` every 10 min; GitHub Pages forwards there with the visitor's progress | migrations are applied only by hand (`refresh-web.sh`); no backups yet |
| Accounts | backend live, superadmin exists, login works, avatar and themes sync | public sign-up closed until SMTP (Brevo key needs Alex's phone); migration 0009 waits for one `refresh-web.sh` run |
| Settings | theme and study options sit on the account page, language is a separate header button | Alex: settings must not live under "Sign in"; guests need them too |
| Look and feel | 10 themes, calmer hover, 2 x 2 path cards, wide overview pages | no light theme; responsiveness was checked by hand on 12 page types, nothing guards it in CI |
| Lessons | slots 1-6 done; one high finding left (A-010, ArduPilot and PX4 failsafe labs) | slot 7 |
| Documents | `DEPLOY-VPS.md` current | `MULTIUSER-PLAN.md` go-live section, README and CONTRIBUTING still describe the pre-server state |

Lessons from today, now rules: a published change must reach the visitor (the service worker served stale
scripts; fixed, network first); anything the server needs after a push must happen without Alex typing a command.

### Priority queue

Runs take the first open item here before the slot tables. Items marked *Alex* wait for him and are skipped
without blocking the rest.

| # | Done | Step |
|---|---|---|
| P1 | [x] | Slot 7 first (the only high-severity finding): ArduPilot and PX4 failsafe labs follow the staged method. Tick slot 7 in its table too. |
| P2 | [x] | Settings for everyone. A gear button in the header opens a settings panel for guests and signed-in users: language, colour theme, ready-only modules, resume on open, notes panel, firmware path. Stored in the browser, synced after sign-in. The separate language button goes into this panel. The account page keeps only the account: sign in, profile picture, name, email, password, sync, groups, materials, feedback. End-to-end tests for guest and signed-in use; phone width. |
| P3 | [x] | Responsive guard in CI: one browser test that opens every page type on phone, tablet and desktop sizes in two themes and fails on horizontal scroll or script errors. |
| P4 | [x] (script; Alex runs it once) | Server upkeep without manual commands: after each pull the server applies pending database migrations (root-owned unit triggered by the update); nightly `pg_dump` kept 14 days with a tested restore; a check that reports low disk or memory. One install script; *Alex* runs it once. |
| P5 | [~] static part done 3df16e89; live part waits for `review-backend.sh` output | Review of the live backend: Auth rate limits and password policy, which functions and tables an anonymous key can reach (checked against the API, not only the tests), CORS scope, response headers. Findings go to the audit register; fixes in the same step where small. |
| P6 | [x] | Documents catch up: `MULTIUSER-PLAN.md` go-live section, README and CONTRIBUTING (the site lives on the VPS, GitHub Pages forwards), audit-register entries for today's defects (stale service worker, missing CORS, step-format mismatch). |
| P7 | [x] | Light theme: one light palette, with every diagram, section colour and tag checked for contrast; added only if all pass. |
| P8 | [ ] | *Alex*: **done 7 Dec** — SMTP key set (`set-smtp.sh`) and `signupOpen: true` in `assets/backend-config.js`. **Left:** sign-up, confirmation mail and password reset tested end to end on the live site. |
| P9 | [x] | Logs across the four firmwares (Alex, 16 Dec): (a) `px4-logs` with `examples/px4-log-report`; (b) `inav-blackbox` with `examples/inav-blackbox-report`; (c) `diag-logs`, one order of log analysis for all four firmwares; each in ru/en/uk with a quiz, done 16 Dec; task banks for `inav-blackbox` and `diag-logs`, `px4-logs` has none yet (queued, found in the review of #24). Lab safety review of all three in stage 0 (16 Dec, PR #23). |
| P10 | [x] | Short beginner ArduPilot articles from ardupilot.org (Alex, 16 Dec): `ap-quick-firmware`, `ap-quick-calib`, `ap-quick-prearm` in ru/en/uk with quizzes, merged 16 Dec (PRs #17 → #19 → #20); lab safety reviewed in stage 0. |
| P11 | [~] branch `online-tools-bonus` | Bonus page **Online UAV tools** (Alex, 17 Dec): one hand-written reference page in en/ru/uk with the official online and desktop tools for UAV work, grouped by task (radio, control links, flight controllers, USB drivers, ESCs, video, logs, GNSS, ESP32, calculators, simulators, MAVLink, planning), each with its official link, what it does, where it runs and one caution. Linked from the reference index. |
| P14 | [x] merged 17 Dec (PR #49 7422038e) | Radio scripts for each flight firmware (Alex, 17 Dec: «Еще нужно подробнее о скриптах на пульт для разных прошивок»): `tx-lua-firmware` (L2, optional, after `tx-lua-widgets` in the operator track) in en/ru/uk with a quiz and a task bank: Betaflight TX Lua 1.8.0, INAV Lua Telemetry 2.4, Yaapu and passthrough for ArduPilot, PX4's standard sensors, the ExpressLRS Lua and TBS Agent Lite, the CRSF flight-mode string of the four firmwares; lab FMcall (`tools/lua/FMcall`, harness `tools/lua/fm_harness.lua`). Cards added in `link-edgetx` and `tx-lua-widgets`. Number may shift when P11/P12 (#46, #47, #48) land. |
| P12 | [x] merged 17 Dec (PR #48 dc964ede) | Beginner ExpressLRS lesson (Alex, 17 Dec: «Важно добавить подробное знакомство с Yolo, elrs»): `link-elrs-start` (L1, before `link-elrs` in the operator track and the Betaflight, INAV and PX4 paths), a props-off bench lab from the box to a tested failsafe in the order of the ExpressLRS quick start, a 12-question quiz; English original checked against ExpressLRS 4.1.0, Configurator v1.8.3 and ExpressLRS/Lua v1.1.0, ru and uk translated from it; lab safety reviewed by the author; A-213 opened for the old `elrs.lua` steps in `link-elrs`. The YOLO lesson is P11 in its own PR. |
| P13 | [x] merged 17 Dec (PR #47 a42cdb83) | Detailed YOLO lesson (Alex, 17 Dec: «Важно добавить подробное знакомство с Yolo, elrs»): `per-yolo` (L4, after `per-cv`) with `examples/yolo-intro`, a 12-question quiz and a 4-task bank, English original checked against Ultralytics 8.4.240, ru and uk translated from it; lab safety reviewed by the author; A-211 and A-212 opened for the older Orin Nano numbers in `per-cv` and `comp-jetson-nano`. The ELRS lesson follows as P12 in its own PR. |

### Effects on the slot tables

- Slots 39-41 (progress statuses): the schema is live now, so the change ships as a migration with a data
  migration for existing rows, not as a design on paper.
- Slot 91 (progress backup): accounts cover most of it; the slot keeps the export round-trip test for guests.
- Slot 92 (badges in static HTML) and slot 89 (error reports): unchanged.
- Slots 97-98 (decision D2): the question is now "build in CI and let the VPS pull a built branch" instead of
  committing generated pages; GitHub Pages only forwards, so its source setting no longer matters.
- Slots 99-100 (decision D3, English at the root): redirects must also cover `learn.voron-cloud.uk` links
  that friends already have.

## Schedule

**Changed 2026-12-04 (Alex): rolling plan.** The step a run executes is the top row of the queue in
`docs/NEXT-STEPS.md`, and every run ends by re-planning that queue from its own results, Alex's notes
in `PLAN-INBOX.md`, the audit register, CI and this backlog (rules in `NEXT-STEPS.md`). "The earliest
open step" in a run's message means that top row. This file stays the backlog and the record.

**Changed 2026-12-16 (Alex approved the audit plan): staged plan to the ready tag.** The order of work is the nine stages of `docs/AUDIT-2026-12-16.md` §6; the slot tables below stay the backlog that the stages draw from. Slots 85–86, 93–94, 97–98 and 101 are deferred, slot 87 moves to stage 8 (after readiness, the versioning pieces of §5) and slot 106 is dropped, as that plan lists. A slot marked `[-]` is dropped.

**Changed 2026-12-03 20:10 UTC (Alex): one step every hour instead of every 6 hours.** The slot
numbers and the order of steps stay; the start times in the tables below are no longer binding.

**Changed 2026-12-07 (weekly plan review, `docs/reviews/2026-12-07-progress-and-plan-review.md`): the
dates in the slot tables are dead and the week headings no longer describe anything.** Measured
cadence is about fifteen steps a day, so the fifty-odd remaining original slots are about three and a
half days of work rather than the twenty-four days the dates allot. What is left is not paced by
throughput but by Alex's decisions (D1, D2, D3, D6, D7), by checking, and by the Ukrainian work, which
is larger than the whole remaining original plan. Read the slot tables as a backlog of items, in order,
and `docs/NEXT-STEPS.md` for what actually runs next; the review holds the ordered queue with sizes.
**Changed 2026-12-11 17:35 UTC (Alex): one step every 6 hours** (saving usage limits). The chain
«UAV plan: step» fires at 03:00, 09:00, 15:00 and 21:00 UTC; each run keeps the next step armed, then does the
top row of `docs/NEXT-STEPS.md`, one small row per step. The midnight audit («UAV plan: midnight audit», 22:00 UTC)
writes the day report and, on Sunday nights, carries the weekly plan review. Steps and helper agents run on opus,
no Fable (Alex, 11 Dec). Lesson images are drawn on Alex's local GPU (12 Dec); a step skips the image when his PC
is offline. The hourly chain and the 3-hour cadences of 9–11 Dec are retired; the cadence after about 18 Dec
waits for Alex (review 13 Dec). A run that reaches a decision step without an answer does the safe default and
moves on. If usage limits pause the runs, the chain resumes from the earliest open step.

Original six-hour schedule, kept for reference:

Slot *n* starts at 2026-12-03 19:20 UTC + 6 h × (*n* − 1); the tables below list every start time.
Each slot is a one-shot scheduled task that sends a message into the working session
(`send_later`, name `UAV plan: slot n`). The scheduler accepts about ten new tasks per minute,
so slots are armed in a rolling window:

- At the start of every slot, list the scheduled tasks and arm the missing ones among the
  next 8 slots whose time has not passed. Message text:
  `Слот n/112: выполни шаг по /home/claude/uav-education/docs/DEV-PLAN-4W.md (правила и расписание — в плане; сначала самый ранний невыполненный шаг).`
- If several slots arrive at once after a pause (usage limits, a sleeping session), run them
  in order, one step at a time, and re-arm the window first.
- If the repository is missing from the container, restore it (attach
  `irreligious86/UAV-Education` with push access, clone, `git submodule update --init`)
  before the step. Firmware source trees under `/tmp` are re-cloned on demand.
- Slot 112 arms nothing.

## Decisions waiting for Alex

| | Decision | Needed by | Default without an answer |
|---|---|---|---|
| D1 | MIT licence for code, CC BY-NC-SA for course text | slot 96, 27 Dec | licence unchanged |
| D2 | Deploy the site from CI instead of committing generated pages. **Smallest form, the production gate: repo side done 13 Dec** (`1cdc02d`; CI moves the `production` branch to green `main` commits, the branch exists); **the one server command waits for Alex** (`docs/DEPLOY-VPS.md` § "Production gate"). The full CI-built deploy stays slots 97–98, proposed for deferral (review 13 Dec) | slot 97, 27 Dec | deployment unchanged; the server pulls `main` |
| D3 | English at the site root, Russian under `/ru/` | slot 99, 28 Dec | Russian stays at the root |
| D4 | Supabase go-live steps (accounts) | **answered in fact 7 Dec**: accounts are live with open sign-up | — |
| D5 | Russian term for "tuning" (about 200 uses) | **passed**: slot 53 is done, so the current wording stands | — |
| D6 | Who writes the private items of graded control tests and final exams (`docs/CONTROL-TESTS.md`, `docs/FINAL-EXAMS.md`): Alex, Claude as files outside the repo, or none | slot 49, 15 Dec | new find-the-error items go into the public quizzes; graded banks wait |
| D7 | Unfreeze Ukrainian (`docs/audit/LANGUAGES.md`). The decision of 27 Nov froze it until the content is complete; on 7 Dec Alex asked for full Ukrainian. Answering D3 first decides whether the work is done against Russian or against English **Answered 8 Dec: Alex — unfreeze. Done 13 Dec** (`47a5d86`): lessons, quizzes, task banks, data, diagrams and captions current and checked. | before L7 of the language queue | — |

## Plan correction, 2026-12-07 evening: languages first

Alex: «просканируй соответствие языков на разных уроках и разделах… приоритет предоставь исправления языков.
Английский в приоритете, это источник, украинский и русский второстепенные, но всё же должны быть полноценные
переводы». The survey is `docs/audit/LANGUAGES.md`; the measurements are in it, not here.

What changes in this plan:

- The language work moves from week 4 to the front of the queue. Slots 99–100 (the flip, D3) and slot 106
  («Ukrainian frozen, no translation work») are superseded: slot 106 is replaced by the L5–L8 steps of the survey,
  and the flip keeps its slot but is now the decision that gates L7.
- Week 3's engineering slots (60–65: the worked example and `eng-docs`) move behind the English steps L1–L4. They
  are not cancelled: the capstone and its templates are written (58, 59), so the thread is not left hanging.
- A new guard belongs with the work: `check_en_style.py`, a per-section ceiling on the dash density, so that a
  section cannot quietly regress after its pass. Without it the passes of slots 53–54 decay with every new lesson.
- Nothing in the Russian content is rewritten for this. Russian is complete and in sync; it is the Ukrainian that
  is missing and the English that is uneven.

Measured sizes (from the survey): English — one section at 37.9 spaced dashes per 100 lines against 2.6 after a
pass, 114 lessons still unpassed; Ukrainian — 0 of 176 lessons current, 1084 data and 3418 diagram strings
untranslated. Ukrainian is the largest single piece of work left in the project, and D3 decides whether it is done
once or twice.

## Week 1 — Stage 1: fix what exists

Slots 1–28, 03 Dec 19:20 to 10 Dec 13:20 UTC.

| Slot | Starts (UTC) | Done | Step |
|---|---|---|---|
| 1 | Thu 03 Dec 19:20 | [x] | Housekeeping. Delete stray root files (`0`, `a.json`, `b.json`, `sec11.png`). Add `CONTRIBUTING.md`: repository layout, source vs generated directories (never edit `m/`, `en/`, `uk/`, `ref/`, `pages/` by hand), lesson lifecycle, how to run `scripts/publish.py`. Save this plan and the four external reviews. |
| 2 | Fri 04 Dec 01:20 | [x] | Home page counters. Replace the hard-coded "5 tracks" string with a computed count (9 tracks today). Render the home page and the four firmware path pages in a browser and compare the step counts (review reported 44/20/54/19 on the home page against 60/35/87/53 inside). Make one function the only source of these numbers; add a test. |
| 3 | Fri 04 Dec 07:20 | [x] | Audit register. Create `docs/audit/REGISTER.md` (module, fragment, problem type, severity Critical/High/Medium/Low, rationale, verified source, proposed fix, status) and `scripts/audit_status.py` (per-module audit state, open findings by severity). Enter every claim from the four reviews with a verdict: confirmed, outdated or rejected, with evidence. |
| 4 | Fri 04 Dec 13:20 | [x] | Brief 4.2, hover throttle from T/W (`f-physics`). State the limits of the estimate (voltage sag, ESC, propeller, thrust curve), separate the theoretical estimate from the measured value, check the quiz and task bank agree. |
| 5 | Fri 04 Dec 19:20 | [x] | Brief 4.3, failsafe test method, part 1. Write the standard sequence once: simulator, bench without propellers, ground test, controlled flight test; pass criteria, test-area requirements, abort conditions, simulated failsafe vs real link loss. Place it in the safety lesson so labs can link to it. |
| 6 | Sat 05 Dec 01:20 | [x] | Brief 4.3, part 2. Apply the method to every Betaflight and INAV lab that tests failsafe. No lab may present an in-air test as the first step. |
| 7 | Sat 05 Dec 07:20 | [x] | Brief 4.3, part 3. Apply the method to the ArduPilot and PX4 labs (`px4-setup-scratch` step 14, `px4-safety-return`, ArduPilot failsafe labs). |
| 8 | Sat 05 Dec 13:20 | [x] | Brief 4.4, Kalman filter (`est-kalman`). State where the scalar model stops being valid. Add the two-state model (height and vertical speed): transition matrix, covariance, predict and update steps. Run the code example and quote the real output. |
| 9 | Sat 05 Dec 19:20 | [x] | Independent check of slot 8 against primary sources; fix findings; add a quiz question and a task on the two-state model. |
| 10 | Sun 06 Dec 01:20 | [x] | Brief 4.5, SITL limits. One table in the SITL lesson: what SITL proves, what needs a hardware bench, what needs real sensors, what only a controlled flight confirms (vibration, latency, EMI, power, temperature). Link it from every SITL lab. |
| 11 | Sun 06 Dec 07:20 | [x] | Brief 4.6, batteries (`el-battery-packs`, `f-power`, `f-components-choice`). Every numeric rule (1.5C for Li-Ion, 0.6 of rated continuous current, the 0.8 capacity factor) gets its origin and the conditions under which it holds; verify against cell datasheets. |
| 12 | Sun 06 Dec 13:20 | [x] | Independent fact-check of slots 10 and 11; fix findings. |
| 13 | Sun 06 Dec 19:20 | [x] | Foundation re-check, batch A (7 of the 19 modules translated before the primary-source rule): check against primary sources, write findings to the register. |
| 14 | Mon 07 Dec 01:20 | [x] | Foundation batch A: apply fixes (English first, then Russian), publish. |
| 15 | Mon 07 Dec 07:20 | [x] | Foundation re-check, batch B (6 modules): check against primary sources. |
| 16 | Mon 07 Dec 13:20 | [x] | Foundation batch B: apply fixes, publish. |
| 17 | Mon 07 Dec 19:20 | [x] | Foundation re-check, batch C (6 modules): check against primary sources. |
| 18 | Tue 08 Dec 01:20 | [x] | Foundation batch C: apply fixes, publish. |
| 19 | Tue 08 Dec 07:20 | [x] | Lab safety sweep, Betaflight (23 modules): propellers on, live battery, in-air steps, missing stop conditions. Critical findings are fixed in the same slot, the rest go to the register. |
| 20 | Tue 08 Dec 13:20 | [x] | Lab safety sweep, INAV and radio link (23 modules). |
| 21 | Tue 08 Dec 19:20 | [x] | Lab safety sweep, ArduPilot (24 modules). |
| 22 | Wed 09 Dec 01:20 | [x] | Lab safety sweep, PX4 and ROS 2 (19 modules). |
| 23 | Wed 09 Dec 07:20 | [x] | Lab safety sweep, companion computer (30 modules). |
| 24 | Wed 09 Dec 13:20 | [x] | Lab safety sweep, electronics, design, estimation, tools and math (34 modules). |
| 25 | Wed 09 Dec 19:20 | [x] | Numeric recommendations sweep in foundation, electronics and design: list every rule-of-thumb number without a stated origin; fix High findings, register the rest. |
| 26 | Thu 10 Dec 01:20 | [~] | Sources. Move PX4 documentation links from v1.17 to v1.18 where the text states 1.18 facts; run the external link check and replace dead links; fill the missing `added` field in 33 modules. |
| 27 | Thu 10 Dec 07:20 | [x] | Close remaining Critical and High findings of week 1. Check English/Russian parity of every week-1 fix (source hashes, line alignment). |
| 28 | Thu 10 Dec 13:20 | [x] | Week 1 report: `docs/reports/week-1.md` (checked, fixed, tests run, still open) and a summary to Alex. |

## Week 2 — Stage 2: knowledge control

Slots 29–56, 10 Dec 19:20 to 17 Dec 13:20 UTC.

| Slot | Starts (UTC) | Done | Step |
|---|---|---|---|
| 29 | Thu 10 Dec 19:20 | [x] | Lab standard. Define the eight mandatory lab fields (goal, equipment and software, input data, steps, expected result, pass criteria, typical errors, safety) in `docs/LABS.md` and the article template. Add a validator rule in warning mode; produce the baseline gap list per module. |
| 30 | Fri 11 Dec 01:20 | [x] | Bring labs to the standard: foundation (23 modules). |
| 31 | Fri 11 Dec 07:20 | [x] | Bring labs to the standard: Betaflight (23). |
| 32 | Fri 11 Dec 13:20 | [x] | Bring labs to the standard: INAV and radio link (23). |
| 33 | Fri 11 Dec 19:20 | [x] | Bring labs to the standard: ArduPilot (24). |
| 34 | Sat 12 Dec 01:20 | [x] | Bring labs to the standard: PX4 and ROS 2 (19). |
| 35 | Sat 12 Dec 07:20 | [x] | Bring labs to the standard: companion computer, first 15 modules. |
| 36 | Sat 12 Dec 13:20 | [x] | Bring labs to the standard: companion computer, remaining 15 modules. |
| 37 | Sat 12 Dec 19:20 | [x] | Bring labs to the standard: electronics, design, estimation, tools and math (34). |
| 38 | Sun 13 Dec 01:20 | [x] | Switch the lab validator rule from warning to error. Independent spot check of 15 random labs; fix findings. |
| 39 | Sun 13 Dec 07:20 | [x] | Progress statuses, design only: studied, performed, verified, credited. Data model, migration of existing local progress, effect on the Supabase schema. Written to `docs/`; no code. |
| 40 | Sun 13 Dec 13:20 | [x] | Implement the four statuses in the grading and progress code and UI. A lab becomes credited only from a grader result or entered pass criteria, never from a checkbox alone. |
| 41 | Sun 13 Dec 19:20 | [x] | Tests for the statuses: end-to-end tests, migration test with old stored progress, export and import carry the new fields. |
| 42 | Mon 14 Dec 01:20 | [x] | Block control tests, specification. Inventory the existing quizzes and the exam page; define a control test per track (pool drawn from module quizzes plus new find-the-error items), pass threshold, retake rule. |
| 43 | Mon 14 Dec 07:20 | [x] | Find-the-error and config-check items: Betaflight and INAV (broken `diff` fragments). |
| 44 | Mon 14 Dec 13:20 | [x] | Find-the-error and config-check items: ArduPilot and PX4 (parameter files). |
| 45 | Mon 14 Dec 19:20 | [x] | Find-the-error items: electronics and power (schematics, calculations). |
| 46 | Tue 15 Dec 01:20 | [x] | Find-the-error items: estimation, navigation and companion computer. |
| 47 | Tue 15 Dec 07:20 | [x] | Configuration checker: paste a `diff all` or parameter file and get it checked against the lesson criteria, for the four setup-from-scratch labs where this is technically possible. |
| 48 | Tue 15 Dec 13:20 | [x] | Tests for the configuration checker and an independent check with real configuration files. |
| 49 | Tue 15 Dec 19:20 | [x] | Final exams for each major direction (four firmware paths and the engineering path): composition, threshold, wiring into the exam page. Done 6 Dec: `docs/FINAL-EXAMS.md`, `scripts/make_exam_bank.py`, migration 0012 (fragments in exams); graded banks wait for D6. |
| 50 | Wed 16 Dec 01:20 | [x] | Practical qualification tasks per direction: required artifacts and an acceptance rubric usable for self-review, peer review or an instructor. Done 6 Dec: `docs/QUALIFICATION.md`, `data/qualifications.json`, `scripts/check_qualifications.py` (independent check applied), review page `pages/qualification.html` with record download. |
| 51 | Wed 16 Dec 07:20 | [x] | Competence map, data: `data/competencies.json` linking each skill to the modules, labs and exams that confirm it. Done 6 Dec: 26 skills in 6 domains, every module in a skill, 71 labs, 15 qualification gates; `docs/COMPETENCIES.md` (levels ЗНАЕТ / УМЕЕТ / ПОДТВЕРЖДЕНО), `scripts/check_competencies.py`; independent check applied. |
| 52 | Wed 16 Dec 13:20 | [x] | Competence map, page: progress shows confirmed skills, not only a percentage. Done 6 Dec: `pages/competencies.html`, record import (`quals`, migration 0013), unit tests and e2e. |
| 53 | Wed 16 Dec 19:20 | [x] | English style pass, Betaflight (23 modules): copular dashes and calques from Russian. No change of facts. Done 7 Dec: `docs/EN-STYLE.md`, `scripts/en_style_guard.py`, 1094 lines in 23 lessons. |
| 54 | Thu 17 Dec 01:20 | [x] | English style pass, INAV (16 modules). Done 7 Dec: 793 lines in 16 lessons, guard and publish green after each of 3 batches. |
| 55 | Thu 17 Dec 07:20 | [x] | Independent check of week 2 content (quiz validity, answer balance, English/Russian parity); fix findings. Done 7 Dec: `docs/audit/reviews/2026-12-07-week-2-independent-check.md`; exam options now shuffled, measure-spec limits fixed; two follow-up steps queued. |
| 56 | Thu 17 Dec 13:20 | [x] | Week 2 report: `docs/reports/week-2.md` and a summary to Alex. Done 7 Dec. |

## Week 3 — Stage 3: engineering practice

Slots 57–84, 17 Dec 19:20 to 24 Dec 13:20 UTC.

| Slot | Starts (UTC) | Done | Step |
|---|---|---|---|
| 57 | Thu 17 Dec 19:20 | [x] | Gap analysis. Map the brief's topics (end-to-end project, documentation, electronics, hardware diagnostics, reliability, navigation accuracy) onto existing modules. Decide per topic: already covered, add a section, or a new module. Output `docs/audit/GAPS.md` with a hard cap on new modules. Done 7 Dec: 50 sub-topics, 24 covered, 16 get a section, 10 go into two new modules (`eng-docs`, `el-bench-power`; cap was 4). Slots 58–81 follow `docs/audit/GAPS.md` section 3 (keep, shrink, merge). |
| 58 | Fri 18 Dec 01:20 | [x] | End-to-end engineering project, specification: the 16 stages from requirements to compliance check, the artifact required at each stage, requirement traceability. |
| 59 | Fri 18 Dec 07:20 | [x] | End-to-end project, templates in `examples/capstone/`: requirements, bill of materials, power budget, wiring table, test protocol, technical report. |
| 60 | Fri 18 Dec 13:20 | [x] | End-to-end project, worked reference example, part 1: requirements, architecture, component choice, propulsion and energy calculations. |
| 61 | Fri 18 Dec 19:20 | [x] | End-to-end project, worked example, part 2: bench test protocols, compliance matrix against the requirements; build the project page. |
| 62 | Sat 19 Dec 01:20 | [x] | Independent check of every number in the reference example; fix findings. |
| 63 | Sat 19 Dec 07:20 | [x] | Engineering documentation, part 1: schematics, block diagrams, connection and pinout tables, bill of materials. |
| 64 | Sat 19 Dec 13:20 | [x] | Engineering documentation, part 2: bench test protocols, fault logs, technical reports, document versioning, Git and change control. Done 15 Dec in ru/en/uk; versioning and Git as cross-links (B8, B9 covered). |
| 65 | Sat 19 Dec 19:20 | [x] | Fact-check of the documentation block; quiz and task bank. Done 16 Dec: quiz and task bank in ru/en/uk, `eng-docs` placed in the ArduPilot path; the facts were checked in slot 64. |
| 66 | Sun 20 Dec 01:20 | [ ] | Electronics, audit of the 11 existing modules against the brief's list; exact list of sections to add. The two urgent items (GAPS C1, C2) were folded into slot 67 on 16 Dec; the audit itself is still open and is part of stage 2 (`docs/AUDIT-2026-12-16.md` §3.1). |
| 67 | Sun 20 Dec 07:20 | [x] | Electronics: reverse-polarity, over-voltage and short-circuit protection; linear regulators against DC-DC converters; thermal calculation. Done 16 Dec in ru/en/uk (GAPS C1 P-MOSFET gate, C2 TVS); linear against DC-DC and the fuse were already in `el-power-design`; C5 thermal moves to `el-bench-power` (slot 68). |
| 68 | Sun 20 Dec 13:20 | [x] | Electronics: supply filtering and ripple, oscilloscope measurement lab, electronic-load lab, lab power supply lab. Done 16 Dec in en/ru/uk (English first): new module `el-bench-power` with GAPS C9 (lab supply, CV/CC, first power-up), C8 (electronic load: BEC load curve, efficiency, ripple, load step, battery capacity with a cut-off) and C5 (junction temperature, ECSS derating); C6 and C7 were already covered (`el-power-design`, `el-measure`). Quiz (13 questions) and task bank (5 tasks) shipped with it. |
| 69 | Sun 20 Dec 19:20 | [x] | Electronics: connectors, contact quality, assembly quality, choosing components by ratings. Done 16 Dec in en/ru/uk: GAPS C12 in `el-power-design`, an 18-row rating-margins table and a section on absolute maximum against recommended operating conditions; C10 and C11 were already covered (`el-wiring`). |
| 69a | Thu 17 Dec (inserted) | [x] | Electronics, audit item S3 (`docs/audit/ELECTRONICS-AUDIT.md`, approved by Alex on 17 Dec): reading a circuit schematic — `el-kicad` "Reading a schematic before drawing one" (symbols, designators and values, nets and labels, power symbols, no-connect, DNP, reading order; MP1584 and Pixhawk FMUv2 worked examples; diagram and practice step 6; 4 quiz questions) and a cross-link from `eng-docs`. Done 17 Dec in ru/en/uk; its facts are checked again in slot 70. |
| 70 | Mon 21 Dec 01:20 | [ ] | Fact-check of the electronics additions against datasheets and application notes; fix findings. Covers slot 69a (audit S3) too. |
| 71 | Mon 21 Dec 07:20 | [ ] | Hardware diagnostics: supply under load, current measurement, voltage sag lab. Per GAPS.md: already covered; the controlled-load lab is done in slot 68, this slot is free for checking the `el-bench-power` labs. |
| 72 | Mon 21 Dec 13:20 | [x] | Hardware diagnostics: component temperature, vibration analysis, sensor checks. Done 16 Dec in en/ru/uk: GAPS D4 as the last part of `el-bench-power` (thermocouple method, emissivity, steady state, limits by component, guard-band verdict); D5 and D6 were already covered. |
| 73 | Mon 21 Dec 19:20 | [x] | Hardware diagnostics: connection faults, assembly quality control, safe fault-finding method, comparing simulation with bench measurements. |
| 74 | Tue 22 Dec 01:20 | [x] | Fact-check of the hardware diagnostics block; fix findings. Done 17 Dec with slot 73 (PR #35). |
| 75 | Tue 22 Dec 07:20 | [x] | Reliability: extend the FMEA material with fault tree analysis and single-point-of-failure analysis. Done 17 Dec in ru/en/uk: FTA section and minimal cut sets in `trace_lab.py` (`eng-systems`, GAPS E1), SPOF method and column (`el-redundancy`, E2). |
| 76 | Tue 22 Dec 13:20 | [x] | Reliability: acceptance criteria, change management, repeatability of tests, remaining service life of components. Done 17 Dec in ru/en/uk: acceptance criteria and remaining life with a step 3b trend script in `ops-maintenance` (E3, E6); change management and repeatability as cross-links to `eng-method-101` (E4, E5). |
| 77 | Tue 22 Dec 19:20 | [x] | Fact-check of the reliability block; fix findings. Done 17 Dec: three independent checks (drafts, fixes, translations), every High and Medium finding fixed. |
| 78 | Wed 23 Dec 01:20 | [ ] | Navigation: positioning accuracy lab from logs (error statistics, dilution of precision). |
| 79 | Wed 23 Dec 07:20 | [ ] | Navigation: GNSS against RTK comparison and an error budget. |
| 80 | Wed 23 Dec 13:20 | [ ] | Navigation: influence of sensor errors, comparing sources (estimator innovations), limits of each navigation system. |
| 81 | Wed 23 Dec 19:20 | [ ] | Fact-check of the navigation practicals with SITL runs; fix findings. Per GAPS.md: SITL cannot check DOP or RTK accuracy (its u-blox simulator always reports HDOP 1.21 and RTK fixed), so this check uses recorded logs and the lessons' sources; SITL only for estimator innovations. |
| 82 | Thu 24 Dec 01:20 | [ ] | Russian text for all week-3 English material; source hashes; quizzes and task banks in both languages. (Proposed drop as a single row — replaced by a translation row after each content block; waits for Alex — review 13 Dec.) |
| 83 | Thu 24 Dec 07:20 | [ ] | Curriculum update, cross-links for the new material, publish; close remaining High findings. |
| 84 | Thu 24 Dec 13:20 | [ ] | Week 3 report: `docs/reports/week-3.md` (the language week 8–13 Dec is in `2026-12-13-language-week.md`) and a summary to Alex. |

## Week 4 — Stage 4: platform

Slots 85–112, 24 Dec 19:20 to 31 Dec 13:20 UTC.

| Slot | Starts (UTC) | Done | Step |
|---|---|---|---|
| 85 | Thu 24 Dec 19:20 | [ ] | Dependency map, data and page: module prerequisites as a visual graph, built from existing `related`, `next` and prerequisite data, without heavy libraries. (Proposed deferral to the next cycle, waits for Alex — review 13 Dec.) |
| 86 | Fri 25 Dec 01:20 | [ ] | Dependency map: three languages, links to lessons, phone-width check, end-to-end test. (Proposed deferral to the next cycle, waits for Alex — review 13 Dec.) |
| 87 | Fri 25 Dec 07:20 | [ ] | Material versioning: `updated` date and a per-lesson change history generated from Git at build time, shown on the lesson page. (Moved to stage 8 of `docs/AUDIT-2026-12-16.md`: built after readiness with the versioning rule Alex approved 16 Dec.) |
| 88 | Fri 25 Dec 13:20 | [x] | Firmware compatibility: a badge per lesson from the `firmware` field and a central versions table; validator warning for lessons pinned to an outdated version. |
| 89 | Fri 25 Dec 19:20 | [x] | Error reports: guests get a pre-filled GitHub issue link, signed-in users keep the existing feedback form; add an issue template. |
| 90 | Sat 26 Dec 01:20 | [x] | Navigation between related topics: find lessons with no inbound links and dead ends; fix. |
| 91 | Sat 26 Dec 07:20 | [x] | Progress backup: end-to-end test of the export and import round trip, a reminder to back up, a short guide. |
| 92 | Sat 26 Dec 13:20 | [x] | Status badges ("passed", "submitted") are present in static HTML and visible to crawlers and text readers; render them only when earned. |
| 93 | Sat 26 Dec 19:20 | [ ] | CI: split the single job into separate jobs (content, site, browser tests, database rules) with caching; the set of checks stays the same. (Proposed deferral to the next cycle, waits for Alex — review 13 Dec.) |
| 94 | Sun 27 Dec 01:20 | [ ] | CI: verify the split on a branch, compare run times, merge. (Proposed deferral to the next cycle, waits for Alex — review 13 Dec.) |
| 95 | Sun 27 Dec 07:20 | [ ] | Documentation: one source of truth for the repository structure; correct the outdated architecture section in `PROJECT-DIRECTIVES.md`; review `archive/stubs`. |
| 96 | Sun 27 Dec 13:20 | [ ] | Licence (decision D1). Prepare the split: course text stays CC BY-NC-SA, code in `examples/`, `tools/` and `scripts/` moves to MIT. Applied only with Alex's approval; otherwise the proposal stays as a document. |
| 97 | Sun 27 Dec 19:20 | [ ] | Deployment (decision D2), design: build the site in CI instead of committing generated pages (55 MB of the 108 MB tree), and have the VPS pull only a commit CI has passed; migration and rollback plan. Pages only forwards, so there is no Pages source to switch. Needs Alex for one server command. The smallest form (production gate) is done on the repo side (13 Dec, `1cdc02d`). (Proposed deferral to the next cycle, waits for Alex — review 13 Dec.) |
| 98 | Mon 28 Dec 01:20 | [ ] | Deployment: with approval, implement on a branch and dry-run; without approval, skip and use the slot for open findings. (Proposed deferral to the next cycle, waits for Alex — review 13 Dec.) |
| 99 | Mon 28 Dec 07:20 | [ ] | Language flip (decision D3), preparation: English at the site root, Russian under `/ru/`; redirect map, heading-id stability test, dry run in a separate worktree. |
| 100 | Mon 28 Dec 13:20 | [ ] | Language flip: apply with approval; otherwise skip and use the slot for open findings. (Proposed drop of the "apply" part of slots 99–100 without D3, waits for Alex — review 13 Dec.) |
| 101 | Mon 28 Dec 19:20 | [ ] | Instructor control, design only: how lab review and cohort statistics extend the existing Supabase schema. (Proposed deferral to the next cycle, waits for Alex — review 13 Dec.) |
| 102 | Tue 29 Dec 01:20 | [ ] | Full regression, part 1: all browser tests, link and rendering checks in three languages; phone-width pass over 20 pages. |
| 103 | Tue 29 Dec 07:20 | [ ] | Audit register: every open finding is closed or reclassified with a reason. |
| 104 | Tue 29 Dec 13:20 | [ ] | Independent audit of 20 randomly chosen modules by a fresh checker. |
| 105 | Tue 29 Dec 19:20 | [ ] | Fixes from the random audit. |
| 106 | Wed 30 Dec 01:20 | [-] | Ukrainian (frozen): fix the invalid quiz, publish the list of stale lessons. No translation work. **Superseded** by the plan correction of 7 Dec (replaced by L5–L8; Ukrainian done 13 Dec); dropped with the plan Alex approved on 16 Dec (`docs/AUDIT-2026-12-16.md` §6) — review 13 Dec. |
| 107 | Wed 30 Dec 07:20 | [ ] | Acceptance check against section 9 of the brief, item by item, with links to evidence. |
| 108 | Wed 30 Dec 13:20 | [ ] | Buffer for steps that slipped. (Proposed deferral to the next cycle, waits for Alex — review 13 Dec.) |
| 109 | Wed 30 Dec 19:20 | [ ] | Buffer for steps that slipped. (Proposed deferral to the next cycle, waits for Alex — review 13 Dec.) |
| 110 | Thu 31 Dec 01:20 | [ ] | Final documentation: changelog, roadmap, closing this plan. |
| 111 | Thu 31 Dec 07:20 | [ ] | Final report draft: `docs/reports/final.md`. |
| 112 | Thu 31 Dec 13:20 | [ ] | Final report to Alex and a proposal for the next cycle. The schedule ends here. |
