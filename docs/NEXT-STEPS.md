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
| 1 | Light passes, first section by the sampling's order (`companion` first — 30 lessons, all at 4–4.5 after the screen — then `link`, `px4`, `estimation`, `math`, `design`): the sampler's rewrites, long one-sentence self-checks split, verbless fragments, stacked colons, the lab cards' "N — X" rows; the three EN-STYLE shapes checked on each diff | languages L3, sampling; done: comp-esp32, comp-intro, comp-mavlink, comp-raspberry, emb-basics, emb-protocols, fw-reading, mav-component, mav-multi-vehicle, mav-protocol, mav-routing, mav-services, comp-jetson-nano, eng-career, eng-ci-configs, eng-systems, mav-sdk, nav-vtrn, payload-gimbal, per-camera, per-cv, per-depth-avoid, per-edge-ml, per-geometry (8 Dec); 5 `companion` lessons left (per-fpv-footage, per-landing, per-mapping, per-tracking, per-visual-nav), then `link` | what the mechanical sweep could not do by string |
| 2 | L7 pilot (D7 answered): Ukrainian `math` (3 stale lessons) and `design` (4 missing) from the current Russian, with an independent check by a fresh reader; measure lines per step for refresh and for new translation | languages L7 | Alex unfroze Ukrainian on 8 Dec; the pilot gives the rate the 50-step estimate lacks |
| 3 | L6: Ukrainian data strings, first batch of ~300 of 1154 (track and lesson titles first: they are the navigation), with a check | languages L6 | makes the Ukrainian navigation Ukrainian while the lessons are in work |
| 4 | Production gate (D2 in its smallest form): the VPS pulls only a commit CI has passed, and a migration is pushed only after its own check | weekly review step 2, risk 1 | today CI was red for twelve runs while commits kept going out, and migration 0014 reached production before its check found three broken deletions. Needs one command from Alex, so it waits in "Waiting for Alex" — the design and the script are this step |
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
| 2026-12-08 10:40 | light English pass, companion batch 4 (6 lessons); hourly image link-vtx | 45 lines; dashes 81 → 30, all left in reference titles; companion 2.8 → 1.5 per 100. Line counts unchanged; no content disagreement with the Russian; "means" before an instruction rewritten as "if …" (payload-gimbal, per-edge-ml), one aside "because" → semicolon. Image: Alex asked for more detail, depth of tone, volume and realism that holds in every colour scheme — the render pipeline now writes a silhouette pass and the header paints a duotone (outline deep, shading light, `mask-mode: luminance`), so a light theme no longer shows a negative; the VTX scene has SMD parts, traces, a threaded SMA and a room reflection map; rf-antennas re-rendered the same way. |
| 2026-12-08 09:40 | light English pass, companion batch 3 (6 lessons) | 92 lines; dashes 165 → 98; the three mav-sdk sentences the sampling flagged recast; two meaning slips the English had always had fixed (nav-vtrn: "hundreds of meters" and "at most 400 m" restored). Checked against HEAD by script: line counts, code spans and numbers on every changed line unchanged. A both-language count error in eng-career's reference answer logged as T-50. Between runs: the save-password freeze and the vanished «Кабінет» fixed (`019d3bc`, a supabase-js lock deadlock), password minimum 8 (server side waits for Alex's sudo). |
| 2026-12-08 08:40 | light English pass, companion batch 2 (8 lessons) | 60 lines in 8 lessons; dashes 85 → 32, all left in references and diagram lines; companion 5.7 → 4.4 per 100. Checked mechanically against HEAD: line counts, every code span and every number on each changed line unchanged; every Safety row keeps its conditions. Between runs, for Alex: letters now carry working links and a code field (`b1eeb95`, server updated), sent buttons go grey, the password manager is supported (`2f5f1b7`), usernames take case, Cyrillic and common name punctuation with look-alike protection (`d51f7c1`, migration 0016). |
| 2026-12-08 08:40 | Brevo activated the account; Alex: unfreeze Ukrainian (D7) | Brevo's support revalidated the account; the server's test letter is now `ACCEPTED`, so sign-up, invitations and password reset can send. D7 answered yes: the L7 pilot and L6 enter the queue as rows 2 and 3, behind the light English passes. |
| 2026-12-08 08:00 | Alex: cannot create an account, no mail arrives | Cause measured on the server with a new `test-mail.sh`: Brevo answers `502 5.7.0 Your SMTP account is not yet activated` at the send step; login, key and DNS are fine. Yesterday's set-up only tested the login, and sign-up was opened on that — wrong. Nothing to fix in the code: Alex writes to Brevo support. Graphic-styling plan written (`docs/GRAPHIC-STYLE-PLAN.md`). |
| 2026-12-08 07:40 | Alex: out-of-turn run; then two requests | Track structure done (`f59f456`): five Operator modules tagged optional, the Designer track names its outside prerequisites; A-007 and A-008 fixed. The light pass over `companion` batch 1 was stopped midway: its edits are parked as a patch, not applied. Alex asked for a plan for the graphic styling — row 2. |
| 2026-12-08 06:50 | full English pass (link-vtx, per-vision-pipeline) and its independent check; companion screen | The check found no changed number, identifier or safety condition; it caught one merged pair of checks, a double colon and a list ambiguity the pass itself had added — fixed — and listed 16 more sentences, applied. The 11 companion lessons the sampling had missed (comp-, emb-, eng-, fw-reading) all grade 4–4.5: no further full-pass candidates, so the remaining English work is light passes, now row 1. «журнал дрона» turns out to have three English renderings, one colliding with T-07: a decision for Alex (T-49). |
| 2026-12-08 05:40 | English sweep, course-wide | The Russian has one "Место в системе" block with one label pair in all 176 lessons; the English had three headings and five label pairs by section — now one ("Place in the system", Receives / Provides), 80 lessons. 71 British spellings outside code, quotes and source titles turned US (the body was already US; ArduPilot's own `initialising` state name and the UK "Ministry of Defence" left alone; three noun "analyses" kept). "The cure is" → "the fix is" and three "treated with" phrasings; "batch logging" → ArduPilot's "batch sampling"; I²C → I2C throughout (194). The 23 lab-card "no hardware — no physical risk" rows reworded. Line pairing intact in all 176. What is not a fixed string (long self-checks, fragments, the lab cards' "N — X" rows) goes to the light passes, row 6. |
| 2026-12-08 04:40 | English sampling (20 lessons, 2 per unpassed section, fresh reader) | No section needs a full pass: all 20 lessons graded 3 or above, 18 at 4 or above. Full pass for about 10–15 of 114 lessons, light pass for the rest; dash density does not rank the prose (`tools` most dashes, reads near the top; `px4` fewest, average), so the L3/L4 order by density is dropped. Most remaining work is the same few strings course-wide ("Place in the system" labels, British spelling in lab cards, "cure" for "fix") — one sweep, row 1. Three meaning slips fixed on the spot (ros2-app-arch, est-gnss, est-alt-sources). Recorded in `docs/audit/EN-SAMPLING.md`. |
| 2026-12-08 03:30 | T-42 (7" g/W band) | `f-components-choice` said 8–10 g/W for 7", `f-aero-props` 6–9 with a worked example at ≈6 (2806.5 1300KV, 7×3.5, 6S). Settled on 6–9 in both languages: the course's own worked numbers sit inside it, and the "top of the range at a small fraction of maximum thrust" caveat that explains the higher figures was only ever given for 10–15". No external thrust table was opened, and the TERMS row says so. Slot 60 joins the queue as row 6. |
| 2026-12-08 02:40 | L1 check, batch B (the other 11 `foundation` lessons) | The pass is closed for the whole section. Batch B: numbers, code, links, structure intact, every worked example re-computed. One meaning change on a safety line — f-safety's abort: the pass attached the three abort conditions to "disarm" alone — fixed, with a price scope in f-starter-kit, three cross-references and 20 style items. Content in both languages: the FCC exemption date in f-starter-kit (2027 → 2028, as f-regulations and DA 26-761 say), ops-field's worked protocol using other phrases than its own radio table, one "once" missing from the Russian — fixed; IATA "per device" vs "per person" (T-45) needs a source, so it waits for a fetch Alex approves. Across both batches the pass made 3 meaning changes in 23 lessons, all of the same kind: a Russian dash turned into a connective. |
| 2026-12-08 01:40 | L1 check, batch A (12 `foundation` lessons, fresh reader) | Structure, numbers, code, links and every safety condition intact. Two meaning changes made by the pass, both a Russian dash turned into a connective: "more than 30 % means the cause is found" (a pass condition became an inference) and "since Bluejay raises the timing" (an aside became a reason). One wrong cross-reference. Four content errors in both languages: current scaling of a 4S motor on 6S (3.4× → 2.25×), "+15.5 % throttle" that is thrust, "350 gf is the hover throttle", and a stale clause about flag names — fixed; the 7" g/W disagreement between two lessons goes to the queue as T-42. 22 style items applied. Batch B stays on top: the same pass made the same kind of error there too, or it did not, and only a read tells. |
