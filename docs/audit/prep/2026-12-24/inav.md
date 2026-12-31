# 1 — INAV (13) + bf-rates-rc, link-digital-video, link-telemetry-radios, per-fpv-footage

> Prep note of 24 December 2026 for the steps of `docs/PLAN.md`. Leads, not verdicts: CONFIRMED was seen in the source or run,
> SUSPECT was not. Open the cited line before you edit. Line numbers are of `d6b37a11`. Groupings and effort figures inside are
> superseded by the plan. Four lessons listed here as unaudited are done and wait in `four-audits.patch`: `bf-rates-rc`,
> `link-digital-video`, `link-telemetry-radios`, `per-fpv-footage`.

Tree d6b37a11. EN = `i18n/en/content/<stack>/<id>.md`, RU = `content/<stack>/<id>.md`, UK = `i18n/uk/content/<stack>/<id>.md`. Line numbers are EN unless marked. RU and UK line numbers coincide with each other.
Pinned tag for all INAV lessons: **iNavFlight/inav `9.1.0`** (front matter "checked against 9.1.0"). Raw source: `https://raw.githubusercontent.com/iNavFlight/inav/9.1.0/src/main/...`. Older lessons still link `blob/master` in their references (intro, gps, setup-wing, missions, wing, ipf): repin to 9.1.0 during the audit.

## 0. DANGEROUS, live on the site (fix before any routine audit)

### D1. CONFIRMED (read in source, not flown): the wing launch abort "MANUAL, throttle to zero" does not stop the motor
- Where: `inav-setup-wing` EN 89 (card), 257 (F2); RU/UK 91, 259. `inav-wing` EN 92 (card), 107 (step 3.2); RU/UK 94, 109. `pages/setup-cards.html` (ru/en/uk source + generated copies), row "Auto launch and the first throw".
- Lesson: "if in the first 2 s the wing banks more than 45° or dives, MANUAL at once, throttle to zero, glide straight ahead".
- Source 9.1.0: `fc/fc_core.c:748` turns MANUAL on only if `!navigationRequiresAngleMode()`; the three `NAV_STATE_LAUNCH_*` states carry `NAV_REQUIRE_ANGLE` (`navigation/navigation.c:971–1007`), and "LAUNCH mode has priority over any other NAV mode" (`navigation.c:4557`). In `navigation/navigation_fw_launch.c` IN_PROGRESS writes `rcCommand[THROTTLE] = launch_throttle` every cycle, so the throttle stick is ignored. What ends a running launch: roll/pitch deflection > `nav_fw_launch_land_abort_deadband` (default 100 of 500 after deadband and expo; with `rc_expo` 70 that is about 45 % of the travel, computed), `nav_fw_launch_max_altitude`, `nav_fw_launch_timeout` (5 s), NAV LAUNCH switch off with throttle low (not with `feature FW_LAUNCH`), or disarm. The OSD itself says "MOVE THE STICKS TO ABORT".
- Effect: a pilot who flips MANUAL, closes the throttle and keeps the sticks centered ("glide straight ahead") has the motor at 1700 for up to 5 s in a banked or diving wing.
- Proposed wording: "MANUAL and throttle to zero, and at once push roll or pitch past half travel: while the launch runs INAV ignores the MANUAL switch and the throttle stick, only this stick movement ends it (`nav_fw_launch_land_abort_deadband`). Then level the wing by hand and land. If the stick does nothing, disarm." Add a bench step to B7 (prop off): start the launch, try MANUAL + zero throttle (motor keeps running), then the stick (motor stops).
- `inav-geozones-landing` 169, 206 already explains this deadband, but only for landing. No lesson says it for launch except `inav-wing` 38 ("or until the sticks are moved").

### D2. CONFIRMED (source): MANUAL does not end RTH on a wing while the RTH switch is on
- Where: `inav-wing` EN 109 "RTH from 150–200 m, finger on MANUAL" (RU/UK 111), EN 28 "MANUAL … must always be on a switch: it is the last resort"; `inav-setup-wing` EN 89 "no RTH in 2 s, heading to people: MANUAL" and 260 (F5; RU/UK 91, 262). Both lessons put MANUAL on its own switch and ANGLE/CRUISE/RTH on another (wing 103, setup-wing 191–193), so the RTH switch stays on when MANUAL is flipped.
- Source: `navigation.c` `selectNavEventFromBoxModeInput()`: `BOXNAVRTH` returns SWITCH_TO_RTH **before** the line "MANUAL mode has priority over WP/PH/AH"; `forcedRTHActivated` (failsafe, FAILSAFE switch) is earlier still; and `fc_core.c:748` blocks MANUAL while RTH requires ANGLE. MANUAL does end WP, POSHOLD, CRUISE, ALTHOLD.
- Proposed wording: "move the mode switch from RTH to ANGLE, and only then MANUAL if needed; a FAILSAFE switch: turn it off; after a radio-off test: radio on and move roll/pitch/yaw past `failsafe_stick_threshold` (50)". The same fact for ANGLE was fixed in `inav-blackbox` 283 (A-169); it was never spread to the wing lessons. Cross-check `inav-geozones-landing` 227 ("finger on MANUAL").

### D3. CONFIRMED (source): `inav-intro` puts RTH on a switch without a way out
- EN 195 (RU/UK 197): "NAV ALTHOLD, NAV POSHOLD and NAV RTH go on a three-position switch". All three positions are navigation, yet EN 182, 213, 214 (RU/UK 184, 215, 216) tell the student "finger on the ANGLE position", "any drift or circling means ANGLE and land". `selectNavEventFromBoxModeInput()` never looks at ANGLE, so ANGLE on another switch ends nothing.
- `inav-setup-scratch` 203–206 (audited) has the right layout: AUX2 low = nothing (ANGLE always on), middle = POSHOLD, high = RTH. Proposed: copy that layout; ALTHOLD on a separate two-position switch.

D1–D3 change existing safety instructions: they need the owner's own "влей" per PR. Suggested as one small safety PR (3 lessons + setup cards, ru/en/uk), before group G1.

## 1. Table
Task bank = `content/tasks/<id>.json`. All 17 have a quiz. "Paper" = calculation lab with answers in the text.

| Lesson | Risk | EN words | Task bank | To run in the lab | Version claimed → tag | Audit size |
|---|---|---|---|---|---|---|
| inav-setup-wing | 5 | 5836 | yes (4) | one inline `python3 -c`; `wing_setup.py` output quoted, script not shipped (recompute 126/133/138 mm, MAC 229); 8 CLI blocks; SITL config part; flight on hardware | 9.1.0 → inav 9.1.0, inav-configurator 9.1.0 (`js/model.js`, `tabs/sitl.js`) | L |
| inav-wing | 5 | 3272 | yes (2) | none (paper) | 9.1.0 → 9.1.0 | M |
| inav-gps | 4 | 4179 | yes (2) | none; one CLI block (RTH) | 9.1.0 → 9.1.0 | M |
| inav-missions | 4 | 3594 | **no** | inline `wp_gen.py` (plain Python, output quoted); `wp` lines can be fed to INAV SITL | 9.1.0 → 9.1.0 | M |
| inav-intro | 4 | 5145 | **no** | none | 9.1.0 (compares 8.0.1, 9.0.0) → three tags | L (35-row migration table) |
| bf-rates-rc | 4 | 13060 | yes (6) | `examples/bf-rates-rc` `rates_lab.py`, `ff_lab.py` (plain Python; 10 tests pass here); zip exists | BF 2025.12.5 and 4.5.3 → betaflight tags `2025.12.5`, `4.5.3` | L |
| inav-ipf | 4 | 4184 | **no** | `logic` lines, could go to INAV SITL | 9.1.0 → 9.1.0 | M |
| inav-adjustments | 3 | 7190 | yes (5) | paper; numbers come from a Python model that is not in the repo | 9.1.0 → 9.1.0 | L |
| inav-mc-tuning | 3 | 8037 | yes (6) | paper; script not shipped | 9.1.0 → 9.1.0 | L |
| inav-sensors-extra | 3 | 7446 | yes (4) | paper | 9.1.0 → 9.1.0 | L |
| inav-led-pinio-beeper | 3 | 8778 | yes (7) | paper + `logic`/`aux` lines | 9.1.0 → 9.1.0 | L |
| inav-telemetry-gcs | 3 | 7669 | yes (8) | paper; bench with script not shipped | 9.1.0 → 9.1.0 | L |
| inav-blackbox | 2 | 5892 | yes (1) | `examples/inav-blackbox-report` (plain Python; 7 tests pass here); SITL for step 2 | 9.1.0, blackbox-tools cf74006 → 9.1.0 | M |
| inav-osd-hd | 2 | 5390 | yes (6) | paper | 9.1.0 → 9.1.0 | M |
| link-telemetry-radios | 2 | 3796 | yes (3) | inline `link_load.py` (pymavlink + radio or SITL) | ArduPilot 4.7.3, PX4 v1.18.0, SiK 2.x, ELRS 4.1.0 | M |
| link-digital-video | 2 | 3013 | **no** | none | BF 2025.12.5, INAV 9.1.0, ArduPilot 4.7.3; DJI/HDZero/Walksnail pages | S |
| per-fpv-footage | 1 | 6012 | yes (5) | paper (exposure, card, tilt) | BF 2025.12.5, Gyroflow 1.7; vendor specs | M |

Good news: I matched every `snake_case` setting in the 13 INAV lessons against `settings.yaml` 9.1.0 by script (existence, default, range) and compared the quoted defaults by eye. No wrong default found, no invented setting. The auditor may skip re-reading defaults and spend the time on behavior (modes, priorities, units, order of steps).

## 2. What to verify first, per lesson

**inav-setup-wing** — sources: `navigation.c`, `navigation_fw_launch.c`, `navigation_fixedwing.c`, `flight/failsafe.c`, `flight/servos.c`, `flight/pid_autotune.c`, `docs/SITL/SITL.md`, configurator `js/model.js`
- D1, D2 (89, 257, 260).
- 208, 251: "without GPS … LAND spiral: −20°, 10° dive". SUSPECT incomplete: `applyFixedWingEmergencyLandingController()` uses the fixed pitch only without an altitude estimate and the fixed roll/yaw only without a position; with a working barometer the pitch comes from the altitude controller. Matters for what the student expects to see in B6.
- 257: "does not climb within 5 s at full throttle, throttle to zero": the launch itself lasts up to 5 s and ignores the throttle stick (D1); reword together.
- 237: `nav_fw_launch_max_altitude = 3000` ends the launch at 30 m; what throttle and mode the wing has after that (throttle stick must already be raised).
- 251 B6: arms with throttle 30 % and radio off, prop off: OK; check that a wing without fix can arm at all with RTH assigned and that failsafe with a fix on the bench does not land/disarm at once.
- 94–102: console output is quoted from docs for "INAV 6.1.0 SITL" while the lesson pins 9.1.0; rerun or label.
- 161–170: `wing_setup.py` output with no script (owner's rule of 23 Dec "missing scripts → examples/ with tests"): recompute by hand or ship.
- 178–184: Li-ion 3.0/3.3 V per cell, capacity warning/critical = *remaining* mAh (default unit): check meaning.

**inav-wing** — same sources
- D1, D2 (28, 92, 107, 109).
- 61, 81: "LAND on a fixed wing is a downward spiral": same SUSPECT as above.
- 73: `small_angle = 180` in the worked example removes the tilt check at arming with no word of warning; intro 64 says 25° default. Add the reason or drop.
- 67: launch detection by `nav_fw_launch_velocity`; `isForwardLaunched` needs a valid GPS heading and forward acceleration. The "2 s of shaking arms the motor" consequence is only hinted.
- 47–51: autotune 250 samples × 20 ms = 5 s: CONFIRMED (`pid_autotune.c:56–58`). Rates only in ACRO/HORIZON: read.
- 70: old landing vs `fwapproach`; must agree with `inav-geozones-landing` (audited).

**inav-gps** — `navigation.c` (RTH init ~1497–1660, sanity 3159), `navigation_multicopter.c:949`, `io/gps.c:651`, `fc_msp_box.c`
- 90: "no altitude estimate → holds the fixed throttle `failsafe_throttle`". CONFIRMED code (`navigation_multicopter.c:964`), but the lesson does not say the default is **1000, i.e. zero throttle: the copter falls**. No multirotor INAV lesson (setup-scratch included) names this default or tells how to set it. Add the sentence and a rule. Highest-value addition here.
- 90: "descent at `nav_emerg_landing_speed` (500 cm/s)": the controller uses `ROC_TO_ALT_TARGET`, so the rate falls near the takeoff altitude; for a wing it is not a rate at all. SUSPECT, reword.
- 98–101: min distance → lands on the spot: CONFIRMED for multirotor; for an airplane the RTH switch inside 5 m does nothing (only failsafe RTH works). Not said. Abort threshold 500 m of growth: CONFIRMED, the text "if the distance is increasing" hides the 500 m at first reading.
- 155: abort "if within 3 s it does not turn toward home". CONFIRMED consistent: a multirotor yaws to home during the climb. But the altitude at which to start is not given, and the step 3 config climbs to 50 m; say so (setup-scratch uses 30 m).
- 138: lab sets landing ALWAYS, the worked example FS_ONLY: fine, but one line why.
- 26, 29: heading without compass, ≥ 6 satellites CONFIRMED (`gps.c:653`), ground speed 3 m/s: check the next line.
- 47: `status` texts; 53/206 HDOP ≤ 2 vs intro ≤ 1.5–2.

**inav-missions** — `navigation.c` 1960–2141, 4260–4302, 4800–4815; `navigation.h`; `failsafe.c:341`; `cli.c`
- 103, 156: "nobody within 15 m of any leg" without "30 m for 7″+ and wings" (all other lessons have it): CONTRADICTION, see section 3.
- `failsafe_mission_delay` 0 / N / −1: CONFIRMED (`failsafe.c`). With −1 a lost link never triggers failsafe: the text says so; check that the danger is visible in the practice.
- JUMP adjacency and "not first": CONFIRMED (`navigation.c:4807`). `nav_wp_max_safe_distance` is meters: CONFIRMED.
- RTH `p1 > 0` allows landing: check against `nav_rth_allow_landing` priority (diagnostics says NEVER wins).
- What the aircraft does after the last waypoint if it is not RTH.
- Flag 72 (0x48) home waypoint, `nav_wp_mission_restart` value names, multi-mission operand bug claim ("read from the code").
- Run `wp_gen.py`, feed the `wp` block to INAV SITL. No task bank.

**inav-intro** — `settings.yaml` of 8.0.1, 9.0.0, 9.1.0, `fc_core.c`, `cli.c`, release notes 9.0.0/9.1.0
- D3 (195).
- Flag table: yaw-right bypass "with any value" for a distant first waypoint.
- `fixed_wing_auto_arm`: "the only way to disarm is a power cycle": safety claim, check.
- "CAN: `USE_DRONECAN` defined, no driver in the tree" and "665 → 677 settings": script it.
- Upgrade order: props off before battery (step 6) comes after pasting an old diff (step 4): move the props-off line to step 1. SUSPECT.
- The file is long; split into two steps: safety/practice, then the migration table. No task bank.

**inav-ipf** — `programming/logic_condition.{c,h}`, `docs/Programming Framework.md`
- Operation and operand numbers 0–56 / 0–49 / modes / waypoints: CONFIRMED against `logic_condition.h` 9.1.0. Units in the header comments are stale ("Volt / 10"); the lesson's 0.01 V needs one look at `sensors/battery.c:516`.
- Lab (243) and worked example: the protection that forces RTH is described in words only; no complete `logic` lines for DELAY → AND → STICKY → override. A student will invent the channel number, and operation 38 on a wrong channel is throttle or ARM (`inav-led-pinio-beeper` 153). Owner's 23 Dec rule: give the full block, explain each field. Repeat the operation 38 warning here; now only the other lesson has it.
- Operation 22 "bypasses all arming checks": check and mark as "do not use".
- Reset switch is the only exit from the latched RTH (ANGLE and MANUAL do not end it, D2): say it.
- Flag 1 latch semantics; rule rate 10 Hz; 64 conditions on every target. No task bank.

**inav-mc-tuning** — `flight/pid.c`, `ez_tune.c`, `rc_curves.c`, `settings.yaml`
- 76–85: TPA above 100 % gives a negative factor on a multirotor: CRASH-type claim, read `calculateMultirotorTPAFactor()`.
- 142–177 EZ Tune arithmetic and table B/C (365–): recompute with a 40-line script; ship it to `examples/` or drop "produced by a script".
- 230s practice: `rate 133 °/s`, 5.66 m/s², kP divisors 31 / 4 / 1905 / 7270.
- "If it oscillates or drifts, switch to ANGLE": valid only if ANGLE is a position of the same switch (D3).
- RPM filter needs ESC telemetry (port function 262144), no `dshot_bidir`: check `io/serial.h`, `mixer`/`rpm_filter`.

**inav-adjustments** — `fc/rc_adjustments.{c,h}`, `rc_controls.c`, `fc_core.c processRx`
- Function table 0–60 (90–119): script it against `adjustmentFunction_e`.
- 123: function 54 limit 200 on a multirotor; "one step per receiver frame" runaway (Dangers): the lesson says it is only a model; keep the label.
- 152–177: stick commands table, 0.4 s; "Zero Yaw".
- 187: `MIXER PROFILE 2` with props on the bench starts other motors: good warning, keep.
- Flight step 4: 15 m (30 m) present.

**inav-sensors-extra** — `navigation_pos_estimator_agl.c`, `_flow.c`, `sensors/{pitotmeter,opflow,rangefinder}.c`
- SURFACE mode "lowers the aircraft by itself", 50/200 cm/s: read in `navigation_multicopter.c`.
- 350: "Nobody in the flight area" with no number for the outdoor multirotor case; other lessons: 15/30 m.
- 208–211: `apa_pow` 120 with double airspeed → factor 0.44; pitot failure corridor 30–200 %.
- `inav_allow_dead_reckoning = ON` for flow hold: say it also affects behavior after GPS loss outdoors (link to `inav-gps` 90). SUSPECT missing.

**inav-led-pinio-beeper** — `io/{ledstrip,piniobox,beeper}.c`, `fc_msp_box.c`, `logic_condition.c`
- Box ids 47/48/57/58, 34, 37, 56: CONFIRMED.
- `aux 6 48 7 …` + rule 4 `38 0 12` (CH12 = AUX8 = index 7): consistent, recheck off-by-one in ru/uk.
- "failsafe: channels hold their last values, so PINIO does not change": check `rx.c`, it decides whether VTX power survives failsafe.
- 1.44/2.98/2.16 A, 27 shots: recompute (looked right).

**inav-telemetry-gcs** — `rx/{rx,msp_override}.c`, `telemetry/*.c`, `io/serial.c`
- 207–232: override timing (700 ms / 900 ms) and "`MSP2_INAV_SET_AUX_RC` latches until reboot": the most safety-relevant claims; read in source.
- Invalid port pair resets the whole table, 3 MSP ports maximum: `io/serial.c`.
- Byte budget numbers: recompute.

**inav-blackbox** — `blackbox.c`, `failsafe.c`, `examples/inav-blackbox-report`
- 0.7 s timing CONFIRMED by constants; `navState` ids table; disarm reasons.
- Step 3 (heading "A failsafe on the bench without props"): "throttle just above zero, transmitter off" prop-off: OK.
- Tests pass (7). Low risk; mostly run the lab and check the ru/uk outputs.

**inav-osd-hd** — `io/osd.c`, `displayport_msp_osd.c`: layouts, grid sizes, alarm units (cm/s, tenths). No flight. The antenna and fan rule is present.

**bf-rates-rc** — BF tags 2025.12.5 / 4.5.3 `fc/rc.c`, `config/config.c`, `rx/rx.c`
- A-435, section 3.
- 590: abort = "return the switch to position 1". In the blind variant position 1 is an unknown profile, uploaded by a script and possibly wrong (lesson itself warns yaw may be "almost dead"). Not a safe state. Proposed: abort = level and land, ANGLE on a switch; bench-check yaw maximum of all three before the flight by someone else, or fly non-blind first. SUSPECT-safety.
- 595 area: `blackbox_mode = ALWAYS` must be set back (it is).
- Three links to `raw.githubusercontent.com/betaflight/betaflight.com/master/docs/...` (662, 665, 666: Debug-Modes, 4-3-Tuning-Notes, Rate-Calculator) return 404: CONFIRMED. A-425 says "fixed with their own audit".
- 129–137 `rxrange` limits 885…2115 and 300 ms; SCALE/CLIP; 4 rate profiles.
- Longest text (13k words): two steps (text + labs, then ru/uk and tasks).

**link-telemetry-radios** — SiK `Firmware/radio/parameters.c`, PX4 `mavlink/module.yaml` v1.18.0, ELRS 4.1.0
- SiK defaults (64, 57, MAVLINK 1, MAX_WINDOW 131, duty 100): CONFIRMED.
- `MIN/MAX_FREQ`, `NUM_CHANNELS` defaults are 0 = by board; lesson says "at the firmware defaults": fine.
- ELRS capacity table and `RSSI_TYPE = 5`, `SERIALn_BAUD = 460`; `MAV_0_*` PX4 table.
- Fade-margin math OK. Bench only.

**link-digital-video** — ArduPilot `AP_OSD`/`AP_MSP` 4.7.3, BF `osd_displayport_device`
- 42 / `OSD_TYPE = 5` / `MSP_OPTIONS` bits; must agree with `ap-osd-video`, `bf-hd-osd-video`.
- Goggles matrix: vendor data as of Nov 2026, one source is grade C (rcdrone). No task bank.

**per-fpv-footage** — math only is checkable offline: 5.45 stops, 146 ISO, 3.6 GB, 52.4°: looked right. Vendor specs (masses, bitrates, "O4 Pro 2026 gyro ICM-40609-D") need the web.

Environment note: from this machine `github.com` HTML, ardupilot.org, mavlink.io, expresslrs.org, betaflight.com, gyroflow and vendor hosts are blocked for curl; `raw.githubusercontent.com` works. Audit from raw files (ardupilot_wiki, mavlink XML, ELRS Docs repo). The vendor pages for `per-fpv-footage` and `link-digital-video` need another tool or the owner allowing the hosts; otherwise mark "not verified".

## 3. Contradictions with audited lessons
f-safety (143, 184): nobody within 15 m for 5″, 30 m for 7″ and larger and X8, around takeoff and along the whole path.

| Topic | Says | Against | Verdict |
|---|---|---|---|
| Exit from RTH | wing 109, setup-wing 89/260: MANUAL | blackbox 283 (A-169): turn the RTH switch off | wing lessons wrong (D2) |
| Mode switch | intro 195: ALTHOLD/POSHOLD/RTH on 3 positions | setup-scratch 203–206: off/POSHOLD/RTH, ANGLE always on | intro wrong (D3) |
| Distance on missions | missions 103, 156: 15 m only | f-safety and intro/gps/mc-tuning/adjustments/ipf: 15 m, 30 m for 7″+; wings 30 m | add "(30 m for 7″+ and any wing)" in ru/en/uk |
| Outdoor flight with sensors | sensors-extra 278, 350: "nobody in the flight area" | same | add the numbers |
| "RTH did not start" time | setup-scratch 1.5 s; setup-wing 2 s; gps 3 s | — | pick by craft; explain (0.7 s failsafe delay + turn) |
| RTH test distance | intro, gps, setup-scratch 30–50 m; wing 150–200; setup-wing 200–300, radio-off 150–300 | — | two wing lessons: align to one range |
| RTH altitude | gps lab 50 m; setup-scratch 30 m; setup-wing 50 m; default 10 m | — | not an error; gps should say "above your tallest obstacle" beside the number |
| HDOP before flight | intro ≤ 1.5–2; gps, scratch, setup-wing ≤ 2 | — | use ≤ 2 |
| `failsafe_throttle` default 1000 | gps 90 silent, wing 61 "check under load" | — | add the value and its effect to gps and setup-scratch |
| Props off | present in every bench part | — | consistent; intro upgrade order: move earlier |

### A-435 (not in the register; last id there is A-599, see the patch note below)
- EN 288 (card): "for the flight, a field with a 50 × 50 m margin and nobody inside, ACRO, from 5 m up". EN 590: "A field with a 50 × 50 m margin with nobody inside it, ACRO mode, a height of 5 m or more, Blackbox ≥ 1 kHz. In every profile: 30 s of smooth passes, 5 each of rolls and flips, a series of fast stick stabs."
- RU 290: «полёт — поле с запасом 50 × 50 м без людей, ACRO, высота от 5 м». RU 592: «Поле с запасом 50 × 50 м, внутри никого, режим ACRO, высота от 5 м, Blackbox ≥ 1 кГц. В каждом профиле: 30 с плавных пролётов, по 5 бочек и флипов, серия быстрых стабов стиком.»
- UK 290: «політ — поле із запасом 50 × 50 м без людей, ACRO, висота від 5 м». UK 592: «Поле із запасом 50 × 50 м, усередині нікого, режим ACRO, висота від 5 м, Blackbox ≥ 1 кГц. У кожному профілі: 30 с плавних прольотів, по 5 бочок і фліпів, серія швидких стабів стіком.»
- Others: nobody within 30 m, sharp inputs from 15 m: bf-pid 156/184, bf-blackbox 264, bf-filters 144, bf-tuning-method 190/577, bf-pid-reg-in-bf 301. bf-adjustments 174/336: flips above 10 m, 15 m (30 m for 7″+). tools/data-python 241/505: sharp roll inputs from 5 m. The last two are the same topic; decide them together.
- 50 × 50 m is at most 25 m to the edge, so it is also weaker than 30 m.
- Proposed EN: "An open area with nobody within 30 m of the takeoff point and the whole flight path, ACRO, at least 15 m up for rolls, flips and stick stabs (ANGLE on a switch); switch the profile only in level flight at that height. Abort: stop the maneuver, switch to ANGLE, land."
- RU: «Открытое место, никого ближе 30 м от точки взлёта и всей траектории, ACRO, бочки, флипы и стабы — не ниже 15 м (ANGLE на тумблере); профиль переключай только в ровном полёте на этой высоте. Прерывание: прекрати манёвр, ANGLE, посадка.»
- UK: «Відкрите місце, нікого ближче 30 м від точки зльоту й усієї траєкторії, ACRO, бочки, фліпи й стаби — не нижче 15 м (ANGLE на тумблері); профіль перемикай лише в рівному польоті на цій висоті. Переривання: припини маневр, ANGLE, посадка.»
- A-434 and A-435 were already numbered in a finished patch, `four-audits.patch` in this folder: keep those ids.

## 4. Audit PRs, by risk
Effort: 1 unit = one small cold session (one step of the 3-hourly routine). Reviewer pass and pub are included in the last unit of each group. These are my estimates from text size, not measured.

| PR | Lessons | Shared sources (open once) | Units | Notes |
|---|---|---|---|---|
| G0 safety hotfix | D1, D2, D3 in inav-wing, inav-setup-wing, inav-intro, setup-cards; A-435 in bf-rates-rc; 30 m in inav-missions; `failsafe_throttle` line in inav-gps | `navigation.c`, `navigation_fw_launch.c`, `fc_core.c:748` | 2 | ru/en/uk; new register rows; owner's word needed. Second unit: review + pub |
| G1 wing | inav-setup-wing, inav-wing | `navigation_fw_launch.c`, `navigation_fixedwing.c`, `servos.c`, `pid_autotune.c`, `failsafe.c`, configurator `js/model.js`, `tabs/sitl.js` | 4 | ship or drop `wing_setup.py`; SITL config run |
| G2 navigation | inav-gps, inav-missions, inav-intro | `navigation.c`, `settings.yaml`, `failsafe.c`, `gps.c`, `cli.c`, release notes | 5 | intro migration table is a unit of its own; task banks for missions and intro are a separate content step |
| G3 logic and overrides | inav-ipf, inav-led-pinio-beeper, inav-telemetry-gcs | `logic_condition.c`, `rx/rx.c`, `rx/msp_override.c`, `fc_msp_box.c`, `io/serial.c` | 5 | full `logic` block for the protection lab; task bank for ipf separately |
| G4 tuning | inav-mc-tuning, inav-adjustments | `pid.c`, `rc_adjustments.c`, `ez_tune.c`, `rc_curves.c`, `rc_controls.c` | 4 | one model script for both labs in `examples/` |
| G5 rates | bf-rates-rc | BF 2025.12.5 and 4.5.3 `fc/rc.c` | 3 | alone: 13k words, other firmware |
| G6 sensors and data | inav-sensors-extra, inav-blackbox, inav-osd-hd | `navigation_pos_estimator*.c`, `sensors/*`, `blackbox.c`, `osd.c` | 5 | low flight risk except SURFACE |
| G7 links and video | link-telemetry-radios, link-digital-video, per-fpv-footage | SiK, PX4 module.yaml, AP_OSD; vendor pages | 4 | vendor hosts blocked here |

Total about 32 units (G0 2, G1–G5 21, G6–G7 9). G0 first and alone. G6 and G7 can wait for v1.0 with a "not fact-audited" mark.
