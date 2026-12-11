# Next steps (rolling plan)

The working plan for the next hourly runs. **Every hourly run ends by rewriting this file** (Alex,
2026-12-04): it re-plans from what the run just found, from Alex's notes in `docs/PLAN-INBOX.md`, from the
audit register and CI, and from the backlog in `docs/DEV-PLAN-4W.md` (priority queue, then slot tables).
The next run executes the top row of the queue. The four-week plan stays the backlog and the record:
a finished step is still ticked there.

**Rule (2026-12-05, from A-085/A-086):** a lab sentence that says what a script or node does on a real vehicle is checked against the code in `examples/` in the same run; abort clauses name only switches the lab assigns or points to.

**Cadence (Alex, 2026-12-11):** one step every 3 hours, each with one lesson render where a lesson has none.

**Model (Alex, 2026-12-11):** no Fable for anything. The steps run on `claude-opus-5-5`; every helper agent gets `model: "opus"`.

**Urgent (Alex, 2026-12-10 16:20 UTC): Ukrainian first.** Until every lesson, data string, quiz, task bank and caption is Ukrainian and checked, the queue holds only that work; translators run in parallel (up to five) and each batch gets its fresh-reader check before its commit.

**Hourly image (Alex, 2026-12-08):** besides the top row, every hourly run styles one lesson with a hero image: the next lesson in `docs/GRAPHIC-STYLE-PLAN.md` § "Hourly image", rendered in the container (`docs/LESSON-IMAGES.md` § "Making a render"), committed with its own message, and the lesson link sent to Alex for approval. The image is not a queue row and does not replace the queue step.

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

**Alex, 2026-12-07 evening: language fixes have priority over new content** (`docs/audit/LANGUAGES.md`). English is
the source and must read as English; Russian and Ukrainian must be full translations, not stubs. The engineering
slots 60–65 wait behind L1–L4.

| # | Step | From | Why now |
|---|---|---|---|
| 1 | JSON source hash: give quiz and task banks a `source_hash` (like lessons) so `check_i18n` flags a translation whose Russian changed; set it on all 313 uk/en banks now that they are current | re-check of 11 Dec found 30+ stale or untranslated items with nothing flagging them | small script change, then one run |
| 2 | `tools-gazebo`: `мир.sdf` → `світ.sdf` in the uk lesson and quiz together | L8b follow-up | small |
| 3 | Ukrainian closing check: `check_i18n` shows uk modules 176/176, no stale file, every image caption and figure caption Ukrainian; glossary sweep («серійний підвіс» → «підвіс із послідовним інтерфейсом» in inav-mixer-vtol lesson and quiz; load/utilisation = «навантаження», never «завантаження» — CPU/link fixed 11 Dec in bf-intro, px4-intro, px4-architecture, ros2-ardupilot, f-motors-esc, ap-companion; «польотник», «типово», «час усталення» → «час встановлення», «прозвонка») over all uk files | Alex, urgent 10 Dec | "check of all lessons and sections, a caption under every graphic". **Second reading owed:** in these lessons the theory was compared with the Russian by script (numbers, signs, code) and spot-check only, while lab cards, safety rows and answers were read in full — el-redundancy, el-kicad, all 7 of `tools`, inav-cli-backup, inav-geozones-landing, inav-intro, inav-ipf, inav-sensors-extra, inav-telemetry-gcs, inav-setup-wing, ap-osd-video, ap-outputs, ap-payload (camera part), ap-sensors, ap-setup-plane, ap-setup-scratch, ap-sitl. Read their theory line by line against the Russian in the closing check. |
| 4 | Log the Russian slips the translators reported on 10 Dec (about 40) in `docs/audit/REGISTER.md`, fix the clear ones in all three languages; move the day's term decisions into `i18n/uk/terms.md` | day report 10 Dec | then the production gate and slots 60–61 resume |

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
| Decision D6 | choose who writes the private items of graded control tests and final exams (`docs/CONTROL-TESTS.md`, three options) | real graded banks; until then `scripts/make_exam_bank.py` builds public-only final exams (a timed review, `docs/FINAL-EXAMS.md`) |
| Sign-up and the invitation letter, now that mail works | register again on the phone (the letter comes from noreply@voron-cloud.uk; check spam), and press «отправить письмо» next to an invite on «Админка» | confirms the whole path end to end; the server-side test letter was accepted by Brevo on 8 Dec |
| Adding a user | migrations 0014 and 0015 apply themselves within 10 minutes of the push; after that «Админка» → «Добавить пользователя» writes the roster row, and `tools/vps/backend/add-user.sh --invite --email … --username …` creates the account on the server | the mechanism Alex asked for (docs/MULTIUSER-PLAN.md §16) |
| T-07 and T-49 (terms) | choose one English word for «паспорт аппарата» (the build's spec record) and one for «журнал дрона» (the logbook of flights and changes): today "logbook" is used for both, and "drone's log" collides with the flight log | consistent terms across all 176 English lessons; the light passes apply whatever is chosen |
| Graphic styling, G1–G3 (`docs/GRAPHIC-STYLE-PLAN.md`) | G4 answered (images are rendered in the container) and all 21 renders so far approved (13 on 8 Dec, 8 on 10 Dec); still open: whether photographs come back at all (G1 licence), the scope of abstract lessons (G2), and a batch review page (G3) | the rest of the rollout's shape |
| Decision D3, split three ways | the review argues D3 is three decisions, not one: (a) which language sits at the site root (visible, and breaks every link already shared), (b) which files are the build source (expensive, invisible to visitors), (c) which way staleness points — (c) alone gives "English is the source" in practice without moving a file | (a) the URLs, (b) the pipeline, (c) nothing else; L7 needs only D7 |
| Production gate (D2, smallest form) | one command on the server so the VPS pulls only a commit CI has passed | closes the largest standing risk: today's twelve red CI runs and migration 0014 both reached production unchecked |
| Audit scope | all 157 unaudited lessons against brief §7, or a 20-lesson sample | brief §9's first acceptance criterion, now at 19 of 176; and whether it runs before or after the Ukrainian pass |
| Off-site backups and a second administrator | both the database and its dumps are on one disk, and there is one superadmin | recovery from a disk loss, and access if Alex is unavailable |

## Re-plan log

| When (UTC) | After | Change and reason |
|---|---|---|
| 2026-12-11 12:00 | **Ukrainian complete:** lessons 176/176, quizzes 176/176, task banks 137/137, all read string by string against the current Russian; the 157 older banks re-checked | New banks: 16 batches, a fresh reader each. Re-check of the older ones found what no check flagged: 11 questions and 27 tasks still in Russian, stale strings in ~20 files — among them a safety question (f-safety ARM_SWITCH), a wrong correct answer (bf-cli `dshotprog 1 21` → `1 8`), stale voltage thresholds (f-electricity-101), flight time (ap-heavy), hover throttle (f-physics), GVAR range (inav-ipf). Terms aligned across lessons and banks: load = «навантаження» (12 lessons), EKF gate = «поріг», download/upload direction (4 lessons). A-121 logged (nav-rtk GPS_POS units). Next: JSON source hash, closing check, Russian slips. |
| 2026-12-11 13:30 | **Ukrainian lessons complete: 176 of 176**, every batch checked by a fresh reader; from px4 on, every line read against the Russian. Alex: no Fable (all on opus), cadence every 3 hours with a lesson render each; bf-intro render | Since 09:17 UTC: px4 13, estimation 9, ros2 6, companion 30 committed. Readers fixed about 15 meaning errors (directions of download/upload, «наклоняемые» motors, «заведомо», «через секунду», a CAN node «вимикається»…). EKF gate = «поріг (gate)» across the late batches and the diagram labels; the earlier batches go to the closing glossary sweep. Queue: quizzes and task banks, then the closing check (second reading of 26 lessons, glossary sweep), then the Russian slips into the register. |
| 2026-12-10 22:00 | Midnight audit. Ukrainian lessons 99 of 176 (betaflight 23/23, inav 16/16, ardupilot 5/24); two stops on the usage limit | The limit sets the pace (about 30 lessons with checks per 5-hour window on Fable). Hourly chain broken by the second stop, re-armed at 22:00. Hourly images paused while Ukrainian is urgent. Commits now go through a clean worktree. Queue: ardupilot, then px4/estimation/ros2, companion, quizzes and banks, closing check, Russian slips into the register. Report: `docs/daily/2026-12-10.md`. |
| 2026-12-10 17:15 | Alex: Ukrainian is urgent and first. L7 batch 6 (rest of `electronics`, all of `tools`: 10 lessons, 1,914 lines) and **L6 complete: Ukrainian data strings 2984 of 2984**; image ops-pilot-training | Five translators in parallel, each batch read by a fresh reader. Batch 6: no meaning error, 40 lines of language and term fixes («переліт» for path overshoot, «час встановлення», «продзвонити»). Data strings: 6 meaning errors fixed in 1,153 strings (among them «на зрении» read as "at dawn"); «польотник» removed from the catalog. One «вы» slip fixed in the Russian ctl-signals. Queue rewritten to Ukrainian only. Ukrainian lessons current: 59 of 176 (58 committed, betaflight in check). Commits now set unchecked files aside for the build, so checked work does not wait for running translators. |
| 2026-12-10 15:30 | Hourly cadence resumed (chain armed for 16:00 and 17:00 UTC); image ops-maintenance | L7 batch 6 was started and stopped part-way (by Alex or the app); nothing of it is committed and it stays on top. Alex: the hourly steps run on this model specifically — recorded in PLAN-INBOX, with the open question whether agents may still be used. Image: ops-maintenance (flight log, opened quad, cell checker, hex drivers), captions in three languages, waiting for Alex. |
| 2026-12-10 12:45 | L7 batch 5: Ukrainian `electronics`, 8 of 11 lessons (1,847 lines); image ops-field | The fresh reader read every lab card, the el-measure safety and practice part, the EIRP passage and the welding/BMS safety in full: 2 meaning errors fixed («зносі» for drift → «знесенні»; «LiPo-мішку» added in a Li-Ion lab → «мішку»), 4 language fixes; one «вы» slip in the Russian el-dronecan fixed at the source. Logged A-117…A-120 (link-budget crossings and EIRP, power-design 2S and capacitor energy, Li-Ion C-rate, polarisation loss figure). Ukrainian lessons current: 45 of 176. From 15:00 UTC the cadence is hourly again. Image: ops-field (an open case with the aircraft and batteries, a landing pad), captions in three languages, waiting for Alex. |
| 2026-12-10 09:45 | L7 batch 4: Ukrainian `link` complete (7 lessons, 2,108 lines); image ops-weather | The fresh reader read every lab card, the RF power / EIRP / CE limits, antenna-off and props-off rules, failsafe re-checks and the binding and update steps in full: no meaning error, 5 language fixes; the Lua is byte-identical. Logged A-115 (link-edgetx's "209 µs margin" is to the inner bounds only) and A-116 (CRSF −100 % is 172 or 173 ticks in two lessons). Ukrainian lessons current: 37 of 176. Image: ops-weather (windsock, vane anemometer, a forecast on a phone), captions in three languages, waiting for Alex. |
| 2026-12-10 06:45 | L7 batch 3: Ukrainian ops-weather, ops-field, ops-case-studies, ops-maintenance, diag-troubleshooting, f-esc-firmware, f-remote-id-security, ops-applications (1,681 lines); **`foundation` complete in Ukrainian, 23 of 23**; image f-components-choice | The fresh reader read the weather limits, go/no-go rules, ESC flashing precautions and the regulatory passages in full: one meaning slip (a self-check figure), 6 language fixes (a calque «мовити» for broadcasting, an added «LiPo» on a bag the Russian calls just fire-resistant). Four slips in the Russian, found by the translator: f-esc-firmware's 9.5 for 9.6 (fixed in all languages, A-113), ops-weather's step and script disagree on the temperature (A-111), ops-case-studies counts five cases where the lab has four (A-112), f-remote-id-security's script uses the MAVProxy connection the text calls the trap (A-114). Ukrainian lessons current: 30 of 176. |
| 2026-12-10 03:45 | L7 batch 2: Ukrainian f-regulations, f-components-choice, f-starter-kit, f-micro-whoop, eng-method-101, ops-pilot-training (1,717 lines); image f-electricity-101 | Translation 13 min; the fresh reader read f-regulations and every lab card in full (must vs recommended holds, thresholds and legal names intact): no meaning error, 5 language fixes. **A safety slip in the Russian, found by the translator:** f-micro-whoop's CLI diff set the battery warning (330) below the critical threshold (350), so a student copying it would get LAND NOW first — swapped in all three languages (A-108, fixed). Logged A-109 (which targets force DSHOT300) and A-110 (two hover-throttle ranges in f-components-choice). docs/I18N.md no longer says Ukrainian is frozen. Ukrainian lessons current: 22 of 176. Image: f-electricity-101 (TO-220 on a heatsink, a buck board, a capacitor, a resistor), captions in all three languages, waiting for Alex. |
| 2026-12-10 00:45 | L7 batch 1: Ukrainian f-physics, f-mechanics, f-electricity-101, f-power, f-motors-esc, f-aero-props, f-fc-sensors, f-frame-mech, f-safety (1,800 lines, from the current Russian); image f-mechanics | Translation 13.5 min; the fresh reader compared every number, inequality and negation by script and read f-safety and f-power in full: no meaning error, 11 language fixes («здуває» → «роздуває» for a swelling cell, «свідомо» → «завідомо», «майданчики» → «площадки» for pads, «у LiPo-пакеті» → «у вогнестійкому LiPo-мішку»). Ukrainian lessons current: 16 of 176. Logged A-107 (f-safety quotes three rpm figures for a 5" in hard flight) and fixed a step/item reference in f-safety in all languages. Image: f-mechanics (a quad on a CG balancer, a motor on a scale reading 203), waiting for Alex. |
| 2026-12-09 21:45 | L8a batch 6, the last: 248 strings of the 20 remaining diagrams + 2 stray catalog keys; image f-physics | **Ukrainian diagrams complete: 383 of 383 whole, 4718 of 4718 strings.** Six batches over two days, each checked by a fresh reader who rendered the diagrams; across them: three meaning slips caught (a legend letter, «до +10 °C», a parameter rename taken for a translation), all «польотник» removed, overflows fixed by measuring every label against its box. Glossary closed for the diagrams: control-loop error is «похибка» (2 labels changed), «типово» only for "default" — three labels that meant "typically" now say «зазвичай». L8a is closed; L7 batch 1 (`foundation`) is row 1. Image: f-physics (a 5" quad in hover, props as discs), waiting for Alex. |
| 2026-12-09 18:50 | L8a batch 5: Ukrainian labels and titles of 47 `companion`/`estimation`/`tools`/`ros2`/`math` diagrams (553 strings); image f-starter-kit | Whole diagrams 316 → 363 of 383. The fresh reader found no meaning error (subscripts, inequality directions — gps-loss-ladder's "accuracy worse than COM_POS_LOW_EPH" is "error > COM_POS_LOW_EPH" — and ROS 2 names checked), fixed 1 overflow and 5 language slips. Open for the glossary: the control-loop error is «помилка» in one batch and «похибка» in another. Image: f-starter-kit (goggles, a ducted quad, a compact radio), waiting for Alex. 3-hour cadence holds; next step 21:00 UTC. |
