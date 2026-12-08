# Next steps (rolling plan)

The working plan for the next hourly runs. **Every hourly run ends by rewriting this file** (Alex,
2026-12-04): it re-plans from what the run just found, from Alex's notes in `docs/PLAN-INBOX.md`, from the
audit register and CI, and from the backlog in `docs/DEV-PLAN-4W.md` (priority queue, then slot tables).
The next run executes the top row of the queue. The four-week plan stays the backlog and the record:
a finished step is still ticked there.

**Rule (2026-12-05, from A-085/A-086):** a lab sentence that says what a script or node does on a real vehicle is checked against the code in `examples/` in the same run; abort clauses name only switches the lab assigns or points to.

**Hourly image (Alex, 2026-12-08):** besides the top row, every hourly run styles one lesson with a hero image: the next lesson in `docs/GRAPHIC-STYLE-PLAN.md` § "Hourly image", rendered in the container (`docs/LESSON-IMAGES.md` § "Making a render"), committed with its own message, and the lesson link sent to Alex for approval. The image is not a queue row and does not replace the queue step.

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
| 1 | L7 pilot, part 2: Ukrainian `design` (4 lessons, none translated yet: aero-stability, ctl-allocation, des-sizing, des-thrust-stand, 1398 lines), the same way as `math` — translation from the current Russian, then a fresh reader's check line by line; then the pilot's rate goes into `docs/audit/LANGUAGES.md` and the L7 estimate is redone | languages L7; `math` done 8 Dec | Alex unfroze Ukrainian on 8 Dec; `math` gave the first measured rate, `design` (new translations, a safety-heavy thrust stand) tests it on harder material |
| 2 | L8a (Alex, 8 Dec: «включи в план перевод диаграмм»): Ukrainian diagram strings, batch 1 of about 10 (~300 of 3013 empty in `i18n/uk/diagrams.json`), diagrams of `foundation` and `link` first, so whole diagrams turn Ukrainian rather than scattered labels; then a build line that counts Ukrainian diagrams still showing Russian (today 228 of 383) so each batch is measured; an independent check of each batch by a fresh reader (identifiers, units and numbers untouched, labels fit their boxes) | languages L8, moved up | English diagrams are complete (4718/4718, no Cyrillic in any English SVG); Ukrainian lessons are being unfrozen, and a Ukrainian lesson with Russian diagrams is half-translated |
| 3 | L6: Ukrainian data strings, first batch of ~300 of 1154 (track and lesson titles first: they are the navigation), with a check | languages L6 | makes the Ukrainian navigation Ukrainian while the lessons are in work |
| 4 | Production gate (D2 in its smallest form): the VPS pulls only a commit CI has passed, and a migration is pushed only after its own check | weekly review step 2, risk 1 | today CI was red for twelve runs while commits kept going out, and migration 0014 reached production before its check found three broken deletions. Needs one command from Alex, so it waits in "Waiting for Alex" — the design and the script are this step |
| 5 | Slot 60: the capstone's worked reference example, part 1 — requirements, architecture, component choice, propulsion and energy, filled into the `examples/capstone/` templates and passing `check_package.py` | backlog, week 3 | the first engineering slot after the language rows; it uses the g/W bands just made consistent |
| 6 | Slot 61: the capstone's worked example, part 2 — bench test protocols and the compliance matrix against the requirements; the project page | backlog, week 3 | follows slot 60 |

Then: L6 (the 1084 empty Ukrainian data strings, 4–5 steps plus a check) and the L7 pilot (`math` and
`design`, 3 steps, to measure the translation rate) once D7 lands; the flip dry run in a worktree with
a frozen heading-id map (slot 99, 2 steps, informs D3 and is not pushed); then L7 proper (169 lessons,
about 50 steps), L8a, the rest of the Ukrainian diagrams (about 9 more batches, one a day alongside the lesson work), and L8b (59 quizzes, 85 task banks), the engineering
slots 60–65 and the platform slots. The audit of the 157 unaudited lessons against brief §7 (about 50
steps, or 6 for a 20-lesson sample) is brief §9's first acceptance criterion and currently stands at
19 of 176 — the review argues it should run ahead of the big Ukrainian pass, which cuts against
"languages first", so Alex decides. Sizes and the full ordering are in
`docs/reviews/2026-12-07-progress-and-plan-review.md`. Also open, needing a fetch Alex approves: T-45 (IATA, spare batteries of 100–160 Wh, "per device" or "per person"). Also still open: more measure specs where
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
| Graphic styling, G1–G4 (`docs/GRAPHIC-STYLE-PLAN.md`) | four answers: the image licence (recommended: images CC BY-SA separately, CC0/BY sources from now on), the scope (photographs for about 80 hardware lessons, diagrams or nothing for abstract ones), approval by a review page per section, and whether the container may fetch from Wikimedia Commons | the whole image rollout; replaces the earlier "Image licence" and "Lesson images" rows |
| Decision D3, split three ways | the review argues D3 is three decisions, not one: (a) which language sits at the site root (visible, and breaks every link already shared), (b) which files are the build source (expensive, invisible to visitors), (c) which way staleness points — (c) alone gives "English is the source" in practice without moving a file | (a) the URLs, (b) the pipeline, (c) nothing else; L7 needs only D7 |
| Production gate (D2, smallest form) | one command on the server so the VPS pulls only a commit CI has passed | closes the largest standing risk: today's twelve red CI runs and migration 0014 both reached production unchecked |
| Audit scope | all 157 unaudited lessons against brief §7, or a 20-lesson sample | brief §9's first acceptance criterion, now at 19 of 176; and whether it runs before or after the Ukrainian pass |
| Off-site backups and a second administrator | both the database and its dumps are on one disk, and there is one superadmin | recovery from a disk loss, and access if Alex is unavailable |

## Re-plan log

| When (UTC) | After | Change and reason |
|---|---|---|
| 2026-12-08 17:50 | L7 pilot, part 1: Ukrainian `math` (3 lessons, 518 lines, refreshed from the current Russian); hourly image el-measure | Measured: translation about 5 minutes for 518 lines, the independent check about 1 minute of reading; the reader found no meaning error and fixed 6 language slips (a wrong preposition, a misused participle, «за воротами» for a gate test, «перекладаю» for a unit conversion). Two errors in the Russian itself, found by the translator, fixed in all three languages: «угловая скорость точки v = ω × r» is the linear velocity, and «фаза меньше расчётной» is the phase lag. Ukrainian lessons current: 3 of 176. Left for the glossary: «переліт» vs «перерегулювання», «помилка» vs «похибка», «за замовчуванням» vs «типово» (the interface uses «типово»). Image: el-measure, waiting for Alex. |
| 2026-12-08 16:40 | light English pass, `math` and `design` (7 lessons); the light-pass row is closed | 83 lines; dashes 83 → 31, the rest in reference rows; line counts unchanged. Three English omissions fixed against the Russian: math-prob-est's step 2 lost «расчёт»; des-thrust-stand's safety row said only "once emergency paths cut throttle" where the Russian requires checking that they cut it within 0.6 s, and its expected result lacked "match the ones shown". A suspected T/W disagreement in ctl-allocation checked and dismissed: T/W 3 with W = 2 and T/W 2 with W = 3 are two different examples, both six units. «паспорт гироскопа» is "gyro passport" on the card and "gyro datasheet" in the body: part of T-07. All eleven sections of English have now had a full or light pass; L7's pilot (Ukrainian `math` and `design`) is row 1. Image: el-wiring, waiting for Alex. |
| 2026-12-08 15:40 | light English pass, `estimation` (9 lessons, section closed); hourly image el-battery-packs | 89 lines; dashes 153 → 72, the rest in reference titles, single-dash table cells and code; line counts unchanged; no content disagreement with the Russian. est-gnss's comparison-flight safety rule had its condition after a dash; now the condition comes first and governs every item, checked against the Russian. nav-resilience's "nothing happens on GPS loss" aside is a parenthesis, not a reason. Image: el-battery-packs (a LiPo with XT60 and balance plug, and a Li-Ion 4S2P of cylindrical cells on nickel strips), waiting for Alex. |
| 2026-12-08 14:40 | light English pass, `px4` batch 2 (6 lessons, section closed); hourly image link-telemetry-radios | 43 lines; dashes 105 → 47, the rest in single-dash table cells and reference titles; line counts unchanged. The three EN-STYLE shapes fixed where the earlier English had them: an aside "since" in px4-control, a "means" before an order in px4-setup-vtol's abort row, trailing abort conditions in px4-safety-return moved first. Three omissions the English had always had, found by the pass, fixed against the Russian: px4-companion-jetson's pass criterion "under 50 % of capacity" and its safety stop "a Jetson reboot on the bench"; px4-control's expected result said "settling time" where the Russian has «время выхода» (rise time), as its own step 4 does. Image: link-telemetry-radios, waiting for Alex; the `link` images are complete. |
| 2026-12-08 13:40 | light English pass, `px4` batch 1 (7 lessons); hourly image link-edgetx | 37 lines; dashes 127 → 64, the rest in empty table cells, reference titles and one quoted record format; line counts unchanged; no content disagreement with the Russian. The work was again the lab cards: "1–4 are paper …" step rows, typical errors as "if X, Y", a justification in brackets rather than "since", three verbless hardware steps given verbs, "on the table" → "on the bench". Image: link-edgetx (a generic handheld radio with gimbals, switches, screen, handle and antenna), waiting for Alex. |
| 2026-12-08 12:40 | light English pass, `link` (6 lessons, section closed); hourly image link-digital-video | 40 lines; dashes 118 → 64, the rest in reference titles, empty table cells and one quoted heading; line counts unchanged; no content disagreement with the Russian. The prose had been cleaned before, so the work was the lab cards ("1 is …" rows, split self-checks, stacked colons) and one trailing abort condition in tx-lua-widgets moved first. One term the pass changed («паспорт аппарата» → "logbook" on a lab card) was put back: that choice is T-07, Alex's. Image: link-digital-video (finned air unit with a fan, two antennas, a micro camera), waiting for Alex. Row 1 moves to `px4`. |
| 2026-12-08 11:55 | Alex: include the translation of the diagrams in the plan | Measured: English diagrams are done (4718 of 4718 strings, no Cyrillic in any of 383 English SVGs); Ukrainian has 1705 of 4718, and 228 of 383 Ukrainian diagrams still show Russian. L8 split: L8a diagrams move from "last" into the queue as row 3 (batches of ~300 strings by section, each checked), L8b quizzes and task banks stay last; slot 61 moves to "Then". |
| 2026-12-08 11:40 | light English pass, companion batch 5 (5 lessons, section closed); hourly image link-elrs | 76 lines; dashes 102 → 51, all left in reference rows; line counts unchanged; no content disagreement with the Russian. visual-nav's lab-card safety row now puts the abort condition first ("if the position is over 0.5 m off in 5 s or EKF variance appears, switch to AltHold and land"), checked against the Russian. `companion` is closed; row 1 moves to `link`. Image: link-elrs (a nano-bay transmitter module with a folding dipole, a receiver with a shield can, wires and a T antenna), duotone, waiting for Alex. |
| 2026-12-08 10:40 | light English pass, companion batch 4 (6 lessons); hourly image link-vtx | 45 lines; dashes 81 → 30, all left in reference titles; companion 2.8 → 1.5 per 100. Line counts unchanged; no content disagreement with the Russian; "means" before an instruction rewritten as "if …" (payload-gimbal, per-edge-ml), one aside "because" → semicolon. Image: Alex asked for more detail, depth of tone, volume and realism that holds in every colour scheme — the render pipeline now writes a silhouette pass and the header paints a duotone (outline deep, shading light, `mask-mode: luminance`), so a light theme no longer shows a negative; the VTX scene has SMD parts, traces, a threaded SMA and a room reflection map; rf-antennas re-rendered the same way. |
| 2026-12-08 09:40 | light English pass, companion batch 3 (6 lessons) | 92 lines; dashes 165 → 98; the three mav-sdk sentences the sampling flagged recast; two meaning slips the English had always had fixed (nav-vtrn: "hundreds of meters" and "at most 400 m" restored). Checked against HEAD by script: line counts, code spans and numbers on every changed line unchanged. A both-language count error in eng-career's reference answer logged as T-50. Between runs: the save-password freeze and the vanished «Кабінет» fixed (`019d3bc`, a supabase-js lock deadlock), password minimum 8 (server side waits for Alex's sudo). |
| 2026-12-08 08:40 | light English pass, companion batch 2 (8 lessons) | 60 lines in 8 lessons; dashes 85 → 32, all left in references and diagram lines; companion 5.7 → 4.4 per 100. Checked mechanically against HEAD: line counts, every code span and every number on each changed line unchanged; every Safety row keeps its conditions. Between runs, for Alex: letters now carry working links and a code field (`b1eeb95`, server updated), sent buttons go grey, the password manager is supported (`2f5f1b7`), usernames take case, Cyrillic and common name punctuation with look-alike protection (`d51f7c1`, migration 0016). |
| 2026-12-08 08:40 | Brevo activated the account; Alex: unfreeze Ukrainian (D7) | Brevo's support revalidated the account; the server's test letter is now `ACCEPTED`, so sign-up, invitations and password reset can send. D7 answered yes: the L7 pilot and L6 enter the queue as rows 2 and 3, behind the light English passes. |
