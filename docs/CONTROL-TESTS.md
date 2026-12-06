# Block control tests (specification, slot 42)

A block is one track or elective of `data/curriculum.json` (9 tracks, 4 electives). Today a student can pass every
module quiz one at a time; nothing checks that the block holds together a week later. A control test does that:
one sitting, questions from the whole block, mixed with find-the-error items. This file says what it is; the items
come in slots 43–46, the wiring with the final exams in slot 49.

## What exists (inventory, 6 December 2026)

- **Module quizzes.** 176 banks in `content/quiz/`, 1498 questions, 8–12 per module, pass 80 %, shuffled options,
  best attempt kept in the progress store (`docs/QUIZZES.md`). 56 of them are application items (`kind: "apply"`:
  a log, config or frame fragment, find the fault). Public: the answers are in the repository.
- **Exams.** `supabase/migrations/0002_exams.sql`, `pages/exam.html`, `pages/admin.html`: staff upload a JSON bank
  that lives only in the database; the student gets a random subset without answers, a timer, a fixed number of
  attempts; the database grades, freezes the bank once anyone has taken it and shows the review only after the last
  attempt or after closing (`docs/MULTIUSER-PLAN.md` §11). Real banks must stay out of the public repository.

| Block | Modules | Quiz questions | Apply items |
|---|---:|---:|---:|
| foundation | 16 | 129 | 0 |
| operator | 21 | 180 | 8 |
| electronics | 11 | 88 | 1 |
| designer | 4 | 32 | 3 |
| integrator | 19 | 158 | 8 |
| estimation | 11 | 94 | 6 |
| autonomy | 23 | 203 | 6 |
| engineer | 22 | 182 | 5 |
| perception | 11 | 95 | 6 |
| inav (elective) | 16 | 146 | 7 |
| px4 (elective) | 13 | 117 | 6 |
| math (elective) | 3 | 24 | 0 |
| ros2 (elective) | 6 | 50 | 0 |

## Two layers

Public questions can only ever be a self-check, so a control test has two layers that share one composition rule.

### 1. Practice control test (public, self-check)

- On each block's section of the course map and on the progress page: «Контрольный тест блока».
- Drawn in the browser from the block's module quizzes at every start, so two sittings differ.
- Result stored in the progress document under a new key `blocks`:
  `{"<block id>": {"correct": n, "total": n, "ts": ms, "attempts": n}}`, best result kept like module quizzes; the
  key is added to `norm()`/`merge()` and to the migration-0010 shape check in the same change (lesson of slot 40:
  sync drops unknown keys).
- No limit on attempts, but a retake draws a new set and the page shows the attempt count.
- It changes no module status. The block line on the progress page shows "контрольный тест: 85 % (2 попытки)".

### 2. Graded control test (exam, private bank)

- One exam per block, uploaded by staff through the existing exam page (`pages/admin.html` → bank JSON).
- Settings: `questions_per_attempt` as below, `time_limit_min` 2 minutes per question, `attempts_allowed` 2,
  `show_review` true (shown only after the last attempt, by the database).
- The bank is at least twice the questions per attempt, so two attempts see mostly different questions.
- At least half of a graded bank is items that are **not** in the public quizzes (see Decision D6), otherwise the
  "exam" is a recall test of a published answer key.

## Composition (both layers)

- **Size:** 20 questions; 12 for blocks of up to 6 modules (designer, math, ros2).
- **Coverage:** every module contributes at most 2 questions; in blocks with more modules than questions, the
  modules are drawn at random each sitting, so over two sittings most modules are hit.
- **Find-the-error share:** at least 25 % of the questions (5 of 20, 3 of 12) are application items: a broken
  `diff`, parameter file, schematic, calculation or log fragment, with the fault decidable from the fragment alone.
  Blocks below that supply (foundation, electronics, math, ros2 have 0–1 today) get their items in slots 43–46;
  until then the practice test takes all the apply items the block has and fills up with ordinary questions.
- **Balance:** no more than one question from the same module in a row; the correct option's position is shuffled
  as in module quizzes; the longest-option rule of `validate_content.py` applies to new items.

## Pass threshold and retakes

- **Pass:** 75 % (15 of 20, 9 of 12). Lower than the 80 % of a module quiz because the questions are mixed and the
  share of application items is higher; one wrong answer per module in a 20-question block still passes.
- **Practice layer:** unlimited retakes, a new draw each time; the best result is shown with the attempt count.
- **Graded layer:** 2 attempts; a third only by staff creating a new exam from a fresh bank. The review of answers
  is shown after the second attempt (database rule), so the first attempt never leaks the bank.
- **Effect on statuses:** none in slot 42. In slot 49 the final exams combine the block results; whether a graded
  control test becomes part of "credited" for a whole block is decided there.

## Who writes what (Decision D6, for Alex)

Graded banks need questions that are not public. Options:

1. **Alex (or an instructor) writes the private items**; Claude provides the format, a checker and a template per
   block. Most honest, slowest.
2. **Claude drafts private items** in the same runs as slots 43–46 and delivers each bank as a file to Alex, never
   committed; Alex uploads it on the admin page. Fast; the items are known to whoever reads the session.
3. **No private items:** graded banks are drawn from the public quizzes and the new apply items. The exam then checks
   memory of public answers under time pressure, which is weaker but better than nothing.

**Default without an answer:** slots 43–46 add the new find-the-error items to the **public** module quizzes
(they strengthen the practice layer, and every module quiz gains application items), and graded banks wait for D6.

## Work that follows

| Slot | Work |
|---|---|
| 43–46 | find-the-error and config-check items per firmware and section, into the module quizzes (`kind: "apply"`), each checked against firmware source or the lesson |
| done 6 Dec | practice control test: `pages/control.html` (`assets/control-test.js`, `assets/control-page.js`), the `blocks` key in store / sync / migration 0011, unit tests and `tests/e2e/control.e2e.js`; linked from every track on the course map and from the progress page |
| done 6 Dec (49) | final exams per direction (`docs/FINAL-EXAMS.md`): bank builder and checker `scripts/make_exam_bank.py` (takes `--private` items for D6), find-the-error fragments in exams (migration 0012) |
