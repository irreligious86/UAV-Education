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

| # | Step | From | Why now |
|---|---|---|---|
| 1 | Slot 59: six templates in `examples/capstone/` (requirements with the `trace_lab.py` columns, bill of materials, power budget with the `power_lab.py` branch table, wiring table, test protocol, technical report); the same files serve `eng-docs` | slot 59 | the capstone of slot 58 asks for them by name |
| 2 | Slot 60: end-to-end project, worked reference example, part 1 (requirements, architecture, component choice) around the `des-sizing` vehicle | slot 60 | |
| 3 | Slot 61: worked example, part 2 (three filled bench protocols, the filled compliance matrix, the project page) | slot 61 | |
| 4 | Slot 62: independent check of every number in the reference example; fix findings | slot 62 | a check step after the drafted example |
| 5 | Slot 63: new module `eng-docs`, part 1 (wiring schematic, block diagram, connection and pinout tables, bill of materials) | slot 63 | stage 8 of the new capstone points at it |
| 6 | Slot 64: `eng-docs`, part 2 (test protocol, fault log, technical report; the templates of slot 59 as its lab) | slot 64 | |

Then: slot 57 onward (week 3); more measure specs where criteria give single values (most remaining numeric criteria are multi-value calculations, better served by graders); the ROS 2 square nodes' field mode against SITL inside the course Docker image (needs DDS and SITL in one job; the FSM and source guards are tested in CI); Liu 2018 and Tattu sources, and four links (OpenCV calib3d 5.x → 4.x, QGC video settings Stable_V5.0 → master, FETtec spike-absorber article, WMO 35713 → community.wmo.int/volume-i1) when Alex can answer fetch prompts: each replacement must be opened before it goes in.

**Decision recorded (settings storage, Alex asked about IndexedDB):** signed in, settings, language, theme, progress, bookmarks and notes live in the account database and are applied on any device after login; a guest's settings and language live in the browser. The browser store stays `localStorage`, not IndexedDB: the theme and the language must be read synchronously before the first paint (IndexedDB is asynchronous and would flash the default theme), the data is a few hundred bytes, and both stores are cleared together when a visitor clears site data, so IndexedDB would not survive longer. Revisit only if guests ever need large offline data.

## Waiting for Alex

| Item | What Alex does | Unblocks |
|---|---|---|
| Rate limits per visitor (A-037) | run `tools/vps/refresh-web.sh` once more (one command, sudo password) | installs the new Caddy block and sets the Auth rate-limit header; until then one person guessing passwords could use up the login limit for everyone |
| Sign-up test | register a second address, open the confirmation mail (check spam), log in; try the password reset | confirms that mail works end to end for students |
| Decision D6 | choose who writes the private items of graded control tests and final exams (`docs/CONTROL-TESTS.md`, three options) | real graded banks; until then `scripts/make_exam_bank.py` builds public-only final exams (a timed review, `docs/FINAL-EXAMS.md`) |
| Sign-up on the phone | try registering again now that the form says what is wrong; if it still fails, send me the line it shows | closes the cause of the failed sign-up (docs/MULTIUSER-PLAN.md §15); the server's own view is unreadable as `sudev` (needs `systemd-journal`) |
| Adding a user | migrations 0014 and 0015 apply themselves within 10 minutes of the push; after that «Админка» → «Добавить пользователя» writes the roster row, and `tools/vps/backend/add-user.sh --invite --email … --username …` creates the account on the server | the mechanism Alex asked for (docs/MULTIUSER-PLAN.md §16) |

## Re-plan log

| When (UTC) | After | Change and reason |
|---|---|---|
| 2026-12-07 17:05 | slot 58 (end-to-end project, specification) | Written as the capstone `cap-end-to-end` in an elective group of its own, not as a lesson: every one of the sixteen stages already has a module that teaches it, so the capstone points at them and asks for the artifact instead of repeating them. Sixteen stages with the module and the artifact of each, ten deliverables, seven criteria, a six-row rubric; `render_capstone` learned to draw a stage table, and an elective capstone's tag stopped claiming it belongs to «трек 0». Reuses the acceptance package, the traceability matrix and the three verdicts of `eng-method-101` unchanged, and the `des-sizing` vehicle for the worked example of slot 60. Two stages lean on modules still in the plan (`eng-docs`, `el-bench-power`) and say so. `docs/END-TO-END-PROJECT.md`; 70 new strings translated to English. |
| 2026-12-07 16:45 | independent check of the invite mechanism and the sign-up fix | Ten findings (A-096 … A-105), all fixed in 0015 and `9777c53`. The privilege model held — the checker could not get a student or an admin near an invite, could not reach the frozen-row path from any client, found no secret and no XSS. What it broke was the other half: `stamp_invite` froze a used row against **every** UPDATE, and PostgreSQL's referential actions are UPDATEs, so deleting a cohort an invited student had joined, deleting that student, and deleting the profile that wrote any invite all failed — the last one made the superadmin undeletable. Also a `psql -c` injection in `add-user.sh` as the database superuser, an invitation link that landed where nothing asks for a password, a second run that wiped the row, the signing key on argv, and five smaller ones. 214 database tests (7 new), accounts e2e extended to the preview path. |
| 2026-12-07 15:50 | Alex: «механизм добавления пользователя средствами суперадмина» | An account can only be created by Auth, and its admin API needs the service_role key, which stays on the server — so the browser gets the half that can live in the database: `public.invites` (migration 0014) is the roster of who is expected (address, name, role, group), and the sign-up trigger consumes it; `tools/vps/backend/add-user.sh` does the other half on the server (`--invite` mails a link, `--password` creates the account outright, `--row-only` writes the row). The superadmin alone writes the roster, staff read it; an invite that hands out `admin` writes the audit log. 12 database tests, e2e case 14, docs §16. An independent check is running. |
| 2026-12-07 15:15 | Alex: sign-up failed on the phone with no message | Two faults: `gc-button` submits with `requestSubmit()`, which runs the browser's own validation and never fires `submit` when a field fails it — so the page's own messages were unreachable on **every** form, and on a phone the keyboard covers the browser's bubble; and the name field's `pattern` was case-sensitive while the iOS keyboard capitalises the first letter. Forms carry `novalidate` and the page says what is wrong itself; the name takes capitals and is lowercased as it is typed; `autocapitalize=none` everywhere; `humanError` translates the GoTrue answers; the register form says where the letter comes from. The exact line Alex saw is still unknown (`journalctl -u uav-auth` is unreadable as `sudev`). Committed with the lesson-hero trial (docs/LESSON-IMAGES.md) and a fix to `i18n_extract.py`, whose drop pass had removed working translations that `config-check.js` passes to its own helper — the browser test caught it. |
| 2026-12-07 13:40 | backend review follow-up (A-037) | Cause confirmed from the live review: Auth had no per-visitor key, so its limits were not applied per address. `learn.caddy` now sends the visitor's address in `X-Client-IP` (always overwritten; Cloudflare's header trusted only from Cloudflare's ranges), `refresh-web.sh` sets the Auth setting and fixes its `config enabled` count, `health.sh` prints the site version again. Route order checked with `caddy adapt` on the server (Caddy 2.6.2); a local Caddy could not be installed here, so behaviour under load is checked after Alex runs `refresh-web.sh`. A-037 stays open until then. |
| 2026-12-07 13:20 | Alex: photo changed on the phone did not show there | Cause: the service worker cached the accounts backend, which is on the site's origin: `/rest/v1/profiles` answers were served stale-while-revalidate, with `ignoreSearch` (one cached answer for any query). Fixed: the worker leaves `/rest|auth|storage|functions|realtime/v1` alone and drops such entries on activate; test `tests/py/test_sw_api_bypass.py`. Also at Alex's request: a "take a photo" button on touch devices (`capture="user"`), and the weekly plan review moved to the Sunday-to-Monday night. |
| 2026-12-07 13:45 | server session with Alex | Alex ran the three server scripts and `set-smtp.sh` (new SSH key for his desktop installed first, the four old keys kept). Migrations 0009–0013 applied, first backup test-restored, health OK, Caddy block current, SMTP login ok, public sign-up on; `signupOpen: true` on the site. Waiting list: those four rows removed, a sign-up test added. From the backend review, to do in the queue: Auth sees Cloudflare addresses instead of visitors (A-037), `config enabled: 2 (must be 1)` in refresh-web, empty `site at` in the health report, CORS answers a foreign origin with the site's own origin (harmless, check). |
| 2026-12-07 13:05 | slot 57 (gap analysis, by a Fable agent) | `docs/audit/GAPS.md`: 50 sub-topics of the week-3 brief mapped onto the lessons: 24 covered, 16 need a section, 10 go into two new modules (`eng-docs`, `el-bench-power`), cap of 4 not reached. Biggest gaps: no electronic-load or lab-supply lab and no thermal calculation; no test protocol, fault log or technical report; no fault tree, single point of failure or navigation error budget. Plan follows section 3: slot 71 merged into 68, slot 81 rescoped (SITL always reports HDOP 1.21 and RTK fixed), slot 60 reuses the `des-sizing` vehicle. Spot-checked by me: the brief file, the SITL claim in est-gnss. |
| 2026-12-07 12:40 | English second read (Alex: two steps out of turn, by Fable agents) | 12 lessons read line by line against the Russian by two agents, one after the other: 238 lines, guard 0 problems, publish green. Three meaning mismatches fixed, one of them an error in the Russian lesson (five quantities above a six-row table). Recorded in `docs/EN-STYLE.md`. |
| 2026-12-07 12:35 | measure specs, round 3 | Every one of the 71 fields now has its own `source`; `check_measure.py` requires it and that the fragment names a number within the field's limits (unit test). 16 fields added: six PX4 VTOL airspeeds, five starter-kit reference numbers in place of one self-computed difference, servo period, tuning-method plan, blocks p and two power values, gimbal angle. Labels: payload rows by letter, the RTH limit says hardware and SITL. EN and UK labels added; statuses and competencies e2e green. Check findings 5–7 closed. |
| 2026-12-07 11:25 | slot 56 (week 2 report) | `docs/reports/week-2.md`: slots 29–56 done about ten days ahead; what a student gained, the seven independent checks and their worst findings, tests, what waits for Alex, honest limits. Week 2 closed. Queue: the two check follow-ups first, then week 3 (slots 57–60). |
| 2026-12-07 10:20 | slot 55 (second step out of turn) | Week-2 check: answer positions 53 % at index 1, harmless where options are shuffled but the exam page did not shuffle: fixed (order fixed per attempt, e2e). Number parity: 50 flagged lines, all format artifacts. Measure specs reviewed by a fresh agent: 4 groups fixed (two limits that accepted the typical error, unsigned error fields, two edge limits, labels), 3 groups queued as row 2. Second read of 12 style-pass lessons queued as row 3. Slot 55 ticked. |
