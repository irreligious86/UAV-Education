# Next steps (rolling plan)

The working plan for the next hourly runs. **Every hourly run ends by rewriting this file** (Alex,
2026-12-04): it re-plans from what the run just found, from Alex's notes in `docs/PLAN-INBOX.md`, from the
audit register and CI, and from the backlog in `docs/DEV-PLAN-4W.md` (priority queue, then slot tables).
The next run executes the top row of the queue. The four-week plan stays the backlog and the record:
a finished step is still ticked there.

**Rule (2026-12-05, from A-085/A-086):** a lab sentence that says what a script or node does on a real vehicle is checked against the code in `examples/` in the same run; abort clauses name only switches the lab assigns or points to.

**Cadence (Alex, 2026-12-11 17:35 UTC):** one step every 6 hours for the coming week (saving limits), each with one lesson image; steps stay small, no large parallel agent waves.

**Images on the local GPU (Alex, 2026-12-12):** lesson pictures are drawn by FLUX.1-schnell on Alex's PC (`D:\uav-imggen`); a step collects the finished contact sheet, picks or rejects, masks and captions the pick, and queues one new task. Technical pictures (ports, soldering, wiring) stay three.js renders. If the PC is offline the step skips the image. Procedure: `docs/LESSON-IMAGES.md` § "Generated on Alex's PC".

**Model (Alex, 2026-12-11):** no Fable for anything. The steps run on `claude-opus-5-5`; every helper agent gets `model: "opus"`.

**Ukrainian first (Alex, 2026-12-10) — done 13 Dec.** Every lesson, data string, quiz, task bank and caption is Ukrainian and checked (second reading and glossary sweep closed, `47a5d86`). **Rule (weekly review 13 Dec):** new content ships in three languages — each content row is followed by its translation row.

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
| 1 | Make the documents true: DEV-PLAN L43 ("Ukrainian frozen"), the hourly-chain schedule, D2 and D7 rows; PLAN-INBOX open notes answered or superseded, standing notes vs the 6-hour cadence; LANGUAGES.md via `python3 scripts/i18n_report.py --write`; write the missing weekly report for 8–13 Dec (`docs/reports/`) | weekly review 13 Dec | the documents contradict each other again |
| 2 | Fix medium findings A-111 (ops-weather, 25 vs 30 °C) and A-114 (f-remote-id-security, connection string) in ru/en/uk | weekly review 13 Dec | two medium findings missed since 10 Dec |
| 3 | Fix the low findings of 10 Dec: A-107, A-109, A-110, A-112, A-115, A-116, in three languages | REGISTER | small, missed |
| 4 | Regenerate the rf-antennas `polarization-loss` diagram (`scripts/diagrams/wave2.py`) — crossed linear 20–30 dB (10–20 in flight), opposite hands 15–20 dB — with strings in three languages | A-120 leftover | small |
| 5 | Slot 60 (shrunk per GAPS §3: adopt the des-sizing vehicle for the capstone worked example) | DEV-PLAN-4W | week-3 content resumes |
| 6 | Slot 61, then slot 62 (independent check of the numbers), then the capstone in Ukrainian; continue down the review's list: 63, 64, 65, eng-docs uk, 67, 68, 69+72, 70, electronics uk, 73–74, 75, 76, 77, reliability uk, 78–79, 80, 81 (rescoped), navigation uk, 83, weekly report | weekly review 13 Dec | the order for the next ~2 weeks |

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
| 2026-12-13 22:00 | Weekly review (`docs/reviews/2026-12-13-progress-and-plan-review.md`): Ukrainian done, weeks 3–4 not started, A-111/A-114 and six low findings were in no row, documents stale | Queue rebuilt: documents, missed findings, polarization diagram, then week-3 content in GAPS §3 order with a translation row after each content block. Production gate, term pairs, «ты» conversion, audit scope, cadence after 18 Dec and the drops/deferrals moved to Alex. |
| 2026-12-13 21:00 | Step: production gate, repo side — the `promote-production` workflow and the gated update script, documented with the one server command for Alex. PC offline, image skipped | Row 1 now waits for Alex; next step takes row 2 (slots 60–61, capstone). |
| 2026-12-13 15:00 | Step: findings A-117…A-123 and A-156…A-163 fixed in ru/en/uk from the repo's own evidence (2b71b8b) — link budget crossings by the lesson's model, 2S voltage, C-rate, blackbox log rate and duration, rxfail index, AHRS flag decode, inav-ipf rule 4 activator, PX4 SITL wording. PC offline, image skipped | Row closed; production gate is now row 1. New small row: the polarization diagram and the failsafe_delay choice. |
| 2026-12-13 09:00 | Step: the ~40 Russian slips of 10 Dec (list lost) re-found by a fresh scan and logged A-124…A-163: 32 editorial fixed in all languages (mixed «вы»/«ты» → «ты» in 28 files, Latin list letters, bf-cli step reference), 5 doubtful figures and 3 reader questions open. PC offline, image skipped | Row closed; the open figures join the findings row; new last row: all-«вы» lessons and banks wait for Alex's word. |
| 2026-12-13 03:00 | Step: glossary sweep over all uk files — 60 fixes in 28 files («завантаження» → «навантаження» for load ×24, singular «показ» → «показання» for a reading ×31 with gender agreement, «прозвонка» ×4, «час усталення» ×1); the rules went into `i18n/uk/terms.md`. **Ukrainian closing check done — row 1 closed.** PC offline, image skipped | Rows renumbered: the Russian slips into the register are now row 1. |
| 2026-12-12 21:00 | Step: row 1 last batch (4 ArduPilot lessons, 30 uk fixes) — second reading of the 26 early lessons done; PC offline, image skipped | Row 1 shrinks to the glossary sweep (now with «показ» → «показання»); ap-heavy and f-esc-firmware renders and the payload-gimbal reroll wait for the PC. |
| 2026-12-12 15:00 | Step: row 1 batch 3 (6 lessons, 18 uk fixes); GPU: ap-heavy twice — quads with lettering, then a clean sprayer quad not published (the lesson is about X8 and octo, a quad would mislead) | ap-heavy goes to a three.js render; next GPU task payload-gimbal (an object with nothing to count). |
| 2026-12-12 09:00 | Step: row 1 batch 2 (`tools`, 15 uk fixes); f-esc-firmware image rejected twice on the GPU (silkscreen gibberish) | Circuit boards go back to three.js; next GPU task aero-wing. Reader flags two Russian-source questions (ctl-theory «как аппарат», tools-overview PX4 SITL wording) for row 2. |
| 2026-12-12 03:00 | Step: row 1 batch (6 lessons' uk theory re-read, 10 fixes); first image from Alex's local GPU (ops-applications, 2 of 6 variants rejected) | Row 1 continues with the `tools` batch; image pipeline moved to the PC (Alex 12 Dec); next task ops-case-studies queued there. |
| 2026-12-11 22:00 | Midnight audit: 72 commits; uk and en banks 313/313 current; CI red once on a runner apt 403 (Microsoft repo), workflow hardened | Report `docs/daily/2026-12-11.md`. Queue unchanged; 6-hour cadence. |
| 2026-12-11 21:00 | First 6-hour step (Alex: one step every 6 h for the week). Done: uk tools-gazebo `мир.sdf` → `світ.sdf` in lesson and quiz; image bf-ports | Small step as asked. Queue: closing check of 26 early uk lessons (second reading of theory), Russian slips into the register, findings A-117…A-123, production gate, capstone, uk term pairs. |
| 2026-12-11 16:45 | **English banks re-checked: 313/313 current**, every string read against the current Russian, all stamped; images bf-cli (and bf-setup-scratch earlier) | English was far cleaner than Ukrainian: no untranslated or stale item, no wrong answer; ~400 wording fixes (copular dashes, calques, US spelling) and ~15 distractors trimmed back to the current Russian. Two slips fixed at the Russian source with uk/en aligned: mav-sdk quiz («уставки не шли»), per-vision-pipeline task title (min → max altitude). A-122, A-123 logged. Both languages now flag a stale bank automatically. |
