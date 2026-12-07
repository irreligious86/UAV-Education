# Final exams per direction (slot 49)

A final exam closes one direction of study: one of the four firmware paths (`data/curriculum.json`, `paths`) or the
engineering direction (the `engineer` track). It runs on the existing exam system (`supabase/migrations/0002`,
`0004`, `0012`; `pages/exam.html`, `pages/admin.html`): the bank lives only in the database, the student gets a
random draw without answers, the database grades and keeps the result.

## Composition

| Direction | Modules with a quiz | Bank (public part) | Find-the-error items | Per attempt | Time |
|---|---:|---:|---:|---:|---:|
| betaflight | 60 | 120 | 30 | 40 | 80 min |
| inav | 35 | 105 | 17 | 40 | 80 min |
| ardupilot | 87 | 175 | 39 | 40 | 80 min |
| px4 | 53 | 106 | 25 | 40 | 80 min |
| engineer | 22 | 66 | 7 | 30 | 60 min |

(Counts for the Russian banks on 6 December 2026; `scripts/make_exam_bank.py` prints the current ones.)

- **Bank:** every find-the-error item (`kind: "apply"`, with its fragment) of the direction's modules, then ordinary
  questions drawn at random per module up to a cap: 2 per module, raised (`ceil(2 × per attempt / modules)`) so the
  bank is at least twice one attempt and two attempts see mostly different questions. A question that appears in
  two modules is taken once.
- **Per attempt:** 40 questions for directions of 30 modules or more, 30 otherwise.
- **Draw:** the database picks `questions_per_attempt` items at random from the whole bank (`exam_start`), so the share
  of find-the-error items per attempt is the bank's share on average (about 20–25 %), not a fixed quota; the module
  spread follows the bank's spread.
- **Fragments:** migration 0012 adds `exam_questions.fragment` (up to 1500 characters); `exam_start` returns it and
  the exam page shows it preformatted, in the question and in the review. Until 0012 is applied on the server, an
  upload with fragments is refused with a message telling the admin to run `tools/vps/install-upkeep.sh`.

- **Option order:** the exam page shows the options of each question in a shuffled order that is fixed for the
  attempt (the submitted value is still the option's index in the bank). Without it a bank built from the course
  quizzes had the right answer in second place about half of the time.

## Settings and threshold

- **Pass:** 80 % (32 of 40, 24 of 30): the level of a module quiz, higher than the 75 % of a block control test,
  because the final exam comes after the student has passed the module quizzes and control tests of the direction.
- **Attempts:** 2. A third attempt only through a new exam from a fresh bank.
- **Time:** 2 minutes per question.
- **Review:** on (`show_review`); the database shows it only after the last attempt or after the exam closes.
- **Window:** set by staff on the admin page (`opens_at`, `closes_at`) per cohort; none by default.

## Making and uploading a bank

```
python3 scripts/make_exam_bank.py --direction ardupilot --out ~/exams/ardupilot-final.json [--lang en] [--private items.json]
```

Then `pages/admin.html` → "Загрузить банк JSON" → choose the file, check the question count, publish. The script refuses
to write inside the repository: the file holds the answers, and a committed bank is a published answer key.
`--private` adds items from a file in the quiz item format (`q`, `options`, `answer`, `explain`, optional
`fragment`); every item is checked against the database limits before writing.

## Honest limit (decision D6)

A bank made only from the public quizzes checks recall of published answers under time pressure. The script warns
when fewer than half of the items are private. Until Alex decides D6 (`docs/CONTROL-TESTS.md`: who writes private
items), final exams built this way are a timed review, not certification; staff should say so to the cohort.

## What the final exam does not change

- Module statuses (`docs/PROGRESS-STATUSES.md`) stay self-study statuses; a passed final exam is shown on the exam
  page and in the staff results table, not as ЗАЧТЁН on modules.
- Practical qualification (artifacts and an acceptance rubric) is slot 50; a direction is complete for a cohort when
  both the final exam and the practical task are accepted.

## Tests

- `tests/py/test_make_exam_bank.py`: every direction in every language gives a bank of at least twice an attempt,
  with every find-the-error item and valid items only; cap, de-duplication, private items, refusal to write in the
  repository.
- `supabase/tests/test_exams.py`: `exam_start` returns the fragment, the 1500-character limit holds.
