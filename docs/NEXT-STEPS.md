# Next steps (rolling plan)

The working plan for the next scheduled steps. **Every step ends by rewriting this file** (Alex,
2026-12-04): it re-plans from what the run just found, from Alex's notes in `docs/PLAN-INBOX.md`, from the
audit register and CI, and from the backlog in `docs/DEV-PLAN-4W.md` (priority queue, then slot tables).
The next run executes the top row of the queue. The four-week plan stays the backlog and the record:
a finished step is still ticked there.

**Rule (2026-12-05, from A-085/A-086):** a lab sentence that says what a script or node does on a real vehicle is checked against the code in `examples/` in the same run; abort clauses name only switches the lab assigns or points to.

**Cadence (Alex, 2026-12-11 17:35 UTC):** one step every 6 hours for the coming week (saving limits), each with one lesson image; steps stay small, no large parallel agent waves.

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

**Language work is done (13 Dec); week-3 content resumes** in the order of `docs/audit/GAPS.md` §3, as revised by the weekly review of 13 Dec (`docs/reviews/2026-12-13-progress-and-plan-review.md`).

| # | Step | From | Why now |
|---|---|---|---|
| 1 | Logs across the four firmwares, by Alex's note of 16 Dec ("collecting and analysing logs, for all 4 firmwares, tools and methods"). Three content steps, each in ru/en/uk with its own fact-check against the firmware docs: (a) ~~new `px4-logs`~~ done 16 Dec (PR after #12); (b) ~~new `inav-blackbox`~~ done 16 Dec (PR after #13); (c) a cross-firmware log workflow in `diag-troubleshooting` or a new `diag-logs` — which log each firmware writes, how to get it off the vehicle, a tool matrix, the checks common to all (vibration, sag, tracking, GNSS, failsafe events), with gaps in `bf-blackbox` and `ap-logs` closed on the way. Then quiz and task bank for the new lessons, then the rest by practical frequency: 69+72 (connectors and contact quality; component temperature, vibration, sensor checks), 68 (ripple, scope, electronic-load and lab-supply labs, `el-bench-power` with GAPS C5 thermal), 73–74, 70, 78–80 (GNSS accuracy and innovations), 81, electronics/navigation fact-checks, 75–77 (reliability), 83, weekly report | Alex, 16 Dec | the most common practical questions first |
| 2 | Fix `scripts/i18n_extract.py`: on the current tree it rewrites all six catalogs (adds ≈120 empty lab-measure keys, drops ≈54 interface keys) and ignores `--help`; make it non-destructive (dry run by default, or keep unknown keys) and add a test | slot 63 agent, 15 Dec | a trap for every translation step |

Then: L6 (the 1084 empty Ukrainian data strings, 4–5 steps plus a check) and the L7 pilot (`math` and
`design`, 3 steps, to measure the translation rate) once D7 lands; the flip dry run in a worktree with
a frozen heading-id map (slot 99, 2 steps, informs D3 and is not pushed); then L7 proper (169 lessons,
about 50 steps), L8a, the rest of the Ukrainian diagrams (about 9 more batches, one a day alongside the lesson work), and L8b (59 quizzes, 85 task banks), the engineering
slots 60–65 and the platform slots. The audit of the 157 unaudited lessons against brief §7 (about 50
steps, or 6 for a 20-lesson sample) is brief §9's first acceptance criterion and currently stands at
19 of 176 — the review argues it should run ahead of the big Ukrainian pass, which cuts against
"languages first", so Alex decides. Sizes and the full ordering are in
`docs/reviews/2026-12-07-progress-and-plan-review.md`. Also open, needing a fetch Alex approves: T-45 (IATA, spare batteries of 100–160 Wh, "per device" or "per person"); the MN4006 pole count in des-thrust-stand (24 or 22, the eRPM divider 12 or 11). Also still open: more measure specs where
criteria give single values; the ROS 2 square nodes' field mode against SITL in the course Docker
image; Liu 2018 and Tattu sources and four link replacements, each to be opened before it goes in,
when Alex can answer fetch prompts.

**Decision recorded (settings storage, Alex asked about IndexedDB):** signed in, settings, language, theme, progress, bookmarks and notes live in the account database and are applied on any device after login; a guest's settings and language live in the browser. The browser store stays `localStorage`, not IndexedDB: the theme and the language must be read synchronously before the first paint (IndexedDB is asynchronous and would flash the default theme), the data is a few hundred bytes, and both stores are cleared together when a visitor clears site data, so IndexedDB would not survive longer. Revisit only if guests ever need large offline data.

## Waiting for Alex

| Item | What Alex does | Unblocks |
|---|---|---|
| Production gate (D2, smallest form) | one server command, `docs/DEPLOY-VPS.md` § "Production gate" (his sudo) | the server deploys only CI-green commits (`production` exists since 13 Dec 21:08) |
| Cadence after ~18 Dec | keep one step every 6 hours, or another | whether weeks 3–4 fit by 31 Dec (review 13 Dec: ~47 steps needed) |
| Audit scope | a 20-lesson sample or all 157 | brief §9 criterion 1 (19/176 audited) |
| Ukrainian term pairs | ЦВ or ЦМ; «у лозі» or «у логу»; «по UART» or «через UART» | one sweep row with a reader |
| Russian «вы» → «ты» | yes or no for 15 lessons and 88 banks still in «вы» | three rows |
| Plan drops and deferrals | confirm the list in the 13 Dec review (slot 106, 82, 99–100 apply; defer 85–87, 93–94, 97–98, 101, full audit) | a shorter, honest plan |
| bf-failsafe `failsafe_delay` | keep 15 in the lab (explained, A-159) or 10 with recomputed criteria | — |
| Decision D6 | choose who writes the private items of graded control tests and final exams (`docs/CONTROL-TESTS.md`, three options) | real graded banks; until then `scripts/make_exam_bank.py` builds public-only final exams (a timed review, `docs/FINAL-EXAMS.md`) |
| Sign-up and the invitation letter, now that mail works | register again on the phone (the letter comes from noreply@voron-cloud.uk; check spam), and press «отправить письмо» next to an invite on «Админка» | confirms the whole path end to end; the server-side test letter was accepted by Brevo on 8 Dec |
| Adding a user | migrations 0014 and 0015 apply themselves within 10 minutes of the push; after that «Админка» → «Добавить пользователя» writes the roster row, and `tools/vps/backend/add-user.sh --invite --email … --username …` creates the account on the server | the mechanism Alex asked for (docs/MULTIUSER-PLAN.md §16) |
| T-07 and T-49 (terms) | choose one English word for «паспорт аппарата» (the build's spec record) and one for «журнал дрона» (the logbook of flights and changes): today "logbook" is used for both, and "drone's log" collides with the flight log | consistent terms across all 176 English lessons; the light passes apply whatever is chosen |
| Graphic styling, G1–G3 (`docs/GRAPHIC-STYLE-PLAN.md`) | G4 answered (images are rendered in the container) and all 26 renders so far approved (13 on 8 Dec, 8 on 10 Dec, 5 on 11 Dec); still open: whether photographs come back at all (G1 licence), the scope of abstract lessons (G2), and a batch review page (G3) | the rest of the rollout's shape |
| Decision D3, split three ways | the review argues D3 is three decisions, not one: (a) which language sits at the site root (visible, and breaks every link already shared), (b) which files are the build source (expensive, invisible to visitors), (c) which way staleness points — (c) alone gives "English is the source" in practice without moving a file | (a) the URLs, (b) the pipeline, (c) nothing else; L7 needs only D7 |
| Production gate (D2, smallest form) | one command on the server so the VPS pulls only a commit CI has passed | closes the largest standing risk: today's twelve red CI runs and migration 0014 both reached production unchecked |
| Audit scope | all 157 unaudited lessons against brief §7, or a 20-lesson sample | brief §9's first acceptance criterion, now at 19 of 176; and whether it runs before or after the Ukrainian pass |
| Off-site backups and a second administrator | both the database and its dumps are on one disk, and there is one superadmin | recovery from a disk loss, and access if Alex is unavailable |

## Re-plan log

| When (UTC) | After | Change and reason |
|---|---|---|
| 2026-12-15 23:40 | Step: logs block (a) — new `px4-logs` in ru/en/uk, `published`, L3: `SDLOG_MODE`/`SDLOG_BACKEND`/`SDLOG_PROFILE` tables and the Default-set intervals from `logged_topics.cpp` v1.18.0, the ULog file layout, a PX4 ↔ ArduPilot topic map, an order of analysis (dropouts and messages first), Flight Review plot by plot with the documented norms, tools, pyulog CLI and Python, seven pitfalls (non-spec `VIBRATION`, no vibration arming check, u-blox jamming scale, NaN motors, time since boot, SITL rates, multirotor limits), a worked example from a real report run. New `examples/px4-log-report` (byte-level synthetic ULog writer with planted defects, pyulog report, 5 tests, in CI). Registered in the PX4 elective and path after `px4-rc-tuning`, in `px4-setup`; glossary: dropout, test ratio, ULog and Flight Review now point here. SITL step not run (marked not verified) | (b) `inav-blackbox` is next; quiz and task bank for the new log lessons come after (c) |
| 2026-12-16 | Step: logs block (b) — new `inav-blackbox` in ru/en/uk, `published`, L3, with a 9-question quiz: `blackbox_device`, `blackbox_arm_control` and the `BLACKBOX` mode, rate and I-frame interval, field groups and defaults, the frame types, the disarm reason from the `End of log (disarm reason:N)` text with `grep -a`, field units, `navState`/`navFlags`/`activeFlightModeFlags`/`hwHealthStatus` tables, switches against active modes, failsafe timing from `failsafe.c` (200 ms + `failsafe_delay`, `RX_LOSS_DETECTED` transient, reason 6 against 8), tools (INAV Blackbox Explorer, `blackbox_decode` outputs and limits), order of analysis, pitfalls, a worked example from a real report run. New `examples/inav-blackbox-report` (standard-library synthetic decoder CSV with planted defects, report, 5 tests, in CI). All from INAV 9.1.0, blackbox-tools cf74006 and blackbox-log-viewer v10.0.0 sources; `blackbox_decode` was not run (the CSV format follows its source), bench and flight steps not run (marked not verified). Registered in the INAV elective and path after `inav-mc-tuning`, in `inav-setup`; glossary: disarm reason, activeFlightModeFlags, navEPH | (c) the cross-firmware log workflow is next |
| 2026-12-16 04:00 | Step: slot 67 — `el-power-design` in ru/en/uk: the P-MOSFET reverse-polarity circuit (TI SLVA139) and its gate limit on 6S (AOD4185 VGS ±20 V against −25.2 V; 12 V Zener and 10 kΩ, Diodes AN1192), TVS choice by VR and VC (Littelfuse SMBJ24A/26A/28A; a 36 V BEC is not protected by SMBJ26A's 42.1 V), two script blocks with real output, two diagnostics items, four primary references. Linear against DC-DC and short-circuit protection were already covered; GAPS C5 (thermal) moves to `el-bench-power` with slot 68. All of PR #2–#11 merged into main | Re-ranked by practical frequency on Alex's note: logs across BF/INAV/ArduPilot/PX4 go first (PX4 and INAV have no log lesson yet), then the hardware checks a pilot meets most often, reliability last. |
| 2026-12-15 23:30 | Step: slot 64 — `eng-docs` part 2 in ru/en/uk, `published`: test protocol and record (header written before the run, abort conditions, verdict by y ± U with U from the instrument tolerances, Fluke 115 spec checked), fault log with four statuses and the FMEA link, technical report (four questions, traceability rule, worked compliance page 3/0/9), revision line for documents leaving git (B8/B9 as cross-links); lab with four steps and self-check, diagnostics, checklist, curriculum `lab` entry. New template `fault-log.csv` and its checks in `check_package.py` (+2 tests); `test-protocol.md` got Pass criterion and Abort if rows | Row 1: slot 65. |
| 2026-12-16 01:30 | Step: slot 65 — `eng-docs` quiz (9 questions: criterion before the run, the three verdicts by y ± U, the FMEA link, the four fault statuses, `root_cause`, the report test, the revision line, why FL-02 stays open) and task bank (y − U on the 6.000 V range; U of a lead drop from the meter and shunt tolerances), in ru/en/uk; `eng-docs` placed before `eng-systems` in the ArduPilot path stage "Own code on board" (the path is now 88 steps). The documentation block's facts were checked in slot 64 (Fluke 115 spec, JCGM 100/106) | Row 1: slot 67. |
| 2026-12-15 21:00 | Step: capstone page checked in three languages (clean); slot 63 — new module `eng-docs` part 1 in ru/en as `draft` (wiring schematic with a figure, connection/pinout table and its check rule, BOM tied to the mass budget; registered in manifest, curriculum, glossary, competencies). The new check rule found holes in the template `wiring.csv` (no ground rows, GPS unpowered) — fixed. Found: running `i18n_extract.py` on the current tree rewrites the six catalogs (≈120 empty keys added, ≈54 dropped) — do not run it until fixed. PC offline, image skipped | Row 1: slot 64; a tooling note on `i18n_extract.py` added to Waiting-free fixes. |
| 2026-12-15 15:00 | Step: slot 62 — independent check of ~180 figures in the worked example (120 recomputed, 60 quotes): 4 wrong numbers fixed (link margins 20.3/10.2 dB, gimbal budget 60 W, R-PWR-01 margin 1.4 %, T-03 calibration to 3000 g), two quotes made diff-exact; ESC rule settled (flight 22.1 A, buy ≥ 37.5 A for the stand fuse); three lesson findings logged A-164…A-166. PC offline, image skipped | Row 1: capstone languages, then slot 63. |
| 2026-12-15 09:00 | Step: slot 61 — worked example part 2: three bench protocols (T-03 thrust stand, T-07/T-08 ripple and lead drop, T-10 failsafe) with expected values and guard bands from the course and measurements left blank — no invented numbers; compliance matrix 3 met / 0 not met / 9 not proven; the capstone page links the folder in three languages. The production gate held back the red commit of slot 60 (first real use). PC offline, image skipped | Row 1 is slot 62: check the folder's own derived figures (incl. the new ESC 1.5×fuse vs R-ESC-01 open item). |
| 2026-12-15 03:00 | Step: slot 60 — worked example part 1 in `examples/capstone/worked/` (stages 1–7 of the 17″ des-sizing quad: sizing reconciled with the lesson's real run, architecture with 4 ADRs, 12 requirements, BOM 4293 g, power budget; checker accepts partial folders; 3 new tests). Found: the slot-59 text called the 7″ template vehicle the des-sizing vehicle (corrected); the sizing has no mass margin and 25 min is not proven until T-03/T-05. PC offline, image skipped | Row 1 is slot 61 next (protocols, compliance matrix, project page); slot 62 checks the folder's own derived figures. |
| 2026-12-14 21:00 | Step: the rf-antennas `polarization-loss` diagram now matches its caption (crossed linear −20…−30 dB, in flight −10…−20; opposite hands −15…−20 dB), strings in three languages — closes the A-120 leftover. PC offline, image skipped | Row closed; week-3 content (slot 60) is row 1. |
| 2026-12-14 15:00 | Step: low findings A-107 (f-safety tip speed from f-frame-mech's 24–36k rpm), A-109 (F405 in the PID-denominator limit), A-110, A-112 (four cases, not five), A-115 (both bound margins) fixed in ru/en/uk (02a4d89); A-116 partly — the CRSF minimum 172 vs 173 needs the spec (fetch, Alex). PC offline, image skipped | Row closed; the polarization diagram is row 1. |
| 2026-12-14 09:00 | Step: A-111 (ops-weather step 3 now +30 °C, as the theory, script and self-check) and A-114 (f-remote-id-security script on the direct SITL port 5763) fixed in ru/en/uk (9138366). PC offline, image skipped | Row closed; the six low findings of 10 Dec are row 1. |
| 2026-12-14 03:00 | Step: the documents made true — DEV-PLAN rule 2, 6-hour schedule, D2/D7 rows, proposed drops and deferrals noted on their slots (none deleted); PLAN-INBOX answered notes closed; LANGUAGES regenerated; the missing report for 8–13 Dec written (`docs/reports/2026-12-13-language-week.md`). PC offline, image skipped | Row closed; the missed findings A-111/A-114 are now row 1. |
