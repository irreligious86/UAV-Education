# Progress statuses: studied, performed, verified, credited (design, slot 39)

Design only; the code is slot 40, the tests slot 41. Goal (Alex, plan slots 39–41): a module shows how far the
student really got, and a lab is never credited from a checkbox alone, only from a grader result or entered results
that meet the pass criteria.

## What exists today

- **Store.** `assets/progress-store.js` keeps one JSON document in `localStorage["uav-student:progress:v1"]`:
  `done` (manually marked module ids), `checks` (ticked ids `<module>:lab:<i>`, `<cap>:cap:<i>`, checklist items),
  `quiz` (best result per module), `tasks` (solved numeric tasks per module), `labs` (imported grader results,
  `docs/LAB-RESULTS.md`). A grader import adds its `marks` to `checks`, so after the import a graded tick looks the
  same as a hand tick; only the progress page tells them apart (the "⚙" count, rebuilt from `labs`).
- **Sync.** `assets/account.js` mirrors the document to `public.progress.data` (jsonb, migration 0001) for a
  signed-in user. `norm()` keeps only the five known keys, and `merge()` unions local and server on login. Any new
  key would be dropped by both until they learn it.
- **Grading.** `assets/grading.js` `moduleGrade()` gives a score (quiz 40 + lab 60, or quiz 30 + tasks 30 + lab 40)
  and one status: `passed` (ОСВОЕН: quiz ≥ 80 %, all criteria ticked, all tasks solved), `active` (В РАБОТЕ),
  `none`; a manual "done" mark shows as ОТМЕЧЕН. The admin table (`assets/admin-page.js`) and the badges
  (`assets/app.js`) use the same function.
- **Numbers.** 176 modules, each with a quiz or numeric tasks and a lab; 644 lab criteria (`data/curriculum.json`,
  `lab.criteria`), 239 of them mention a number; the 9 grader checks mark 11 criteria (`docs/LAB-RESULTS.md`).

The weakness: ОСВОЕН needs only ticks, so "all criteria ticked" and "all criteria shown by a log" look the same.

## The four statuses

Each status is computed from the stored document; none of them is stored, so a change of rule never needs a data
migration. They are not a ladder: a student can verify a lab before passing the quiz.

| Status | RU label | Holds when |
|---|---|---|
| studied | ИЗУЧЕН | the theory is done: best quiz ≥ 80 % (where the module has a quiz) and every numeric task solved (where it has tasks) |
| performed | ВЫПОЛНЕН | every lab criterion is at least ticked (today's rule for the lab part) |
| verified | ПРОВЕРЕН | every lab criterion has **evidence** (below) and no evidence fails its check |
| credited | ЗАЧТЁН | studied **and** verified |

Shown status of a module: the highest that holds in the order credited → verified → performed → studied, then
В РАБОТЕ if anything started. A module that is verified but not studied shows ПРОВЕРЕН with a "квиз" hint, so the
missing part is visible. A manual "done" mark stays ОТМЕЧЕН and never counts as any of the four.

Capstones keep their own rule (all criteria or marked done) but take the same evidence: a capstone is СДАН only
when every criterion has evidence; ticks alone show `n/N`.

## Evidence for a lab criterion

Three levels per criterion id `<module>:lab:<i>`:

1. **tick**: the checkbox, as today. Counts for performed only.
2. **record**: what the student entered for that criterion in a small form under it.
   - If the criterion has a **measure spec** (below), the form asks for those values and checks them against the
     limits in the browser; values outside the limits are kept and shown with the failing limit, and the criterion
     is not verified.
   - If it has no spec (photos, written observations, "checked by hand"), the form takes a short written record,
     3–300 characters: what was measured or observed. It is evidence of a record, not a machine check, and the
     page says so (✎ instead of ⚙).
3. **grader**: a mark from an imported `uav-lab-result/1` file (⚙). It outranks a record.

A tick without a record or a grader mark never makes a criterion verified: this is the slot-40 rule "never from a
checkbox alone".

### Measure specs

Stored next to the criteria in `data/curriculum.json`, keyed by criterion index so that the order of `criteria`
(and with it every stored id and every grader `MARKS` table) never changes:

```json
"lab": {
  "criteria": ["…", "T/W посчитан и записан в журнал дрона", "Газ висения из лога сравнён с 1/(T/W)", "…"],
  "measure": {
    "1": [{"key": "tw", "label": "T/W", "unit": "", "min": 2, "max": 20}],
    "2": [{"key": "hover", "label": "газ висения", "unit": "%", "min": 10, "max": 70},
          {"key": "tw", "label": "T/W", "unit": "", "min": 2, "max": 20, "rule": "abs(hover/100 - 1/tw) <= 0.1"}]
  }
}
```

- Limits come from the lesson's own pass criteria (the lab card and the self-check line); `build_site.py` copies the
  specs into `api/v1/grading.json`. `scripts/check_measure.py` (publish and CI) fails the build when a spec names a
  criterion that does not exist, has malformed fields, or has a field without a `source`: a fragment found word for
  word in the lesson that names a number within that field's limits (so a limit cannot drift from the lesson).
- First batch (6 December 2026): 13 criteria in 9 foundation and Betaflight modules, 21 fields. Second batch (same day):
  12 criteria in 8 ArduPilot, PX4, INAV and radio modules (setup-from-scratch hardware acceptance, PX4 and payload
  output pulses, battery thresholds, VTOL speeds, Lua instruction budget); 25 criteria, 55 fields in all. Third round
  (7 December, after the independent check): every field has its own source, error fields are signed, 16 fields added
  where a criterion listed numbers without a field (PX4 VTOL airspeeds, starter-kit reference numbers, servo period,
  tuning-method plan and power, gimbal angle); 25 criteria, 71 fields.
- `rule` is optional, a tiny expression over the entered keys (arithmetic, `abs`, comparisons, `and`); evaluated by
  a fixed parser in `grading.js`, never `eval`.
- Specs are written gradually: first the 239 criteria that mention a number, starting with the sections the course
  opens with. A criterion without a spec is still verifiable by a written record, so no module is blocked while
  specs are missing.

## Data model change

New key `evidence` in the same progress document; nothing else changes shape:

```json
"evidence": {
  "f-physics:lab:2": {"src": "record", "v": {"hover": 31, "tw": 3.4}, "ok": true, "ts": 1765000000000},
  "f-physics:lab:3": {"src": "record", "t": "все 4 мотора по схеме, без пропов", "ts": 1765000000000},
  "bf-filters:lab:0": {"src": "grader", "key": "check_bf_log|filters|<sha256>", "ts": 1765000000000}
}
```

- `ok` is cached for display only; the grade always re-checks `v` against the current spec, so a corrected spec
  takes effect at once.
- One entry per criterion; a newer record replaces the older one, a grader entry is never replaced by a record.
- Deleting a record leaves the tick alone; unticking leaves the record (the student may tick again).

## Migration of existing local progress

On the first read after the update (`_read()` in the store, and `norm()` in `account.js`), idempotent and with no
version flag needed:

1. `evidence` missing → `{}`.
2. For every imported grader result in `labs`, each of its `marks` becomes an `evidence` entry with `src: "grader"`
   and that result's key (if the criterion has no entry yet).
3. `checks` stay as they are: they become ticks.

Effect for a returning student: modules that were ОСВОЕН from ticks become ВЫПОЛНЕН (studied + performed), not
ЗАЧТЁН; modules whose criteria were all graded become ЗАЧТЁН if the quiz is passed. The progress page shows a
one-time note (dismissed in `localStorage`): «Зачёт теперь требует записанного результата или файла грейдера по
каждому пункту лабораторной; отметки сохранены как «выполнено».» Nothing the student entered is lost.

## Sync and the server

- `account.js`: `norm()` keeps `evidence` (object of objects, keys matching `^[a-z0-9-]{1,64}:(lab|cap):\d{1,2}$`,
  `t` cut to 300 characters, `v` only finite numbers); `merge()` takes per key the grader entry if either side has
  one, otherwise the newer `ts`.
- **Migration 0010** (Supabase), replacing the `progress_shape` constraint: `evidence`, when present, is an object,
  and every value is an object with `src` `record` or `grader` (a tick stays in `checks`). The document size cap goes from 256 KB to
  512 KB (`pg_column_size`): 644 criteria × a 300-character record is about 200 KB before compression, close to the
  old cap. No new table, no new policy: the row stays the user's own (RLS from 0001); the admin view
  `student_progress` already returns `data`, so the admin table gets the statuses from the same `grading.js`.
- The server keeps no separate record of how a criterion was proven; the honest limit of `docs/LAB-RESULTS.md`
  stays: a self-study file can be edited by hand. ЗАЧТЁН means "credited for self-study", not "accepted by a
  mentor". Mentor acceptance belongs to exams and cohorts (migrations 0002–0003) and is not part of these statuses.

## Export and import

- Export keeps writing the whole document, now with `evidence`.
- Import runs the document through `norm()` (today it writes the file as it is), so an old export gains `evidence`
  from its grader results by the migration rule, and a hand-edited file cannot break the shape the server checks.

## UI (slot 40)

- Lesson page, lab criteria list: next to each checkbox a "записать результат" control opening the record form
  (values for a spec, text otherwise); the icon shows the level: ☐ nothing, ✓ tick, ✎ record, ⚙ grader, ✗ record
  outside the limits.
- Module badges and the progress table: the four labels, plus the counts `ticks / records / graded` in the lab cell.
- Admin table: the status column uses the same labels; a filter "ЗАЧТЁН only".
- Score stays as it is (quiz, tasks, lab ticks), so averages do not jump; the status, not the score, carries the
  evidence. (Open: whether the lab part of the score should count only evidenced criteria. Default: no change now.)

## Tests (slot 41)

- `grading.js` unit tables: each status from minimal documents, the order of precedence, the capstone rule, a
  record outside the limits, a `rule` that fails, a grader entry outranking a record.
- Migration: an old v1 document with ticks, a manual "done" and a grader result → expected `evidence` and statuses;
  running the migration twice gives the same document.
- `norm()`/`merge()`: unknown keys dropped, long text cut, grader wins over record, newer record wins.
- e2e (fake Supabase): record a value on a lesson page, see ПРОВЕРЕН and then ЗАЧТЁН after the quiz; export,
  reset, import, same statuses; sign in on a second browser, same statuses.
- Supabase test: the new constraint accepts a document with `evidence` and rejects a non-object entry.
- Build check: every measure spec names an existing criterion and limits found in the lesson.

## Decisions taken here (can be revisited by Alex)

1. Statuses are computed, not stored.
2. A written record counts as evidence for criteria without a measure spec; otherwise credit would be blocked for
   most modules until all specs exist.
3. ЗАЧТЁН is self-study credit; mentor acceptance stays with exams and cohorts.
4. The score formula does not change in slot 40.
