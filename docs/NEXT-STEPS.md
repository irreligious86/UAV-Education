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
| 1 | Example scripts made safe at the source: add a `--field` flag (or a separate `*_field.py`) to `sitl_follow.py`, `ap_dds_square.py`, the px4 offboard square and `oa_dijkstra_lab.py` that drops arm, takeoff, parameter writes and test manoeuvres, with a test, so lessons point to a real file instead of describing deletions | A-086 follow-up | seven lessons now tell students to edit scripts by hand before a real flight; a tested field variant removes that risk |
| 2 | Numeric recommendations sweep in foundation, electronics and design: every rule-of-thumb number without a stated origin | slot 25 | |
| 3 | Audit-log rows for the 160 lessons covered by the safety sweeps (coverage now reads 19/176), then the week-1 report `docs/reports/week-1.md` with a summary to Alex (slot 28, pulled forward) | audit 2026-12-04 | the coverage number misleads; week 1 is otherwise done |
| 4 | Slot 26 from the four-week plan (next open slot after the sweeps) | slot 26 | backlog |
| 5 | Slot 27 check: English/Russian parity of every week-1 safety fix (a script comparing the inserted sentences' numbers in both languages) | slot 27 | the sweeps inserted ~200 bilingual sentences by hand |
| 6 | Week-1 report (slot 28) if not already done with row 3; else slot 29 (lab standard) | slot 28/29 | backlog |

Then: slot 28 onward; Liu 2018 and Tattu sources when Alex can answer fetch prompts.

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
| 2026-12-05 01:50 | targeted re-check (A-086) | All lessons checked for the two patterns: 7 high (lab text described follow, companion, offboard, ROS 2 square and Lua guard scripts as safer than the code: recorded targets, RC override taking the sticks, auto-land, a setpoint 5 m away, a node that arms by itself, a guard polygon at the SITL site), 6 medium and 4 low (abort switches not assigned), all fixed in both languages. New standing rule above. Follow-up row 6: field variants of the example scripts with tests, so lessons stop describing hand edits. |
| 2026-12-05 00:40 | fresh-eyes check of the safety inserts | 12 random lessons of the 110 edited: RU/EN numbers matched everywhere, 7 lessons clean, no over-restriction; 1 high (the follow lab promised a script without arm and takeoff that still had both, and overwrote the fence) and 4 medium, all fixed (A-085). Two patterns (script-driven flights not checked against the script; aborts relying on a switch the lab never assigns) become a targeted re-check as row 1 (A-086) instead of trusting the other 98 lessons on those two points. |
| 2026-12-04 23:30 | slot 24, second part | A-084 applied in 17 lessons (19 medium, 2 low): `compassmot` on a clamped stand with glasses and a 10 s limit, smoke stopper and rated loads for current calibration, scope ground only to GND, thrust-stand ESC rated above the fuse, site radii and abort for every log and tuning flight, soldering fumes, antennas. All six lab safety sweeps closed (slots 19–24, about 160 lessons); slot 24 ticked. Next: the fresh-eyes check of the week's safety edits. |
| 2026-12-04 22:40 | slot 24, first part (electronics, design, estimation safety) | 5 critical and 10 high fixed in 10 lessons (A-082, A-083): props-on measurements now on a clamped stand with a guard, glasses, 2 s pulses and a disarm switch; battery charging and discharging supervised in a fireproof bag with a 60 °C cut-off; pack building per the spot-welding rules; site and abort for log flights and the first wing launch. The 21 medium/low (A-084) become row 1. A numbers-parity check of the bilingual safety inserts enters as row 6 (slot 27). |
| 2026-12-04 22:05 | midnight audit | Report in `docs/daily/2026-12-04.md`. 66 commits, slots 7–23 closed, about four and a half days ahead of the dated schedule, 0 open Critical/High. Fresh-eyes check moved ahead of the numeric sweep; audit-log rows for the swept lessons plus the week-1 report pulled forward as row 5 (the coverage metric reads 19/176 although 126 more lessons were reviewed). The four server/SMTP items still wait for Alex. |
| 2026-12-04 21:30 | slot 23, second part | A-081 applied in 15 lessons (15 medium, 1 low): site radii for camera, mapping, vision and payload flights; follow and tracking loops marked SITL-only; the mavlink-router TCP port that listens on every interface (any device on the Wi-Fi could command the vehicle) explained with the fix; props off when a Pi or ESP32 runs on the flight battery; a synthetic rangefinder never flown. Companion sweep closed, slot 23 ticked. Slot 24 sweep next; the midnight audit runs before the following hourly step. |
| 2026-12-04 20:40 | slot 23, first part (companion safety) | No critical findings; 7 high fixed in 7 lessons (A-080): code that arms (MAVLink example, multi-vehicle supervisor) is SITL-only, the MAVSDK mission and the follow lab now have the pilot arm and take off by hand with sized geofences, the CI field check runs all failsafe stages, shadow-GNSS and payload hovers have site and abort rules. The 16 medium/low (A-081) become row 1; slot 24 sweep and its second part follow. |
| 2026-12-04 19:30 | slot 22, second part | A-079 applied in 9 lessons: armed bench failsafe stage before the in-air test (px4-setup-scratch, px4-safety-return), step-back for manual K/D changes, SITL-only rule for the self-arming square node and agent-off replay, offboard-loss action before companion flights, inclusion fence and BendyRuler abort, antennas. The course safety standard (f-safety) no longer names `failure rc_signal off` for PX4 SITL; it points to the joystick-stop script already proven in px4-setup-scratch. PX4/ROS 2 sweep closed, slot 22 ticked; companion sweep next. |
| 2026-12-04 18:40 | slot 22, first part (PX4 and ROS 2 safety) | 2 critical and 13 high findings fixed in 9 lessons (A-077, A-078): first VTOL transition moved from 20 m (the default quad-chute altitude) to 60 m with a 200 m corridor; autotune, first Offboard and first companion-app flights carry conditions, site, geofence, offboard-loss action and abort; switch-first failsafe; the companion decision node no longer arms on boot. The 12 medium/low (A-079) become row 1, together with a check of the PX4 SITL RC-loss command the reviewer found inconsistent between f-safety and px4-setup-scratch. Companion sweep second part reserved as row 6. |
| 2026-12-04 17:30 | slot 21, second part | A-076 applied in 11 lessons (14 medium, 2 low): 15/30 m site radii instead of a 20 × 20 m site, payload release and fence-breach abort rules, motor-cut scenarios limited to SITL or a hexa/X8, first real flight of a Lua guard, battery-failsafe threshold restored after the test, antennas before power. ArduPilot sweep closed, slot 21 ticked. PX4 and ROS 2 next, with its second part reserved as row 6. |
| 2026-12-04 16:40 | slot 21, first part (ArduPilot safety) | 5 critical and 16 high findings fixed in 10 lessons (A-074, A-075): first AutoTune, first AUTO, first transition, heavy-lifter first flight and motor-cut test now carry conditions, heights, site radii and abort actions; all four failsafe stages before first flights. The 14 medium and 2 low (A-076) become row 1. A check step for this week's safety edits enters as row 6, because several findings contradicted numbers already in the lessons' theory. |
| 2026-12-04 15:30 | slot 20, second part | A-073 applied in 16 lessons (17 medium, 2 low): 30 m launch radius, AUTO TUNE exit, armed bench failsafe, operands restored in IPF, first VTOL transition, antenna before power on VTX, air units and modems, ELRS re-test after mode changes, VTX in the legal band. INAV and radio sweep closed, slot 20 ticked. ArduPilot sweep next; a placeholder second part follows it, because both earlier sweeps needed one. |
