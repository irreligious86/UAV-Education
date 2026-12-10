# Next steps (rolling plan)

The working plan for the next hourly runs. **Every hourly run ends by rewriting this file** (Alex,
2026-12-04): it re-plans from what the run just found, from Alex's notes in `docs/PLAN-INBOX.md`, from the
audit register and CI, and from the backlog in `docs/DEV-PLAN-4W.md` (priority queue, then slot tables).
The next run executes the top row of the queue. The four-week plan stays the backlog and the record:
a finished step is still ticked there.

**Rule (2026-12-05, from A-085/A-086):** a lab sentence that says what a script or node does on a real vehicle is checked against the code in `examples/` in the same run; abort clauses name only switches the lab assigns or points to.

**Model (Alex, 2026-12-10):** the steps and every helper agent they launch run on this model (`claude-opus-5-5`); agents get `model: "opus"`.

**Hourly image (Alex, 2026-12-08):** besides the top row, every hourly run styles one lesson with a hero image: the next lesson in `docs/GRAPHIC-STYLE-PLAN.md` § "Hourly image", rendered in the container (`docs/LESSON-IMAGES.md` § "Making a render"), committed with its own message, and the lesson link sent to Alex for approval. The image is not a queue row and does not replace the queue step.

**Rule (2026-12-08 audit, from ten red CI runs):** a commit carries the full `publish.py` output, or it waits for the batch it is parked behind; never push source changes with "pages rebuilt with the next commit".

**Weekly plan review (Alex, 2026-12-07):** once a week, in the night from Sunday to Monday Kyiv time (the midnight
audit that fires on a Sunday at 22:00 UTC; the first one out of schedule on 7 December), a Fable agent first reviews the progress and the development plan; its checked result goes to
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
| 1 | L7, batch 6: the rest of Ukrainian `electronics` (el-wiring, el-redundancy, el-kicad, 436 lines) and the `tools` section (7 lessons, 1,578 lines), translated from the current Russian and checked line by line by a fresh reader | languages L7; `electronics` 8 of 11 done 10 Dec | finishes the third section and the short `tools` one |
| 2 | L6: Ukrainian data strings, first batch of ~300 of 1154 (track and lesson titles first: they are the navigation), with a check | languages L6 | makes the Ukrainian navigation Ukrainian while the lessons are in work |
| 3 | Production gate (D2 in its smallest form): the VPS pulls only a commit CI has passed, and a migration is pushed only after its own check | weekly review step 2, risk 1 | today CI was red for twelve runs while commits kept going out, and migration 0014 reached production before its check found three broken deletions. Needs one command from Alex, so it waits in "Waiting for Alex" — the design and the script are this step |
| 4 | Slot 60: the capstone's worked reference example, part 1 — requirements, architecture, component choice, propulsion and energy, filled into the `examples/capstone/` templates and passing `check_package.py` | backlog, week 3 | the first engineering slot after the language rows; it uses the g/W bands just made consistent |
| 5 | Slot 61: the capstone's worked example, part 2 — bench test protocols and the compliance matrix against the requirements; the project page | backlog, week 3 | follows slot 60 |
| 6 | Ukrainian glossary pass: align older Ukrainian lesson files with the glossary as they are refreshed (ЦМ for ЦВ/ЦТ, похибка for control-loop and measurement error, типово only for "default", зазвичай for "typically") — done inside each L7 batch, listed here so it is not forgotten | glossary rows added 8–9 Dec | the diagram catalog is aligned; lessons follow |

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
| 2026-12-10 15:30 | Hourly cadence resumed (chain armed for 16:00 and 17:00 UTC); image ops-maintenance | L7 batch 6 was started and stopped part-way (by Alex or the app); nothing of it is committed and it stays on top. Alex: the hourly steps run on this model specifically — recorded in PLAN-INBOX, with the open question whether agents may still be used. Image: ops-maintenance (flight log, opened quad, cell checker, hex drivers), captions in three languages, waiting for Alex. |
| 2026-12-10 12:45 | L7 batch 5: Ukrainian `electronics`, 8 of 11 lessons (1,847 lines); image ops-field | The fresh reader read every lab card, the el-measure safety and practice part, the EIRP passage and the welding/BMS safety in full: 2 meaning errors fixed («зносі» for drift → «знесенні»; «LiPo-мішку» added in a Li-Ion lab → «мішку»), 4 language fixes; one «вы» slip in the Russian el-dronecan fixed at the source. Logged A-117…A-120 (link-budget crossings and EIRP, power-design 2S and capacitor energy, Li-Ion C-rate, polarisation loss figure). Ukrainian lessons current: 45 of 176. From 15:00 UTC the cadence is hourly again. Image: ops-field (an open case with the aircraft and batteries, a landing pad), captions in three languages, waiting for Alex. |
| 2026-12-10 09:45 | L7 batch 4: Ukrainian `link` complete (7 lessons, 2,108 lines); image ops-weather | The fresh reader read every lab card, the RF power / EIRP / CE limits, antenna-off and props-off rules, failsafe re-checks and the binding and update steps in full: no meaning error, 5 language fixes; the Lua is byte-identical. Logged A-115 (link-edgetx's "209 µs margin" is to the inner bounds only) and A-116 (CRSF −100 % is 172 or 173 ticks in two lessons). Ukrainian lessons current: 37 of 176. Image: ops-weather (windsock, vane anemometer, a forecast on a phone), captions in three languages, waiting for Alex. |
| 2026-12-10 06:45 | L7 batch 3: Ukrainian ops-weather, ops-field, ops-case-studies, ops-maintenance, diag-troubleshooting, f-esc-firmware, f-remote-id-security, ops-applications (1,681 lines); **`foundation` complete in Ukrainian, 23 of 23**; image f-components-choice | The fresh reader read the weather limits, go/no-go rules, ESC flashing precautions and the regulatory passages in full: one meaning slip (a self-check figure), 6 language fixes (a calque «мовити» for broadcasting, an added «LiPo» on a bag the Russian calls just fire-resistant). Four slips in the Russian, found by the translator: f-esc-firmware's 9.5 for 9.6 (fixed in all languages, A-113), ops-weather's step and script disagree on the temperature (A-111), ops-case-studies counts five cases where the lab has four (A-112), f-remote-id-security's script uses the MAVProxy connection the text calls the trap (A-114). Ukrainian lessons current: 30 of 176. |
| 2026-12-10 03:45 | L7 batch 2: Ukrainian f-regulations, f-components-choice, f-starter-kit, f-micro-whoop, eng-method-101, ops-pilot-training (1,717 lines); image f-electricity-101 | Translation 13 min; the fresh reader read f-regulations and every lab card in full (must vs recommended holds, thresholds and legal names intact): no meaning error, 5 language fixes. **A safety slip in the Russian, found by the translator:** f-micro-whoop's CLI diff set the battery warning (330) below the critical threshold (350), so a student copying it would get LAND NOW first — swapped in all three languages (A-108, fixed). Logged A-109 (which targets force DSHOT300) and A-110 (two hover-throttle ranges in f-components-choice). docs/I18N.md no longer says Ukrainian is frozen. Ukrainian lessons current: 22 of 176. Image: f-electricity-101 (TO-220 on a heatsink, a buck board, a capacitor, a resistor), captions in all three languages, waiting for Alex. |
| 2026-12-10 00:45 | L7 batch 1: Ukrainian f-physics, f-mechanics, f-electricity-101, f-power, f-motors-esc, f-aero-props, f-fc-sensors, f-frame-mech, f-safety (1,800 lines, from the current Russian); image f-mechanics | Translation 13.5 min; the fresh reader compared every number, inequality and negation by script and read f-safety and f-power in full: no meaning error, 11 language fixes («здуває» → «роздуває» for a swelling cell, «свідомо» → «завідомо», «майданчики» → «площадки» for pads, «у LiPo-пакеті» → «у вогнестійкому LiPo-мішку»). Ukrainian lessons current: 16 of 176. Logged A-107 (f-safety quotes three rpm figures for a 5" in hard flight) and fixed a step/item reference in f-safety in all languages. Image: f-mechanics (a quad on a CG balancer, a motor on a scale reading 203), waiting for Alex. |
| 2026-12-09 21:45 | L8a batch 6, the last: 248 strings of the 20 remaining diagrams + 2 stray catalog keys; image f-physics | **Ukrainian diagrams complete: 383 of 383 whole, 4718 of 4718 strings.** Six batches over two days, each checked by a fresh reader who rendered the diagrams; across them: three meaning slips caught (a legend letter, «до +10 °C», a parameter rename taken for a translation), all «польотник» removed, overflows fixed by measuring every label against its box. Glossary closed for the diagrams: control-loop error is «похибка» (2 labels changed), «типово» only for "default" — three labels that meant "typically" now say «зазвичай». L8a is closed; L7 batch 1 (`foundation`) is row 1. Image: f-physics (a 5" quad in hover, props as discs), waiting for Alex. |
| 2026-12-09 18:50 | L8a batch 5: Ukrainian labels and titles of 47 `companion`/`estimation`/`tools`/`ros2`/`math` diagrams (553 strings); image f-starter-kit | Whole diagrams 316 → 363 of 383. The fresh reader found no meaning error (subscripts, inequality directions — gps-loss-ladder's "accuracy worse than COM_POS_LOW_EPH" is "error > COM_POS_LOW_EPH" — and ROS 2 names checked), fixed 1 overflow and 5 language slips. Open for the glossary: the control-loop error is «помилка» in one batch and «похибка» in another. Image: f-starter-kit (goggles, a ducted quad, a compact radio), waiting for Alex. 3-hour cadence holds; next step 21:00 UTC. |
| 2026-12-09 15:45 | First step after the pause, on the 3-hour cadence Alex set (until 15:00 UTC 10 Dec): L8a batch 4, the rest of the `ardupilot`/`inav`/`px4` diagrams (535 strings, 35 diagrams); image f-safety | Whole diagrams 281 → 316 of 383. The fresh reader caught one meaning error the translator had made: in px4-upgrade-param-tree «переведён сам» is a parameter being renamed by param_translation.cpp, not "translated" (→ «перейменовано само»), with its subtitle; fixed 11 ungrammatical «типове» uses; and removed all 7 «польотник» left in the catalog by earlier batches (→ «FC» / «польотний контролер»). Checked and kept: «тяговий» for the Russian «тянущий» (the English says "pusher (or puller)" — the Russian word is the generic forward motor here, not a disagreement). Image: f-safety (extinguisher, glasses, props off, first-aid box), waiting for Alex. Committed together with the full rebuild, per the 8 Dec rule. |
| 2026-12-08 21:45 | L8a batch 3: Ukrainian labels and titles of 50 `ardupilot`/`inav`/`px4` diagrams (559 strings); the last step before Alex's 24-hour pause | Whole diagrams 231 → 281 of 383. The fresh reader found one meaning slip (the LED legend letter for red did not match its cells: «К» → «Ч») and one «польотник» against the glossary, shortened 4 labels that ran past a chart frame (measured by script) and made 9 language fixes; two right-edge overflows that exist in the Russian too are a layout matter. No image this hour (limits). Pause: nothing runs from 22:00 UTC 8 Dec to 22:00 UTC 9 Dec except tonight's audit; the chain resumes at 22:10 UTC 9 Dec. |
| 2026-12-08 20:55 | L8a batch 2: Ukrainian labels of the `electronics`, `betaflight` and `design` diagrams (647 strings, 60 diagrams) and the 44 diagram titles both batches had left; hourly image f-power | The whole-diagrams line now counts the SVG <title> too (a screen reader announces it): 187 with titles before the titles were filled, 231 of 383 after. The fresh reader found no meaning error (bit positions, CLI names, the DShot CRC and OSD arithmetic re-checked by the translator), fixed 5 overflows by measuring every label against its box and 1 language slip. Glossary: centre of gravity is «ЦМ» from now on (older lessons align when updated). Image: f-power (a charging bench: charger, a LiPo with a cell checker at 4.20, a LiPo bag), waiting for Alex. |
| 2026-12-08 19:50 | L8a batch 1: Ukrainian labels of the `foundation` and `link` diagrams (424 strings, 35 diagrams); hourly image f-fc-sensors | The build now prints "whole diagrams N/383" per language (a diagram counts only when none of its labels falls back to Russian): 137 before, 172 after. The fresh reader found no meaning error, rendered all 35 against the Russian and fixed 5 overflows (a clipped title, a label past its box, three labels touching box edges), one ambiguous «до +10 °C» (→ «на +10 °C») and 4 language slips; one shortening that had changed "copied" to "saved" was put back. One label ("навчальний 15/60/40") still runs ~5 px past a plot frame, inside the SVG. Image: f-fc-sensors (a 30.5 mm stack: ESC below, the FC with MCU, gyro, barometer under foam), waiting for Alex. |
