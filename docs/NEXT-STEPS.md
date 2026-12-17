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
State on 17 Dec, 17:27 UTC: **D3c is on `main`** — PRs #29 (INAV RTH fix, 830753f), #31 (lesson hashes, b44f334)
and #32 (bank hashes, eea9e56) merged on Alex's word («Мержи #29, #31, #32», «Сначала ревьюер»), each after the
independent reviewer's pass, with content-ci and the production deploy green. The held branches (rows 1–4) and the
`px4-logs` bank (row 1a, branch `px4-logs-task-bank`) are taken by their own helper threads, resumed after D3c; a
scheduled step does not touch them. **Merges are Alex's word** and every PR goes through the independent reviewer (his
rule of 16 Dec), so a scheduled step never merges or pushes a content branch to `main` itself.

| # | Step | From | Why now |
|---|---|---|---|
| 1 | Slots 68, 69, 72 from branch `el-bench-power-68-69-72` (d2c1099): rebase, restamp hashes the new way, CI, PR, independent review — **taken by its helper thread** | old rows 3–6 | D3c is on `main` |
| 1a | `px4-logs` task bank in en/ru/uk (the logs block P9 left it out; reviewer's note on #24) — **on branch `px4-logs-task-bank`, its own thread** | review 16 Dec | the other two log lessons have one |
| 1b | Bonus page **Online UAV tools** (`pages/online-tools.html`, en/ru/uk): official flashers, configurators, log viewers, calculators and simulators by task, each link checked on the project's own page — **on branch `online-tools-bonus`, its own thread**, PR through the reviewer | Alex, 17 Dec 17:59 UTC | his request |
| 2 | Slots 73–74 from `slot-73-74-sitl-bench` (e33e8ad), same way, **its helper thread**; the SITL run waits for Alex's yes | audit §3.1 | same |
| 3 | Slots 75–77 from `reliability-75-77`: rebased on D3c and restamped, **PR #39 open**; waits for the independent review and Alex's merge | audit §3.1 | written and checked on 16 Dec, rebased 17 Dec |
| 4 | Slots 78–81 from `nav-accuracy-78-81` (c73fcd2), same way, **its helper thread** | audit §3.1 | same |
| 5 | Stage 4 fixes, **on branch `audit-sample-20` (b79f5f6), its helper thread** — the 31 findings of the 20-lesson sample (2 high: the `bf-ports` soft-serial resource line; in-air steps without abort criteria in `ops-pilot-training`) and the seven task findings A-170…A-176 of the cold-reader sample, register rows, one PR | audit §6 stage 4, `docs/audit/reviews/2026-12-17-cold-reader-tasks.md` | checked, held for D3c |
| 6 | After row 1 is on `main` (branch `el-bench-power-68-69-72` rewrites the same `el-*` lessons): slot 70, fact-check of the electronics additions against datasheets and application notes, as a PR through the reviewer. Includes the four figures the reviewer of #33 could not verify (SLVA079 ESR window 0.2–9 Ω, Fair-Rite 43 at 20–300 MHz, MP1584 current limit 4.0–4.7 A, eFuse response < 200 ns) and two known errors: the FETtec 35A input capacitor is 330 µF, not 470 µF, and the 30 m GPS Rescue claim has no source; also the schematics section of slot 69a (audit S3: MP1584 divider and VFB, FMUv2 sheet 11, KiCad 10.0 label and DNP rules) | audit §3.1, review of #33 | the check step after the content step |

**Schematics section (17 Dec):** Alex approved audit item S3 («Нужен» to the schematics-section question); written as slot 69a on branch `schematics-s3`, ru/en/uk, PR through the reviewer.

**Guard (17 Dec):** when the top free row (rows 5–6 here) waits for a merge or Alex, a step does not invent other work and does not take the next
row: it adds one line to the re-plan log ("waiting for D3c") and stops. After the queue: slot 83
(cross-links), the rest of stage 3, stages 5–7 and after readiness stage 8, as before.

**Decision recorded (settings storage, Alex asked about IndexedDB):** signed in, settings, language, theme, progress, bookmarks and notes live in the account database and are applied on any device after login; a guest's settings and language live in the browser. The browser store stays `localStorage`, not IndexedDB: the theme and the language must be read synchronously before the first paint (IndexedDB is asynchronous and would flash the default theme), the data is a few hundred bytes, and both stores are cleared together when a visitor clears site data, so IndexedDB would not survive longer. Revisit only if guests ever need large offline data.

## Waiting for Alex

| Item | What Alex does | Unblocks |
|---|---|---|
| Merges | say the word for the reviewed PRs still open: #26, #28, #25, #27, #30 (slots 88–92; rebase on the new `main` first), #33 (electronics audit, slot 66, pass with nits), #34 (ARCHITECTURE.md, slot 95). #29, #31, #32 merged 17 Dec | slots 88–92, 66, 95 on the site; `main` auto-deploys |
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
| 2026-12-17 17:45 | Rows 5 and 6 checked before starting: row 5 is already on `audit-sample-20` (findings A-177…A-209, pushed 17:10 by its helper); row 6 edits the `el-*` lessons that row 1's branch rewrites | Row 5 marked as its thread's; row 6 waits for row 1's merge (guard: no step today). |
| 2026-12-17 17:35 | #29 → #31 → #32 merged on Alex's word, each after the reviewer's pass (#31's resolution needed a second push: conflict markers left in this file); deploys green; D3c on `main` | Rows 1–4 and 1a are their helper threads' work; the scheduled steps take rows 5 and 6. Row 6 now lists the figures to verify from the review of #33. D3c row removed from Waiting. |
| 2026-12-17 16:20 | Step (out of schedule): cold-reader task sample — 20 of 497 English tasks (seed 20261217) solved from the statement alone by a fresh opus reader; 19 accepted by the checker; findings A-170 (medium: `delivery-endurance` reserve read two ways, checker takes one) and A-171…A-176 (low: two tasks need a rule or table from the lesson, four wording or data); PX4 dead-zone doubt in `rc-normalise` checked against v1.17.0 source, no finding. Report `docs/audit/reviews/2026-12-17-cold-reader-tasks.md` | Row closed; its fixes join the stage 4 fix row behind D3c; slot 70 is row 6. The top row now waits for D3c: by the guard, the next steps stop until Alex answers. |
| 2026-12-17 15:55 | Step (out of schedule, Alex 15:38): the queue checked against GitHub — old rows 1–6 are already written (PRs #31/#32, branch `el-bench-power-68-69-72`), and so are slots 73–81, the audit sample and slots 88–92; all held since 16 Dec. Cadence for 18–24 Dec updated to Alex's 15:11 UTC message. CI on `main` green (1a7e218) | Held work moved to its place behind D3c (rule 3: blocked items never block the queue); the cold-reader task sample (stage 3) is row 1; a guard row stops steps from inventing work while D3c waits. |
| 2026-12-16 | Stage 1, D3c part 2: the 183 quizzes and 140 task banks follow — the Russian (`content/quiz|tasks/`) and Ukrainian banks carry the English bank's hash as `"source_hash"` and are structure-checked against it, the English banks carry none; `stamp_bank_hash.py` takes `ru`/`uk` and strips the English key; `check_i18n` reports Russian banks; `docs/I18N.md` updated; catalogs stay keyed by Russian strings (D3b). D3c is closed | Row 1 is stage 2. |
| 2026-12-16 | Stage 1, D3c part 1: the Russian (`content/`) and Ukrainian lessons carry `source: i18n/en/content/<path>.md` and the English file's `source_hash`, the 183 English lessons carry neither (`scripts/stamp_lesson_hash.py`, new); `i18n.lesson_state` is the one staleness rule for `check_i18n` (now reports Russian too), `build_site` (a Russian page that lags English gets the stale notice; heading ids are shared whole only while both match English), `check_number_parity`, `apply_lab_cards` and `i18n_report`; `docs/I18N.md` rewritten to match. Built site byte-identical | Row 1 is part 2 (banks). |
| 2026-12-16 | Stage 0 of the approved 16 Dec plan: `i18n_extract.py` made non-destructive (PR #22); lab safety review of px4-logs, inav-blackbox, diag-logs, eng-docs (PR #23, A-167/A-168 fixed, 180/180) and ap-quick-prearm (on PR #20); #17 → #19 → #20, #18, #21 merged on Alex's word; plans brought up to date | Queue rewritten to the stages of `docs/AUDIT-2026-12-16.md` §6; the logs block and the i18n_extract row are closed; D3c is row 1. |
| 2026-12-15 23:40 | Step: logs block (a) — new `px4-logs` in ru/en/uk, `published`, L3: `SDLOG_MODE`/`SDLOG_BACKEND`/`SDLOG_PROFILE` tables and the Default-set intervals from `logged_topics.cpp` v1.18.0, the ULog file layout, a PX4 ↔ ArduPilot topic map, an order of analysis (dropouts and messages first), Flight Review plot by plot with the documented norms, tools, pyulog CLI and Python, seven pitfalls (non-spec `VIBRATION`, no vibration arming check, u-blox jamming scale, NaN motors, time since boot, SITL rates, multirotor limits), a worked example from a real report run. New `examples/px4-log-report` (byte-level synthetic ULog writer with planted defects, pyulog report, 5 tests, in CI). Registered in the PX4 elective and path after `px4-rc-tuning`, in `px4-setup`; glossary: dropout, test ratio, ULog and Flight Review now point here. SITL step not run (marked not verified) | (b) `inav-blackbox` is next; quiz and task bank for the new log lessons come after (c) |
| 2026-12-16 | Step: logs block (b) — new `inav-blackbox` in ru/en/uk, `published`, L3, with a 9-question quiz: `blackbox_device`, `blackbox_arm_control` and the `BLACKBOX` mode, rate and I-frame interval, field groups and defaults, the frame types, the disarm reason from the `End of log (disarm reason:N)` text with `grep -a`, field units, `navState`/`navFlags`/`activeFlightModeFlags`/`hwHealthStatus` tables, switches against active modes, failsafe timing from `failsafe.c` (200 ms + `failsafe_delay`, `RX_LOSS_DETECTED` transient, reason 6 against 8), tools (INAV Blackbox Explorer, `blackbox_decode` outputs and limits), order of analysis, pitfalls, a worked example from a real report run. New `examples/inav-blackbox-report` (standard-library synthetic decoder CSV with planted defects, report, 5 tests, in CI). All from INAV 9.1.0, blackbox-tools cf74006 and blackbox-log-viewer v10.0.0 sources; `blackbox_decode` was not run (the CSV format follows its source), bench and flight steps not run (marked not verified). Registered in the INAV elective and path after `inav-mc-tuning`, in `inav-setup`; glossary: disarm reason, activeFlightModeFlags, navEPH | (c) the cross-firmware log workflow is next |
| 2026-12-16 04:00 | Step: slot 67 — `el-power-design` in ru/en/uk: the P-MOSFET reverse-polarity circuit (TI SLVA139) and its gate limit on 6S (AOD4185 VGS ±20 V against −25.2 V; 12 V Zener and 10 kΩ, Diodes AN1192), TVS choice by VR and VC (Littelfuse SMBJ24A/26A/28A; a 36 V BEC is not protected by SMBJ26A's 42.1 V), two script blocks with real output, two diagnostics items, four primary references. Linear against DC-DC and short-circuit protection were already covered; GAPS C5 (thermal) moves to `el-bench-power` with slot 68. All of PR #2–#11 merged into main | Re-ranked by practical frequency on Alex's note: logs across BF/INAV/ArduPilot/PX4 go first (PX4 and INAV have no log lesson yet), then the hardware checks a pilot meets most often, reliability last. |
| 2026-12-15 23:30 | Step: slot 64 — `eng-docs` part 2 in ru/en/uk, `published`: test protocol and record (header written before the run, abort conditions, verdict by y ± U with U from the instrument tolerances, Fluke 115 spec checked), fault log with four statuses and the FMEA link, technical report (four questions, traceability rule, worked compliance page 3/0/9), revision line for documents leaving git (B8/B9 as cross-links); lab with four steps and self-check, diagnostics, checklist, curriculum `lab` entry. New template `fault-log.csv` and its checks in `check_package.py` (+2 tests); `test-protocol.md` got Pass criterion and Abort if rows | Row 1: slot 65. |
| 2026-12-16 01:30 | Step: slot 65 — `eng-docs` quiz (9 questions: criterion before the run, the three verdicts by y ± U, the FMEA link, the four fault statuses, `root_cause`, the report test, the revision line, why FL-02 stays open) and task bank (y − U on the 6.000 V range; U of a lead drop from the meter and shunt tolerances), in ru/en/uk; `eng-docs` placed before `eng-systems` in the ArduPilot path stage "Own code on board" (the path is now 88 steps). The documentation block's facts were checked in slot 64 (Fluke 115 spec, JCGM 100/106) | Row 1: slot 67. |
