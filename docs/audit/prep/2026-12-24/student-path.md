# 4. The course as a student with no development background sees it

> Prep note of 24 December 2026 for the steps of `docs/PLAN.md`. Leads, not verdicts: CONFIRMED was seen in the source or run,
> SUSPECT was not. Open the cited line before you edit. Line numbers are of `d6b37a11`. Groupings and effort figures inside are
> superseded by the plan. Four lessons listed here as unaudited are done and wait in `four-audits.patch`: `bf-rates-rc`,
> `link-digital-video`, `link-telemetry-radios`, `per-fpv-footage`.

Tree: `the repository` @ d6b37a11, 24 Dec 2026. English lessons only (`E/` = `i18n/en/content/`); RU and UK were not
compared. Script: `student_path.py` in this folder (`--blocks <id>` shows one lesson, `--tsv` all). CONFIRMED = found in the
files or a primary source; SUSPECT = judgement. No critical error of the "person hurt" class was found; this was not an audit.

**For the safety reviewer first (order and overwrite, not wrong numbers)**
- CONFIRMED order / SUSPECT severity: in the Betaflight and ArduPilot paths `f-safety` is step 9 and `f-regulations` step 10, but
  labs of steps 1–8 already ask for hovers (`f-physics` step 1 item 5, `f-electricity-101` step 3, `f-mechanics` step 4,
  `f-frame-mech` step 3), motor spins and a pack load test. The limits are printed inline, the safety lesson comes after.
  INAV: step 7 of 38. PX4: step 4 of 56.
- SUSPECT medium: `E/betaflight/bf-features-tour.md:537` (seven `aux 0…6` lines incl. ARM, then `save`) and
  `E/betaflight/bf-led-buzzer.md:387` (`aux 4`, `adjrange 5`, `save`) are ready to paste. Neither practice section says that
  this overwrites the reader's own mode slots (ARM, FAILSAFE, BEEPER) or asks for a `diff all` first (0 mentions in both).
  `bf-adjustments` and `bf-servos-pwm` do ask for it.

## 1. How far the 23 Dec requirement is met

| Measure | Value |
|---|---|
| Lessons with / without a fenced block in `## practice` | 142 / 49 |
| Blocks | 510 (151 script, 109 CLI or parameters, 54 terminal, 189 output, 7 other) |
| Blocks where the script finds every element asked for | 229 = **45 %** (strict lower bound) |
| Mean share of elements found per block | 0.78 |
| Lessons with every block full | 42 of 142; score < 0.5: 5; 0.5–0.7: 21 |
| Corrected by eye: 51 flagged blocks read in 10 lessons, 15 real gaps (29 %) | about **84 %** of blocks are really explained (281 × 0.29 ≈ 82 gaps left) |

The 84 % rests on 10 lessons chosen mostly from the worst end and on my judgement: read it as "roughly 80–90 %".
**Verdict on the claim "finished": nearly true for fenced code blocks, false for the student's route.** The wave's unit was
the fence (`uav-explain-claims.md` counts "code" and "text" blocks). Four things were outside it and are now the real
obstacles: (a) no way in on Windows, (b) labs that need an aircraft the reader does not have, (c) labs that need a simulator
the path never installs, (d) 49 lessons whose steps have no fence at all.

Weakest elements (hit rate): CLI block "which window" 76/109; script "how to read" 93/151; script "what next" 109/151;
script "file + folder" 113/151; terminal "which window" 37/54; output "what / read / next" 136–138–131 of 189. Install and run
lines are nearly complete (146/151, 151/151).

What the heuristic gets wrong: it flags lessons that explain everything once at the top (`ap-vtol-modes` 0.29,
`per-visual-nav` 0.47, `mav-services` 0.50, `ros2-from-ros1` 0.57 are in fact well explained), it rewards bold labels, and it
cannot see lessons without fences, wrong text, or level of language.

## 2. Read by eye (15 lessons)

| Lesson (score) | What is exactly missing |
|---|---|
| `bf-servos-pwm` (0.28, worst) | "How to run it" at line 170 is good. After it the outputs have no legend: step 1 (191) columns `dmaopt`, `clock`; step 2 (211) `PSC`, `ARR`, "bitbang pacer"; step 6 "The frame rate" (292–296) is a bare output with no sentence after it. 181: a 7-line function under "The core of the parsing is…" without "a piece of `servo_lab.py`, nothing to type". 232 "A ready config": no window named |
| `ap-vtol-modes` (0.29) | nothing essential (reproduction at 230, columns explained above step 1). Expert density, L3 |
| `bf-adjustments` (0.38) | 212 fragment not marked as such; step 7 (312) does not say "Betaflight App → CLI tab" and does not decode the nine `adjrange` fields next to the block |
| `bf-led-buzzer` (0.42) | 260 fragment; step 7 "The config" (387): no window, no backup, overwrites `aux 4` |
| `per-visual-nav` (0.47) | 164 fragment not marked; the rest is fine (179) |
| `bf-features-tour` (0.51) | step 4 "Configuration in the CLI" (537), see the box above |
| `des-sizing` (0.55; claims file: "frame met") | step 2 is one line, "Save it as `sizing.py` and run": no folder, no "what this program does". Step 5 "Change one parameter at a time" does not say that these are arguments of `size()` in the file, or which line to edit |
| `per-yolo` (0.72) | nearly complete; no hint how long 100 epochs take, or what to do without an NVIDIA GPU at step 3 |
| `est-attitude` (0.75) | the file name `att_lab.py` stands only in a code comment (138), no "save as"; step 4 "Change one argument in `cases`" does not say where `cases` is; hardware item 2 (354): no word on how a log becomes the `gyro` / `acc` arrays |
| `comp-mavlink` (0.79) | steps 1–3 good; the `assert` block (162) has no place to put it and does not say that silence means success |
| `el-power-design` (0.79) | complete, a good model |
| `f-safety` (L1, 0.88) | text good, route broken: step 1 needs `arducopter` that "`ap-sitl` shows how to build" (283), section 3 below. The path page says "~1 h" |
| `link-elrs-start` (L1, no fences) | each step is one paragraph with 4–6 actions (step 2: choose target, release, domain, phrase, flash by one of three ways, re-read version). Needs numbered items; content is there |
| `bf-blackbox` (L2, no fences) | how to run and read are explained, but `blackbox_decode` is only "a separate program from Betaflight's blackbox-tools set" (302): not where to get it. The log is `LOG00001.01.csv` in item 1 and `LOG.01.csv` in item 3 |
| `ap-plane-tuning` (L3, no fences, not in the wave) | step 1: "`sim_vehicle.py -v ArduPlane --map --console`. Take off in AUTO with the standard mission": no window, no pointer to `ap-sitl`, no way to load that mission. Weakest practice text I read |

Also without fences and without usable commands: `ap-safety-fs` step 3 "SITL tests. For every failsafe: scenario → expected →
observed → log" lists six scenarios and no command for any of them (SUSPECT the commands exist in other lessons).

**Named but not available to the student** (CONFIRMED by search of `examples/` and the page): `plot_agl.py`
(`nav-terrain` 79, 131), `calc.py` "in the module's scratchpad" (`ops-applications` 166, 186: an author's internal leaks into
the lesson), `export_bf.py` (`eng-ci-configs` 40, 198), `wing_setup.py` (`inav-setup-wing` 161; the lesson says so itself, 170).

**Fragments that may look runnable:** a second scan found 24 short blocks without imports and without a word such as "piece" or
"add this block". Checked and real: `bf-servos-pwm` 181, `bf-adjustments` 212, `bf-led-buzzer` 260, `per-visual-nav` 164, `comp-mavlink`
162. To check: `nav-vtrn` 119, 140; `ctl-allocation` 192, 221, 255, 299; `nav-rtk` 289; `emb-protocols` 94; `bf-arming-safety`
377; `bf-setup-scratch` 159; `inav-setup-scratch` 182; `ops-weather` 114; `inav-missions` 127; `ros2-nav` 321.

**CLI blocks without a window word in the step (33 blocks, 19 lessons):** `inav-setup-wing` 4, `bf-cli` 4, `ap-setup-plane` 4,
`bf-led-buzzer` 2, `inav-mixer-vtol` 2, `ap-outputs` 2, `inav-led-pinio-beeper` 2, `ap-setup-scratch` 2, one each in
`per-visual-nav`, `ap-ahrs-choice`, `inav-geozones-landing`, `inav-mc-tuning`, `px4-outputs-servos`, `nav-rtk`, `px4-camera-gimbal`,
`px4-rc-tuning`, `ap-osd-video`, `px4-setup-vtol`, `ap-payload`. For `bf-cli` it is obvious from the subject.

## 3. The entry route

What exists and is good: `tools-overview`, "Five words you need first" (terminal, folder and path, Python and pip, venv, git, how to
unpack the lab zip) and "Installation order"; the automatic "Lab files" box above the practice.

| Gap | Evidence |
|---|---|
| **Installing WSL is taught nowhere** | `wsl --install` occurs 0 times in `content/` and `i18n/en/`. `tools-overview` 57: "on Windows, WSL … gives you one". Microsoft: one command in PowerShell as administrator, restart, installs Ubuntu (checked today, learn.microsoft.com source `WSL/install.md`) |
| **Windows ↔ WSL files** | no `/mnt/c`, `\\wsl.localhost` or `explorer.exe .` anywhere: a zip in Downloads cannot be found from the Ubuntu terminal |
| The first install is the maximum install | "Installation order" puts Python, numpy and a full ArduPilot checkout with its toolchain in one block, for a Betaflight reader who needs Python only |
| Two parallel conventions | some lessons give the Windows form `py file.py`, others say "Linux terminal or WSL". Nowhere: "pure Python labs run on Windows itself; SITL, `make`, `colcon` need Linux/WSL" |
| `python …` without the 3 | `bf-blackbox`, `bf-filters`, `bf-rpm-filter`, `inav-blackbox`, `diag-logs`, `ap-logs`, `px4-logs`, `mav-protocol`, `ros2-from-ros1`. Works in an active venv; on stock Ubuntu outside one it normally does not exist (SUSPECT, common knowledge). `mav-services` explains it well |
| **`blackbox_decode`** | named in 11 lessons (`bf-blackbox`, `bf-motor-balance`, `bf-tuning-method`, `bf-pid`, `bf-filters`, `bf-rpm-filter`, `data-python`, `ctl-signals`, `diag-logs`, `inav-blackbox`, `tools-overview`). Only `data-python` 47 says "(built with `make`)"; no commands, no download link. Upstream Readme (checked): ready executables for Windows and Mac under Releases, Linux builds from source |

**First lesson in each path that needs a tool nobody has introduced** (CONFIRMED from the path order in `data/curriculum.json`)

| Path | Python + pip before `tools-overview` | ArduPilot SITL | Other tools |
|---|---|---|---|
| Betaflight (63) | `f-safety` #9 (taught at #14) | `f-safety` #9, `tools-overview` #14 step 3; **`ap-sitl` is not in the path** | configurator: `f-motors-esc` #6; Blackbox log: `f-physics` #1 (taught at `bf-blackbox` #48); `blackbox_decode`: `diag-logs` #31 |
| INAV (38) | `f-safety` #7 (#9) | same two; **`ap-sitl` not in the path** | `inav-blackbox` #26 needs `blackbox_decode`; neither `data-python` nor `bf-cli` is in the path |
| ArduPilot (96) | `f-safety` #9 (#13) | `f-safety` #9, `tools-overview` #13; `ap-sitl` is #17 | **no radio lesson in the path** (`link-protocols`, `link-edgetx`, `link-elrs-start`, `link-elrs`), though `ap-setup-scratch` #25 wires and binds an ELRS receiver and lists `link-elrs` as prerequisite; Docker: `ros2-basics` #83 |
| PX4 (56) | `f-safety` #4 (#5) | `f-safety` #4, `tools-overview` #5, `comp-mavlink` #10 (needs a running ArduCopter SITL); **`ap-sitl` not in the path** | Docker and ROS 2: `px4-ros2` #34 before `ros2-basics` #42 |

Declared prerequisites that the path breaks (absent or later): Betaflight 4, INAV 8, PX4 23, ArduPilot 35. In Betaflight,
INAV and ArduPilot `f-aero-props` stands before its own prerequisites `f-power` and `f-motors-esc`; PX4 does not have it at all.

**Linux-only steps** (by search pattern). 79 lessons use Linux-only commands in practice; in 24 the practice section does not name an OS. 9 of them do
not point to `ap-sitl`, a PX4 setup lesson or `tools-overview` there either: `ap-intro`, `ap-plane-tuning`, `ap-setup-plane`,
`bf-custom`, `bf-tuning-method`, `comp-esp32`, `fw-reading`, `mav-sdk`, `px4-console-params`.
Cheapest fix for the SITL ones: `sitl_note()` in `scripts/build_site.py:1006` already puts a box above every SITL practice; one
more sentence there ("runs on Linux, or in WSL on Windows; installation: `ap-sitl`") covers them all in three languages.

## 4. Task banks: the lessons without `content/tasks/<id>.json` are 45, not 44

CONFIRMED: of the 147 files one is `prereq-test.json` (10 tasks), which is not a lesson. So **146 lessons have a bank (511 tasks), 45 have
none**; PLAN section 1 says 147, 511 and 44, and its "32 remaining" (section 7) are 33.

**Bank needed: the 12 of Q10, list confirmed.** `bf-failsafe` (delay + guard time, distance flown), `bf-pid` (metrics from a log),
`ap-tuning` (filter and thrust parameters from prop size), `ap-safety-fs` (battery threshold, RTL reserve, RPN), `ap-ekf` (innovation
ratios), `est-sensors` (noise, bias, drift), `est-alt-sources` (pressure to altitude, flow), `nav-resilience` (dead-reckoning
drift), `el-emi` (field of a current at a distance), `el-redundancy` (thrust margin with a motor out), `rf-link-quality` (SWR to loss,
harmonics), `px4-control` (cutoffs, cascade time constants).
**Second wave, 5, only if the owner wants more:** `emb-protocols` (baud error, I2C pull-ups; its quiz has 3 number questions),
`emb-basics` (interrupt and DMA time budget), `per-cv` (precision, recall, pixels on target), `inav-missions` (swath, units ×10⁷),
`comp-esp32` (radio duty and current).
**Not needed, 28:**

| Why | Lessons |
|---|---|
| intro or map of a subject | `ap-intro`, `inav-intro`, `px4-intro`, `comp-intro`, `px4-architecture`, `f-fc-sensors`, `tools-overview` |
| step-by-step setup, the result is a working device | `ap-quick-firmware`, `ap-quick-calib`, `ap-quick-prearm`, `link-elrs-start`, `bf-cli`, `tools-gazebo`, `ap-quadplane` |
| law, organisation, case or fault-tree reading | `f-regulations`, `ops-field`, `ops-case-studies`, `diag-troubleshooting`, `f-remote-id-security` |
| skill proved by code, a protocol trace or a log | `comp-mavlink`, `mav-services`, `mav-component`, `fw-reading`, `ros2-from-ros1`, `ap-logs`, `inav-ipf`, `link-protocols`, `link-digital-video` |

12 + 5 + 28 = 45; the sum was checked against the file list.

## 5. Final exams

| Item | State |
|---|---|
| Builder | `scripts/make_exam_bank.py` works; run today for all 5 directions, output kept outside the repo |
| Server side | migrations 0002, 0004, 0012; `pages/exam.html`, `pages/admin.html`. Not checked: whether 0012 is applied on the VPS |
| Private items | 0 in every direction: the builder prints "this bank checks recall of public answers" |
| Practice control tests | live in the browser (`pages/control.html`), drawn from public quizzes, honest as they are |

Stale numbers. `docs/FINAL-EXAMS.md` "Composition" (6 Dec) → now: betaflight 60/120/30 → **63/126/32**; inav 35/105/17 → **38/114/17**; ardupilot
87/175/39 → **96/193/40**; px4 53/106/25 → **56/112/26**; engineer 22/66/7 → **26/78/7** (modules / bank / find-the-error).
`docs/CONTROL-TESTS.md` "What exists": 176 banks, 1498 questions, 56 apply items → **191, 1670, 88**. Modules/questions/apply now:
foundation 16/132/3, operator 24/211/10, electronics 13/119/7, designer 4/32/3, integrator 19/164/11, estimation 11/98/10,
autonomy 26/227/9, engineer 26/217/7, perception 12/108/8, inav 17/159/11, px4 14/129/9, math 3/24/0, ros2 6/50/0. Its future
tense about slots 43–46 is history.

**What D6 blocks:** only the claim "graded" (at least half private items), so PLAN Q11 and readiness criterion 6. It blocks no code.
**Cheapest honest option for v1.0:** the owner accepts in writing the public-only variant (option 3 in `CONTROL-TESTS.md`), and the
course calls it a *timed final review, not a certification*. The course is declared pure self-study, so no grader is
missing. Cost: one session. It must include one text fix: `en/pages/exam.html` says "Module quizzes are self-checks: their answers are
in the public repository. Exams are different: questions and answers are stored only in the database"; with a public-only bank that is
not true (CONFIRMED text, applies as soon as such a bank is uploaded). Private banks (option 2, drafted outside the repo) wait for a
real cohort.

## 6. The 25 lessons in no firmware path

Recomputed: 191 lessons, 166 in at least one path, 25 in none.

| Lesson | Proposal (after which step) |
|---|---|
| `f-esc-firmware` | Betaflight before `bf-setup-scratch`; ArduPilot before `ap-outputs` (its declared prerequisite) |
| `bf-motor-balance` | Betaflight after `bf-blackbox` |
| `bf-tuning-method` | Betaflight after `bf-pid` |
| `rf-link-quality` | Betaflight after `rf-link-budget` |
| `ops-weather` | all four, before the first flight (Betaflight, INAV, ArduPilot meet its prerequisites; PX4 also lacks `f-aero-props`) |
| `ops-maintenance` | Betaflight after `ops-field`; ArduPilot and INAV only together with `ops-field` |
| `link-telemetry-radios` | INAV before `inav-telemetry-gcs`; PX4 after `link-elrs`; ArduPilot once the radio lessons are in |
| `ap-ahrs-choice` | ArduPilot after `ap-ekf` |
| `ap-vtol-anatomy` | ArduPilot before `ap-quadplane` (declared prerequisite) |
| `ap-vtol-modes` | ArduPilot after `ap-quadplane` |
| `ap-plane-tuning` | ArduPilot after `ap-setup-plane` |
| `f-remote-id-security` | ArduPilot and PX4 after `mav-routing` |
| `payload-gimbal` | ArduPilot after `mav-component` (`ap-payload` lists it as prerequisite and should move behind it); PX4 after `mav-component` |
| `mav-multi-vehicle` | ArduPilot after `ap-companion` |
| `el-dronecan` | ArduPilot after `el-peripherals`; PX4 before `px4-hardware-peripherals` (declared prerequisite) |
| `tools-gazebo` | ArduPilot before the Perception stage (`per-landing`, `per-depth-avoid` use Gazebo); PX4 optional |
| `ops-applications` | ArduPilot, last; optional elsewhere |
| `tx-lua-widgets`, `tx-lua-firmware` | optional; best home Betaflight "Advanced" |
| `per-fpv-footage` | optional, Betaflight |
| `ctl-sysid`, `ctl-guidance` | optional, ArduPilot (they need `ctl-theory`, which is not in that path) |
| `el-kicad` | optional, all |
| `eng-career` | optional, all; link at the end of every path |
| `ros2-from-ros1` | optional, only for owners of ROS 1 code |

17 get a place, 8 become "optional". SUSPECT: `paths` has no "optional" flag today (the only hint is a stage title, "ROS 2
(рекомендуется)"); a plain last stage "Optional" needs no new code. ArduPilot at 96 steps would grow to about 115 with the radio lessons and `ops-field`: the owner may
prefer to make its Perception stage (12) optional in the same change. Path counters are computed from the data.

## 7. The first hour: eight obstacles

1. **You must own a flying, logging aircraft in lesson 1.** The lab card of `f-physics` asks for "your drone, a scale, the motor
   datasheet" and Blackbox; steps 1–8 of the Betaflight and ArduPilot paths all do. Choosing parts is step 11, the first kit 12,
   learning to fly 16, reading a log 31 and 48. None of the eight has an "if you have no aircraft yet" branch.
2. **So lesson 1 cannot be marked complete.** `about.html`: "You mark a module as completed yourself, once the criteria are met".
   The self-check of `f-physics` requires the hover throttle from the log.
3. **Algebra after about five minutes.** `f-physics`, "Hover throttle": `u = (−(1 − e) + √((1 − e)² + 4·e·f)) / (2·e)` with
   `MOT_THST_EXPO`, `MPC_THR_HOVER`, `THR_MDL_FAC`, before motors, throttle or any firmware were introduced. L1, "15 min".
4. **Other firmwares' parameters in shared L1 lessons.** `f-mechanics` "Tilt throttle compensation" is a table of source-file
   names (`flight/imu.c`, `AC_AttitudeControl_Multi.cpp`) in lesson 2.
5. **The hub asks "Pick a firmware" and does not help to pick.** `en/index.html` has one line per path; nothing says "first time:
   Betaflight" or what each requires (hardware, OS, hours). The path cards show 63/38/96/56 steps, no hours and no price.
6. **Two orders of the same stage.** The track puts `f-aero-props` 6th, after power and motors (right by its prerequisites); the
   Betaflight, INAV and ArduPilot paths put it 3rd.
7. **The first program is the hardest one.** `f-safety` lab 1 is a 70-line pymavlink script against a self-built ArduCopter, while
   its lab 2 (`safety_calc.py`, plain Python, runs on Windows) would be the perfect first program.
8. **"Install Betaflight App, Mission Planner or QGroundControl"** (`tools-overview` step 1) gives no link or click path there; the
   only address of the Betaflight App is in the theory (line 40), the other two only in the references.

## 8. Proposed steps (one session each, three languages, ordered by value for the student)

| # | Step | Files | Done when | Word |
|---|---|---|---|---|
| 1 | **Way in on Windows.** New subsection in `tools-overview`: WSL install, opening Ubuntu, where Downloads is, unpacking a zip; "Python-only labs run on Windows, SITL needs WSL"; split "Installation order" into minimum and "only for SITL"; links at practice step 1. One sentence with the OS and `ap-sitl` in `sitl_note()` | `tools-overview`, `scripts/build_site.py`, `i18n/*/ui.json` | a cold reader gets from Windows 11 to `python3 --version`; owner tries it on own computer | owner's word (platform code) |
| 2 | **No aircraft yet, part A:** a calculation path from given example numbers + "come back after your first hover", self-check split in two | `f-physics`, `f-mechanics`, `f-aero-props`, `f-electricity-101` | lab can be completed at a desk; flight items unchanged | owner's word (labs with flights) |
| 3 | **No aircraft yet, part B** | `f-power`, `f-motors-esc`, `f-fc-sensors`, `f-frame-mech` | same | owner's word |
| 4 | **Labs that need SITL outside the ArduPilot path:** in `f-safety` lab 2 first, lab 1 "read the output, or run it after `ap-sitl`"; same for `tools-overview` step 3; self-checks to match | `f-safety`, `tools-overview` | no path demands a tool it never installs | owner's word (safety lesson) |
| 5 | **Path order and the 25 lessons:** table of section 6; `f-safety` and `f-regulations` to the front; `f-aero-props` after `f-motors-esc`; four radio lessons into ArduPilot; `ap-sitl` into PX4; `ros2-basics` before `px4-ros2` | `data/curriculum.json`, tests | 25 → 0 unassigned; prerequisite violations counted before and after | owner decides |
| 6 | **`blackbox_decode`: one place that installs it** (Windows executable, Linux build, check command), linked from the other 10 lessons; `python` → `python3` in the 9 lessons | `data-python` or `bf-blackbox`, + one-line edits | build commands run once in a clean Ubuntu | docs-only |
| 7 | **Fence-less ArduPilot labs:** window, start command, commands per scenario, expected line | `ap-plane-tuning`, `ap-safety-fs`, `ap-quadplane`, `mav-sdk` (pointer) | every SITL command run once | owner's word for `ap-safety-fs` |
| 8 | **Betaflight blocks, worst four:** legends for outputs, "piece of the file" labels, CLI window, `diff all` before and "overwrites your slots" | `bf-servos-pwm`, `bf-features-tour`, `bf-led-buzzer`, `bf-adjustments` | 0 real gaps on re-reading | owner's word for the CLI warnings |
| 9 | **CLI window line, INAV and ArduPilot** | `inav-setup-wing`, `inav-mixer-vtol`, `inav-led-pinio-beeper`, `inav-geozones-landing`, `inav-mc-tuning`, `ap-setup-plane`, `ap-outputs`, `ap-osd-video` | `console.where` 76/109 → about 93/109 | docs-only |
| 10 | **"Save as", fragments, "how to change it"** | `des-sizing`, `est-attitude`, `ctl-allocation`, `nav-vtrn`, `comp-mavlink`, `nav-rtk`, `ops-weather` | fragment scan has no real hits | docs-only |
| 11 | **Scripts named but not shipped:** ship with a test, or drop the name | `nav-terrain`, `ops-applications`, `eng-ci-configs`, `inav-setup-wing` | list C of the script empty of real hits | owner's word (code) |
| 12 | **Simplify the first two lessons:** formulas and firmware tables of obstacles 3–4 into a "Deeper" / "Reference" part, nothing deleted; "which path is mine" text on the hub | `f-physics`, `f-mechanics`, hub | first screens hold one formula, T/W | owner's word (hub) |
| 13 | **Exams, honest v1.0 text** + refreshed tables of section 5 | `docs/FINAL-EXAMS.md`, `docs/CONTROL-TESTS.md`, exam page text | owner's written choice on D6 recorded in PLAN | D6 |
| 14–16 | **Task banks**, 4 lessons each: (`bf-failsafe`, `bf-pid`, `est-sensors`, `est-alt-sources`), (`ap-tuning`, `ap-safety-fs`, `ap-ekf`, `px4-control`), (`el-emi`, `el-redundancy`, `rf-link-quality`, `nav-resilience`) | `content/tasks/`, `i18n/*/content/tasks/` | validator green, formulas recomputed; only after the lesson's audit | as in Q10 |
| 17 | `link-elrs-start` steps into numbered actions; other CLI blocks left from section 2 | `link-elrs-start`, `px4-outputs-servos`, `px4-rc-tuning`, `px4-camera-gimbal`, `ap-payload` | one action per item | docs-only |

Steps 1–5 remove the reasons to quit in week one; 6–11 finish the explanation wave; 12–17 are polish and Q10/Q11. Re-run
`student_path.py` after 8–10 and compare the hit rates.
