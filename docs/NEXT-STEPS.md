# Next steps (rolling plan)

The working plan for the next hourly runs. **Every hourly run ends by rewriting this file** (Alex,
2026-12-04): it re-plans from what the run just found, from Alex's notes in `docs/PLAN-INBOX.md`, from the
audit register and CI, and from the backlog in `docs/DEV-PLAN-4W.md` (priority queue, then slot tables).
The next run executes the top row of the queue. The four-week plan stays the backlog and the record:
a finished step is still ticked there.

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

| # | Step | From | Why now |
|---|---|---|---|
| 1 | ArduPilot safety, second part: the 14 medium and 2 low findings (A-076), fixes as written in `docs/audit/reviews/2026-12-04-slot21-ardupilot-safety.md`; then tick slot 21 | slot 21 | half-done step stays on top |
| 2 | Lab safety sweep, PX4 and ROS 2 (19 modules); report saved to `docs/audit/reviews/`, critical and high fixed in the same run | slot 22 | |
| 3 | Lab safety sweep, companion computer (30 modules) | slot 23 | |
| 4 | Lab safety sweep, electronics, design, estimation, tools and math (34 modules) | slot 24 | |
| 5 | Numeric recommendations sweep in foundation, electronics and design: every rule-of-thumb number without a stated origin | slot 25 | |
| 6 | Lab safety, a fresh-eyes check of this week's safety edits: 10 random fixed rows from A-068…A-076 read in context by a new reviewer (wording consistent, numbers not contradicting the lesson's theory) | check step | content steps that change facts get a check step; two of the ArduPilot findings were contradictions with the lesson's own theory |

Then: slot 26 onward; Liu 2018 and Tattu sources when Alex can answer fetch prompts.

**Decision recorded (settings storage, Alex asked about IndexedDB):** signed in, settings, language, theme, progress, bookmarks and notes live in the account database and are applied on any device after login; a guest's settings and language live in the browser. The browser store stays `localStorage`, not IndexedDB: the theme and the language must be read synchronously before the first paint (IndexedDB is asynchronous and would flash the default theme), the data is a few hundred bytes, and both stores are cleared together when a visitor clears site data, so IndexedDB would not survive longer. Revisit only if guests ever need large offline data.

## Waiting for Alex

| Item | What Alex does | Unblocks |
|---|---|---|
| Server upkeep | run `tools/vps/install-upkeep.sh` once (applies migration 0009 too) | automatic migrations, nightly verified backups, health report |
| New Caddy headers | run `tools/vps/refresh-web.sh` | CORS only for the site, HSTS and framing protection live (A-038, A-039) |
| Live backend review | run `tools/vps/review-backend.sh`, send the output | queue P5 live part; Auth rate limits behind the proxy (A-037) |
| SMTP (the only thing that keeps sign-up closed) | 1. log in to Brevo (it asks for an SMS code: needs the phone); 2. SMTP & API → SMTP → generate an SMTP key; 3. on the server run `tools/vps/backend/set-smtp.sh` and paste the key there (never in chat); it sends a test mail | queue P8: `signupOpen: true`, sign-up, confirmation mail, password reset; matters more now that progress is shown only to signed-in users |

## Re-plan log

| When (UTC) | After | Change and reason |
|---|---|---|
| 2026-12-04 16:40 | slot 21, first part (ArduPilot safety) | 5 critical and 16 high findings fixed in 10 lessons (A-074, A-075): first AutoTune, first AUTO, first transition, heavy-lifter first flight and motor-cut test now carry conditions, heights, site radii and abort actions; all four failsafe stages before first flights. The 14 medium and 2 low (A-076) become row 1. A check step for this week's safety edits enters as row 6, because several findings contradicted numbers already in the lessons' theory. |
| 2026-12-04 15:30 | slot 20, second part | A-073 applied in 16 lessons (17 medium, 2 low): 30 m launch radius, AUTO TUNE exit, armed bench failsafe, operands restored in IPF, first VTOL transition, antenna before power on VTX, air units and modems, ELRS re-test after mode changes, VTX in the legal band. INAV and radio sweep closed, slot 20 ticked. ArduPilot sweep next; a placeholder second part follows it, because both earlier sweeps needed one. |
| 2026-12-04 14:40 | slot 20, first part (INAV and radio safety) | 2 critical and 10 high findings fixed in nine INAV lessons (A-071, A-072): preconditions and abort for the first RTH, hand-launch grip and disarm rule, switch test before radio-off failsafe, site distances for nav tests and missions. The 17 medium and 2 low (A-073) become row 1. The reviewer's full report is now kept in `docs/audit/reviews/` so the next run applies it without re-reviewing; later sweeps do the same. |
| 2026-12-04 13:30 | Betaflight safety, second part | A-070 applied (failsafe stages 1 and 3, PREARM and 30 m on 7″+, site rules in seven lessons, props checks); only the rates read-back script is left. Betaflight sweep closed (slot 19 ticked); the INAV and radio sweep is next. Lesson for the next sweeps: tuning labs are where safety text was missing, so the reviewer's brief now names them first. |
| 2026-12-04 12:40 | slot 19 (Betaflight safety sweep) | 3 critical (zero-throttle drops with no minimum height in two lessons; a tether weight a 7″ can lift) and 7 high (no props-off and no site/stop rules in the tuning labs) fixed in the same step, as the plan requires. The 13 medium findings become row 1 of the next run rather than waiting behind the other sweeps. |
| 2026-12-04 11:30 | slot 18 (batch C fixes) | A-062…A-067 fixed in both languages; the foundation section (19 pre-rule lessons) is now fully checked against primary sources. Lab safety sweeps move to the top; the last one enters as row 6. |
| 2026-12-04 10:40 | slot 17 (batch C check) | 2 high (PX4 disarm reasons wrong; scheduled replacement argued from a constant failure rate), 3 medium, 10 low registered (A-062…A-067). All three case studies hold against the SUST and AAIB reports. Fixes next; companion-computer sweep enters as row 6. |
| 2026-12-04 09:30 | slot 16 (batch B fixes) | A-058…A-061 fixed in both languages (FCC dates first). Only Liu 2018 and two Tattu figures stay unverified until Alex can answer fetch prompts. Queue moves up; PX4 and ROS 2 sweep enters as row 6. |
| 2026-12-04 08:40 | slot 15 (batch B check) | 1 high (FCC Covered List dates outdated: now 2028/2029), 2 medium, 11 low registered (A-058…A-061); the high one confirmed by a direct search of docs.fcc.gov. This week's f-power and f-safety edits checked and sound. Fixes go next while the evidence is fresh; ArduPilot safety sweep enters as row 6. |
| 2026-12-04 07:50 | batch A leftovers (out of turn, Alex) | Batch A closed: four lows fixed, the web-only sources fetched (Alex present to answer prompts) and seven citations corrected (A-057). Lesson for the queue: web-dependent checks go when Alex is likely awake; batch B's checker gets web access in the same run. Queue moves up; INAV sweep enters as row 6. |
| 2026-12-04 07:20 | account area, second pass | Done: section names in the page's language, tabs and picture picker checked at 360 px, wording about where progress lives, the stuck «Связываюсь с сервером…» after login cleared. No new findings, so the queue moves up and the first lab safety sweep enters as row 6. New standing rules from Alex: «автозапуск вне очереди» command, midnight audit with an email summary. |
| 2026-12-04 07:00 | guest mode on lessons; Alex's third round of notes | Done: a guest's lesson page has no bookmark, notes or «done» controls and says what an account gives (quiz and tasks stay usable, the result moves to the account at sign-in); account tabs on all four pages, folded rename, portraits only while choosing. The hub-polish step shrinks to what is left (labels' language, phone check, wording) and goes first; content checks follow unchanged. |
