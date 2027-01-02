# Plan

**The single current plan of the project.** Written 24 December 2026 from a whole-course analysis, revised
31 December 2026 on `main` @ `0b729d747`; it replaces the plan of 22 December (`archive/plans-2026-12/PLAN-2026-12-22.md`). The work is cut into
numbered steps. One step is one pull request of about one hour. One session does up to three steps in a row with one
reviewer. A session that knows nothing about the project takes the next steps from this file and finishes them. Findings live in
`docs/audit/REGISTER.md`; this file orders the work. If another document disagrees with this one about what to do
next, this one wins.

## 1. Where the course stands (31 Dec 2026, `main` @ `0b729d747`)

| What | Number |
|---|---|
| Lessons, quizzes and lab cards in RU, UK, EN | 191 of 191 |
| Fact audit | 131 of 191. Of the other 60, four are finished and wait to be landed (step S009), 56 are not started |
| Register | 370 findings; 31 not closed: 8 medium, 23 low |
| Numeric task banks | 146 lessons have one, 45 do not; 12 of them need one |
| Practice blocks explained for a beginner | about 80–90 % (script plus a sample read by eye) |
| Lessons outside every firmware path | 25 |
| Labs confirmed on real hardware | no record in the repository |

**The most important result of the analysis.** Texts already on the site contain aborts that do not abort and
failsafe settings that are dangerous as written: INAV wing launch and return to home, Betaflight up to 4.5.3 built without
GPS, indoor flight on ArduPilot. The wing sentence was added by an earlier safety review that never looked into the
firmware. So stage 1 fixes the known cases and then checks every abort in the course against the source. All of
this was read in firmware source; nothing was flown and most of it was not run in a simulator.

## 2. How one run works

**Which step.** On a fresh clone (not a worktree): `git submodule update --init`, read this section, then the step.
Take the first step in section 3 whose box is `[ ]`, whose "After" steps are all `[x]` on `main`, and whose id is in
no open pull request title.

**Claim it.** The first commit ticks the box of the step in this file; push it at once and open a draft pull request titled
`[S0NN] WIP <title>`. That is the claim: nobody else takes the step. An open `WIP` with no push for two hours is
abandoned: finish it before taking a new step. A title with `STUCK` is left alone until the owner has answered.

```
git fetch origin main && git show origin/main:docs/PLAN.md | grep -nE '^#### \[( |x)\]'
gh api 'repos/irreligious86/uav-education/pulls?state=open&per_page=50' --jq '.[]|[.number,.draft,.title]|@tsv'
```

**What to read.** The step, its prepared step file if the session has one (evidence and ready wording: check the quoted
source line, then apply), the section of the prep note it names, the lesson, the source at the pinned tag. Do not
read the whole register (62 000 tokens): `grep -n '<lesson id>' docs/audit/REGISTER.md`. The prep notes in
`docs/audit/prep/2026-12-24/` are leads: CONFIRMED was seen in the source, SUSPECT was not. Where a note and a step disagree, the step wins. Line numbers are of
`d6b37a11` and shift.

The lab-card JSON in `docs/audit/lab-cards/` are old drafts and are not applied again (`docs/LABS.md`): edit the card in the
lesson. ArduPilot acts on the mode switch only when its position changes, so "switch to LOITER" does nothing when the
switch already stands there; look for it in every abort.

**Procedure AUDIT** (one lesson)

1. Read the English lesson. Check every number, parameter, default, range, unit, command and link against the primary source at the tag the lesson pins, or against a datasheet.
2. Safety: distances and heights as in `f-safety`, props, failsafe tested before flight, legal limits. For every abort: does the firmware leave that state on that action? Prove it with a source line.
3. Look for contradictions with neighbouring lessons (`grep` the parameter through `i18n/en/content`).
4. Run every script and compare with the printed output. Simulator labs: use the toolkit from step S022. What was not run is written down as not run.
5. Read the practice as a student with no development background: what is this file, why, where to create or download it, what to install, how to run it, how to read the output, what to do next. For CLI and parameter blocks: which window. Recompute the quiz and the tasks.
6. An error found is searched for in all lessons and fixed everywhere, in RU, UK and EN, in the same pull request.

*AUDIT done criteria:* an audit log row that says what was checked, run and not run; every finding is `fixed`, or `open`
with a reason; the checks below are green; the number of changed lines is equal in the three languages.

**Before the pull request.** English first, then RU and UK. Then:

```
python3 scripts/stamp_lesson_hash.py <id>        # quizzes and tasks: scripts/stamp_bank_hash.py <lang> <file>
python3 scripts/check_i18n.py && python3 scripts/check_number_parity.py --since origin/main
python3 scripts/publish.py && python3 scripts/audit_status.py
python3 -m pytest -q tests/py && node --test tests/js/*.test.js
```

New finding ids carry the step number, so that parallel pull requests cannot collide: step S023 uses A-102301, A-102302 and
so on. A `fixed` row names a commit, so commit the lesson first and the register second. When the work is ready, take `WIP`
out of the title and mark the pull request ready. The body says what was checked, what was run, what was not.

**Review.** One fresh reviewer that did not write the change. It gets the pull request number, the exact SHA, the step
text and the source links, and not the author's reasoning. It reads the diff without the generated files (command
below), opens the primary source for every changed number and every safety line, and answers PASS or CHANGES NEEDED for that SHA. "Strong" in
the step means the strongest model the owner allows reviews. At most two rounds. If `main` moved after a PASS and the changed source
files are byte-equal, a reviewer confirms the new SHA from that comparison alone and does not read again.

```
GEN="index.html m ref pages api quiz cap path tasks projects curriculum files sw.js manifest.webmanifest assets/diagrams assets/i18n $(python3 scripts/i18n.py --dirs)"
git diff origin/main...<sha> -- . $(printf ':!%s ' $GEN)
```

**Merge.** `gh api -X PUT repos/irreligious86/uav-education/pulls/<n>/merge -f merge_method=merge -f sha=<sha>`, only
with PASS on that SHA and green CI. Who allows it:

| "Merge" in the step | Meaning |
|---|---|
| `auto` | facts, translations, links, explanations, added warnings, notes: after PASS and green CI, no question |
| `strict` | safety text that only gets stricter or loses a false promise: after PASS and green CI, no question. The reviewer confirms that no limit, check or working way out became weaker. Code, a new exercise and any loosened limit in the same step go into a second pull request, class `word` |
| `audit` | as `auto` and `strict`; code or a loosened limit goes into a second pull request, class `word` |
| `word` | code, workflows, platform, new material, anything that loosens a limit: the owner's own word for this pull request |

**When it does not go to plan**

| Case | What to do |
|---|---|
| The hour is over and the step is not | push, keep `WIP` in the title, write in the body what is done and what is next, and add the line "free to take"; the next run continues it |
| CHANGES NEEDED twice, or the same step fails in two runs | change `WIP` to `STUCK` in the title, write the reason in the body, tell the owner in one line; the next run takes the next independent step |
| Waiting for the owner's word | the pull request stays open and does not hold up the next run; steps that touch the same lessons wait |
| Three pull requests wait for his word | take only steps marked `auto`, `strict` or `audit`; if there are none, end the run without starting anything |
| `main` moved and the branch conflicts | merge `main` locally, keep register rows of both sides, never hand-merge generated files: rebuild them |
| A source or a site is blocked | try the raw file on GitHub at the tag; otherwise write "not verified" in the log row and go on |
| A new danger to people | tell the owner at once; add its fix as a lettered step (`S012a`) right after the current one |
| The step is wrong or too large | do the part that is right, correct the step here in the same pull request; new steps get a letter (`S031a`), numbers never change |

**What keeps it cheap.** Cut a branch from fresh `main`. Only while the CI of the previous step runs may the next
branch start from its head, and only if that pull request needs no word: a branch that waits for the owner is never a base. A fresh session for every one to three steps: an old one pays for
its whole history on each wake. One helper, the reviewer. Wait for CI in one shell loop, not by asking again and
again. No second audit of what the register already covers. Bulk work on the cheaper model, reviews marked strong
on the strongest one.

## 3. Steps

Files are given by lesson id: English in `i18n/en/content/`, Russian in `content/`, Ukrainian in `i18n/uk/content/`,
each under its section folder (`git ls-files | grep <id>`). Size: S up to 45 minutes, M about an hour, L two hours. "Prep" is the folder `docs/audit/prep/2026-12-24/`.

| Stage | Steps | Ends when |
|---|---|---|
| 1. Live dangers first | S001 to S025 (25) | no known danger is live, every abort in the course is checked against the firmware, the simulator toolkit works |
| 2. Audit, high risk | S026 to S055 (30) | every lesson with propellers, flight parameters or code for a real vehicle has a full audit |
| 3. The student's first weeks | S056 to S072 (17) | a beginner on Windows without an aircraft gets through the first ten steps; the paths are in order |
| 4. Audit, the rest | S073 to S102 (30) | 191 of 191 lessons audited |
| 5. Code, tasks, exams, platform | S103 to S122 (20) | no open medium finding; everything the tag needs except the review |
| 6. Readiness and v1.0 | S123 to S126 (4) | section 7 holds, tag on `main` |

### Stage 1. Live dangers first

#### [x] S001 · INAV wing: an abort that really stops the launch and RTH

- **Do:** Replace the abort wording. Sticks first: MANUAL and the throttle stick are ignored while NAV LAUNCH runs; only a roll or pitch stick past `nav_fw_launch_land_abort_deadband` ends it. The abort is therefore throttle to zero and roll or pitch past half travel together (roll toward level, in a dive pull back), then MANUAL, which takes over at once; disarm is the last resort. Two more places of the same class: in `inav-geozones-landing` MANUAL does not end a geozone action while the mode switch still holds ANGLE, HORIZON, CRUISE or COURSE HOLD (7 places; the way out is a switch position with none of them); and in the hand, moving roll or pitch past `nav_fw_launch_land_abort_deadband` with the throttle low cancels the launch mode without a word, so raising the throttle then starts the prop. RTH from the switch: take the switch out of RTH, then MANUAL. RTH from failsafe (switch or lost radio): signal back or switch off, and then a roll, pitch or yaw stick past `failsafe_stick_threshold`, otherwise the wing stays in RTH. Second pull request, `word`: the prop-off bench check of the launch abort in `inav-setup-wing` B7, and the sentence that the throttle must be raised for the throw to be detected. In `inav-geozones-landing` the same phrase, and the claim that MANUAL cancels a landing: false while the RTH switch is on.
- **Files:** `inav-setup-wing`, `inav-wing`, `inav-geozones-landing`, `content/pages/setup-cards.html` and its copies in `i18n/`
- **Read first:** prep `inav.md` section 0, D1 and D2 (source lines and ready wording); INAV tag 9.1.0 `navigation_fw_launch.c`, `navigation.c` `selectNavEventFromBoxModeInput()`, `fc_core.c`, `flight/failsafe.c` (`FAILSAFE_RETURN_TO_HOME`)
- **Done when:** in RU, UK and EN no text offers MANUAL or zero throttle alone as the way out of a launch, or MANUAL alone as the way out of RTH; the wording quotes `nav_fw_launch_land_abort_deadband`; new register rows are `fixed`
- **After:** — · **Merge:** strict · **Review:** strong · **Size:** M

#### [x] S002 · Betaflight up to 4.5.3 built without GPS: failsafe that hangs the board

- **Do:** Firmware up to and including 4.5.3 (4.3.2, 4.4.3 and 4.5.0 to 4.5.3 have the same code; 4.5.4 has the guard). A lost radio and the FAILSAFE switch both trigger it. If the simulator toolkit is there, reproduce it: `set failsafe_procedure = GPS-RESCUE`, arm, raise the throttle above `min_check`, stop the RC stream; expect the board to stop answering while armed. With the throttle never raised it just disarms and the test looks fine, so the student's bench test (props off) must raise it too. Then add to the lab: after any build without GPS and **after** restoring `diff all` (the old diff puts GPS-RESCUE back) set `failsafe_procedure = DROP` or AUTO-LAND, read it back, repeat the bench failsafe test, prefer 4.5.4 or newer (the course uses 4.5.5). One sentence each in the other two lessons and in stage 3 of `f-safety`.
- **Files:** `bf-custom`, `bf-cli-automation`, `bf-failsafe`, `f-safety`
- **Read first:** prep `engineer-designer.md` section 0 item 1; Betaflight tag 4.5.3 `flight/failsafe.c`, `config/config.c`; build line in `bf-cli-automation`; arming over MSP in `bf-setup-scratch`
- **Done when:** the SITL run (or an honest "from source, not run") is written in the register row; `bf-custom` has the step before the first flight in three languages
- **After:** — · **Merge:** strict · **Review:** strong · **Size:** M

#### [x] S003 · Indoor flight: failsafe that does not climb into the ceiling

- **Do:** Before the first indoor flight: `FS_THR_ENABLE = 3` (Land), battery failsafe actions Land, no RTL / SmartRTL / Auto on a switch. The bench test with props off proves only the receiver and the trigger: at zero throttle Copter disarms, whatever the setting; the action is read back from the parameter and shown in SITL. The abort for mocap or VIO height is Stabilize, not AltHold. Correct the table that gives a rangefinder as primary EKF height for precision landing and forest. Link the indoor rule from `ap-safety-fs`. `per-visual-nav` has the same two holes. On 4.7.3 a missing origin no longer stops the arming in Loiter, so it is not a guard.
- **Files:** `nav-indoor`, `est-alt-sources`, `est-kalman`, `ap-safety-fs`, `per-visual-nav`
- **Read first:** prep `autonomy-estimation.md` section 0, D1 and D5, and the `nav-indoor` part of section 2; tag Copter-4.7.3 `ArduCopter/Parameters.cpp`, `mode_rtl.cpp`, `system.cpp`
- **Done when:** both lessons name the failsafe settings before the first takeoff; the POSZ table agrees with the lesson's own quiz; three languages; register rows
- **After:** — · **Merge:** strict · **Review:** strong · **Size:** M

#### [x] S004 · INAV multirotor: a switch with a way out, and failsafe throttle

- **Do:** `inav-intro`: copy the switch layout of `inav-setup-scratch` (low position = no navigation mode). `inav-gps`, `inav-setup-scratch`: say that `failsafe_throttle` is 1000 (motors at zero) by default and that without an altitude estimate the copter then falls; how to choose a value (it belongs to the battery profile). `inav-setup-scratch` step 10 and card: after the radio-off test the mode switch alone does not end failsafe RTH, a stick movement is needed. `inav-missions`, `inav-sensors-extra`: the full distance rule (15 m; 30 m for 7 inch and larger, X8 and any wing).
- **Files:** `inav-intro`, `inav-gps`, `inav-setup-scratch`, `inav-missions`, `inav-sensors-extra`
- **Read first:** prep `inav.md` D3, section 2 `inav-gps`, section 3
- **Done when:** ANGLE is reachable from the same switch in `inav-intro`; the default 1000 and its effect are named in both lessons; three languages; register rows
- **After:** — · **Merge:** strict · **Review:** strong · **Size:** M

#### [x] S005 · ArduPilot Lua and in-flight tuning: three false safety nets

- **Do:** `ap-lua`: `revert_param.lua` does not undo an active `TUNE` knob (the knob rewrites the value 3 times a second), the abort is the knob to the middle (`TUNE = 0` in flight freezes the last value); motor cut in the field only on an octocopter or X8; until the script is changed the text says how to stop it (`RCx_OPTION = 316` high). Second pull request, `word`: `esc_temp_guard.lua` acts once per arming and leaves the mode switch to the pilot, and a new `PARAM_KEY` in the inline `fault_inject.lua` only: the key of `examples/lua-protection` holds settings of real vehicles. The first guard flight: "switch to LOITER" does nothing when the switch already stands on LOITER, because ArduPilot acts only on a change of the switch. `ap-aux-tune`: follow `ap-tuning` (5–10 m, steps up to 10 %).
- **Files:** `ap-lua`, `ap-aux-tune`
- **Read first:** prep `autonomy-estimation.md` section 0, D2, D3, D4, D8
- **Done when:** the texts agree with `ap-tuning` and `ap-heavy`; `examples/` is untouched; the changed inline script loads in SITL or the PR says it was not run
- **After:** — · **Merge:** strict · **Review:** strong · **Size:** M

#### [x] S006 · Airplane test flights: stall and CG tests that prove something

- **Do:** `aero-wing`: the stall test not on the first flight and at 100 m; with `TKOFF_THR_MINACC = 0` the prop can start in the hand (link `ap-setup-plane`). `aero-wing` and `aero-stability`: the dive test for the CG only in MANUAL, because FBWA levels the wing itself, and only for a pilot who already flies and lands in MANUAL, everybody else skips it; the acceptance criterion changes with it; failsafe and geofence line in the first-flight card of `aero-stability` (`FENCE_TYPE` 3, `FENCE_ALT_MAX` 120: the default ceiling is the test height; a fence RTL refuses mode changes until the breach is over, so the fence needs its own switch); `STALL_PREVENTION` limits only the bank; quiz question 4 of `aero-wing` repeats the FBWA claim; its self-contradiction on the aft CG.
- **Files:** `aero-wing`, `aero-stability`
- **Read first:** prep `autonomy-estimation.md` D6 and D7; prep `engineer-designer.md` section 2 `aero-stability`; tag Plane-4.7.3 `mode_fbwa.cpp`, `takeoff.cpp`
- **Done when:** no CG test in FBWA is left in the course (`grep -ri 'dive test'`); heights agree in both lessons; three languages; register rows
- **After:** — · **Merge:** strict · **Review:** strong · **Size:** M

#### [x] S007 · comp-mavlink: a script that says "failed" while the vehicle arms, and its audit

- **Do:** The helper must match the ACK to the command it sent, print the result, and listen a little longer after a refusal, because Copter sends the reason after the ACK. A refused arm answers `Arm:`, not `PreArm:`: correct the pass criterion. Then finish the full audit of this short lesson (procedure AUDIT).
- **Files:** `comp-mavlink`
- **Read first:** prep `engineer-designer.md` section 0 item 2, section 2
- **Done when:** the script runs against SITL, or against a stub that acknowledges everything, and prints what the lesson shows; audit log row
- **After:** — · **Merge:** word · **Review:** strong · **Size:** M

#### [x] S008 · mav-multi-vehicle: stop with BRAKE, repeat a lost command, and its audit

- **Do:** LOITER from a script with no pilot descends: use BRAKE, as `per-tracking` does. One lost packet must not leave a vehicle without commands. The supervisor must skip vehicles on the ground (it fires there and is then used up), and at half the threshold the second vehicle stops too. Then finish the full audit (procedure AUDIT).
- **Files:** `mav-multi-vehicle`
- **Read first:** prep `engineer-designer.md` section 0 item 3, section 2
- **Done when:** the supervisor uses BRAKE and repeats a command that got no ACK, shown against SITL or a stub; the lesson agrees with `per-tracking`; audit log row
- **After:** — · **Merge:** word · **Review:** strong · **Size:** M

#### [x] S009 · Land four finished audits and the safer blind flight in bf-rates-rc

- **Do:** The audits of these four lessons are done and wait as a patch; the content is short: live links to betaflight.com in `bf-rates-rc` (A-434), register rows A-434 and A-435, four audit log rows. The lesson part of the patch applies, the register part does not: type the rows by hand, with your own commit in the A-434 status, and stamp the hashes after all edits. Then close A-435: 30 m clear, 15 m up for rolls, flips and stabs, ANGLE on a switch, and "position 1" is not a safe state in the blind test. The same rule in `data-python` (5 m) and `bf-adjustments` (10 m).
- **Files:** `bf-rates-rc`, `data-python`, `bf-adjustments`, register
- **Read first:** prep `inav.md` section 3, A-435 (ready wording in three languages); prep `four-audits.patch` (made on `49b487f6`; its register context moved)
- **Done when:** `audit_status.py` counts all four lessons; flips, rolls and stabs start from 15 m everywhere in the course; three languages
- **After:** — · **Merge:** strict · **Review:** strong · **Size:** M

#### [x] S010 · Make every later step cheaper: register merge, faster CI, no flaky downloads

- **Do:** `.gitattributes`: `docs/audit/REGISTER.md merge=union`. `ci.yml`: skip the browser end-to-end step on pull requests that touch no UI code, scripts, tests, database or workflow; always run it on `main`. `field-sitl.yml`: curl retries and `copter.parm` pinned to a release tag. `build_site.py`: the invalid escape warnings.
- **Files:** `.gitattributes`, `.github/workflows/ci.yml`, `.github/workflows/field-sitl.yml`, `scripts/build_site.py`, `CONTRIBUTING.md`
- **Read first:** prep `platform.md` sections 2 and 3, steps P2, P3, P4
- **Done when:** two test branches that both append a register row merge locally without a conflict; the next content-only pull request shows CI under 4 minutes (this one touches a workflow, so note it as open in the body); row A-023 names this change; `python3 -W error -m py_compile scripts/build_site.py` passes and `sw.js` does not change
- **After:** — · **Merge:** word · **Review:** normal · **Size:** M

#### [x] S011 · Close what is already done: stale quiz hash and old register rows

- **Do:** Stamp the quiz `bf-modes-osd` (RU, UK; texts already match). Close A-003, A-005, A-027 with the commits that fixed them, A-028 as accepted or by moving the old COURSE-PLAN stages to the archive.
- **Files:** quiz bank, register, `docs/`
- **Read first:** prep `platform.md` sections 7 and 8 (tested commands)
- **Done when:** `check_i18n` shows 338/338 banks for ru and uk; `audit_status.py` has no `planned` row for these ids
- **After:** — · **Merge:** auto · **Review:** normal · **Size:** S

#### [x] S012 · Safety lesson before the first hover in every path

- **Do:** In `data/curriculum.json` move `f-safety` and `f-regulations` to the front of the four firmware paths: today labs of steps 1 to 8 ask for hovers and motor spins, and the safety lesson is step 9 or 10. Nothing else moves here.
- **Files:** `data/curriculum.json`
- **Read first:** prep `student-path.md` box at the top and section 3
- **Done when:** in every path no lesson with a hover, a motor spin or a battery load test stands before `f-safety`; tests and `publish.py` green
- **After:** — · **Merge:** word · **Review:** normal · **Size:** S

#### [x] S013 · Do the aborts abort? Betaflight: setup and failsafe

- **Do:** The wing error came from a safety review that never checked the abort in the firmware. List every abort, "switch to" and "finger on" in the practice sections and lab cards (in the lesson files) of `bf-setup-scratch`, `bf-failsafe`, `bf-arming-safety`, `bf-gps-setup`, `bf-features-tour`, `bf-led-buzzer`, `bf-adjustments`, `bf-servos-pwm`; for each: which mode or switch, from which state, does the firmware leave that state. Fix the false ones. In `bf-features-tour` and `bf-led-buzzer` add: the `aux` and `adjrange` lines overwrite your own slots (ARM included), run `diff all` first.
- **Files:** `bf-setup-scratch`, `bf-failsafe`, `bf-arming-safety`, `bf-gps-setup`, `bf-features-tour`, `bf-led-buzzer`, `bf-adjustments`, `bf-servos-pwm`
- **Read first:** prep `inav.md` section 3 (A-435); prep `student-path.md` box at the top; tags Betaflight 2025.12.5 and 4.5.3
- **Done when:** the table is committed as `docs/audit/prep/2026-12-24/aborts-betaflight-1.md` with a source line per row ("bench, power off" is enough where no firmware is involved); no row is false and unfixed
- **After:** S009 · **Merge:** strict · **Review:** strong · **Size:** M

#### [x] S014 · Do the aborts abort? Betaflight: tuning and the rest

- **Do:** The wing error came from a safety review that never checked the abort in the firmware. List every abort, "switch to" and "finger on" in the practice sections and lab cards (in the lesson files) of the other lessons of `content/betaflight`; for each: which mode or switch, from which state, does the firmware leave that state. Fix the false ones.
- **Files:** the other lessons of `content/betaflight`
- **Read first:** prep `inav.md` section 3 (A-435); prep `student-path.md` box at the top; tags Betaflight 2025.12.5 and 4.5.3
- **Done when:** the table is committed as `docs/audit/prep/2026-12-24/aborts-betaflight-2.md` with a source line per row ("bench, power off" is enough where no firmware is involved); no row is false and unfixed
- **After:** S009 · **Merge:** strict · **Review:** strong · **Size:** M

#### [x] S015 · Do the aborts abort? INAV and wing design

- **Do:** The wing error came from a safety review that never checked the abort in the firmware. List every abort, "switch to" and "finger on" in the practice sections and lab cards (in the lesson files) of `content/inav` and `content/design`; for each: which mode or switch, from which state, does the firmware leave that state. Fix the false ones.
- **Files:** `content/inav` and `content/design`
- **Read first:** prep `inav.md` section 0; tag INAV 9.1.0 (`content/design` flies ArduPilot: Plane-4.7.3 and Copter-4.7.3)
- **Done when:** the table is committed as `docs/audit/prep/2026-12-24/aborts-inav.md` with a source line per row ("bench, power off" is enough where no firmware is involved); no row is false and unfixed
- **After:** S001, S004, S006 · **Merge:** strict · **Review:** strong · **Size:** M

#### [x] S016 · Do the aborts abort? ArduPilot: setup, failsafe, simulator

- **Do:** The wing error came from a safety review that never checked the abort in the firmware. List every abort, "switch to" and "finger on" in the practice sections and lab cards (in the lesson files) of `ap-setup-scratch`, `ap-setup-plane`, `ap-safety-fs`, `ap-sitl`, `ap-companion`, `ap-heavy`, `ap-quick-prearm`, `ap-intro`, `ap-payload`; for each: which mode or switch, from which state, does the firmware leave that state. Fix the false ones.
- **Files:** `ap-setup-scratch`, `ap-setup-plane`, `ap-safety-fs`, `ap-sitl`, `ap-companion`, `ap-heavy`, `ap-quick-prearm`, `ap-intro`, `ap-payload`
- **Read first:** prep `autonomy-estimation.md` section 0; tag Copter-4.7.3
- **Done when:** the table is committed as `docs/audit/prep/2026-12-24/aborts-ardupilot-1.md` with a source line per row ("bench, power off" is enough where no firmware is involved); no row is false and unfixed
- **After:** — · **Merge:** strict · **Review:** strong · **Size:** M

#### [x] S017 · Do the aborts abort? ArduPilot: tuning, VTOL, Lua

- **Do:** The wing error came from a safety review that never checked the abort in the firmware. List every abort, "switch to" and "finger on" in the practice sections and lab cards (in the lesson files) of the other lessons of `content/ardupilot`; for each: which mode or switch, from which state, does the firmware leave that state. Fix the false ones. Typical traps: a script that forces its mode again, a switch that failsafe overrides.
- **Files:** the other lessons of `content/ardupilot`
- **Read first:** prep `autonomy-estimation.md` section 0; tag Copter-4.7.3
- **Done when:** the table is committed as `docs/audit/prep/2026-12-24/aborts-ardupilot-2.md` with a source line per row ("bench, power off" is enough where no firmware is involved); no row is false and unfixed
- **After:** S005 · **Merge:** strict · **Review:** strong · **Size:** M

#### [x] S018 · Do the aborts abort? PX4 and ROS 2

- **Do:** The wing error came from a safety review that never checked the abort in the firmware. List every abort, "switch to" and "finger on" in the practice sections and lab cards (in the lesson files) of `content/px4` and `content/ros2`; for each: which mode or switch, from which state, does the firmware leave that state. Fix the false ones.
- **Files:** `content/px4` and `content/ros2`
- **Read first:** prep `autonomy-estimation.md` section 0; tag PX4 v1.18.0
- **Done when:** the table is committed as `docs/audit/prep/2026-12-24/aborts-px4.md` with a source line per row ("bench, power off" is enough where no firmware is involved); no row is false and unfixed
- **After:** — · **Merge:** strict · **Review:** strong · **Size:** M

#### [x] S019 · Do the aborts abort? estimation and navigation

- **Do:** The wing error came from a safety review that never checked the abort in the firmware. List every abort, "switch to" and "finger on" in the practice sections and lab cards (in the lesson files) of `content/estimation`; for each: which mode or switch, from which state, does the firmware leave that state. Fix the false ones. Typical trap: AltHold when the height source is the one that failed.
- **Files:** `content/estimation`
- **Read first:** prep `autonomy-estimation.md` section 0; tag Copter-4.7.3
- **Done when:** the table is committed as `docs/audit/prep/2026-12-24/aborts-estimation.md` with a source line per row ("bench, power off" is enough where no firmware is involved); no row is false and unfixed
- **After:** S003 · **Merge:** strict · **Review:** strong · **Size:** M

#### [x] S020 · Do the aborts abort? companion computers

- **Do:** The wing error came from a safety review that never checked the abort in the firmware. List every abort, "switch to" and "finger on" in the practice sections and lab cards (in the lesson files) of `content/companion`; for each: which mode or switch, from which state, does the firmware leave that state. Fix the false ones. Typical trap: LOITER from a script with no pilot.
- **Files:** `content/companion`
- **Read first:** prep `engineer-designer.md` section 0
- **Done when:** the table is committed as `docs/audit/prep/2026-12-24/aborts-companion.md` with a source line per row ("bench, power off" is enough where no firmware is involved); no row is false and unfixed
- **After:** S008 · **Merge:** strict · **Review:** strong · **Size:** M

#### [x] S021 · Do the aborts abort? foundation, electronics, radio, tools

- **Do:** The wing error came from a safety review that never checked the abort in the firmware. List every abort, "switch to" and "finger on" in the practice sections and lab cards (in the lesson files) of `content/foundation`, `content/electronics`, `content/link`, `content/tools`; for each: which mode or switch, from which state, does the firmware leave that state. Fix the false ones. Mostly bench work: check that the named action really removes power or stops the motor.
- **Files:** `content/foundation`, `content/electronics`, `content/link`, `content/tools`
- **Read first:** `f-safety`; tags of the lesson
- **Done when:** the table is committed as `docs/audit/prep/2026-12-24/aborts-rest.md` with a source line per row ("bench, power off" is enough where no firmware is involved); no row is false and unfixed
- **After:** — · **Merge:** strict · **Review:** strong · **Size:** M

#### [x] S022 · Simulator toolkit once for all later sessions

- **Do:** Build from the GitHub tags (firmware.ardupilot.org is not reachable from cloud sessions): ArduCopter and ArduPlane 4.7.3, INAV 9.1.0, Betaflight 4.5.3, 4.5.5 and 2025.12.5 SITL. Keep the binaries, the exact build commands and a smoke test in the shared project folder `uav-sitl/`. The pull request holds only a note with the build commands and the folder, so that a session without the folder can rebuild.
- **Files:** prep note `sitl-toolkit.md`; shared folder `uav-sitl/`
- **Read first:** `ap-sitl`, `bf-cli-automation`, `inav-setup-scratch` (build commands)
- **Done when:** `docs/audit/prep/2026-12-24/sitl-toolkit.md` is on `main`; `uav-sitl/README.md` lists the tag, commit and run line of each binary; `uav-sitl/smoke.sh` starts each one in a fresh container and gets a heartbeat or an MSP reply
- **After:** — · **Merge:** auto · **Review:** normal · **Size:** M

#### [x] S023 · Losing a motor, part 1: measure it in SITL

- **Do:** Hexa and X8, cut one motor in hover at two thrust-to-weight ratios, with and without the settings of A-304 (`MOT_YAW_HEADROOM` and the I limits from the comment in `AP_MotorsMatrix.cpp`). No lesson changes.
- **Files:** prep note only
- **Read first:** `python3 scripts/audit_status.py --open` (A-304); prep `autonomy-estimation.md` section 3; prep `engineer-designer.md` section 3
- **Done when:** script and result table (height loss, attitude error, time to ground) in `docs/audit/prep/2026-12-24/motor-loss-sitl.md`
- **After:** S022 · **Merge:** auto · **Review:** normal · **Size:** M

#### [ ] S024 · Losing a motor, part 2: one truth in all lessons (A-304)

- **Do:** One sentence for all: it depends on the thrust of the remaining motors and on the layout; field test on octo or X8 only; the A-304 settings before that test, if part 1 confirms them.
- **Files:** seven lessons
- **Read first:** the prep note of part 1
- **Done when:** `ap-logs`, `ap-lua`, `des-sizing`, `ops-applications`, `el-redundancy`, `ctl-allocation`, `ap-heavy` say the same; A-304 is `fixed`
- **After:** S023 · **Merge:** word · **Review:** strong · **Size:** M · **Owner:** decision 2

#### [x] S025 · The 30 m rule names the X8 everywhere (A-508)

- **Do:** A script edits the one sentence in 55 lessons, their lab cards (in the lesson files) included: "30 m for 7 inch and larger" also names the X8, as `f-safety` does. No other word changes.
- **Files:** 55 lessons × 3 languages
- **Read first:** `f-safety` (the model sentence); register row A-508
- **Done when:** a grep for the old sentence returns 0 in three languages; `check_number_parity.py` is clean; A-508 is `fixed`
- **After:** S010 · **Merge:** strict · **Review:** normal · **Size:** M

### Stage 2. Audit, high risk

#### [x] S026 · Audit: inav-setup-wing, part 1 (theory, numbers, safety)

- **Do:** Procedure AUDIT, points 1 to 3 and 6, for summary, theory, safety card and references. Look first at LAND on a wing with and without altitude and position, throttle and mode after `nav_fw_launch_max_altitude`, the console output that is still from INAV 6.1; ship `wing_setup.py` in `examples/` with a test or drop its output; name the window for the CLI blocks.
- **Files:** `inav-setup-wing`
- **Read first:** prep `inav.md` section 2
- **Done when:** every number, parameter and safety line of these sections is checked or listed as not checked in the PR; findings are in the register; no audit log row yet
- **After:** S001 · **Merge:** audit · **Review:** strong · **Size:** M

#### [x] S027 · Audit: inav-setup-wing, part 2 (labs, student, quiz, tasks)

- **Do:** Procedure AUDIT, points 2, 4, 5 and 6, for practice, diagnostics, quiz and tasks; take the points of the prep note that part 1 left.
- **Files:** `inav-setup-wing`
- **Read first:** prep `inav.md` section 2
- **Done when:** AUDIT done criteria
- **After:** S026 · **Merge:** audit · **Review:** strong · **Size:** M

#### [x] S028 · Audit: inav-wing

- **Do:** Procedure AUDIT. `small_angle = 180` needs its reason and a warning; launch detection; old landing against `fwapproach`.
- **Files:** `inav-wing`
- **Read first:** prep `inav.md` section 2
- **Done when:** AUDIT done criteria
- **After:** S001 · **Merge:** audit · **Review:** strong · **Size:** M

#### [x] S029 · Audit: inav-gps

- **Do:** Procedure AUDIT. Emergency descent rate near the ground, the RTH switch inside the minimum distance on a wing, the 500 m abort growth, start altitude of the RTH test.
- **Files:** `inav-gps`
- **Read first:** prep `inav.md` section 2
- **Done when:** AUDIT done criteria
- **After:** S004 · **Merge:** audit · **Review:** strong · **Size:** M

#### [ ] S030 · Audit: inav-missions

- **Do:** Procedure AUDIT. `failsafe_mission_delay = -1`, what happens after the last waypoint, RTH landing priority; run `wp_gen.py` and feed the lines to INAV SITL.
- **Files:** `inav-missions`
- **Read first:** prep `inav.md` section 2
- **Done when:** AUDIT done criteria
- **After:** S004, S022 · **Merge:** audit · **Review:** strong · **Size:** M

#### [x] S031 · Audit: inav-ipf

- **Do:** Procedure AUDIT. Give the full `logic` block for the forced-RTH protection and explain every field; repeat the warning about operation 38 on a wrong channel; the reset switch is the only exit.
- **Files:** `inav-ipf`
- **Read first:** prep `inav.md` section 2
- **Done when:** AUDIT done criteria
- **After:** S001 · **Merge:** audit · **Review:** strong · **Size:** M

#### [x] S032 · Audit: inav-intro, part 1 (theory, numbers, safety)

- **Do:** Procedure AUDIT, points 1 to 3 and 6, for summary, theory, safety card and references. The 35-row migration table by script against `settings.yaml` of 8.0.1, 9.0.0 and 9.1.0; props off comes before the upgrade steps.
- **Files:** `inav-intro`
- **Read first:** prep `inav.md` section 2
- **Done when:** every number, parameter and safety line of these sections is checked or listed as not checked in the PR; findings are in the register; no audit log row yet
- **After:** S004 · **Merge:** audit · **Review:** strong · **Size:** M

#### [ ] S033 · Audit: inav-intro, part 2 (labs, student, quiz, tasks)

- **Do:** Procedure AUDIT, points 2, 4, 5 and 6, for practice, diagnostics, quiz and tasks; take the points of the prep note that part 1 left.
- **Files:** `inav-intro`
- **Read first:** prep `inav.md` section 2
- **Done when:** AUDIT done criteria
- **After:** S032 · **Merge:** audit · **Review:** strong · **Size:** M

#### [ ] S034 · Audit: ap-ekf

- **Do:** Procedure AUDIT. Findings are ready in Appendix A: check each source line, run the two high ones in SITL, apply.
- **Files:** `ap-ekf`
- **Read first:** prep `autonomy-estimation.md` Appendix A
- **Done when:** AUDIT done criteria
- **After:** S022 · **Merge:** audit · **Review:** strong · **Size:** M

#### [ ] S035 · Audit: ap-ahrs-choice

- **Do:** Procedure AUDIT. Findings are ready in Appendix B: check each source line, apply.
- **Files:** `ap-ahrs-choice`
- **Read first:** prep `autonomy-estimation.md` Appendix B
- **Done when:** AUDIT done criteria
- **After:** S034 · **Merge:** audit · **Review:** strong · **Size:** M

#### [ ] S036 · Audit: ap-lua, part 1 (theory, numbers, safety)

- **Do:** Procedure AUDIT, points 1 to 3 and 6, for summary, theory, safety card and references. Memory defaults, restart of scripts while armed, "too large heap" claim; one SITL run of `lua_lab.py`.
- **Files:** `ap-lua`
- **Read first:** prep `autonomy-estimation.md` section 2
- **Done when:** every number, parameter and safety line of these sections is checked or listed as not checked in the PR; findings are in the register; no audit log row yet
- **After:** S005, S022 · **Merge:** audit · **Review:** strong · **Size:** M

#### [ ] S037 · Audit: ap-lua, part 2 (labs, student, quiz, tasks)

- **Do:** Procedure AUDIT, points 2, 4, 5 and 6, for practice, diagnostics, quiz and tasks; take the points of the prep note that part 1 left.
- **Files:** `ap-lua`
- **Read first:** prep `autonomy-estimation.md` section 2
- **Done when:** AUDIT done criteria
- **After:** S036 · **Merge:** audit · **Review:** strong · **Size:** M

#### [x] S038 · Audit: ap-aux-tune

- **Do:** Procedure AUDIT. First-frame rules of the switches at power-up; `TUNE_RANGE` on Plane has no safe value; task `debounce-time` (A-171).
- **Files:** `ap-aux-tune`
- **Read first:** prep `autonomy-estimation.md` section 2
- **Done when:** AUDIT done criteria
- **After:** S005 · **Merge:** audit · **Review:** strong · **Size:** M

#### [ ] S039 · Audit: nav-indoor, part 1 (theory, numbers, safety)

- **Do:** Procedure AUDIT, points 1 to 3 and 6, for summary, theory, safety card and references. Re-capture the lab on 4.7.3 or tell the student how to get 4.6.3; the optical flow sign fix of 4.7.2; PX4 driver table.
- **Files:** `nav-indoor`
- **Read first:** prep `autonomy-estimation.md` section 2
- **Done when:** every number, parameter and safety line of these sections is checked or listed as not checked in the PR; findings are in the register; no audit log row yet
- **After:** S003, S022 · **Merge:** audit · **Review:** strong · **Size:** M

#### [ ] S040 · Audit: nav-indoor, part 2 (labs, student, quiz, tasks)

- **Do:** Procedure AUDIT, points 2, 4, 5 and 6, for practice, diagnostics, quiz and tasks; take the points of the prep note that part 1 left.
- **Files:** `nav-indoor`
- **Read first:** prep `autonomy-estimation.md` section 2
- **Done when:** AUDIT done criteria
- **After:** S039 · **Merge:** audit · **Review:** strong · **Size:** M

#### [ ] S041 · Audit: est-alt-sources

- **Do:** Procedure AUDIT. Step 3 cannot be run by a beginner (no origin, no commands); sensor ranges from datasheets; INAV block against 9.1.0.
- **Files:** `est-alt-sources`
- **Read first:** prep `autonomy-estimation.md` section 2
- **Done when:** AUDIT done criteria
- **After:** S003 · **Merge:** audit · **Review:** strong · **Size:** M

#### [ ] S042 · Audit: est-kalman

- **Do:** Procedure AUDIT. Its script already ran and matched; the diagnostic line about the rangefinder; two old register rows.
- **Files:** `est-kalman`
- **Read first:** prep `autonomy-estimation.md` section 2
- **Done when:** AUDIT done criteria
- **After:** S003 · **Merge:** audit · **Review:** normal · **Size:** S

#### [ ] S043 · Audit: nav-terrain, part 1 (theory, numbers, safety)

- **Do:** Procedure AUDIT, points 1 to 3 and 6, for summary, theory, safety card and references. `plot_agl.py` and the tile script are named but do not exist: write them into `examples/` with a test. Margin between the 10 m abort and the 10 m brake.
- **Files:** `nav-terrain`
- **Read first:** prep `autonomy-estimation.md` section 2
- **Done when:** every number, parameter and safety line of these sections is checked or listed as not checked in the PR; findings are in the register; no audit log row yet
- **After:** S022 · **Merge:** word · **Review:** strong · **Size:** M

#### [ ] S044 · Audit: nav-terrain, part 2 (labs, student, quiz, tasks)

- **Do:** Procedure AUDIT, points 2, 4, 5 and 6, for practice, diagnostics, quiz and tasks; take the points of the prep note that part 1 left.
- **Files:** `nav-terrain`
- **Read first:** prep `autonomy-estimation.md` section 2
- **Done when:** AUDIT done criteria
- **After:** S043 · **Merge:** word · **Review:** strong · **Size:** M

#### [ ] S045 · Audit: aero-wing

- **Do:** Procedure AUDIT. Stall prevention numbers, `STALL_PREVENTION` during a wings-level stall.
- **Files:** `aero-wing`
- **Read first:** prep `autonomy-estimation.md` section 2
- **Done when:** AUDIT done criteria
- **After:** S006 · **Merge:** audit · **Review:** strong · **Size:** M

#### [x] S046 · Audit: ap-vtol-anatomy

- **Do:** Procedure AUDIT. The parameter file is generated, not downloaded: fix the text and move to tag Plane-4.7.3; a failsafe test before the first hover; which modes stop the lift motors.
- **Files:** `ap-vtol-anatomy`
- **Read first:** prep `autonomy-estimation.md` sections 1 and 2
- **Done when:** AUDIT done criteria
- **After:** — · **Merge:** audit · **Review:** strong · **Size:** M

#### [x] S047 · Audit: bf-custom

- **Do:** Procedure AUDIT. `git clone` without a tag; fence and GPS checks of a Plane without GPS; ArduPilot version in the header.
- **Files:** `bf-custom`
- **Read first:** prep `engineer-designer.md` section 2
- **Done when:** AUDIT done criteria
- **After:** S002 · **Merge:** audit · **Review:** strong · **Size:** M

#### [ ] S048 · Audit: ap-companion, part 1 (theory, numbers, safety)

- **Do:** Procedure AUDIT, points 1 to 3 and 6, for summary, theory, safety card and references. LOCAL_NED counts from the EKF origin; position first or velocity first; `companion_field.py` must check `FENCE_TYPE` and `FENCE_ACTION` (code, with tests); A-175. Check the same origin claim in `ros2-ardupilot`.
- **Files:** `ap-companion`
- **Read first:** prep `engineer-designer.md` section 2
- **Done when:** every number, parameter and safety line of these sections is checked or listed as not checked in the PR; findings are in the register; no audit log row yet
- **After:** S007, S022 · **Merge:** word · **Review:** strong · **Size:** M

#### [ ] S049 · Audit: ap-companion, part 2 (labs, student, quiz, tasks)

- **Do:** Procedure AUDIT, points 2, 4, 5 and 6, for practice, diagnostics, quiz and tasks; take the points of the prep note that part 1 left.
- **Files:** `ap-companion`
- **Read first:** prep `engineer-designer.md` section 2
- **Done when:** AUDIT done criteria
- **After:** S048 · **Merge:** word · **Review:** strong · **Size:** M

#### [ ] S050 · Audit: ctl-allocation, part 1 (theory, numbers, safety)

- **Do:** Procedure AUDIT, points 1 to 3 and 6, for summary, theory, safety card and references. Step 6 for PX4 v1.18.0; how Betaflight clips a mixer throttle above 1.
- **Files:** `ctl-allocation`
- **Read first:** prep `engineer-designer.md` section 2
- **Done when:** every number, parameter and safety line of these sections is checked or listed as not checked in the PR; findings are in the register; no audit log row yet
- **After:** S024 · **Merge:** audit · **Review:** strong · **Size:** M

#### [ ] S051 · Audit: ctl-allocation, part 2 (labs, student, quiz, tasks)

- **Do:** Procedure AUDIT, points 2, 4, 5 and 6, for practice, diagnostics, quiz and tasks; take the points of the prep note that part 1 left.
- **Files:** `ctl-allocation`
- **Read first:** prep `engineer-designer.md` section 2
- **Done when:** AUDIT done criteria
- **After:** S050 · **Merge:** audit · **Review:** strong · **Size:** M

#### [ ] S052 · Audit: aero-stability

- **Do:** Procedure AUDIT. INAV trim names, sign of `PIDP.I`; the first-flight card.
- **Files:** `aero-stability`
- **Read first:** prep `engineer-designer.md` section 2
- **Done when:** AUDIT done criteria
- **After:** S006 · **Merge:** audit · **Review:** strong · **Size:** M

#### [ ] S053 · Audit: mav-sdk, part 1 (theory, numbers, safety)

- **Do:** Procedure AUDIT, points 1 to 3 and 6, for summary, theory, safety card and references. The order of pilot and script in the field version; five pitfalls against MAVSDK v4.2.1; pin the version.
- **Files:** `mav-sdk`
- **Read first:** prep `engineer-designer.md` section 2
- **Done when:** every number, parameter and safety line of these sections is checked or listed as not checked in the PR; findings are in the register; no audit log row yet
- **After:** S022 · **Merge:** audit · **Review:** strong · **Size:** M

#### [ ] S054 · Audit: mav-sdk, part 2 (labs, student, quiz, tasks)

- **Do:** Procedure AUDIT, points 2, 4, 5 and 6, for practice, diagnostics, quiz and tasks; take the points of the prep note that part 1 left.
- **Files:** `mav-sdk`
- **Read first:** prep `engineer-designer.md` section 2
- **Done when:** AUDIT done criteria
- **After:** S053 · **Merge:** audit · **Review:** strong · **Size:** M

#### [ ] S055 · Audit: ap-intro

- **Do:** Procedure AUDIT. The rename table (80+ rows) by script from the 4.6.3 and 4.7.3 metadata: a wrong unit here is copied into the return altitude; move the lab card to 4.7.3.
- **Files:** `ap-intro`
- **Read first:** prep `autonomy-estimation.md` section 2
- **Done when:** AUDIT done criteria
- **After:** — · **Merge:** audit · **Review:** strong · **Size:** M

### Stage 3. The student's first weeks

#### [ ] S056 · A way in on Windows

- **Do:** New part in `tools-overview`: install WSL, open Ubuntu, find the Downloads folder, unpack the lab files; which labs run on Windows itself and which need Linux; a minimum install first, the ArduPilot toolchain only for SITL labs. One sentence with the system and a link to `ap-sitl` in the box above every SITL lab (`sitl_note()`).
- **Files:** `tools-overview`, `scripts/build_site.py`, `i18n/*/ui.json`
- **Read first:** prep `student-path.md` section 3 and step 1
- **Done when:** a fresh reviewer who follows only the page gets from a clean system to `python3 --version` and a running lab script; three languages
- **After:** — · **Merge:** word · **Review:** normal · **Size:** M · **Owner:** tries it on his Windows PC, 15 minutes

#### [ ] S057 · First lessons without an aircraft: f-physics and f-mechanics

- **Do:** Give each lab a desk branch: calculation from example numbers and a sample log, plus "come back after your first hover". Flight items stay as they are, the self-check is split in two.
- **Files:** `f-physics`, `f-mechanics`
- **Read first:** prep `student-path.md` section 7 and section 8 steps 2 and 3
- **Done when:** each lab can be completed at a desk; the flight items are unchanged word for word; three languages
- **After:** — · **Merge:** word · **Review:** normal · **Size:** M

#### [ ] S058 · First lessons without an aircraft: f-electricity-101 and f-power

- **Do:** Give each lab a desk branch: calculation from example numbers and a sample log, plus "come back after your first hover". Flight items stay as they are, the self-check is split in two.
- **Files:** `f-electricity-101`, `f-power`
- **Read first:** prep `student-path.md` section 7 and section 8 steps 2 and 3
- **Done when:** each lab can be completed at a desk; the flight items are unchanged word for word; three languages
- **After:** S057 · **Merge:** word · **Review:** normal · **Size:** M

#### [ ] S059 · First lessons without an aircraft: f-motors-esc and f-aero-props

- **Do:** Give each lab a desk branch: calculation from example numbers and a sample log, plus "come back after your first hover". Flight items stay as they are, the self-check is split in two.
- **Files:** `f-motors-esc`, `f-aero-props`
- **Read first:** prep `student-path.md` section 7 and section 8 steps 2 and 3
- **Done when:** each lab can be completed at a desk; the flight items are unchanged word for word; three languages
- **After:** S057 · **Merge:** word · **Review:** normal · **Size:** M

#### [ ] S060 · First lessons without an aircraft: f-fc-sensors and f-frame-mech

- **Do:** Give each lab a desk branch: calculation from example numbers and a sample log, plus "come back after your first hover". Flight items stay as they are, the self-check is split in two.
- **Files:** `f-fc-sensors`, `f-frame-mech`
- **Read first:** prep `student-path.md` section 7 and section 8 steps 2 and 3
- **Done when:** each lab can be completed at a desk; the flight items are unchanged word for word; three languages
- **After:** S057 · **Merge:** word · **Review:** normal · **Size:** M

#### [ ] S061 · First programs without a simulator nobody installed

- **Do:** `f-safety`: the plain Python lab goes first, the SITL lab becomes "read the output, or run it after `ap-sitl`". Same for `tools-overview` step 3. Self-checks to match.
- **Files:** `f-safety`, `tools-overview`
- **Read first:** prep `student-path.md` section 3 table
- **Done when:** no lab in the first ten steps of any path needs a tool that the path has not introduced
- **After:** S056 · **Merge:** word · **Review:** strong · **Size:** M

#### [ ] S062 · Path order and the 25 lessons outside every path

- **Do:** Propellers after motors; four radio lessons into the ArduPilot path; `ap-sitl` into PX4; `ros2-basics` before `px4-ros2`; 17 lessons get a place, 8 go to a last stage "Optional".
- **Files:** `data/curriculum.json`, `tests/py`
- **Read first:** prep `student-path.md` section 6 (table) and section 3
- **Done when:** 0 lessons outside; prerequisite violations counted before and after in the PR and fewer in every path; tests green
- **After:** — · **Merge:** word · **Review:** normal · **Size:** M · **Owner:** says yes to the table (decision 4)

#### [ ] S063 · Where to get blackbox_decode, and python3

- **Do:** One place that installs it (Windows executable, Linux build, a check command), linked from the other ten lessons; `python` becomes `python3` in nine lessons.
- **Files:** `data-python` or `bf-blackbox`, one-line edits in the rest
- **Read first:** prep `student-path.md` section 3
- **Done when:** the Linux build commands were run once in a clean container; the grep for a bare `python ` in those lessons returns 0
- **After:** S009 · **Merge:** auto · **Review:** normal · **Size:** M

#### [ ] S064 · The first two lessons in plain words, and which path is mine

- **Do:** Move the formulas and firmware tables of `f-physics` and `f-mechanics` under "Deeper" or "Reference"; delete nothing. Hub: who each path is for, hardware, system, hours.
- **Files:** `f-physics`, `f-mechanics`, hub text
- **Read first:** prep `student-path.md` section 7
- **Done when:** before "Deeper" there is one formula, thrust to weight; the hub text exists in three languages; anchors of old links still open the lesson
- **After:** S057 · **Merge:** word · **Review:** normal · **Size:** M

#### [ ] S065 · Commands for every scenario: ap-safety-fs

- **Do:** The lab names tests and gives no commands. For every scenario: window, start command, commands, expected line. Every SITL command is run once.
- **Files:** `ap-safety-fs`
- **Read first:** prep `student-path.md` sections 2 and 8 step 7
- **Done when:** each scenario has a command and a captured output line; three languages
- **After:** S022, S003 · **Merge:** word · **Review:** strong · **Size:** M

#### [ ] S066 · Commands for every scenario: ap-plane-tuning

- **Do:** The lab names tests and gives no commands. For every scenario: window, start command, commands, expected line. Every SITL command is run once.
- **Files:** `ap-plane-tuning`
- **Read first:** prep `student-path.md` sections 2 and 8 step 7
- **Done when:** each scenario has a command and a captured output line; three languages
- **After:** S022 · **Merge:** word · **Review:** strong · **Size:** M

#### [ ] S067 · Commands for every scenario: ap-quadplane

- **Do:** The lab names tests and gives no commands. For every scenario: window, start command, commands, expected line. Every SITL command is run once.
- **Files:** `ap-quadplane`
- **Read first:** prep `student-path.md` sections 2 and 8 step 7
- **Done when:** each scenario has a command and a captured output line; three languages
- **After:** S022 · **Merge:** word · **Review:** strong · **Size:** M

#### [ ] S068 · Betaflight blocks a beginner cannot read

- **Do:** Legends for outputs, "a piece of the file, nothing to type" labels, the CLI window, how to read the frame-rate output.
- **Files:** `bf-servos-pwm`, `bf-adjustments`, `bf-features-tour`, `bf-led-buzzer`
- **Read first:** prep `student-path.md` section 2
- **Done when:** `student_path.py` finds no real gap in the four lessons
- **After:** S013 · **Merge:** auto · **Review:** normal · **Size:** M

#### [ ] S069 · Which window: leftover CLI blocks and fragments, 1 of 2

- **Do:** One line per block: which program and tab, whole file or piece, where to save it. Only lessons that no later step touches.
- **Files:** `inav-mixer-vtol`, `inav-geozones-landing`, `ap-setup-plane`, `ap-outputs`, `ap-setup-scratch`, `ap-payload`
- **Read first:** prep `student-path.md` section 2 lists
- **Done when:** `python3 docs/audit/prep/2026-12-24/student_path.py` finds no block without a window in these lessons
- **After:** S001 · **Merge:** auto · **Review:** normal · **Size:** M

#### [ ] S070 · Which window: leftover CLI blocks and fragments, 2 of 2

- **Do:** One line per block: which program and tab, whole file or piece, where to save it. Only lessons that no later step touches.
- **Files:** `px4-outputs-servos`, `px4-rc-tuning`, `px4-camera-gimbal`, `px4-setup-vtol`, `nav-vtrn`, `ops-weather`, `link-elrs-start`
- **Read first:** prep `student-path.md` section 2 lists
- **Done when:** `python3 docs/audit/prep/2026-12-24/student_path.py` finds no block without a window in these lessons
- **After:** — · **Merge:** auto · **Review:** normal · **Size:** M

#### [ ] S071 · A cold student walks the first ten steps of the Betaflight path: the walk

- **Do:** A fresh subagent gets only the built pages and an empty Linux container and does every desk item. It writes down each place where it had to guess. No fixes in this step.
- **Files:** prep note only
- **Read first:** the pages of the path, nothing else
- **Done when:** `docs/audit/prep/cold-student-1.md`: lesson, place, what was missing, what it did instead
- **After:** S056, S060, S059, S058, S061, S062, S064 · **Merge:** auto · **Review:** normal · **Size:** M

#### [ ] S072 · A cold student walks the first ten steps of the Betaflight path: the fixes

- **Do:** Fix the small guesses; what is large becomes a new step at the end of stage 5.
- **Files:** first ten lessons of the path
- **Read first:** the prep note of the walk
- **Done when:** every guess is fixed or has a step id
- **After:** S071 · **Merge:** audit · **Review:** normal · **Size:** M

### Stage 4. Audit, the rest

#### [ ] S073 · Audit: inav-led-pinio-beeper, part 1 (theory, numbers, safety)

- **Do:** Procedure AUDIT, points 1 to 3 and 6, for summary, theory, safety card and references. Does a PINIO output survive failsafe (`rx.c`); channel numbering in RU and UK.
- **Files:** `inav-led-pinio-beeper`
- **Read first:** prep `inav.md` section 2
- **Done when:** every number, parameter and safety line of these sections is checked or listed as not checked in the PR; findings are in the register; no audit log row yet
- **After:** — · **Merge:** audit · **Review:** normal · **Size:** M

#### [ ] S074 · Audit: inav-led-pinio-beeper, part 2 (labs, student, quiz, tasks)

- **Do:** Procedure AUDIT, points 2, 4, 5 and 6, for practice, diagnostics, quiz and tasks; take the points of the prep note that part 1 left.
- **Files:** `inav-led-pinio-beeper`
- **Read first:** prep `inav.md` section 2
- **Done when:** AUDIT done criteria
- **After:** S073 · **Merge:** audit · **Review:** normal · **Size:** M

#### [ ] S075 · Audit: inav-telemetry-gcs, part 1 (theory, numbers, safety)

- **Do:** Procedure AUDIT, points 1 to 3 and 6, for summary, theory, safety card and references. Override timing and the latched `MSP2_INAV_SET_AUX_RC`; limits on MSP ports.
- **Files:** `inav-telemetry-gcs`
- **Read first:** prep `inav.md` section 2
- **Done when:** every number, parameter and safety line of these sections is checked or listed as not checked in the PR; findings are in the register; no audit log row yet
- **After:** — · **Merge:** audit · **Review:** strong · **Size:** M

#### [ ] S076 · Audit: inav-telemetry-gcs, part 2 (labs, student, quiz, tasks)

- **Do:** Procedure AUDIT, points 2, 4, 5 and 6, for practice, diagnostics, quiz and tasks; take the points of the prep note that part 1 left.
- **Files:** `inav-telemetry-gcs`
- **Read first:** prep `inav.md` section 2
- **Done when:** AUDIT done criteria
- **After:** S075 · **Merge:** audit · **Review:** strong · **Size:** M

#### [ ] S077 · Audit: inav-mc-tuning, part 1 (theory, numbers, safety)

- **Do:** Procedure AUDIT, points 1 to 3 and 6, for summary, theory, safety card and references. TPA above 100 %; EZ Tune tables recomputed by a script; the script ships in `examples/` with a test or its claim goes.
- **Files:** `inav-mc-tuning`
- **Read first:** prep `inav.md` section 2
- **Done when:** every number, parameter and safety line of these sections is checked or listed as not checked in the PR; findings are in the register; no audit log row yet
- **After:** — · **Merge:** audit · **Review:** strong · **Size:** M

#### [ ] S078 · Audit: inav-mc-tuning, part 2 (labs, student, quiz, tasks)

- **Do:** Procedure AUDIT, points 2, 4, 5 and 6, for practice, diagnostics, quiz and tasks; take the points of the prep note that part 1 left.
- **Files:** `inav-mc-tuning`
- **Read first:** prep `inav.md` section 2
- **Done when:** AUDIT done criteria
- **After:** S077 · **Merge:** audit · **Review:** strong · **Size:** M

#### [ ] S079 · Audit: inav-adjustments

- **Do:** Procedure AUDIT. Function table 0–60 by script; stick commands; `MIXER PROFILE 2` with props on the bench.
- **Files:** `inav-adjustments`
- **Read first:** prep `inav.md` section 2
- **Done when:** AUDIT done criteria
- **After:** — · **Merge:** audit · **Review:** normal · **Size:** M

#### [ ] S080 · Audit: inav-sensors-extra

- **Do:** Procedure AUDIT. SURFACE descent, pitot failure corridor, dead reckoning after GPS loss outdoors.
- **Files:** `inav-sensors-extra`
- **Read first:** prep `inav.md` section 2
- **Done when:** AUDIT done criteria
- **After:** S004 · **Merge:** audit · **Review:** normal · **Size:** M

#### [ ] S081 · Audit: inav-blackbox

- **Do:** Procedure AUDIT. Low risk: run the grader and its tests, check the RU and UK outputs.
- **Files:** `inav-blackbox`
- **Read first:** prep `inav.md` section 2
- **Done when:** AUDIT done criteria
- **After:** — · **Merge:** audit · **Review:** normal · **Size:** S

#### [ ] S082 · Audit: inav-osd-hd

- **Do:** Procedure AUDIT. Low risk: layouts, grid sizes, alarm units.
- **Files:** `inav-osd-hd`
- **Read first:** prep `inav.md` section 2
- **Done when:** AUDIT done criteria
- **After:** — · **Merge:** audit · **Review:** normal · **Size:** S

#### [ ] S083 · Audit: ap-osd-video

- **Do:** Procedure AUDIT. VTX power ceiling and the legal line; the digital systems table against `bf-hd-osd-video`; A-172.
- **Files:** `ap-osd-video`
- **Read first:** prep `autonomy-estimation.md` section 2
- **Done when:** AUDIT done criteria
- **After:** — · **Merge:** audit · **Review:** normal · **Size:** M

#### [ ] S084 · Audit: ap-sitl

- **Do:** Procedure AUDIT. Bench failsafe step against `f-safety` and `ap-safety-fs`: one reaction time; line numbers at 4.7.3.
- **Files:** `ap-sitl`
- **Read first:** prep `autonomy-estimation.md` section 2
- **Done when:** AUDIT done criteria
- **After:** S022 · **Merge:** audit · **Review:** strong · **Size:** M

#### [ ] S085 · Audit: ap-logs

- **Do:** Procedure AUDIT. Battery resistance example does not match its own sag; satellite threshold needs a source.
- **Files:** `ap-logs`
- **Read first:** prep `autonomy-estimation.md` section 2
- **Done when:** AUDIT done criteria
- **After:** S024 · **Merge:** audit · **Review:** normal · **Size:** M

#### [ ] S086 · Audit: nav-rtk, part 1 (theory, numbers, safety)

- **Do:** Procedure AUDIT, points 1 to 3 and 6, for summary, theory, safety card and references. Numbers from u-blox documents; undo the antenna-offset experiment; caster rules; lab on 4.7.3.
- **Files:** `nav-rtk`
- **Read first:** prep `autonomy-estimation.md` section 2
- **Done when:** every number, parameter and safety line of these sections is checked or listed as not checked in the PR; findings are in the register; no audit log row yet
- **After:** S022 · **Merge:** audit · **Review:** normal · **Size:** M

#### [ ] S087 · Audit: nav-rtk, part 2 (labs, student, quiz, tasks)

- **Do:** Procedure AUDIT, points 2, 4, 5 and 6, for practice, diagnostics, quiz and tasks; take the points of the prep note that part 1 left.
- **Files:** `nav-rtk`
- **Read first:** prep `autonomy-estimation.md` section 2
- **Done when:** AUDIT done criteria
- **After:** S086 · **Merge:** audit · **Review:** normal · **Size:** M

#### [ ] S088 · Audit: est-attitude

- **Do:** Procedure AUDIT. Filter constants of four firmwares; the Loiter spiral is the compass, not the gyro; how a log becomes arrays.
- **Files:** `est-attitude`
- **Read first:** prep `autonomy-estimation.md` section 2
- **Done when:** AUDIT done criteria
- **After:** — · **Merge:** audit · **Review:** normal · **Size:** S

#### [ ] S089 · Audit: ctl-guidance, tools-gazebo

- **Do:** Procedure AUDIT. Simulated time instead of `time.time()`; code for the fence test; pinned links.
- **Files:** `ctl-guidance`, `tools-gazebo`
- **Read first:** prep `autonomy-estimation.md` section 2
- **Done when:** AUDIT done criteria; 2 audit log rows
- **After:** — · **Merge:** audit · **Review:** normal · **Size:** M

#### [ ] S090 · Audit: payload-gimbal

- **Do:** Procedure AUDIT. PX4 part at v1.18.0; a place, height and people rule for the drop.
- **Files:** `payload-gimbal`
- **Read first:** prep `engineer-designer.md` section 2
- **Done when:** AUDIT done criteria
- **After:** — · **Merge:** audit · **Review:** strong · **Size:** M

#### [ ] S091 · Audit: des-sizing

- **Do:** Procedure AUDIT. Motor and cell rows against datasheets; tell the student which argument to change and where.
- **Files:** `des-sizing`
- **Read first:** prep `engineer-designer.md` section 2
- **Done when:** AUDIT done criteria
- **After:** S024 · **Merge:** audit · **Review:** normal · **Size:** M

#### [ ] S092 · Audit: eng-ci-configs

- **Do:** Procedure AUDIT. The checker lets RTL altitude equal to the obstacle pass, and promises three checks it does not have; `export_bf.py` is not shipped (code, with tests).
- **Files:** `eng-ci-configs`
- **Read first:** prep `engineer-designer.md` section 2
- **Done when:** AUDIT done criteria
- **After:** — · **Merge:** word · **Review:** normal · **Size:** M

#### [ ] S093 · Audit: fw-reading, emb-basics

- **Do:** Procedure AUDIT. SITL file name at 2025.12.5; tasks on a two-core ESP32 need pinning; serial speed at 1 kHz.
- **Files:** `fw-reading`, `emb-basics`
- **Read first:** prep `engineer-designer.md` section 2
- **Done when:** AUDIT done criteria; 2 audit log rows
- **After:** — · **Merge:** audit · **Review:** normal · **Size:** M

#### [ ] S094 · Audit: comp-intro, mav-routing

- **Do:** Procedure AUDIT. "No heartbeat, no answer" is false in the source: redesign the experiment; the observer lacks the interval request. Check `mav-component` for the same claim.
- **Files:** `comp-intro`, `mav-routing`
- **Read first:** prep `engineer-designer.md` section 2
- **Done when:** AUDIT done criteria; 2 audit log rows
- **After:** S022 · **Merge:** audit · **Review:** normal · **Size:** M

#### [ ] S095 · Audit: mav-protocol

- **Do:** Procedure AUDIT. Signing in PX4 v1.18.0; the rest was checked in the prep pass.
- **Files:** `mav-protocol`
- **Read first:** prep `engineer-designer.md` section 2
- **Done when:** AUDIT done criteria
- **After:** — · **Merge:** audit · **Review:** normal · **Size:** S

#### [ ] S096 · Audit: mav-services, mav-component

- **Do:** Procedure AUDIT. `COMPONENT_INFORMATION` is deprecated; `PARAM_ERROR` on both stacks; C call against the current library.
- **Files:** `mav-services`, `mav-component`
- **Read first:** prep `engineer-designer.md` section 2
- **Done when:** AUDIT done criteria; 2 audit log rows
- **After:** — · **Merge:** audit · **Review:** normal · **Size:** M

#### [ ] S097 · Audit: el-kicad

- **Do:** Procedure AUDIT. Shunt power rating (heat), INA226 input level at 5 V supply, voltage limit with a TVS: datasheets are blocked for curl, use another tool or mark "not verified".
- **Files:** `el-kicad`
- **Read first:** prep `engineer-designer.md` section 2
- **Done when:** AUDIT done criteria
- **After:** — · **Merge:** audit · **Review:** strong · **Size:** M

#### [ ] S098 · Audit: eng-docs

- **Do:** Procedure AUDIT. Tables must equal `examples/capstone/worked`; meter tolerance.
- **Files:** `eng-docs`
- **Read first:** prep `engineer-designer.md` section 2
- **Done when:** AUDIT done criteria
- **After:** — · **Merge:** audit · **Review:** normal · **Size:** S

#### [ ] S099 · Audit: eng-systems

- **Do:** Procedure AUDIT. Long text, script already ran and matched: `R-SAF-01` against `RC_FS_TIMEOUT`, sources of the handbooks.
- **Files:** `eng-systems`
- **Read first:** prep `engineer-designer.md` section 2
- **Done when:** AUDIT done criteria
- **After:** — · **Merge:** audit · **Review:** normal · **Size:** M

#### [ ] S100 · Audit: ops-applications

- **Do:** Procedure AUDIT. A-170; `calc.py` is an internal name; dates of the rules.
- **Files:** `ops-applications`
- **Read first:** prep `engineer-designer.md` section 2
- **Done when:** AUDIT done criteria
- **After:** S024 · **Merge:** audit · **Review:** normal · **Size:** M

#### [ ] S101 · Audit: eng-career

- **Do:** Procedure AUDIT. A-173; dates of certificates and statistics.
- **Files:** `eng-career`
- **Read first:** prep `engineer-designer.md` section 2
- **Done when:** AUDIT done criteria
- **After:** — · **Merge:** audit · **Review:** normal · **Size:** S

#### [ ] S102 · Audit: math-linalg-rot, math-ode-dyn, math-prob-est

- **Do:** Procedure AUDIT. Code already ran and matched; names, defaults and links are left.
- **Files:** `math-linalg-rot`, `math-ode-dyn`, `math-prob-est`
- **Read first:** prep `engineer-designer.md` section 2
- **Done when:** AUDIT done criteria; 3 audit log rows
- **After:** — · **Merge:** audit · **Review:** normal · **Size:** M

### Stage 5. Code, tasks, exams, platform

#### [ ] S103 · ROS 2 starter, part 1: right frames, honest README (A-506)

- **Do:** Body to ENU for MAVROS and body to NED for PX4 with yaw, as pure functions; the README lists only files that exist.
- **Files:** `examples/ros2-skeleton/`, `per-tracking`
- **Read first:** prep `platform.md` section 11
- **Done when:** pytest for yaw 0, 90 and 180 degrees in both adapters runs in CI without ROS
- **After:** — · **Merge:** word · **Review:** strong · **Size:** M

#### [ ] S104 · ROS 2 starter, part 2: release control, buildable package (A-506)

- **Do:** `release()` commands BRAKE or Hold and the timer stops publishing; `package.xml`, `setup.py`, launch file.
- **Files:** `examples/ros2-skeleton/`, `per-tracking`
- **Read first:** prep `platform.md` section 11
- **Done when:** state-machine test: no setpoint after release; A-506 is `fixed`
- **After:** S103 · **Merge:** word · **Review:** strong · **Size:** M

#### [ ] S105 · Thrust stand: a script that reads the stand's own log (A-461)

- **Do:** A converter from the firmware stream to the step file, in `examples/thrust-stand/`.
- **Files:** `examples/thrust-stand/`, `des-thrust-stand`
- **Read first:** prep `platform.md` section 11
- **Done when:** round-trip test gives the same coefficients; the lesson names the command; A-461 is `fixed`
- **After:** — · **Merge:** word · **Review:** normal · **Size:** M

#### [ ] S106 · Thrust stand: the sender that repeats commands and disarms (A-462)

- **Do:** `stand_run.py`: command at 5 Hz or faster, CSV, disarm on exit, Ctrl-C and trip. It drives a real motor.
- **Files:** same
- **Read first:** prep `platform.md` section 11
- **Done when:** fake-port tests for the cadence and every disarm path; A-462 is `fixed`
- **After:** S105 · **Merge:** word · **Review:** strong · **Size:** M

#### [ ] S107 · System identification, part 1: the script (A-431)

- **Do:** `sysid_from_log.py` with a synthetic log fixture; exact MAVProxy commands in the lesson.
- **Files:** `examples/ctl-sysid/`, `ctl-sysid`
- **Read first:** prep `platform.md` section 11
- **Done when:** fixture test within 10 % in CI
- **After:** — · **Merge:** word · **Review:** normal · **Size:** M

#### [ ] S108 · System identification, part 2: a real SITL run in the lesson (A-431)

- **Do:** Run the commands, paste the captured output.
- **Files:** `ctl-sysid`
- **Read first:** prep `platform.md` section 11
- **Done when:** output of a real run in three languages; A-431 is `fixed`
- **After:** S107, S022 · **Merge:** audit · **Review:** normal · **Size:** M

#### [ ] S109 · Open content rows, part 1

- **Do:** A-116, A-164, A-165, A-166. And the USB 3.0 / GPS wording of `el-emi` with `link-vtx`: the text is ready on branch `fix-emi-vtx-notes` (copy by hand, the branch is old).
- **Files:** `link-protocols`, `rf-link-budget`, `des-thrust-stand`, `el-emi`, `link-vtx`
- **Read first:** `python3 scripts/audit_status.py --open`; branch `fix-emi-vtx-notes`
- **Done when:** `audit_status.py --open` no longer lists these ids; the branch can be deleted
- **After:** S106 · **Merge:** audit · **Review:** normal · **Size:** M

#### [ ] S110 · Open content rows, part 2

- **Do:** A-174, A-176, A-211, A-212.
- **Files:** `bf-tuning-method`, `bf-arming-safety`, `per-cv`, `comp-jetson-nano`
- **Read first:** `python3 scripts/audit_status.py --open`
- **Done when:** `audit_status.py --open` no longer lists these ids
- **After:** — · **Merge:** audit · **Review:** normal · **Size:** M

#### [ ] S111 · nav-resilience: two leftovers (A-470, A-471)

- **Do:** Check the compass and dead-reckoning claims at Copter-4.7.3 and PX4 v1.18.0, then the style items.
- **Files:** `nav-resilience`
- **Read first:** `python3 scripts/audit_status.py --open`; tag Copter-4.7.3
- **Done when:** both rows are `fixed` or `rejected` with evidence
- **After:** — · **Merge:** audit · **Review:** normal · **Size:** S

#### [ ] S112 · No sideways scrolling at 320 px, and the filter hint (A-407)

- **Do:** Add 320 px and the 11 known pages to `responsive.e2e.js`; port the three CSS rules by hand; correct the filter order in the widget hint, key and values.
- **Files:** `tests/e2e/responsive.e2e.js`, `assets/site.css`, `assets/widgets/filter-response.js`, `i18n/*/ui.json`
- **Read first:** prep `platform.md` sections 5 and 11
- **Done when:** the browser test is green at 320 px; the hint shows the right order in three languages; A-407 is `fixed`
- **After:** S010 · **Merge:** word · **Review:** normal · **Size:** M

#### [ ] S113 · Full 320 px sweep of every lesson page

- **Do:** One manual CI run over all built pages; fix what overflows.
- **Files:** `tests/e2e/`, `assets/site.css`
- **Read first:** prep `platform.md` section 5
- **Done when:** 0 pages overflow; branch `mobile-long-words` is no longer needed
- **After:** S112 · **Merge:** word · **Review:** normal · **Size:** M

#### [ ] S114 · Dead external links

- **Do:** The 23 addresses of issue #1, three languages.
- **Files:** lessons named in the issue
- **Read first:** prep `platform.md` section 2
- **Done when:** `check_external_links.py` in CI reports 0 dead links; issue #1 and row A-024 close
- **After:** — · **Merge:** auto · **Review:** normal · **Size:** M

#### [ ] S115 · One page of commands for the owner's server hour

- **Do:** Gate check, upkeep install, dump copied off the server, second administrator, phone sign-up, invite and reset, redirect allow list (A-042: repository line and server line).
- **Files:** `docs/DEPLOY-VPS.md`, `tools/vps/backend/install-backend.sh`
- **Read first:** prep `platform.md` section 8
- **Done when:** the page exists in `docs/DEPLOY-VPS.md` with the expected output of each command
- **After:** — · **Merge:** word · **Review:** normal · **Size:** S · **Owner:** one hour on the server (section 5)

#### [ ] S116 · Final exams: say what they are

- **Do:** According to decision 3. Recommended: a timed final review on public questions, not a certificate; one false sentence on the exam page; refreshed tables in two documents.
- **Files:** `docs/FINAL-EXAMS.md`, `docs/CONTROL-TESTS.md`, exam page text
- **Read first:** prep `student-path.md` section 5
- **Done when:** no page claims private questions; the counts match a script; the owner's choice is quoted in section 4
- **After:** — · **Merge:** word · **Review:** normal · **Size:** S · **Owner:** decision 3

#### [ ] S117 · Task banks: bf-failsafe and bf-pid

- **Do:** Numeric tasks with variants in three languages, format in `docs/TASKS.md`. Only after the lesson's audit.
- **Files:** `bf-failsafe`, `bf-pid`
- **Read first:** prep `student-path.md` section 4
- **Done when:** validator green; every answer recomputed by a second script
- **After:** S002 · **Merge:** word · **Review:** normal · **Size:** M

#### [ ] S118 · Task banks: est-sensors and est-alt-sources

- **Do:** Numeric tasks with variants in three languages, format in `docs/TASKS.md`. Only after the lesson's audit.
- **Files:** `est-sensors`, `est-alt-sources`
- **Read first:** prep `student-path.md` section 4
- **Done when:** validator green; every answer recomputed by a second script
- **After:** S041 · **Merge:** word · **Review:** normal · **Size:** M

#### [ ] S119 · Task banks: ap-tuning and ap-safety-fs

- **Do:** Numeric tasks with variants in three languages, format in `docs/TASKS.md`. Only after the lesson's audit.
- **Files:** `ap-tuning`, `ap-safety-fs`
- **Read first:** prep `student-path.md` section 4
- **Done when:** validator green; every answer recomputed by a second script
- **After:** S065 · **Merge:** word · **Review:** normal · **Size:** M

#### [ ] S120 · Task banks: ap-ekf and px4-control

- **Do:** Numeric tasks with variants in three languages, format in `docs/TASKS.md`. Only after the lesson's audit.
- **Files:** `ap-ekf`, `px4-control`
- **Read first:** prep `student-path.md` section 4
- **Done when:** validator green; every answer recomputed by a second script
- **After:** S034 · **Merge:** word · **Review:** normal · **Size:** M

#### [ ] S121 · Task banks: el-emi and rf-link-quality

- **Do:** Numeric tasks with variants in three languages, format in `docs/TASKS.md`. Only after the lesson's audit.
- **Files:** `el-emi`, `rf-link-quality`
- **Read first:** prep `student-path.md` section 4
- **Done when:** validator green; every answer recomputed by a second script
- **After:** S109 · **Merge:** word · **Review:** normal · **Size:** M

#### [ ] S122 · Task banks: el-redundancy and nav-resilience

- **Do:** Numeric tasks with variants in three languages, format in `docs/TASKS.md`. Only after the lesson's audit.
- **Files:** `el-redundancy`, `nav-resilience`
- **Read first:** prep `student-path.md` section 4
- **Done when:** validator green; every answer recomputed by a second script
- **After:** S111, S024 · **Merge:** word · **Review:** normal · **Size:** M

### Stage 6. Readiness and v1.0

#### [ ] S123 · Readiness review against section 7

- **Do:** A fresh strongest-model session checks every criterion on `main`, reads ten lessons it picks itself across risk levels, runs all tests, and writes what stops the tag.
- **Files:** whole repository
- **Read first:** section 7 of this file; `audit_status.py`
- **Done when:** `docs/reviews/` has the review; every blocker has a step id
- **After:** all steps before · **Merge:** auto · **Review:** normal · **Size:** L

#### [ ] S124 · Fix what the readiness review found, part 1

- **Do:** Blockers first.
- **Files:** as listed
- **Read first:** the review
- **Done when:** no blocker left, or part 2 is needed
- **After:** S123 · **Merge:** audit · **Review:** strong · **Size:** M

#### [ ] S125 · Fix what the readiness review found, part 2

- **Do:** The rest, or skip if part 1 closed everything.
- **Files:** as listed
- **Read first:** the review
- **Done when:** review list empty
- **After:** S124 · **Merge:** audit · **Review:** strong · **Size:** M

#### [ ] S126 · Release notes and the v1.0 tag

- **Do:** Notes, the minor and major change rule in `CONTRIBUTING.md`, every lesson counts as version 1.
- **Files:** `CONTRIBUTING.md`, release notes
- **Read first:** section 7 of this file
- **Done when:** all criteria of section 7 hold; the tag points at a green commit
- **After:** S125 · **Merge:** word · **Review:** normal · **Size:** S · **Owner:** creates the tag or says "tag it"

## 4. Decisions of the owner

**Open, each with a recommendation**

| # | Question | Recommendation | Steps |
|--:|---|---|---|
| 2 | Name ArduPilot's own motor-loss settings before the X8 motor-failure test (A-304)? | Yes, if step S023 confirms them in the simulator | S024 |
| 3 | Final exams for v1.0 (D6): public questions only, or private ones? | Public only, called a timed final review and not a certificate | S116 |
| 4 | The table of path order: 17 of the 25 lessons get a place, 8 are optional, radio lessons enter the ArduPilot path | Yes | S062 |
| 5 | Six lessons and one quiz name a real aircraft model as the case. Rename to a neutral training wing? | Yes, during the audit of each lesson | S034, S035, S046, S047, S067 |
| 6 | Delete the 155 branches that are already merged? | Yes, any day, not a step | — |

**Standing**

| Date | Decision |
|---|---|
| 16 Dec | Pull requests go through a reviewer. Versioning starts at the ready tag (section 7) |
| 20 Dec | Audit all lessons, riskiest first. First interactivity item is spaced review; server sync and criteria tagging later. Licence unchanged (D1, A-030) |
| 22 Dec | Earlier plans are cancelled. Images: local neural networks on the owner's machine. Global decisions: strongest model; bulk work: a cheaper one |
| 23 Dec | Every practice step explains itself to a student with no development background. The course uses the imaginary Viking and ArduHEX. Missing scripts go to `examples/` with tests |
| 24 Dec | Added explanations and warnings merge after review and green CI without a question; new lessons, code and changes to existing safety instructions need his word per pull request (for text that only gets stricter replaced on 30 Dec) |
| 30 Dec | The work goes on in shifts: one session, up to three steps in a row, one reviewer. Safety text that only gets stricter merges after review and green CI; code, new material and anything looser wait for his word, collected once a day |

No grades for new practice. English is the source language; `main` is protected. Cadence and usage limits are set by the
owner in chat and are not recorded here.

## 5. What only the owner can do

| What | How | When |
|---|---|---|
| Bench check of the INAV launch abort, prop off: start the launch, try MANUAL and zero throttle, then the roll stick | step S001 describes it | after S001 is merged |
| Failsafe bench test of a Betaflight board after a custom build, props off | step S002 | after S002 |
| One hour on the server: gate, backup off the server, second administrator, phone sign-up, invite and reset | the page of commands from step S115 | before stage 6 |
| Try the Windows entry on his own PC | step S056 | 15 minutes, after S056 |
| Labs on real hardware: first `bf-failsafe`, `bf-arming-safety`, `inav-setup-wing`, `ap-safety-fs`, `el-battery-packs` | one row below per run | any time; does not block the tag |
| Hero images: 147 lessons, questions G1 to G3 in `docs/LESSON-IMAGES.md` | his machine | does not block the tag |

| Lesson | Run by | Date | Hardware or SITL | Result |
|---|---|---|---|---|
| — | — | — | — | — |

## 6. After the tag

Not cut into steps yet; the plan is revised first.

1. Spaced review of quiz questions: scheduler, question fingerprints, store and merge, page, home card (prep note `platform.md`, section 9; ship the store before the page, or sync wipes the schedule).
2. Lesson versions: front matter and validator, version in progress rows, badge, delta quiz (section 10).
3. Generated pages out of `main`, built at deploy (A-022, D2; section 3, high risk for the server).
4. Tests for the five example folders that have none; five more task banks.
5. Data and labelling in `per-yolo`, Raspberry Pi 5 in `comp-raspberry`, criteria tagging, short starter lessons.

## 7. Definition of ready

The course is tagged `v1.0` when all of these hold:

1. All lessons are merged in three languages.
2. Every lesson has passed the fact audit and its findings are closed.
3. No open critical, high or medium finding; low ones are closed or accepted with a reason.
4. Every abort in a practice section is checked against the firmware source (steps S013 to S021).
5. A cold reader finishes the desk items of the first ten steps of a path without guessing (step S071).
6. The final exams say honestly what they are (decision 3).
7. The production gate is on and a backup exists off the server.
8. Sign-up, invite and password reset are confirmed on a real phone.
9. The tag marks the commit; every lesson starts at version 1 from it.

From the tag on: every lesson carries a version; a grade stays tied to the version passed; minor fixes do not touch
progress; a major addition gets an "updated" badge and a delta quiz on the new material only; reference articles
never affect grades.

## 8. Keeping this plan current

- This is the only plan file. Do not create another plan, roadmap or next-steps document; change this one.
- A step's pull request ticks its box and corrects the numbers in section 1 that it changed.
- A run may correct the text of its own step, split a step into lettered ones and add the fix of a new danger. Reordering, dropping steps or changing a rule is a plan revision: drafted on the strongest model, approved by the owner.
- `python3 scripts/audit_status.py` gives the live audit numbers; if it disagrees with this file, the script is right.

## Log

| Date | Change |
|---|---|
| 24 Dec 2026 | Plan of 22 Dec replaced by numbered one-hour steps. Its queue: Q1 → S011; Q2 and Q6 → stages 1, 2 and 4; Q3 → S109, S110; Q4, Q16 done; Q5 done (audited 24 Dec); Q7 → S011, S116; Q8 done (#210); Q9 → S112, S113; Q10 → S117 to S122; Q11 → S116; Q12 → S115; Q13, Q15 → section 6; Q14 → stage 6 |
| 31 Dec 2026 | Merged with `main` @ `0b729d747`. Class `strict` added (decision 1 taken). Steps S001 to S008 corrected after their evidence was re-derived from the firmware source; lab-card JSON taken out of the steps |
