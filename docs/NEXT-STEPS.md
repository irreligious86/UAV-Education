# Next steps (rolling plan)

The working plan for the next scheduled steps. **Every step ends by rewriting this file** (Alex,
2026-12-04): it re-plans from what the run just found, from Alex's notes in `docs/PLAN-INBOX.md`, from the
audit register and CI, and from the backlog in `docs/DEV-PLAN-4W.md` (priority queue, then slot tables).
The next run executes the top row of the queue. The four-week plan stays the backlog and the record:
a finished step is still ticked there.

**Rule (2026-12-05, from A-085/A-086):** a lab sentence that says what a script or node does on a real vehicle is checked against the code in `examples/` in the same run; abort clauses name only switches the lab assigns or points to.

**Cadence (Alex, 2026-12-17 15:11 UTC, week 18–24 Dec):** four steps a day at 05:00, 11:00, 17:00 and 23:00 Kyiv (03:00, 09:00, 15:00, 21:00 UTC) until 24 Dec inclusive, one queue row and at most one helper (opus) each, ending with this file rewritten, `publish.py` at 0 errors, a commit and a push to `main`; no secrets in the repo, never the server. The audit every night at 00:00 Kyiv: a short day report in `docs/daily/`, the weekly review in `docs/reviews/` in the night to Monday 21 Dec with a letter to Alex; no letter on other nights. Anything disputed goes to Alex, not into the plan. His PC is unavailable (15:13 UTC): everything that needs it, local images included, is paused. This replaces the "economy" cadence written earlier the same day (two steps a day, audit every other night).

Earlier — **Cadence (Alex, 2026-12-11 17:35 UTC):** one step every 6 hours for the coming week (saving limits), each with one lesson image; steps stay small, no large parallel agent waves.

**Images on the local GPU (Alex, 2026-12-12):** lesson pictures are drawn by FLUX.1-schnell on Alex's PC (`D:\uav-imggen`); a step collects the finished contact sheet, picks or rejects, masks and captions the pick, and queues one new task. Technical pictures (ports, soldering, wiring) stay three.js renders. If the PC is offline the step skips the image. Procedure: `docs/LESSON-IMAGES.md` § "Generated on Alex's PC".

**Model (Alex, 2026-12-11):** no Fable for anything. The steps run on `claude-opus-5-5`; every helper agent gets `model: "opus"`.

**Ukrainian first (Alex, 2026-12-10) — done 13 Dec.** Every lesson, data string, quiz, task bank and caption is Ukrainian and checked (second reading and glossary sweep closed, `47a5d86`). **Rule (weekly review 13 Dec):** new content ships in three languages — each content row is followed by its translation row. **Language rule (Alex, 16 Dec):** English first when the original source is English; Russian and Ukrainian are translated from it (`docs/I18N.md`).

**Hourly image (Alex, 2026-12-08)** — superseded by the 6-hour cadence (11 Dec) and the local GPU (12 Dec) above. When the PC is offline the step skips the picture (a three.js render costs what Alex wanted to save); the owed renders ap-heavy and f-esc-firmware are done when a step has room.

**Rule (2026-12-08 audit, from ten red CI runs):** a commit carries the full `publish.py` output, or it waits for the batch it is parked behind; never push source changes with "pages rebuilt with the next commit".

**Weekly plan review (Alex, 2026-12-07):** once a week, in the night from Sunday to Monday Kyiv time (the midnight
audit that fires on a Sunday at 22:00 UTC; the first one out of schedule on 7 December), an opus agent (Fable dropped 11 Dec) first reviews the progress and the development plan; its checked result goes to
`docs/reviews/YYYY-MM-DD-progress-and-plan-review.md`, the remaining weeks of `docs/DEV-PLAN-4W.md` and this queue
are revised from it, and disputed changes go to Alex instead of into the plan. The audit trigger carries this rule
and re-arms itself with it.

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

**The staged plan of 16 Dec is in force** (`docs/AUDIT-2026-12-16.md` §6, approved by Alex on 16 Dec at 09:28 UTC).
State on 17 Dec: the old rows 1–6 are written. D3c is PR #31 (lessons) and PR #32 (banks, stacked on #31); slots 68, 69
and 72 are on branch `el-bench-power-68-69-72`; slots 73–74, 75–77 and 78–81 are on their own branches; the 20-lesson
audit sample (stage 4) has its 31 findings checked; slots 88–92 are PRs #25–#28 and #30; the INAV RTH safety fix is PR #29.
All of it was held on 16 Dec (Alex paused everything) and the branches touch translation files, so they land only after
D3c is on `main`. **Merges are Alex's word** and every PR goes through the independent reviewer (his rule of 16 Dec), so a
scheduled step never merges or pushes these branches to `main` itself.

| # | Step | From | Why now |
|---|---|---|---|
<<<<<<< HEAD
| 2 | Stage 1, D3c part 2: quizzes and task banks follow (bank `source_hash` from English), `stamp_bank_hash.py` and `docs/I18N.md` updated; catalogs stay keyed by Russian strings | audit §6 stage 1 | closes D3c |
| 3 | Stage 2, slots 69 + 72 part 1: connectors and contact quality, component temperature | audit §3.1 | the most common hardware faults a pilot meets |
| 4 | Stage 2, slots 69 + 72 part 2: vibration analysis and sensor checks | audit §3.1 | same block |
| 5 | Stage 2, slot 68 part 1: new `el-bench-power` (lab supply, electronic load) | audit §3.1, GAPS C5 | bench power is the base of every electrical lab |
| 6 | Stage 2, slot 68 part 2: ripple with a scope, thermal | audit §3.1 | same block |
=======
| 1 | After D3c is on `main`: slots 68, 69, 72 from branch `el-bench-power-68-69-72` (d2c1099) — rebase, restamp hashes the new way, CI, PR, independent review | old rows 3–6 | written and checked on 16 Dec, held for D3c |
| 1a | `px4-logs` task bank in en/ru/uk (the logs block P9 left it out; reviewer's note on #24) | review 16 Dec | the other two log lessons have one; needs no held branch |
| 2 | After D3c: slots 73–74 from `slot-73-74-sitl-bench` (e33e8ad), same way; the SITL run waits for Alex's yes | audit §3.1 | same |
| 3 | After D3c: slots 75–77 from `reliability-75-77` (56ad91f), same way | audit §3.1 | same |
| 4 | After D3c: slots 78–81 from `nav-accuracy-78-81` (c73fcd2), same way | audit §3.1 | same |
| 5 | After D3c: stage 4 fixes — the 31 findings of the 20-lesson sample (2 high: the `bf-ports` soft-serial resource line; in-air steps without abort criteria in `ops-pilot-training`) and the seven task findings A-170…A-176 of the cold-reader sample, register rows, one PR | audit §6 stage 4, `docs/audit/reviews/2026-12-17-cold-reader-tasks.md` | checked, held for D3c |
| 6 | After row 1 is on `main`: slot 70, fact-check of the electronics additions against datasheets and application notes | audit §3.1 | the check step after the content step |
>>>>>>> origin/main

**Guard (17 Dec):** when the top row waits for D3c or a merge, a step does not invent other work and does not take the next
row: it adds one line to the re-plan log ("waiting for D3c") and stops. After the queue: slot 83
(cross-links), the rest of stage 3, stages 5–7 and after readiness stage 8, as before.

**Decision recorded (settings storage, Alex asked about IndexedDB):** signed in, settings, language, theme, progress, bookmarks and notes live in the account database and are applied on any device after login; a guest's settings and language live in the browser. The browser store stays `localStorage`, not IndexedDB: the theme and the language must be read synchronously before the first paint (IndexedDB is asynchronous and would flash the default theme), the data is a few hundred bytes, and both stores are cleared together when a visitor clears site data, so IndexedDB would not survive longer. Revisit only if guests ever need large offline data.

## Waiting for Alex

| Item | What Alex does | Unblocks |
|---|---|---|
| Merges | say the word for the eight reviewed, green PRs: #29 (INAV RTH safety fix, live lesson wrong today) first, then #31 → #32 (D3c), #26, #28, #25, #27, #30 (#17–#24 merged 16 Dec) | the RTH fix on the site, D3c, slots 88–92; `main` auto-deploys |
| D3c | yes on "English is the hash source" (audit §3.2), recommended over D3a/D3b; done as PRs #31 and #32 | queue rows 2–6 and the four held branches |
| Production gate (D2, smallest form) | one server command, `docs/DEPLOY-VPS.md` § "Production gate" (his sudo) | the server deploys only CI-green commits (`production` exists since 13 Dec 21:08) |
| Cadence after 24 Dec | a new plan with Alex (four steps a day set for 18–24 Dec); the drop/defer list of the 13 Dec review is still unanswered | whether the ready tag fits by 31 Dec |
| Audit scope | a 20-lesson sample or all 164 unaudited | brief §9 criterion 1 (19/183 audited), stage 4 |
| Ukrainian term pairs | ЦВ or ЦМ; «у лозі» or «у логу»; «по UART» or «через UART» | one sweep row with a reader |
| Russian «вы» → «ты» | yes or no for 15 lessons and 88 banks still in «вы» | three rows |
| bf-failsafe `failsafe_delay` | keep 15 in the lab (explained, A-159) or 10 with recomputed criteria | — |
| Decision D6 | choose who writes the private items of graded control tests and final exams (`docs/CONTROL-TESTS.md`, three options) | real graded banks; until then `scripts/make_exam_bank.py` builds public-only final exams (a timed review, `docs/FINAL-EXAMS.md`) |
| Sign-up and the invitation letter, now that mail works | register again on the phone (the letter comes from noreply@voron-cloud.uk; check spam), and press «отправить письмо» next to an invite on «Админка» | confirms the whole path end to end; the server-side test letter was accepted by Brevo on 8 Dec |
| Adding a user | migrations 0014 and 0015 apply themselves within 10 minutes of the push; after that «Админка» → «Добавить пользователя» writes the roster row, and `tools/vps/backend/add-user.sh --invite --email … --username …` creates the account on the server | the mechanism Alex asked for (docs/MULTIUSER-PLAN.md §16) |
| T-07 and T-49 (terms) | choose one English word for «паспорт аппарата» (the build's spec record) and one for «журнал дрона» (the logbook of flights and changes): today "logbook" is used for both, and "drone's log" collides with the flight log | consistent terms across all 176 English lessons; the light passes apply whatever is chosen |
| Graphic styling, G1–G3 (`docs/GRAPHIC-STYLE-PLAN.md`) | G4 answered (images are rendered in the container) and all 26 renders so far approved (13 on 8 Dec, 8 on 10 Dec, 5 on 11 Dec); still open: whether photographs come back at all (G1 licence), the scope of abstract lessons (G2), and a batch review page (G3) | the rest of the rollout's shape |
| Off-site backups and a second administrator | both the database and its dumps are on one disk, and there is one superadmin | recovery from a disk loss, and access if Alex is unavailable |

## Re-plan log

| When (UTC) | After | Change and reason |
|---|---|---|
<<<<<<< HEAD
| 2026-12-16 | Stage 1, D3c part 1: the Russian (`content/`) and Ukrainian lessons carry `source: i18n/en/content/<path>.md` and the English file's `source_hash`, the 183 English lessons carry neither (`scripts/stamp_lesson_hash.py`, new); `i18n.lesson_state` is the one staleness rule for `check_i18n` (now reports Russian too), `build_site` (a Russian page that lags English gets the stale notice; heading ids are shared whole only while both match English), `check_number_parity`, `apply_lab_cards` and `i18n_report`; `docs/I18N.md` rewritten to match. Built site byte-identical | Row 1 is part 2 (banks). |
=======
| 2026-12-17 16:20 | Step (out of schedule): cold-reader task sample — 20 of 497 English tasks (seed 20261217) solved from the statement alone by a fresh opus reader; 19 accepted by the checker; findings A-170 (medium: `delivery-endurance` reserve read two ways, checker takes one) and A-171…A-176 (low: two tasks need a rule or table from the lesson, four wording or data); PX4 dead-zone doubt in `rc-normalise` checked against v1.17.0 source, no finding. Report `docs/audit/reviews/2026-12-17-cold-reader-tasks.md` | Row closed; its fixes join the stage 4 fix row behind D3c; slot 70 is row 6. The top row now waits for D3c: by the guard, the next steps stop until Alex answers. |
| 2026-12-17 15:55 | Step (out of schedule, Alex 15:38): the queue checked against GitHub — old rows 1–6 are already written (PRs #31/#32, branch `el-bench-power-68-69-72`), and so are slots 73–81, the audit sample and slots 88–92; all held since 16 Dec. Cadence for 18–24 Dec updated to Alex's 15:11 UTC message. CI on `main` green (1a7e218) | Held work moved to its place behind D3c (rule 3: blocked items never block the queue); the cold-reader task sample (stage 3) is row 1; a guard row stops steps from inventing work while D3c waits. |
>>>>>>> origin/main
| 2026-12-16 | Stage 0 of the approved 16 Dec plan: `i18n_extract.py` made non-destructive (PR #22); lab safety review of px4-logs, inav-blackbox, diag-logs, eng-docs (PR #23, A-167/A-168 fixed, 180/180) and ap-quick-prearm (on PR #20); #17 → #19 → #20, #18, #21 merged on Alex's word; plans brought up to date | Queue rewritten to the stages of `docs/AUDIT-2026-12-16.md` §6; the logs block and the i18n_extract row are closed; D3c is row 1. |
| 2026-12-15 23:40 | Step: logs block (a) — new `px4-logs` in ru/en/uk, `published`, L3: `SDLOG_MODE`/`SDLOG_BACKEND`/`SDLOG_PROFILE` tables and the Default-set intervals from `logged_topics.cpp` v1.18.0, the ULog file layout, a PX4 ↔ ArduPilot topic map, an order of analysis (dropouts and messages first), Flight Review plot by plot with the documented norms, tools, pyulog CLI and Python, seven pitfalls (non-spec `VIBRATION`, no vibration arming check, u-blox jamming scale, NaN motors, time since boot, SITL rates, multirotor limits), a worked example from a real report run. New `examples/px4-log-report` (byte-level synthetic ULog writer with planted defects, pyulog report, 5 tests, in CI). Registered in the PX4 elective and path after `px4-rc-tuning`, in `px4-setup`; glossary: dropout, test ratio, ULog and Flight Review now point here. SITL step not run (marked not verified) | (b) `inav-blackbox` is next; quiz and task bank for the new log lessons come after (c) |
| 2026-12-16 | Step: logs block (b) — new `inav-blackbox` in ru/en/uk, `published`, L3, with a 9-question quiz: `blackbox_device`, `blackbox_arm_control` and the `BLACKBOX` mode, rate and I-frame interval, field groups and defaults, the frame types, the disarm reason from the `End of log (disarm reason:N)` text with `grep -a`, field units, `navState`/`navFlags`/`activeFlightModeFlags`/`hwHealthStatus` tables, switches against active modes, failsafe timing from `failsafe.c` (200 ms + `failsafe_delay`, `RX_LOSS_DETECTED` transient, reason 6 against 8), tools (INAV Blackbox Explorer, `blackbox_decode` outputs and limits), order of analysis, pitfalls, a worked example from a real report run. New `examples/inav-blackbox-report` (standard-library synthetic decoder CSV with planted defects, report, 5 tests, in CI). All from INAV 9.1.0, blackbox-tools cf74006 and blackbox-log-viewer v10.0.0 sources; `blackbox_decode` was not run (the CSV format follows its source), bench and flight steps not run (marked not verified). Registered in the INAV elective and path after `inav-mc-tuning`, in `inav-setup`; glossary: disarm reason, activeFlightModeFlags, navEPH | (c) the cross-firmware log workflow is next |
| 2026-12-16 04:00 | Step: slot 67 — `el-power-design` in ru/en/uk: the P-MOSFET reverse-polarity circuit (TI SLVA139) and its gate limit on 6S (AOD4185 VGS ±20 V against −25.2 V; 12 V Zener and 10 kΩ, Diodes AN1192), TVS choice by VR and VC (Littelfuse SMBJ24A/26A/28A; a 36 V BEC is not protected by SMBJ26A's 42.1 V), two script blocks with real output, two diagnostics items, four primary references. Linear against DC-DC and short-circuit protection were already covered; GAPS C5 (thermal) moves to `el-bench-power` with slot 68. All of PR #2–#11 merged into main | Re-ranked by practical frequency on Alex's note: logs across BF/INAV/ArduPilot/PX4 go first (PX4 and INAV have no log lesson yet), then the hardware checks a pilot meets most often, reliability last. |
| 2026-12-15 23:30 | Step: slot 64 — `eng-docs` part 2 in ru/en/uk, `published`: test protocol and record (header written before the run, abort conditions, verdict by y ± U with U from the instrument tolerances, Fluke 115 spec checked), fault log with four statuses and the FMEA link, technical report (four questions, traceability rule, worked compliance page 3/0/9), revision line for documents leaving git (B8/B9 as cross-links); lab with four steps and self-check, diagnostics, checklist, curriculum `lab` entry. New template `fault-log.csv` and its checks in `check_package.py` (+2 tests); `test-protocol.md` got Pass criterion and Abort if rows | Row 1: slot 65. |
| 2026-12-16 01:30 | Step: slot 65 — `eng-docs` quiz (9 questions: criterion before the run, the three verdicts by y ± U, the FMEA link, the four fault statuses, `root_cause`, the report test, the revision line, why FL-02 stays open) and task bank (y − U on the 6.000 V range; U of a lead drop from the meter and shunt tolerances), in ru/en/uk; `eng-docs` placed before `eng-systems` in the ArduPilot path stage "Own code on board" (the path is now 88 steps). The documentation block's facts were checked in slot 64 (Fluke 115 spec, JCGM 100/106) | Row 1: slot 67. |
| 2026-12-15 21:00 | Step: capstone page checked in three languages (clean); slot 63 — new module `eng-docs` part 1 in ru/en as `draft` (wiring schematic with a figure, connection/pinout table and its check rule, BOM tied to the mass budget; registered in manifest, curriculum, glossary, competencies). The new check rule found holes in the template `wiring.csv` (no ground rows, GPS unpowered) — fixed. Found: running `i18n_extract.py` on the current tree rewrites the six catalogs (≈120 empty keys added, ≈54 dropped) — do not run it until fixed. PC offline, image skipped | Row 1: slot 64; a tooling note on `i18n_extract.py` added to Waiting-free fixes. |
| 2026-12-15 15:00 | Step: slot 62 — independent check of ~180 figures in the worked example (120 recomputed, 60 quotes): 4 wrong numbers fixed (link margins 20.3/10.2 dB, gimbal budget 60 W, R-PWR-01 margin 1.4 %, T-03 calibration to 3000 g), two quotes made diff-exact; ESC rule settled (flight 22.1 A, buy ≥ 37.5 A for the stand fuse); three lesson findings logged A-164…A-166. PC offline, image skipped | Row 1: capstone languages, then slot 63. |
| 2026-12-15 09:00 | Step: slot 61 — worked example part 2: three bench protocols (T-03 thrust stand, T-07/T-08 ripple and lead drop, T-10 failsafe) with expected values and guard bands from the course and measurements left blank — no invented numbers; compliance matrix 3 met / 0 not met / 9 not proven; the capstone page links the folder in three languages. The production gate held back the red commit of slot 60 (first real use). PC offline, image skipped | Row 1 is slot 62: check the folder's own derived figures (incl. the new ESC 1.5×fuse vs R-ESC-01 open item). |
| 2026-12-15 03:00 | Step: slot 60 — worked example part 1 in `examples/capstone/worked/` (stages 1–7 of the 17″ des-sizing quad: sizing reconciled with the lesson's real run, architecture with 4 ADRs, 12 requirements, BOM 4293 g, power budget; checker accepts partial folders; 3 new tests). Found: the slot-59 text called the 7″ template vehicle the des-sizing vehicle (corrected); the sizing has no mass margin and 25 min is not proven until T-03/T-05. PC offline, image skipped | Row 1 is slot 61 next (protocols, compliance matrix, project page); slot 62 checks the folder's own derived figures. |
