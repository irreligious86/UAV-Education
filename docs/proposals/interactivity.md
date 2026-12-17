# Proposal: more interaction between the student and the platform

Status: **design study, nothing implemented.** Requested by Alex on 17 December 2026 ("think through a bit more
interactivity between the student and the learning platform"). No lesson, bank or script changes in this PR.
Every idea below is a candidate for a later plan row; none starts without Alex's word.

Constraints taken as given: static PWA, offline-first, no framework or bundler (`ARCHITECTURE.md`), three
languages with English as the source and the D3c hash rules (`docs/I18N.md`), and all per-student state through
`window.UAVProgress` (architecture rule 4).

**The backend already exists and the ideas use it.** Since 3 December the course runs on Alex's VPS at
`learn.voron-cloud.uk` with a self-hosted Supabase core (PostgreSQL 17, GoTrue, PostgREST; `docs/DEPLOY-VPS.md`,
`assets/backend-config.js`): accounts with e-mail sign-up, roles, and one `progress` row per user whose `data` jsonb
has the same shape as the browser store and is merged on login (`docs/MULTIUSER-PLAN.md` §4–5,
`assets/account.js` `merge()`). Notes, bookmarks, settings and reading history sync the same way (§14). So the
rule here is: **guests and offline visitors keep everything in the browser and the export file; signed-in
students get the new practice state synced through that existing progress document.** No new service, no secrets
in the repo (only the public anon key, which is already there), and nothing in this proposal touches or deploys to
the server: schema changes are migrations in `supabase/migrations/`, tested in CI (`database-access-rules`), and
applied by Alex.

## 1. What already exists (checked on `main` at 8525662)

Interaction is not starting from zero, so the ideas build on these pieces instead of beside them:

| Piece | Where | What the student does today |
|---|---|---|
| Quizzes | `<uav-quiz>`, 183 banks, 1587 questions per language, 85 marked `"kind": "apply"` | answers, sees `explain`; only the best score is kept (`setQuiz`) |
| Numeric tasks | `<uav-tasks>`, 140 banks with precomputed variants | types a number, checked with a tolerance; solved ids kept (`setTask`) |
| Widgets | 12 in `assets/widgets/` (pid-sim, filter-response, rpm-harmonics, tw-calc, kalman-1d, link-margin, link-latency, elrs-calc, gsd-calc, antenna-pol, attitude-3d, wire-drop) plus `plot.js`; placed with `{{widget:<name>}}` | moves sliders freely; nothing is asked and nothing is recorded |
| Config checker | `assets/config-check.js` + `pages/config-check.html` | pastes a Betaflight/INAV `diff all`, an ArduPilot or PX4 param file; gets rule results tied to lessons |
| Lab evidence | `setEvidence`, `addLabResult` (Python graders in `examples/`, e.g. `blackbox-grader`) | records values or imports a grader summary per lab criterion |
| Control tests and exams | `assets/control-test.js`, `pages/control.html`, `pages/exam.html` | a mixed sitting from several banks, addressed as `{module, index}` |
| Notes, bookmarks, history | `assets/notes.js`, `assets/history.js` | writes notes per section, resumes reading |
| Failure journal | `pages/fails.html`, built from every lesson's `## diagnostics` | reads symptoms and causes as a list |

The gap is the same in most rows: the student **reads or sets**, the platform rarely **asks back, waits for a
prediction, or brings material back later**. The ideas aim at that gap.

Platform PRs of plan slots 88–92 checked so the ideas do not duplicate them (#25 is merged, the others are being
merged on Alex's word of 17 December): #25 (firmware badges), #26 (guest issue link), #27
(topic navigation and backlinks), #28 (progress backup reminder and round-trip test), #30 (status badges only when
earned). Ideas 1, 2, 3 and 8 store new keys, so they depend on #28's round-trip test covering them; idea 8 builds on
#30. Plan slots 85–86 (dependency map) are not repeated here.

## 2. Ranked shortlist

Ranked by learning value per unit of effort and by how much existing code each idea reuses. Effort: **S** is
about one plan slot (6 hours), **M** two to four slots, **L** more than four slots or content-heavy.

| # | Idea | Effort | Reuses |
|---|---|---|---|
| 1 | Spaced review of quiz questions | M | quiz banks, control-test addressing, ProgressStore |
| 2 | "Fix this config" drills | M | config-check rules, SITL fixtures |
| 3 | Predict, then check: challenges inside the widgets | S (framework) + S per widget | 12 widgets, plot.js |
| 4 | Branching troubleshooting scenarios | M (engine) + L (content) | `## diagnostics` sections, failure journal |
| 5 | Reading real logs: mark the event on the plot | M to L | plot.js, Python graders, lab evidence |
| 6 | Put it in order / wire it up | S (ordering) to M (wiring) | diagrams, lab steps |
| 7 | Live formula sheet | S | `data/formulas.json`, widget plumbing |
| 8 | Next step and earned milestones | S | grading.js, history.js, #30 |
| 9 | Explain your mistake into notes | S | quiz `explain`, notes.js |

A Betaflight-like CLI or configurator simulator is listed last (section 3) and **not recommended**: idea 2 gives
most of its value at a fraction of the cost and risk.

### 1. Spaced review of quiz questions (M)

**What the student does.** A "Review" page (and a small card on the home page: "12 questions due") serves
questions from lessons the student has already opened or passed. A correct answer pushes the question further
out (Leitner boxes: 1, 3, 7, 16, 35 days); a wrong one sends it back to box 1 and shows `explain`. A sitting is 10
questions, mixed across lessons, never two from the same lesson in a row.

**Why it helps.** Today a quiz is taken once and its best score is stored forever, so forgetting is invisible.
Retrieval spaced over days is the most reliable way to keep facts such as failsafe stages, filter order or
parameter names; interleaving lessons trains telling similar topics apart (Betaflight vs INAV failsafe, EKF2 vs
EKF3). The material already exists: 1587 questions per language.

**How it fits.** Pure functions in a new `assets/review.js` (scheduler, picker) unit-tested like
`control-test.js`; a page `pages/review.html` built by `build_site.py`. Questions are addressed as
`moduleId:index`, the same key the control tests use. Two new ProgressStore methods, `getReview()` and
`setReview(key, state)` (listed as proposed in the ProgressStore contract of `ARCHITECTURE.md`), stored as
`data.review` in the existing progress document, so export, import and the account sync carry it (section 2.1). Offline: the
banks are already precached by `sw.js`. Languages: the schedule is language-independent because the key is the
question position, and D3c keeps RU and UK banks structure-checked against English, so position `i` is the same
question in all three. To survive bank edits, each review entry stores a short fingerprint of the English
question; the build would publish the per-bank fingerprints in `grading.json` (already precached; the field does
not exist yet and is part of this proposal), and an entry whose fingerprint no
longer matches is reset to box 1 instead of serving a different question under an old schedule. Review results
do **not** change the module score (`grading.js` stays as it is).

**Risks.** Question order changing in an English bank silently remaps schedules unless the fingerprint is in
place (it must ship in the first version). Students who clear browser data lose the schedule (same as all local
progress; #28's reminder covers it). For a signed-in student the schedule syncs with the account (section 2.1), so a
cleared browser loses nothing; a guest keeps it in the browser and the export file.

### 2. "Fix this config" drills (M)

**What the student does.** The page shows a short `diff all` (or `.param` file) with two to four planted faults,
for example failsafe stage 2 disabled, the receiver on the wrong UART, `motor_pwm_protocol` left at a value the
ESC does not take, or a missing arm switch. The student edits it in a monospaced editor and presses Check. The
existing checker runs; the drill is solved when every planted rule turns `ok` and no new `error` appears. Hints
open one at a time and each points to the lesson section the rule comes from.

**Why it helps.** It is the closest thing to real work: reading a dump and finding what is wrong is exactly what
the setup-from-scratch labs and real troubleshooting demand. It practises reading CLI syntax without teaching a
fake command line.

**How it fits.** No new rules: `config-check.js` already has the rules, their lesson links, version-pinned
defaults (Betaflight 2025.12, INAV 9.1.0) and translated messages through `T()`, and it is unit-tested with real
SITL exports in `tests/fixtures/config/`. A drill bank is JSON: `{id, firmware, base, faults: [ruleId], hints}`,
where `base` is derived from those fixtures. Banks are authored in English first and the RU/UK copies carry
`source_hash` like quiz banks (D3c); in practice only the hints are translated, since configs are language-free.
Solved drills go through `setTask(moduleId, drillId, true)` or a sibling method, so they show in progress without a
new storage shape. Fully offline.

**Risks.** The checker covers the setup-scratch criteria only; a drill must never imply "this config is safe to
fly". The drill page repeats the line `pages/config-check.html` already carries: the check does not replace
the motor order test, sensor calibration or the bench failsafe test. Planted faults must be ones the rules detect
unambiguously; a fault that two rules disagree about is confusing. Defaults drift with new firmware, so drills
inherit the checker's version pin and its review (`docs/audit/reviews/2026-12-06-config-check-independent-review.md`).

### 3. Predict, then check: challenges inside the widgets (S + S per widget)

**What the student does.** Below a widget, an optional challenge: "Raise D until overshoot is under 10 % while
rise time stays under 40 ms" (pid-sim), "Set `rpm_filter_min_hz` so the second harmonic at 30 % throttle is
caught" (rpm-harmonics), "Before moving the slider: will doubling the distance cost 3 dB or 6 dB?" (link-margin).
For prediction items the student commits an answer first, then the widget unlocks and shows the result.

**Why it helps.** Free sliders are fun but easy to play with without learning anything. Committing to a prediction
and then seeing it confirmed or broken is one of the strongest known ways to fix a misconception, and a target
turns exploration into a small engineering task.

**How it fits.** A tiny shared helper `assets/widgets/challenge.js`: each widget exposes its current outputs
(most already compute them for display) and the helper checks a target expression against them. Challenges live
next to the widget call, e.g. `{{widget:pid-sim challenge=overshoot-10}}`, with the target table in a small JSON
per widget so `build_site.py` can validate it. Strings go through the existing catalogs (keyed by the Russian
string under D3b, with EN and UK entries in `i18n/<lang>/ui.json`). Results recorded as practice only (decided, section 5).

**Risks.** A widget's model is a teaching model (pid-sim is a rigid body with drag and torque limit, not a real
quad). A challenge must say that the number holds for the model, not for the student's quad, or it teaches false
precision. Widgets that do not expose outputs cleanly need a small refactor first.

### 4. Branching troubleshooting scenarios (M engine, L content)

**What the student does.** "The quad does not arm; the OSD shows `RXLOSS`." The student picks what to check
first (receiver binding, UART, `serialrx_provider`, failsafe settings, props-on test …). Each choice reveals what
they would see, and the path continues until the cause is found. At the end: the steps taken, the shortest path,
and any **unsafe** choice explained (for example, testing with props on ends the scenario with the safety rule
from `f-safety`).

**Why it helps.** The `## diagnostics` sections and the failure journal hold the knowledge as lists; real
diagnosis is a sequence of decisions under uncertainty. A scenario trains the order of checks and the habit of
choosing the cheapest, safest check first.

**How it fits.** One generic element `<uav-scenario>` reading a JSON graph (nodes: observation text, choices with
target node, `unsafe` flag, lesson link). Scenario files per lesson, English first, RU/UK with `source_hash` and a
structure check (same node ids, same edges) in `check_i18n`, extending the bank rule. The validator rejects
unreachable nodes and dead ends that are not marked as an outcome. Progress: completed scenario ids through
`setTask` or a sibling method.

**Risks.** Authoring cost is the real cost: a good scenario takes as long as a lab write-up and needs the same
fact-check. A wrong branch teaches a wrong diagnosis with authority. Start with three scenarios from existing
lessons (`bf-arming-safety`, `bf-failsafe`, `diag-troubleshooting`) and measure before writing more.

### 5. Reading real logs: mark the event on the plot (M to L)

**What the student does.** A plot of a short window from a real flight log (gyro, motor outputs, RC, throttle,
battery voltage). The task: click the moment failsafe triggered, read the hover throttle with a cursor, pick the
axis that oscillates, or say whether the motors saturated. The answer is checked against a tolerance window.

**Why it helps.** Log reading is a core skill in the tuning and diagnostics tracks, and today it requires
installing Blackbox Explorer or a GCS before the first attempt. A first, guided read in the browser lowers that
barrier; the full tools come after.

**How it fits.** No log parsing in the browser: the Python graders in `examples/` already read logs, so a build
script extracts short, downsampled windows into JSON (target under 50 KB per exercise so the precache stays small)
and the page draws them with `plot.js`. Exercise text is translated with `source_hash`; the numbers are
language-free. Results can count as lab evidence, under the rule of section 2.2.

**Risks.** Provenance and licence of every log must be recorded; use only course-made SITL and bench logs or logs
with clear permission. Downsampling can hide the very event the exercise asks about, so each window needs a check
that the event survives. A full in-browser BBL or DataFlash parser is out of scope (that is the "lab checker in the
browser" item of `docs/COURSE-PLAN-STAGE6.md` §3, and it is L on its own).

### 6. Put it in order / wire it up (S ordering, M wiring)

**What the student does.** Ordering: drag cards into sequence (the filter chain, the arming sequence, the four
stages of a failsafe test from simulator to flight, the 17 setup-from-scratch steps). Wiring: connect FC UART pads
to receiver, GPS and VTX on a simple board drawing; TX goes to RX, and the checker says which pair is wrong.

**Why it helps.** Sequence and connection errors are among the most common real faults (crossed TX/RX, failsafe
tested in the wrong order). Ordering forces recall of structure rather than recognition.

**How it fits.** Ordering is a small element `<uav-order>` with keyboard support (move up and down buttons, not
drag only) and a JSON list per exercise; translated like quiz banks. Wiring needs SVG hit areas on a board drawing
in the style of `assets/diagrams/` and is worth doing only after ordering proves useful.

**Risks.** Drag and drop on phones and with screen readers is the main risk, hence buttons first. Wiring diagrams
must be generic, not a drawing of one real board that may differ from the student's.

### 7. Live formula sheet (S)

**What the student does.** On `pages/formulas.html`, each formula gets small input fields; changing a value
updates the result with units, and a link opens the lesson where it is derived.

**Why it helps.** Turns a reference page into a quick tool the student comes back to in the field, and makes the
relation between variables visible.

**How it fits.** `data/formulas.json` already lists the formulas by section; add an optional `calc` block
(variables, units, expression in a restricted grammar evaluated without `eval`) and render it in the existing
page. Where a widget already covers a formula (T/W, wire drop, FSPL), link to the widget instead of duplicating it.

**Risks.** Unit mistakes are easy to introduce; each `calc` needs a unit test with a worked value from its lesson.

### 8. Next step and earned milestones (S)

**What the student does.** The home page card "continue where you stopped" (history.js) also says what the next
useful action is: "2 lab criteria left in `bf-failsafe`", "quiz at 60 %, 80 % earns the lesson", "12 review
questions due". Milestones appear only when earned (first lesson earned, first track complete, first capstone
submitted).

**Why it helps.** A clear next step removes the "where was I and what now" moment that makes people stop.

**How it fits.** Computed from `grading.js` and the store, no new data. Milestones follow #30: rendered only from
the student's own progress, never in static HTML.

**Risks.** Gamification can pull attention to badges instead of learning. Keep it to statuses that already mean
something (earned, submitted); no points, no streak counters, and self-marked lessons never count.

### 9. Explain your mistake into notes (S)

**What the student does.** After a wrong quiz answer, an optional one-line prompt: "In your own words, why is the
right answer right?" Saved into the lesson's notes at that section.

**Why it helps.** Self-explanation of an error is a cheap, effective way to make the correction stick, and the
note becomes material for review.

**How it fits.** `notes.js` already stores notes per lesson and section anchor; the quiz needs the anchor of the
section a question tests, which banks do not carry yet. First version: attach the note to the whole lesson
(anchor `''`).

**Risks.** Prompts after every mistake get annoying; show it at most once per sitting and let the student turn it
off in settings.

## 2.1 Sync with the existing backend

All new practice state rides in the one `progress` row a signed-in student already has, under new keys of
`progress.data`, exactly the way `evidence` (migration `0010`), `blocks` (practice control tests, `0011`) and
`quals` (`0013`, the current `progress_shape` check) were added. No new table, no new endpoint, no new access rule: the row's existing row level security
(the student and the administration, `docs/MULTIUSER-PLAN.md` §3) covers the new keys.

| Key in `progress.data` | Idea | Entry | Merge rule in `assets/account.js` `merge()` |
|---|---|---|---|
| `review` | 1 | `"<moduleId>:<index>": {box, due, fp, ts}` | per entry, the later `ts` wins; if the two `fp` differ, keep the one matching the current bank, else drop |
| `drills` | 2 | `"<drillId>": {solved: true, ts}` | union (solved stays solved), like `tasks` |
| `practice` | 3, 4, 6 | `"<kind>:<id>": {best, attempts, ts}` | per entry, best result and the larger `attempts`, like `blocks` and `quiz` (`Math.max`: a sum would count the same attempts again on every login, because the merged result is pushed back) |
| `evidence` (existing) | 5 | `"<module>:lab:<i>": {src: "exercise", ex, h, ch, ts}` | section 2.2: grader > record > exercise for the same criterion, then the later `ts` |

Ideas 7 and 9 need nothing new: the formula sheet keeps no state, and explain-your-mistake writes ordinary notes,
which already sync (`user_notes`, §14).

What each step needs, all of it code in the repo and none of it a change on the VPS by a helper:

1. **Browser store.** `assets/progress-store.js` reads and writes the new keys; `getReview`/`setReview` and
   siblings. Guests and offline use stop here.
2. **Merge.** `assets/account.js`: `norm*` and `merge()` learn the new keys with the rules above, and
   `normEntry()` accepts `src: "exercise"`; `pickEvidence()` becomes three-level (grader > record > exercise, then
   the later `ts`). Unit-tested in `tests/js/merge.test.js` (two devices, one offline for a week, both answering
   the same questions; merging twice gives the same result). **Steps 1 and 2 ship in one change.** Today `norm()`
   and `merge()` return only the fixed keys, `normEntry()` drops evidence whose `src` is not `record` or `grader`,
   and `syncDown()` writes the merged result back to the browser (`writeLocal`). A browser store that writes the
   new keys without the new merge would lose review, drills, practice and exercise evidence on the student's next
   sign-in.
3. **Database shape.** One migration, `00NN_progress_practice.sql`, replaces the `progress_shape` check as it
   stands after `0013_progress_quals.sql`. That check has no list of allowed keys, so `review`, `drills` and
   `practice` would already pass; what it refuses is evidence with any `src` other than `record` or `grader`. The
   migration adds `"exercise"` to that list and type checks for the three new keys (each an object of objects),
   in the style of the `blocks` and `quals` lines. Tests in `supabase/tests/`, run by the `database-access-rules`
   CI job.
4. **Size.** The row is capped at 512 KB (migration `0010`). A full review schedule is about 1587 entries of ~60
   bytes, under 100 KB, so the cap holds; the migration notes the estimate. If the cap gets close, review entries
   in box 5 that are not due within 60 days are the first to be trimmed on the client.
5. **Rollout.** Alex applies the migration on the VPS (as with every migration so far, `docs/DEPLOY-VPS.md`).
   The client is safe in either order: `merge()` keeps every new key in the browser, but the document it pushes
   leaves out evidence with `src: "exercise"` until the site config says the migration is in (a flag beside
   `enabled` in `assets/backend-config.js`, set by Alex after he applies it). Only that evidence needs holding back,
   because it is the only part the current check refuses, and a refused upsert would drop the whole document's
   sync. The other new keys can be pushed from day one. `syncDown()` then compares the server row with the stripped
   document it would push, not with the full merged one, so a student with exercise entries does not trigger a
   push on every sign-in.

Grades stay self-reported (`docs/MULTIUSER-PLAN.md` §6): synced practice is the student's own record, not an
exam result, and log-exercise evidence counts the same way a typed record does today.

## 2.2 When a log exercise counts toward a lab (rule approved by Alex, 17 December)

The question "whole lab or only some criteria" has a sharper version: **whose log is it?** A course exercise uses a
sample log. Reading it correctly proves the student *can* read a log; it does not prove anything about the
student's own drone. The 644 lab criteria (`docs/PROGRESS-STATUSES.md`) mix both kinds, often in one lab. The
`f-physics` lab is a good example: "hover throttle from the log compared with 1/(T/W)" is about *their* quad,
while a criterion like "can find hover throttle in a log" would be a skill. Counting a sample-log exercise for
the first kind gives a tick for a measurement nobody made, the same problem as a tick for a bench never seen.

**The rule.**

1. **Criteria get a kind.** Each lab criterion is one of: `skill` (reading, interpreting, choosing, computing from
   given data), `measure` (a value from the student's own drone, bench or log), `act` (a bench, field or safety step
   done by hand). The kind lives in `data/curriculum.json` next to the existing `measure` specs, keyed by criterion
   index so ids never shift. It is assigned by hand in one reviewed pass, lesson by lesson, not guessed by a script;
   an unassigned criterion counts as `act`, the strictest kind.
2. **An exercise covers only `skill` criteria.** Its file declares `covers: ["<module>:lab:<i>", …]`; the
   validator (beside `check_measure.py`) fails the build if a covered criterion does not exist or is not `skill`.
   So a log exercise can never close a `measure` or `act` criterion, whatever the exercise says.
3. **A whole lab closes from exercises only when all its criteria are `skill`.** Typical for paper and log-reading
   labs (`diag-logs`, `px4-logs`, `ap-logs` are candidates). Otherwise the lab stays open until the student adds a
   record (✎) or a grader import (⚙) of their own for the `measure` and `act` criteria, exactly as today.
4. **Strength order for one criterion:** grader (their own log, machine-checked) > record (their own entry) >
   exercise (sample log). Exercise evidence counts as *verified* for a `skill` criterion, shown with its own mark
   (▣), so the progress page and the admin table see where each tick came from. A stronger source replaces a
   weaker one and is never replaced by it.
5. **The student sees what is still open.** Under the lab card, each criterion shows its kind and its state:
   "▣ closed by exercise", "needs your own log or record", "do on the bench, then record". After an exercise the
   result screen lists the criteria it closed and the ones still open in that lab, with a link to each.

**Lesson versions and the "updated" notice.** Lessons already carry hashes (D3c), and a dated change history is
plan slot 87, not yet built. The rule uses what exists:

- An exercise entry stores `h`, the hash of the English exercise file it was solved against, and `ch`, the hash of
  the English text of each covered criterion at that moment.
- If a covered criterion's text changes (its meaning may have changed), the evidence is kept but stops counting:
  the criterion shows "updated, redo the exercise" and the lab drops back from verified until it is redone. This is
  the only case where a student loses a verified mark, and the page says why.
- If only the exercise changes (wording, translation, a new log window) the evidence keeps counting; the exercise
  shows "updated" and offers a retry. A changed answer key is a new exercise id, so old answers never match new
  data by accident.
- When slot 87 lands, the lesson's "updated" date can say "1 lab criterion to redo" for a signed-in or local
  student who has such an entry; nothing here depends on slot 87.

**Sync for signed-in students.** The entries are ordinary `progress.data.evidence` items, so they travel through
the existing merge (`assets/account.js`) and the export file. Merge for one criterion: the stronger source wins;
for the same source, the later `ts`. Statuses stay computed, never stored (`docs/PROGRESS-STATUSES.md`), so a rule
change needs no data migration. The one schema change is the `"exercise"` source in the `progress_shape` check
(section 2.1, step 3). As with every grade today, this is self-reported (`docs/MULTIUSER-PLAN.md` §6): fine for
self-study and for an admin who wants to see who is working, not an exam.

**Cost.** The kind pass over 644 criteria is the real work: about two plan slots with a reviewer pass, and it pays
off beyond exercises, because it also tells every lab which criteria a grader or a record can ever close.

## 3. Considered and not recommended now

- **A simulated Betaflight CLI or configurator.** High fidelity is expensive and drifts with every firmware
  release; low fidelity teaches commands that do not behave as shown. Idea 2 covers reading and fixing configs
  with rules that are already reviewed against firmware source. The real Betaflight SITL is already used in the
  labs for anything beyond that.
- **Leaderboards and peer review.** Accounts and cohorts exist (`docs/MULTIUSER-PLAN.md` §12), so this is
  possible, but public ranking of self-graded practice rewards gaming more than learning (§6 of that plan: grades
  are self-reported). Instructor views of the new practice belong to plan slot 101's design.
- **AI tutor in the page.** Would need a model API key held on the server and a paid quota per student; a
  separate decision for Alex, not part of this proposal.

## 4. Suggested order if Alex says yes

1. Idea 3, framework plus two widgets (pid-sim, link-margin): smallest step, proves the pattern.
2. Idea 1, spaced review, with the fingerprint from day one and an e2e test of export and import (after #28).
3. Idea 2, five drills for Betaflight and three for INAV from the SITL fixtures.
4. Measure: are challenges, reviews and drills used? Only then idea 4 (three scenarios) and idea 5.

Each step: unit tests for the pure functions, one e2e test, three languages, `check_i18n` clean, phone-width check,
reviewer pass, merge on Alex's word.

## 5. Questions for Alex

1. ~~Should the new practice count toward the module score in `grading.js`?~~ **Decided (Alex, 17 December):
   practice only.** Review, drills, widget challenges, scenarios, ordering and log exercises never change the
   module score or the meaning of "earned"; `grading.js` stays as it is.
2. ~~May log exercises (idea 5) count as lab evidence?~~ **Alex, 17 December: they count, and the rule must be
   worked out so it is rational and correct.** The rule is section 2.2; **Alex approved it on 17 December.** The
   kind pass over the 644 criteria is not scheduled until he says so. This does not break answer 1: an exercise
   writes only an evidence entry (`src: "exercise"`), never a tick in `checks`. The module score in `grading.js`
   counts ticks, so it does not move; what moves is the lab's evidence level (performed and verified) for the
   `skill` criteria it covers, through `evidenceOf()`.
3. ~~Review schedules: browser and export only, or sync later?~~ **Decided (Alex, 17 December): plan for sync.**
   Signed-in students sync the schedule through the existing progress document; guests keep it in the browser
   and the export file. How: section 2.1.
