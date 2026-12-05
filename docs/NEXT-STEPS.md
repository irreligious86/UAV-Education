# Next steps (rolling plan)

The working plan for the next hourly runs. **Every hourly run ends by rewriting this file** (Alex,
2026-12-04): it re-plans from what the run just found, from Alex's notes in `docs/PLAN-INBOX.md`, from the
audit register and CI, and from the backlog in `docs/DEV-PLAN-4W.md` (priority queue, then slot tables).
The next run executes the top row of the queue. The four-week plan stays the backlog and the record:
a finished step is still ticked there.

**Rule (2026-12-05, from A-085/A-086):** a lab sentence that says what a script or node does on a real vehicle is checked against the code in `examples/` in the same run; abort clauses name only switches the lab assigns or points to.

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
| 1 | Slot 30: lab cards for the 23 foundation lessons (RU «Паспорт лабораторной», EN «Lab card», format `docs/LABS.md`), each field summarised from the lab itself, nothing invented; re-run `check_labs.py --report`; check one page in the browser | slot 30 | the card renders as a call-out (content_pipeline quoted blocks) |
| 2 | Slot 31: bring Betaflight labs to the standard | slot 31 | |
| 3 | Slot 32: bring INAV labs to the standard | slot 32 | |
| 4 | Slot 33: bring ArduPilot labs to the standard | slot 33 | |
| 5 | Slot 34: bring PX4 and ROS 2 labs to the standard | slot 34 | |
| 6 | Slot 35: bring companion labs to the standard | slot 35 | |

Then: slot 36 onward; the ROS 2 square nodes' field mode against SITL inside the course Docker image (needs DDS and SITL in one job; the FSM and source guards are tested in CI); Liu 2018 and Tattu sources, and four links (OpenCV calib3d 5.x → 4.x, QGC video settings Stable_V5.0 → master, FETtec spike-absorber article, WMO 35713 → community.wmo.int/volume-i1) when Alex can answer fetch prompts: each replacement must be opened before it goes in.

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
| 2026-12-05 10:30 | slot 29 (lab standard) | `docs/LABS.md`: eight fields in a lab card at the top of `## practice`; article template updated; `check_labs.py` in publish (warning mode) and `docs/audit/LAB-GAPS.md` baseline: 0/176 have a card, but 164 already have a self-check line, 158 step headings, 143 expected records, 123 safety rules to summarise. Quoted blocks now render as call-outs. Slot 29 ticked; foundation cards next. |
| 2026-12-05 09:50 | field scripts against SITL | New CI job `field-sitl` (ArduCopter published SITL binary, scripted pilot): `companion_field.py` refuses before handover, moves the vehicle at 0.99 m/s, the vehicle stops 3.9 s after the last setpoint with GUID_TIMEOUT 3 s; `follow_field.py` refuses at 10 m and with the wider fence, follows at 1.03 m/s peak, hands back with one LOITER; neither script armed, disarmed or changed the mode otherwise. All 16 checks pass. ROS 2 nodes in SITL stay in the backlog; week 2 (lab standard) next. |
| 2026-12-05 08:20 | six dead links | Web search shows aiag.org/FMEA and the Gens ace safety page still published (the GitHub runner was blocked, not the pages): kept. The other four have likely replacements, but opening a page now needs Alex's approval and he is away; by the rule "open each before replacing" they wait for him (listed under Then). Slot 26 stays partial; the SITL run of the field scripts moves up. |
| 2026-12-05 07:40 | slot 28 (week-1 report) | `docs/reports/week-1.md`: slots 1–28 done except six dead links, about five days ahead; what was checked, fixed and tested, what is still open. Dead links next, then the SITL run of the field scripts, then week 2 (lab standard). |
| 2026-12-05 07:20 | three runs out of turn (Alex) | Foundation lab safety sweep: 15 high, 19 medium, 3 low fixed (A-088), f-safety made consistent with its own 15/30 m rule; lab-safety coverage now 176/176. Slot 26: 66 PX4 references moved to v1.18 docs, `added` in 33 modules, link check run (7 dead replaced, 5 false alarms, 6 left as row 2). Slot 27: no open critical/high; `check_number_parity.py` found no RU/EN number mismatch in week-1 edits; slot 27 ticked. Week-1 report next. |
| 2026-12-05 06:30 | audit-log rows | 153 "lab safety only" rows; audit_status prints two coverage numbers (19/176 against all criteria, 153/176 lab sections). The 23 foundation lessons were never lab-safety swept: that sweep goes first. |
| 2026-12-05 05:30 | slot 25 (numeric sweep) | 38 lessons: 32 unsourced numbers, none wrong or unsafe; all given an origin or a course-guideline label in both languages, one internal contradiction fixed (A-087). Slot 25 ticked. Next: audit-log rows so coverage is honest, then slot 26 (PX4 links to v1.18). |
| 2026-12-05 04:30 | last field variant | `hold_s` in the field mode; px4-ros2 pass 3 runs the course node instead of a hand-edited circle node. A-086 follow-up closed: no lesson tells students to edit flight code before a real flight. A SITL run of all four field variants enters as row 6 (they are tested as logic and source only). Numeric sweep is next. |
| 2026-12-05 03:40 | Alex: language bounce; field variant for ap-companion | Language switch now moves the page at once and keeps the choice pending until the server confirms it (cause: a second profile load overwrote the unsaved choice); theme pushes after 200 ms; e2e test that fails on the old code. `companion_field.py` with 3 tests; ap-companion points to it. One field variant left (px4-ros2). |
| 2026-12-05 03:30 | out of turn (Alex), field variants continued | `OffboardFSM(field_mode=True)` plus `field` parameter and `~/start` service in both ROS 2 square nodes; 7 new tests in CI; ros2-px4 and ros2-app-arch now use the field mode instead of describing deletions. Two lessons with code inside the lesson (ap-companion, px4-ros2 circle) remain as row 1. The session was linked to Alex's computer, which cancelled the scheduled hourly reminders; re-arming waits for Alex's answer. |
| 2026-12-05 02:40 | field variant, first script | `follow_field.py` + `follow_core.py` with 7 tests in CI (including an AST check that the field script never arms, overrides sticks or writes parameters); per-vision-pipeline now points to it in both languages. The other three script-driven labs stay as row 1 (ROS 2 / PX4 / companion scripts need a ROS-free core to test in CI). |
| 2026-12-05 01:50 | targeted re-check (A-086) | All lessons checked for the two patterns: 7 high (lab text described follow, companion, offboard, ROS 2 square and Lua guard scripts as safer than the code: recorded targets, RC override taking the sticks, auto-land, a setpoint 5 m away, a node that arms by itself, a guard polygon at the SITL site), 6 medium and 4 low (abort switches not assigned), all fixed in both languages. New standing rule above. Follow-up row 6: field variants of the example scripts with tests, so lessons stop describing hand edits. |
