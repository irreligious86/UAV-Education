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
| 1 | L1: English style and terminology pass over `foundation`, part 1 (6 lessons of 23), against the English primary sources, with the `en_style_guard.py` run after each batch | languages L1 | 37.9 spaced dashes per 100 lines against 2.6 after a pass: the worst section of the source language |
| 2 | L1: `foundation`, part 2 (6 lessons) | languages L1 | |
| 3 | L1: `foundation`, part 3 (6 lessons) | languages L1 | |
| 4 | L1: `foundation`, part 4 (5 lessons) + an independent check of the whole section by a fresh agent | languages L1 | a check step after a drafted batch |
| 5 | L2: `scripts/check_en_style.py` — a per-section ceiling on the dash density, wired into publish and CI | languages L2 | without it the passes of slots 53, 54 and L1 decay with every new lesson |
| 6 | L5: Ukrainian interface — the 25 remaining `ui` strings | languages L5 | the chrome of every page; one step, no dependency on D3 |

Then: L3 and L4 (English passes over the remaining 114 lessons, by dash density), L6 (1084 Ukrainian data
strings), then the engineering slots 60–65 (worked example, `eng-docs`). L7 and L8 (176 Ukrainian lessons, 3418
diagram strings) wait for D3: if the pipeline flips, Ukrainian is translated from English and re-hashing 176 files
is avoided. Also: more measure specs where criteria give single values (most remaining numeric criteria are multi-value calculations, better served by graders); the ROS 2 square nodes' field mode against SITL inside the course Docker image (needs DDS and SITL in one job; the FSM and source guards are tested in CI); Liu 2018 and Tattu sources, and four links (OpenCV calib3d 5.x → 4.x, QGC video settings Stable_V5.0 → master, FETtec spike-absorber article, WMO 35713 → community.wmo.int/volume-i1) when Alex can answer fetch prompts: each replacement must be opened before it goes in.

**Decision recorded (settings storage, Alex asked about IndexedDB):** signed in, settings, language, theme, progress, bookmarks and notes live in the account database and are applied on any device after login; a guest's settings and language live in the browser. The browser store stays `localStorage`, not IndexedDB: the theme and the language must be read synchronously before the first paint (IndexedDB is asynchronous and would flash the default theme), the data is a few hundred bytes, and both stores are cleared together when a visitor clears site data, so IndexedDB would not survive longer. Revisit only if guests ever need large offline data.

## Waiting for Alex

| Item | What Alex does | Unblocks |
|---|---|---|
| Rate limits per visitor (A-037) | run `tools/vps/refresh-web.sh` once more (one command, sudo password) | installs the new Caddy block and sets the Auth rate-limit header; until then one person guessing passwords could use up the login limit for everyone |
| Sign-up test | register a second address, open the confirmation mail (check spam), log in; try the password reset | confirms that mail works end to end for students |
| Decision D3 (languages) | answer whether the site root becomes English with Russian under `/ru/` (`docs/audit/LANGUAGES.md`) | decides whether the 176 Ukrainian lessons are translated once or twice; every URL on the live site changes |
| Decision D7 (Ukrainian) | confirm unfreezing Ukrainian: 117 stale lessons, 59 missing, 1084 data and 3418 diagram strings | the largest single piece of work left in the project |
| Decision D6 | choose who writes the private items of graded control tests and final exams (`docs/CONTROL-TESTS.md`, three options) | real graded banks; until then `scripts/make_exam_bank.py` builds public-only final exams (a timed review, `docs/FINAL-EXAMS.md`) |
| Sign-up on the phone | try registering again now that the form says what is wrong; if it still fails, send me the line it shows | closes the cause of the failed sign-up (docs/MULTIUSER-PLAN.md §15); the server's own view is unreadable as `sudev` (needs `systemd-journal`) |
| Adding a user | migrations 0014 and 0015 apply themselves within 10 minutes of the push; after that «Админка» → «Добавить пользователя» writes the roster row, and `tools/vps/backend/add-user.sh --invite --email … --username …` creates the account on the server | the mechanism Alex asked for (docs/MULTIUSER-PLAN.md §16) |

## Re-plan log

| When (UTC) | After | Change and reason |
|---|---|---|
| 2026-12-07 19:00 | Alex: scan the languages, language fixes first | `docs/audit/LANGUAGES.md` and `scripts/i18n_report.py`. English is complete and in sync (176/176, every bank, all three catalogs) but uneven: `foundation` sits at 37.9 spaced dashes per 100 lines against 2.6 in the two passed sections, 114 lessons are unpassed; calques 12 in 52000 lines and no Cyrillic leakage, so the fault is narrow and measurable. Ukrainian is not a second language but a notice: 0 of 176 lessons current, 117 stale, 59 missing, 1084 data and 3418 diagram strings untranslated. The queue now starts with the English passes and a guard that stops them decaying; the Ukrainian lessons wait for D3, because a flip to English as the source re-hashes all 176 files. D7 added: Alex's request unfreezes Ukrainian, which the decision of 27 November had frozen. |
| 2026-12-07 18:00 | slot 59 (capstone templates) | `examples/capstone/`: six files plus `check_package.py`. The table columns are the ones the lesson scripts already read (`trace_lab.py`, `power_lab.py`), so a student's own project is linted by code he has run before, and a test asserts the header lines still match the lesson. Writing the checker before the templates paid for itself: on its first run it found a requirement with no test and a payload converter rated 3.0 A against a 2.4 A peak — both in my own templates. 11 Python tests; the capstone page links the folder. |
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
