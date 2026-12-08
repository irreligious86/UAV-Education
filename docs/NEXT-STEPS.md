# Next steps (rolling plan)

The working plan for the next hourly runs. **Every hourly run ends by rewriting this file** (Alex,
2026-12-04): it re-plans from what the run just found, from Alex's notes in `docs/PLAN-INBOX.md`, from the
audit register and CI, and from the backlog in `docs/DEV-PLAN-4W.md` (priority queue, then slot tables).
The next run executes the top row of the queue. The four-week plan stays the backlog and the record:
a finished step is still ticked there.

**Rule (2026-12-05, from A-085/A-086):** a lab sentence that says what a script or node does on a real vehicle is checked against the code in `examples/` in the same run; abort clauses name only switches the lab assigns or points to.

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
| 1 | Light passes, first section by the sampling's order (`companion` first — 30 lessons, all at 4–4.5 after the screen — then `link`, `px4`, `estimation`, `math`, `design`): the sampler's rewrites, long one-sentence self-checks split, verbless fragments, stacked colons, the lab cards' "N — X" rows; the three EN-STYLE shapes checked on each diff | languages L3, sampling | what the mechanical sweep could not do by string |
| 2 | Track structure (A-007, A-008, re-opened today): mark the optional modules of the operator track or move them to electives; decide whether the designer track's four modules are enough or need bridging sections | register | slot 57 was assigned these and did not decide them; small, no decision needed from Alex |
| 3 | Production gate (D2 in its smallest form): the VPS pulls only a commit CI has passed, and a migration is pushed only after its own check | weekly review step 2, risk 1 | today CI was red for twelve runs while commits kept going out, and migration 0014 reached production before its check found three broken deletions. Needs one command from Alex, so it waits in "Waiting for Alex" — the design and the script are this step |
| 4 | L6 sizing while D7 is open: time one 100-string batch of Ukrainian data strings with its independent check, so L6 has a measured size | languages L6 | if D7 arrives first, this becomes L6 itself |
| 5 | Slot 60: the capstone's worked reference example, part 1 — requirements, architecture, component choice, propulsion and energy, filled into the `examples/capstone/` templates and passing `check_package.py` | backlog, week 3 | the first engineering slot after the language rows; it uses the g/W bands just made consistent |
| 6 | Slot 61: the capstone's worked example, part 2 — bench test protocols and the compliance matrix against the requirements; the project page | backlog, week 3 | follows slot 60 |

Then: L6 (the 1084 empty Ukrainian data strings, 4–5 steps plus a check) and the L7 pilot (`math` and
`design`, 3 steps, to measure the translation rate) once D7 lands; the flip dry run in a worktree with
a frozen heading-id map (slot 99, 2 steps, informs D3 and is not pushed); then L7 proper (169 lessons,
about 50 steps), L8 (3129 diagram strings, 59 quizzes, 85 task banks, 12–17 steps), the engineering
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
| Sign-up test | register a second address, open the confirmation mail (check spam), log in; try the password reset | confirms that mail works end to end for students |
| Decision D7 (Ukrainian) | confirm unfreezing Ukrainian: 117 stale lessons, 59 missing, 1084 data and 3418 diagram strings | the largest single piece of work left in the project |
| Decision D6 | choose who writes the private items of graded control tests and final exams (`docs/CONTROL-TESTS.md`, three options) | real graded banks; until then `scripts/make_exam_bank.py` builds public-only final exams (a timed review, `docs/FINAL-EXAMS.md`) |
| Sign-up on the phone | try registering again now that the form says what is wrong; if it still fails, send me the line it shows | closes the cause of the failed sign-up (docs/MULTIUSER-PLAN.md §15); the server's own view is unreadable as `sudev` (needs `systemd-journal`) |
| Adding a user | migrations 0014 and 0015 apply themselves within 10 minutes of the push; after that «Админка» → «Добавить пользователя» writes the roster row, and `tools/vps/backend/add-user.sh --invite --email … --username …` creates the account on the server | the mechanism Alex asked for (docs/MULTIUSER-PLAN.md §16) |
| The invitation letter | on «Админка», press «отправить письмо» next to the invite already written; a green line means Auth sent it, a red one names the fault — send me its text | confirms the mail path end to end (the same SMTP the sign-up letter uses) |
| T-07 and T-49 (terms) | choose one English word for «паспорт аппарата» (the build's spec record) and one for «журнал дрона» (the logbook of flights and changes): today "logbook" is used for both, and "drone's log" collides with the flight log | consistent terms across all 176 English lessons; the light passes apply whatever is chosen |
| Image licence (D1) | the three hero masks derive from CC BY-SA photographs while `README` licenses the course CC BY-NC-SA, and a BY-SA derivative cannot be relicensed NC. Decide: license the images BY-SA separately, replace the sources with CC0/BY ones, or stop the images | the lesson-image workstream — paused until this is answered |
| Decision D3, split three ways | the review argues D3 is three decisions, not one: (a) which language sits at the site root (visible, and breaks every link already shared), (b) which files are the build source (expensive, invisible to visitors), (c) which way staleness points — (c) alone gives "English is the source" in practice without moving a file | (a) the URLs, (b) the pipeline, (c) nothing else; L7 needs only D7 |
| Production gate (D2, smallest form) | one command on the server so the VPS pulls only a commit CI has passed | closes the largest standing risk: today's twelve red CI runs and migration 0014 both reached production unchecked |
| Audit scope | all 157 unaudited lessons against brief §7, or a 20-lesson sample | brief §9's first acceptance criterion, now at 19 of 176; and whether it runs before or after the Ukrainian pass |
| Lesson images | whether they continue at all: 3 of 176 so far, each needing an approval and his computer | an unplanned workstream, and it is also blocked by the licence row above |
| Off-site backups and a second administrator | both the database and its dumps are on one disk, and there is one superadmin | recovery from a disk loss, and access if Alex is unavailable |

## Re-plan log

| When (UTC) | After | Change and reason |
|---|---|---|
| 2026-12-08 06:50 | full English pass (link-vtx, per-vision-pipeline) and its independent check; companion screen | The check found no changed number, identifier or safety condition; it caught one merged pair of checks, a double colon and a list ambiguity the pass itself had added — fixed — and listed 16 more sentences, applied. The 11 companion lessons the sampling had missed (comp-, emb-, eng-, fw-reading) all grade 4–4.5: no further full-pass candidates, so the remaining English work is light passes, now row 1. «журнал дрона» turns out to have three English renderings, one colliding with T-07: a decision for Alex (T-49). |
| 2026-12-08 05:40 | English sweep, course-wide | The Russian has one "Место в системе" block with one label pair in all 176 lessons; the English had three headings and five label pairs by section — now one ("Place in the system", Receives / Provides), 80 lessons. 71 British spellings outside code, quotes and source titles turned US (the body was already US; ArduPilot's own `initialising` state name and the UK "Ministry of Defence" left alone; three noun "analyses" kept). "The cure is" → "the fix is" and three "treated with" phrasings; "batch logging" → ArduPilot's "batch sampling"; I²C → I2C throughout (194). The 23 lab-card "no hardware — no physical risk" rows reworded. Line pairing intact in all 176. What is not a fixed string (long self-checks, fragments, the lab cards' "N — X" rows) goes to the light passes, row 6. |
| 2026-12-08 04:40 | English sampling (20 lessons, 2 per unpassed section, fresh reader) | No section needs a full pass: all 20 lessons graded 3 or above, 18 at 4 or above. Full pass for about 10–15 of 114 lessons, light pass for the rest; dash density does not rank the prose (`tools` most dashes, reads near the top; `px4` fewest, average), so the L3/L4 order by density is dropped. Most remaining work is the same few strings course-wide ("Place in the system" labels, British spelling in lab cards, "cure" for "fix") — one sweep, row 1. Three meaning slips fixed on the spot (ros2-app-arch, est-gnss, est-alt-sources). Recorded in `docs/audit/EN-SAMPLING.md`. |
| 2026-12-08 03:30 | T-42 (7" g/W band) | `f-components-choice` said 8–10 g/W for 7", `f-aero-props` 6–9 with a worked example at ≈6 (2806.5 1300KV, 7×3.5, 6S). Settled on 6–9 in both languages: the course's own worked numbers sit inside it, and the "top of the range at a small fraction of maximum thrust" caveat that explains the higher figures was only ever given for 10–15". No external thrust table was opened, and the TERMS row says so. Slot 60 joins the queue as row 6. |
| 2026-12-08 02:40 | L1 check, batch B (the other 11 `foundation` lessons) | The pass is closed for the whole section. Batch B: numbers, code, links, structure intact, every worked example re-computed. One meaning change on a safety line — f-safety's abort: the pass attached the three abort conditions to "disarm" alone — fixed, with a price scope in f-starter-kit, three cross-references and 20 style items. Content in both languages: the FCC exemption date in f-starter-kit (2027 → 2028, as f-regulations and DA 26-761 say), ops-field's worked protocol using other phrases than its own radio table, one "once" missing from the Russian — fixed; IATA "per device" vs "per person" (T-45) needs a source, so it waits for a fetch Alex approves. Across both batches the pass made 3 meaning changes in 23 lessons, all of the same kind: a Russian dash turned into a connective. |
| 2026-12-08 01:40 | L1 check, batch A (12 `foundation` lessons, fresh reader) | Structure, numbers, code, links and every safety condition intact. Two meaning changes made by the pass, both a Russian dash turned into a connective: "more than 30 % means the cause is found" (a pass condition became an inference) and "since Bluejay raises the timing" (an aside became a reason). One wrong cross-reference. Four content errors in both languages: current scaling of a 4S motor on 6S (3.4× → 2.25×), "+15.5 % throttle" that is thrust, "350 gf is the hover throttle", and a stale clause about flag names — fixed; the 7" g/W disagreement between two lessons goes to the queue as T-42. 22 style items applied. Batch B stays on top: the same pass made the same kind of error there too, or it did not, and only a read tells. |
| 2026-12-08 00:55 | the independent check of the 162 Ukrainian strings | 2 errors and 7 style notes, all applied: «своєї АКБ» (АКБ is feminine), and the format picker's «визначити самому» read as "determine it yourself" where it means auto-detect — now «визначити автоматично»; «типово» instead of the one «за замовчуванням», and five calques. Identifiers, placeholders and spaces were clean. Queue row 1 closed; a row for L6 sizing added at the bottom. |
| 2026-12-08 00:40 | queue row 1 (Ukrainian catalogs made honest) | The 189 interface keys absent from `i18n/uk/ui.json` were 162 live strings and 27 dead ones: the dead were removed from the English catalog (no source file contains them; the extractor's own rule), the 162 translated. The 70 absent data keys added empty (their translation is L6, behind D7), the 2 absent diagram labels translated. `check_i18n` now counts every catalog against the English keys and names the absent ones: uk ui 1224/1224, data 1829/2983, diagrams 1707/4718; the build's "interface strings missing" for `/uk/` went from 20 to 0. All browser suites, JS and Python tests green. The independent check of the translation runs; its findings are queue row 1. |
| 2026-12-07 23:40 | queue row 1 (documents made true), plus two of Alex's requests | `LANGUAGES.md` rewritten from today's numbers, with the two mismeasurements named: `i18n_report.py` now counts every catalog against the English keys (Ukrainian interface 1062 of 1251, 189 absent) and the dash density is called a floor, not a score; the claim that D3 decides whether Ukrainian is done twice is withdrawn. `CONTRIBUTING.md` and `docs/I18N.md` say what is source in policy and what is source in the build. Register: A-006 fixed (slots 29–52), A-023 to slots 93–94, A-041's reason updated, and A-007/A-008 re-opened — slot 57 was assigned them but was scoped to the week-3 topics; they become queue row 5. Between runs, for Alex: A-037 went live (`refresh-web.sh`, `85e4bb4`), and the invite form now sends the letter (`6f692ab`). |
| 2026-12-07 22:40 | weekly plan review (Fable agent, checked) and queue row 3 | Review written to `docs/reviews/2026-12-07-progress-and-plan-review.md` after checking its numbers myself: `i18n/uk/ui.json` holds 1052 keys against 1241 in English, so "the Ukrainian interface is complete" was measured against a catalog 189 keys short; the dash metric ranks punctuation, not prose; brief §9's first criterion stands at 19 of 176 lessons audited; slots 58 and 59 were committed but unticked, and the dates in the slot tables no longer describe anything. Queue rebuilt from the review: documents first, then the Ukrainian catalogs, the `foundation` check and an English sampling that decides how much of L3/L4 is real work. Six decisions and the image licence went to "Waiting for Alex" rather than into the plan. Disagreed with the agent on P8 (its row needs Alex's end-to-end test, so it stays open) and on slot 106 being moot. Queue row 3 shipped in `8eedc73`: the four arming-flag names, `ALT HOLD`, the Step 5 → Step 3 cross-reference and three bare module references, in both languages. |
| 2026-12-07 21:40 | L1 part 3 (six more `foundation` lessons) | 380 → 33 dashes, 349 → 2 of the countable ones; the section is at 5.9 per 100 against 42.7 before the pass. Five of six files ended at zero. The formulas were re-derived rather than trusted (MOT_THST_EXPO 0.56, 60 A × 10 mΩ → 36 W, (25.2 − 24.4)/20 = 0.04 Ω) and agree with the Russian. Twelve terminology rows added (T-22 … T-33), five more shapes written into `EN-STYLE.md`, and two faults found in both languages queued as a content step: a cross-reference to «Step 5» for a rule that lives in Step 3, and one bare-text cross-reference where the lesson uses code spans everywhere else. |
| 2026-12-07 20:40 | L1 part 2 (six more `foundation` lessons) | 494 → 89 spaced dashes, and 414 → 9 of the ones a pass may touch; the section is at 14.5 per 100 against 42.7 before the pass started. `f-regulations` states law, so every sentence was read against the Russian and the rewrite only turned verbless lists into conditionals of the same force. New: `docs/audit/TERMS.md`, the home for what a style pass may not fix — 21 rows from parts 1 and 2, one closed as a false alarm, two of them decisions for Alex («паспорт аппарата», «наблюдатель»). `EN-STYLE.md` gained the three recurring templates the batch had to reverse-engineer, the rule that the floor is not zero, and the instruction that a batch must not record the ceiling itself. |
