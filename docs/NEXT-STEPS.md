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
| 1 | Targeted re-check (A-090), part B: the other 63 multi-stage lab cards (el-power-design el-redundancy el-wiring rf-antennas est-attitude est-gnss est-kalman nav-indoor nav-rtk nav-terrain diag-troubleshooting eng-method-101 f-electricity-101 f-esc-firmware f-fc-sensors f-frame-mech f-micro-whoop f-motors-esc f-physics f-power f-safety ops-field ops-maintenance ops-pilot-training inav-adjustments inav-cli-backup inav-geozones-landing inav-gps inav-intro inav-ipf inav-led-pinio-beeper inav-mc-tuning inav-mixer-vtol inav-osd-hd inav-sensors-extra inav-setup-scratch inav-setup-wing inav-telemetry-gcs inav-wing link-digital-video link-elrs link-protocols link-telemetry-radios link-vtx tx-lua-widgets math-prob-est px4-camera-gimbal px4-companion-jetson px4-console-params px4-control px4-hardware-peripherals px4-outputs-servos px4-rc-tuning px4-ros2 px4-safety-return px4-setup-scratch px4-setup-vtol ros2-app-arch ros2-ardupilot ros2-nav ros2-px4 data-python tools-gazebo); same brief and review format as part A (`docs/audit/reviews/2026-12-05-multistage-cards-a.md`); also decide the four single-stage cards whose Pass criteria omit the printed hardware acceptance (ap-notify, ap-osd-video, ap-outputs, bf-cli-automation) | A-089 | part A found the gap in 38 of 63 |
| 2 | A self-check line for the labs that lack one (bf-pid, inav-intro, inav-missions, emb-basics, per-tracking (inline only), el-battery-packs, and the lessons with only a reference block); numbered step headings for link-protocols, comp-intro, tools-overview, ap-intro, ap-ekf, ap-logs, ap-quadplane so every card can point to the same place | lab-card findings | the cards exposed them |
| 3 | Slot 39: progress statuses, design only (studied, performed, verified, credited): data model, migration of local progress, Supabase schema effect, written to `docs/` | slot 39 | |
| 4 | Slot 40: implement the four statuses; a lab is credited only from a grader result or entered pass criteria | slot 40 | |
| 5 | Slot 41: tests for the statuses (e2e, migration, export/import) | slot 41 | |
| 6 | Slot 42: block control tests, specification | slot 42 | |

Then: slot 43 onward (find-the-error items); the ROS 2 square nodes' field mode against SITL inside the course Docker image (needs DDS and SITL in one job; the FSM and source guards are tested in CI); Liu 2018 and Tattu sources, and four links (OpenCV calib3d 5.x → 4.x, QGC video settings Stable_V5.0 → master, FETtec spike-absorber article, WMO 35713 → community.wmo.int/volume-i1) when Alex can answer fetch prompts: each replacement must be opened before it goes in.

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
| 2026-12-05 19:50 | A-090 part A | 63 multi-stage cards checked: 38 with findings, 56 fixed (34 missing stage safety rules, 22 missing hardware acceptance), 25 clean. The pattern is common (60 %), so part B covers the remaining 63 before anything builds on the cards. |
| 2026-12-05 18:40 | slot 38 (spot check of lab cards) | 15 random cards: 10 of 30 clean, 16 fixed (5 high); no wrong numbers or stage labels, but multi-stage labs lost the other stages' safety rules and the hardware acceptance (A-089). Targeted re-check of all multi-stage labs first (A-090). Slot 38 ticked. |
| 2026-12-05 17:40 | plan slots 30–37 (lab cards for every section) and the first half of slot 38 (validator to error) | 34 cards for electronics, design, estimation, tools and math; every one of the 176 lessons now has a lab card in Russian and English. `check_labs.py` checks both languages and fails the build (CI too) on a missing or incomplete card. el-battery-packs and tools-overview join the slot 37 row. |
| 2026-12-05 16:40 | slot 35 (companion lab cards) | 30 cards, numbers checked; 142/176. emb-basics, per-tracking (inline self-check) and comp-intro (no step headings) join the slot 37 row. Last section group next, then the lab check becomes an error. |
| 2026-12-05 15:40 | slot 34 (PX4 and ROS 2 lab cards) | 19 cards, numbers checked, no meta-text; 112/176. Companion (30) next. |
| 2026-12-05 14:40 | slot 33 (ArduPilot lab cards) | 24 cards, numbers checked; two drafts carried meta-text about missing step headings, removed before insertion (brief tightened for the next sections). 93/176. PX4 and ROS 2 next. |
| 2026-12-05 13:40 | slot 32 (INAV and link lab cards) | 23 cards, numbers and code spans checked; 69/176. Two more labs without a self-check line (inav-intro, inav-missions) and one without numbered steps (link-protocols) join the slot 37 row. ArduPilot next. |
| 2026-12-05 12:30 | slot 31 (Betaflight lab cards) | 23 cards, numbers checked; 46/176 meet the standard. bf-pid has no self-check line (its card points to step 4); a step to add self-check lines where missing enters as row 6. INAV and link next. |
| 2026-12-05 11:40 | slot 30 (foundation lab cards) | 23 cards in RU and EN from the labs' own text, numbers checked by script (card vs lesson, RU vs EN); rendered and checked at 1280/360 px. 23/176 meet the standard. Same pipeline for Betaflight next. |
| 2026-12-05 10:30 | slot 29 (lab standard) | `docs/LABS.md`: eight fields in a lab card at the top of `## practice`; article template updated; `check_labs.py` in publish (warning mode) and `docs/audit/LAB-GAPS.md` baseline: 0/176 have a card, but 164 already have a self-check line, 158 step headings, 143 expected records, 123 safety rules to summarise. Quoted blocks now render as call-outs. Slot 29 ticked; foundation cards next. |
| 2026-12-05 09:50 | field scripts against SITL | New CI job `field-sitl` (ArduCopter published SITL binary, scripted pilot): `companion_field.py` refuses before handover, moves the vehicle at 0.99 m/s, the vehicle stops 3.9 s after the last setpoint with GUID_TIMEOUT 3 s; `follow_field.py` refuses at 10 m and with the wider fence, follows at 1.03 m/s peak, hands back with one LOITER; neither script armed, disarmed or changed the mode otherwise. All 16 checks pass. ROS 2 nodes in SITL stay in the backlog; week 2 (lab standard) next. |
| 2026-12-05 08:20 | six dead links | Web search shows aiag.org/FMEA and the Gens ace safety page still published (the GitHub runner was blocked, not the pages): kept. The other four have likely replacements, but opening a page now needs Alex's approval and he is away; by the rule "open each before replacing" they wait for him (listed under Then). Slot 26 stays partial; the SITL run of the field scripts moves up. |
