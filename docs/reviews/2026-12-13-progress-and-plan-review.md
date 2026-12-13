# Progress and plan review, 13 December 2026

Weekly review (night from Sunday to Monday, Kyiv). Analysis by a fresh opus agent at `1cdc02d`, checked by
Claude against the repository before anything was changed. Previous review: `2026-12-07-progress-and-plan-review.md`.

## Where things stand

- **222 commits since 6 Dec.** Register: 163 findings, 0 critical, 0 high; to do 3 medium, 14 low. Lesson audit
  coverage still 19/176.
- **Ukrainian (D7) is finished**, about two weeks ahead of the 7 Dec estimate: lessons, quizzes, banks, data,
  diagrams; second reading of the 26 early lessons and the glossary sweep closed on 13 Dec (`47a5d86`).
  Most of last week's review rows are done (1, 3–8, 10, 11).
- **Weeks 3–4 of `DEV-PLAN-4W.md` (slots 60–112) have not started** — by Alex's order of 10 Dec (Ukrainian first).
- **Production gate:** repo side done (`1cdc02d`); `promote-production` ran green and created `production`.
  The server still pulls `main` until Alex runs the one command in `docs/DEPLOY-VPS.md`.
- **Missed (checked):** medium findings A-111 (ops-weather) and A-114 (f-remote-id-security), and the low
  A-107, A-109, A-110, A-112, A-115, A-116, all logged 10 Dec, were in no queue row.
- **Documents have drifted again:** DEV-PLAN L43 ("Ukrainian stays frozen"), the hourly-chain schedule
  (L114–118), D7 and D2 rows, NEXT-STEPS rules for "Ukrainian only" and the "hourly image", PLAN-INBOX notes
  answered or contradicting the 6-hour cadence, LANGUAGES.md tables still at "Ukrainian zero".

## Claude's check of the agent's points

- Accepted: the missed findings (verified in REGISTER), stale documents, unrealistic single-step slots
  (82 as one row, 104 without parallel agents, 81 as SITL-only, 102 in one step), the arithmetic below.
- **Not accepted:** "the image skip was unnecessary — draw the owed three.js renders when the PC is offline".
  Alex moved images to his GPU on 12 Dec to save usage; a three.js render costs 30–50k tokens, which is what he
  wanted to avoid. The skip stays; the owed renders (ap-heavy, f-esc-firmware) are done when a step has
  spare room or when Alex asks. **Alex to confirm** if he wants a fallback.

## Arithmetic

At 4 steps a day, 14–31 Dec gives about 72 steps. The shrunk week-3 work (GAPS §3) is about 21 steps, plus
about 4 language rows, about 13 platform rows worth keeping, about 3 housekeeping steps and a 6-step audit
sample: about 47 steps, 12 days. That fits only if the 6-hour cadence continues after the "coming week"
(it ends about 18 Dec).

## Decisions waiting for Alex, ranked by what they block

| # | Item | Blocks |
|---|---|---|
| 1 | Production gate server command (D2, smallest form) | the biggest risk: unchecked `main` on the server once content work resumes |
| 2 | Cadence after ~18 Dec | whether the rest fits by 31 Dec |
| 3 | Audit scope: a 20-lesson sample or all 157 | brief §9 criterion 1 (19/176) |
| 4 | Ukrainian term pairs: ЦВ/ЦМ, «у лозі»/«у логу», «по/через UART» | queue row on terms |
| 5 | Russian «вы» → «ты» in 15 lessons and 88 banks | queue row on address form |
| 6 | D3 (split a/b/c; part c alone is cheap) | slots 99–100 |
| 7 | D1 + G1 licence line for the three BY-SA photo masks | renders and FLUX output unaffected |
| 8 | D6 (default holds) | graded banks |
| 9 | Fetch approvals (T-45, MN4006, slot 26), T-07/T-49, bf-failsafe `failsafe_delay` 15 vs 10 | small facts |
| 10 | Image approvals (bf-ports, aero-wing); PC back online | GPU images only |
| 11 | Off-site backups, second admin, A-040 live check, P8 sign-up test, voron's role | resilience |

D4 answered 7 Dec; D5 passed; D7 answered 8 Dec and finished 13 Dec.

## Proposals

Uncontroversial, taken into the queue now (`docs/NEXT-STEPS.md`):
1. Make the documents true (stale lines above; `i18n_report.py --write` for LANGUAGES).
2. Fix A-111 and A-114 in three languages; then the six low findings of 10 Dec.
3. The polarization diagram (A-120 leftover).
4. Week-3 content in the order of GAPS §3, one row per step, each content slot followed by its check and a
   Ukrainian row: slots 60, 61, 62 check, capstone uk, 63, 64, 65, eng-docs uk, 67 (66 folded in), 68, 69+72, 70,
   electronics uk, 73–74, 75, 76, 77 check, reliability uk, 78–79, 80, 81 (calculation and datasheets; SITL only
   where it can show something), navigation uk, 83, weekly report.
5. Rule: new content ships in three languages (each content row is followed by its translation row).
6. A weekly report for 8–13 Dec is missing; it goes into the first housekeeping row.

Need Alex (not applied):
- Drop slot 106 (superseded), slot 82 as a single row (replaced by per-module translation rows above), and the
  "apply" part of slots 99–100 without D3.
- Defer to the next cycle: 85–86 dependency map, 87 versioning, 93–94 CI split, 97–98 CI-built deploy (the gate
  covers the risk), 101 instructor design, the full 157-lesson audit, 108–109 buffers.
- Adopt OPTIMIZATION-PLAN items 9 and 3 (CLAUDE.md, check.sh) to cut per-step usage.
