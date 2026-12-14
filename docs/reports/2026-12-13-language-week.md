# Week 3 report, 8–13 December 2026

Plan: `docs/DEV-PLAN-4W.md`. This week ran no slot of the plan's week 3 (slots 57–84): by Alex's order the queue was
language work first (English 7 Dec, Ukrainian urgent from 10 Dec). Weeks 3–4 of the plan (slots 60–112) have not
started. Daily detail: `docs/daily/2026-12-08.md` … `docs/daily/2026-12-13.md`; weekly review:
`docs/reviews/2026-12-13-progress-and-plan-review.md`. 173 commits from 22:00 UTC 7 Dec to 22:00 UTC 13 Dec
(59, 5, 21, 72, 8, 7 by day).

## Cadence and rules that changed

| Date | Change |
|---|---|
| 8–9 Dec | Pause 22:00 UTC 8 Dec – 15:00 UTC 9 Dec (usage limits), then one step every 3 hours until 15:00 UTC 10 Dec, then hourly again |
| 10 Dec 16:20 UTC | Ukrainian urgent and first; parallel translators and checkers |
| 11 Dec | No Fable for any task: steps, helper agents and the weekly review run on opus. 09:19 UTC one step every 3 hours; **from 17:35 UTC one step every 6 hours** (03/09/15/21 UTC) plus the midnight audit at 22:00 UTC |
| 12 Dec | Lesson pictures drawn on Alex's local GPU (FLUX.1-schnell); a step skips the image when his PC is offline |

## Status of the work

| Item | What | Status |
|---|---|---|
| L3–L4 | English passes over the remaining sections | done 8 Dec; spaced dashes course-wide 2.6 → 1.5 per 100 lines |
| D7 | Unfreeze Ukrainian | answered 8 Dec, done 13 Dec (`47a5d86`) |
| L8a | Ukrainian diagrams | done 9 Dec: 383/383 whole, 4718/4718 strings |
| L6 | Ukrainian data strings | done 10 Dec: 2984/2984 |
| L7 | Ukrainian lessons | done 11 Dec: 176/176; second reading of the 26 early lessons 12 Dec (73 fixes) |
| L8b | Ukrainian quizzes and task banks | done 11 Dec: 176/176 and 137/137; the 157 older banks re-checked |
| — | Ukrainian closing check | done 13 Dec: glossary sweep, 60 fixes in 28 files, rules in `i18n/uk/terms.md` |
| — | Banks carry a source hash | done 11 Dec: uk and en 313/313 current; English banks re-read, ~400 wording fixes |
| D2 (smallest form) | Production gate | repo side done 13 Dec (`1cdc02d`, branch `production`); the server command waits for Alex |
| 60–84 | Week-3 engineering content | not started |

## What a student gets that was not there a week ago

- The whole course in Ukrainian: every lesson, quiz, task bank, data string, diagram and caption, read against the
  Russian by a fresh reader. On 7 December no Ukrainian lesson was current.
- English lessons and banks with Russian sentence shapes reduced, and omissions the English always had restored.
- About 30 lesson pictures: three.js duotone renders (8–11 Dec) and the first three from the local GPU.

## Checked

- Every translation batch was read by a fresh reader before its commit; readers fixed about 20 meaning errors on
  10 Dec alone (mostly in safety rows and data strings).
- The re-check of the older Ukrainian banks found what no check had flagged: 11 questions and 27 tasks still in
  Russian, a stale safety question (f-safety, ARM_SWITCH), a wrong correct answer (bf-cli `dshotprog`).
- Slips in the Russian source found by translators were fixed in all languages (7 on 8 Dec, more on 11 Dec) or
  logged: A-107…A-163. 15 content findings and 32 editorial ones fixed on 13 Dec.
- Register: 94 findings at the week-2 report, 163 now; 0 critical, 0 high; to do 3 medium, 14 low.

## Tests run

- CI on every push. Red runs: ten on 8 Dec (image-only commits pushed without the rebuilt pages, a process fault;
  rule since then: a commit carries the full `publish.py` output) and one on 11 Dec (the runner's Microsoft apt
  repository answered 403; the workflow now drops it). Green since; `promote-production` ran green on 13 Dec.
- `check_i18n.py` reports Ukrainian 176/176 and banks current 313/313; a completeness scan of every uk file found no
  Russian-only letters or words outside code.

## Still open

- **Waiting for Alex** (ranked in the weekly review): the production-gate server command (`docs/DEPLOY-VPS.md`);
  the cadence after about 18 Dec; audit scope (a 20-lesson sample or all 157); Ukrainian term pairs (ЦВ/ЦМ,
  «у лозі»/«у логу», «по/через UART»); Russian «вы» → «ты» in 15 lessons and 88 banks; D3, D1 with G1, D6; fetch
  approvals (T-45, MN4006), T-07/T-49, bf-failsafe `failsafe_delay` 15 or 10; approval of the bf-ports and
  aero-wing pictures and his PC online for images; off-site backups, a second administrator, the password minimum
  on the server, voron's role; the proposed drops and deferrals of slots (marked in `DEV-PLAN-4W.md`).
- **Missed and now queued:** medium findings A-111 and A-114 and six low findings of 10 Dec.
- **Owed images:** three.js renders of ap-heavy and f-esc-firmware; the payload-gimbal re-roll on the GPU.
- **Audit coverage** against all criteria of the brief: still 19 of 176 lessons.

## Next

Week-3 content in the order of `docs/audit/GAPS.md` §3 as revised by the weekly review: slots 60–62 (the capstone
worked example and its check), then 63–81, each content block followed by its Ukrainian row. At 4 steps a day this
is about 47 steps, which fits by 31 Dec only if the 6-hour cadence continues after about 18 Dec.
