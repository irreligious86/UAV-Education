# Analysis 2: 18 lessons without a fact audit (autonomy + estimation)

> Prep note of 24 December 2026 for the steps of `docs/PLAN.md`. Leads, not verdicts: CONFIRMED was seen in the source or run,
> SUSPECT was not. Open the cited line before you edit. Line numbers are of `d6b37a11`. Groupings and effort figures inside are
> superseded by the plan. Four lessons listed here as unaudited are done and wait in `four-audits.patch`: `bf-rates-rc`,
> `link-digital-video`, `link-telemetry-radios`, `per-fpv-footage`.

Tree: the repository at d6b37a11. Line numbers are EN; RU/UK are usually EN + 2. Source used for one-look checks: ArduPilot tag Copter-4.7.3 = Plane-4.7.3 (same commit). CONFIRMED = seen in source or run here. SUSPECT = not checked. No SITL binary on this machine, so nothing below was flown.

## 0. Dangerous or live safety gaps (read first)

| # | Where | What | Status |
|---|---|---|---|
| D1 | `nav-indoor` "Moving to real hardware" L284-302, lab card L141; `est-alt-sources` step 4 L111-118 | Indoor Loiter flights, no word about the radio/battery failsafe action. `FS_THR_ENABLE` defaults to 1 = RTL (`ArduCopter/Parameters.cpp:129`). With an origin set (nav-indoor A.3 tells the student to set it) home gets set at arming, `position_ok()` accepts a flow/VISO relative position (`system.cpp:221-275`), so RC loss gives RTL, which climbs to min(15 m, 3 x distance to home) (`mode_rtl.cpp:546-555`): 2 m from home = climb to 6 m, into the ceiling. Fix: before the first indoor flight `FS_THR_ENABLE = 3` (Land), `BATT_FS_LOW_ACT` and `BATT_FS_CRT_ACT` = 1 (Land) or 0 with a timer, no RTL/SmartRTL/Auto on any switch, test on the bench with props off. est-alt-sources has no origin step, there RTL is refused and it falls back to Land, but say it anyway. | CONFIRMED from source, not run |
| D2 | `ap-lua` L85 (`revert_param.lua` row: "manual in-flight tuning with the `TUNE` knob ... the switch reverts it if an oscillation starts (`ap-aux-tune`)") | False safety net. The applet writes the old values ONCE per flick (`done_revert`, `applets/revert_param.lua`), while `Copter::tuning()` writes the knob value 3 times a second (`Copter.cpp:755`, `tuning.cpp:33-60`). With `TUNE` active the oscillating gain is back within 0.33 s. Also "values at boot" = the values in RAM when the script loads, which the knob may already have changed. Fix: with `TUNE` the abort is knob to the middle (as `ap-aux-tune` says) or `TUNE` off; the applet is for GCS tuning. | CONFIRMED (code); the boot-value part SUSPECT |
| D3 | `ap-lua` L80 "a motor failure test on a hexa or an X8 in SITL and in the field" against L179 "On a real vehicle ... only on an octocopter ... never on a quad" and the lesson's own run (hexa lost height, on the ground 24 s after the cut, L380) and `ap-heavy` L119 "octo only" | A student who reads the theory cuts a motor on a real hexa. Fix L80: "X8/octo in the field per `ap-heavy`; a hexa only in SITL". | CONFIRMED contradiction |
| D4 | `ap-lua` L90-113 `esc_temp_guard.lua` | While t >= 100 C the script re-sends LAND every 500 ms if the mode is not LAND: the pilot cannot take over with the mode switch (over water, people, trees). `examples/lua-protection/scripts/guard.lua` does it right (`acted` flag, once per flight). Fix: act once per arming; keep the pilot's switch as the last word; say how to abort (`RCx_OPTION = 316` or mode switch after one action). | CONFIRMED by reading the code |
| D5 | `est-alt-sources` L65-66 (table): "Precision landing: POSZ 2 RangeFinder", "Forest: POSZ 2 RangeFinder (low)"; same advice in `est-kalman` L278 and est-alt-sources L129 (diagnostics) | Rangefinder as the PRIMARY EKF height for vehicles that fly high or over uneven ground. The lesson's own quiz says the opposite ("only for flying near the ground", quiz fragment `EK3_SRC1_POSZ,2` at 60 m is the planted error). EKF3 falls back to baro after 0.5 s without range data (`AP_NavEKF3_PosVelFusion.cpp` `selectHeightForFusion`), so the height reference switches in flight. Precision landing needs the rangefinder for landing and surface tracking, not as POSZ. `EK3_RNG_USE_HGT` has the same warning in its description (flat takeoff area only, not terrain following). | CONFIRMED contradiction; the size of the jump SUSPECT |
| D6 | `aero-wing` step 5 L276-278 | (a) The stall test is part of "a first flight in FBWA" at "at least 50 m above obstacles"; `aero-stability` L212 has the first flight at 80-100 m. A stall with a wing drop at 50 m on an untuned plane is a crash. Raise to 100 m, not on the first flight. (b) "Do a dive test for the CG" in FBWA proves nothing: FBWA levels the pitch itself when the stick is released, with an aft CG too. It must be MANUAL (or read the elevator trim/`PIDP.I`). Same flaw in the audited `aero-stability` L212 + criterion "recovers from the dive test by itself" (first flight in FBWA). | (a) CONFIRMED contradiction, (b) CONFIRMED (`mode_fbwa.cpp`: stick centred = pitch target 0) |
| D7 | `aero-wing` L95, L122 table row `TKOFF_THR_MINACC` / `TKOFF_THR_DELAY` = 0 / 2, L322-323 diagnostics "autopilot does not apply throttle on a hand launch: ... a lower threshold" | Missing: with `TKOFF_THR_MINACC = 0` (default) there is no acceleration check and in TAKEOFF/AUTO the prop starts 0.2 s after arming, in the hand (`takeoff.cpp:70-90`; `ap-setup-plane` L324-328, L559 say it and require 15 and `TKOFF_THR_MINSPD` 4 for a pusher). Fix: one sentence + link. | CONFIRMED |
| D8 | `ap-aux-tune` L214-219, L345 (item 4), lab card L235: knob on a rate gain at +-20 %, hover 2-3 m | Audited `ap-tuning` L91: manual gain steps up to 10 %, at 5-10 m. Two rules for the same act. Align (5-10 m; +-10 % first, +-20 % only after a clean pass). | CONFIRMED contradiction |

D1-D8 change existing safety instructions, so by the standing merge rule each PR needs the owner's own word.

## 1. Table

Firmware tag to check against: Copter-4.7.3 / Plane-4.7.3 unless noted. "Bank" = task bank (number of tasks). All 18 have a quiz.

| Lesson (EN file under i18n/en/content/) | Risk | EN words | Bank | Scripts / runs in the lab | Text claims; captured on | Audit size |
|---|---|---|---|---|---|---|
| ardupilot/ap-aux-tune | 5 | 6670 | yes (5) | none, paper calculation | 4.7.3; code lines 4.7.2; SITL numbers 4.6.3 | M |
| ardupilot/ap-lua | 5 | 6120 | yes (2) | inline `switch_report.lua`, `fault_inject.lua`, `lua_lab.py` (SITL hexa), `esc_temp_guard.lua`; file `examples/lua-protection` (pytest + lupa) | 4.7.3; lab 4.7.2 | L |
| estimation/nav-indoor | 5 | 6640 | yes (4) | file `examples/sitl-nav-labs/` (`extnav_feed.py`, `analyze.py`, `timeline.py`, `truth_at.py`, `run_lab.sh`), SITL | 4.7.3, PX4 v1.18.0; lab Copter-4.6.3 | L |
| estimation/est-alt-sources | 4 | 2430 | no | none; SITL parameter set in step 3 | 4.7.3, INAV 9.1.0 | S-M |
| estimation/nav-terrain | 4 | 4850 | yes (4) | SITL; `plot_agl.py` and the tile feeder are named but NOT in the repo | 4.7.3, PX4 v1.18.0; lab Copter-4.6.3 | M |
| design/aero-wing | 4 | 5300 | yes (5) | inline `wing_lab.py` (plain Python) | Plane 4.7.3 (lines 4.7.2), INAV 9.1.0 | M |
| ardupilot/ap-vtol-anatomy | 4 | 6030 | yes (3) | SITL quadplane (read parameters); inline `prefix_count.py` + `param_parse.py` | Plane 4.7.3; lab 4.7.2 | M |
| ardupilot/ap-ekf | 3 | 5300 | no | file `sensor_err_lab.py`, `drift_check.py` in `examples/sitl-nav-labs`, SITL | 4.7.3 | S (findings ready) |
| ardupilot/ap-ahrs-choice | 3 | 9120 | yes (5) | inline `ahrs_lab.py`, `poserr.py`, SITL copter + plane | 4.7.3 (references 4.7.2) | S (findings ready) |
| ardupilot/ap-intro | 3 | 6180 | no | SITL, `check_lab_log.py --lab hover` | 4.7.3; lab card says SITL 4.6.3 | M (rename table: 80+ rows) |
| estimation/nav-rtk | 2 | 7750 | yes (5) | files `rtk_mb_lab.py`, `rtk_mb_lab2.py`, `rtk_fixlog.py`; inline `rtk_budget.py`; SITL + plain Python | 4.7.3, PX4 v1.18.0; lab Copter-4.6.3 | M |
| ardupilot/ap-sitl | 2 | 8420 | yes (4) | inline takeoff script, `sitl_lab.py`; SITL; bench step 6 | 4.7.3; lab 4.7.2 | M |
| ardupilot/ap-logs | 2 | 4800 | no | inline `log_metrics.py`, `vibe_report.py`; SITL log | 4.7.3 (codes 4.7.2) | M |
| ardupilot/ap-osd-video | 2 | 6340 | yes (8) | none, paper calculation | 4.7.3 (lines 4.7.2) | M |
| estimation/est-attitude | 2 | 6500 | yes (4) | inline `att_lab.py` (plain Python), numpy Mahony for a log | BF 2025.12.5, INAV 9.1.0, 4.7.3, PX4 v1.18.0 | M |
| estimation/est-kalman | 1 | 5500 | yes (4) | inline `kalman_lab.py` (numpy) | 4.7.3, PX4 v1.18.0 | S |
| tools/ctl-guidance | 1 | 2630 | yes (3) | inline `pursuit.py`; SITL square | 4.7.3, PX4 v1.18.0 | S |
| tools/tools-gazebo | 1 | 2380 | no | inline pytest scenario; Gazebo Harmonic, ROS 2 Jazzy | 4.7.3, PX4 v1.18.0, ardupilot_gazebo f116b03 | S-M (no Gazebo here) |

### Already done here, do not repeat
- Every parameter-like name in 17 lessons (all but ap-intro) was compared with metadata generated by `param_parse.py` from the 4.7.3 tree: no unknown current name; the only misses are old names given on purpose, MAVLink names and shell variables. CONFIRMED.
- Scripts run here, output identical to the lesson: `att_lab.py`, `rtk_budget.py`, `wing_lab.py`, `pursuit.py`, `kalman_lab.py` (all 12 table rows). CONFIRMED.
- ap-logs codes: `ERR` subsystems, `EV` ids, `MODE.Rsn`, `ARM.Method`, `LOG_FILE_MB_FREE` 500 (SD), 15 s persist, `DSRMROT` match 4.7.3. CONFIRMED.
- ap-vtol-anatomy: counts 231 / 61 / 32 / 25 / 10 / 20 / 5 / 13 / 34 match at 4.7.3 too; total is 5725 at 4.7.3 (5722 in the lesson is for 4.7.2). Q defaults (`TRANSITION_MS` 5000, `LAND_FINAL_ALT` 6, `LAND_FINAL_SPD` 0.5, `ASSIST_*`, `TRANS_*`, tilt 45/40) match. CONFIRMED.
- ap-aux-tune: `TUNE` list, cm/s for 10, degrees for 38, equal ends = off, interlock HIGH+MIDDLE, `DISARM_DELAY` halved under E-stop, disarm by switch has no in-air check, aux numbers 31/65/81/107/153/165/180/181/182/219/220/300 match. CONFIRMED.
- ap-intro: release dates 4.7.0-4.7.3, `AUTOTUNE_GMBK` 0.25, `ARMING_SKIPCHK` semantics match. CONFIRMED.
- PX4 v1.18.0: `NPFG_PERIOD`/`NPFG_DAMPING` exist (`src/modules/fw_mode_manager/fw_mode_manager_params.yaml`), `EKF2_EV_CTRL` 0, `EKF2_OF_CTRL` 1, airframes gz_x500 / _depth / _mono_cam exist. CONFIRMED.

### The parameter-file question (ap-vtol-anatomy L226, L262, L272, L378)
- The repo has no ready `plane-4.7.2.pdef.json`. It has the generator, and the lesson's command `python3 Tools/autotest/param_metadata/param_parse.py --vehicle ArduPlane --format json` works: rc 0, writes `apm.pdef.json` (2.2 MB), parsed by the lesson's logic. CONFIRMED (run at 4.7.3).
- The site: the ArduPilot scripts that fill the public folders copy **apm.pdef.xml** into `stable-<version>` (`Tools/scripts/generate_pdef.xml_metadata.py:53-110`, folder = vehicle + version), and `build_parameters.sh:34` makes the JSON only for the per-vehicle "latest" parameter folder. So the file the lesson names, a 4.7.2 JSON at firmware.ardupilot.org/Plane/stable-4.7.2/ (L262 "from firmware.ardupilot.org", L378 "(apm.pdef.json)"), most likely does not exist there; an XML may. SUSPECT: both ardupilot.org hosts are blocked from this machine, the owner can check in one click.
- Fix without waiting: L262/L378 say "generated from the source tree" and link the generator at the tag; L226 "`apm.pdef.json` you generate in step 2"; move to tag Plane-4.7.3 (total 5725).

## 2. What to check, per lesson

### ap-aux-tune (risk 5) source: `ArduCopter/tuning.cpp`, `RC_Channel_Copter.cpp`, `RC_Channel/RC_Channel.{h,cpp}`, `AP_Tuning/AP_Tuning.cpp`, `ArduPlane/tuning.cpp`
- D8 height and range. Also L340-345: no order "failsafe tested first", no line "do not turn the knob near the ground / people".
- L180 Plane `TUNE_RANGE` 2: the knob doubles or halves a gain in flight; the lesson gives no safe value and no procedure for Plane (Copter gets +-20 %). SUSPECT gap: propose 1.2 and a minimum height, link `ap-plane-tuning`.
- L69-80 first-frame rules (relay HIGH fires 200 ms after link; `4` tries RTL; only 153/154/165/22 are protected): check `init_position_on_first_radio_read` and that E-stop 31 in HIGH at power-up is safe. Safety relevant, still unchecked.
- L167 "`ATC_RAT_RLL_P` became 0.05 a third of a second after the link appears" measured on 4.6.3: re-run once on 4.7.3 SITL.
- L211 `VTOL-quicktune.lua` positions LOW/MIDDLE/HIGH and "Copter has no `AP_Quicktune`": check at 4.7.3.
- L182 `TUNE_ERR_THRESH` "declared but never read", L192 sets 111-113 "not in the metadata".
- Tags: 18 links and all code lines are 4.7.2; line numbers (`AP_Arming.cpp` 826-831, `AP_Arming_Copter.cpp:790-808`, `radio.cpp:35`) to re-anchor at 4.7.3.

### ap-lua (risk 5) source: `libraries/AP_Scripting/` (`AP_Scripting.cpp`, `lua_scripts.cpp`, `generator/description/bindings.desc`, `applets/`)
- D2, D3, D4.
- Table key clash: `fault_inject.lua` L203 and `examples/lua-protection/scripts/guard.lua:5` both use `PARAM_KEY = 72`, while L49 says "different for every script". Both files in one `scripts/` folder, or the same `eeprom.bin`, gives `add_table failed`. CONFIRMED (same number in both).
- L113 test recipe "replace the threshold with 30 C" in SITL: check `SIM_ESC_TELEM` temperature really exceeds 30.
- L28, L51-64 defaults of `SCR_HEAP_SIZE` per memory class, `SCR_VM_I_COUNT` 10000, message texts, 20 kB heap chunks.
- L28, L124 "too large heap: the EKF may fail to initialize" - find the source or soften. SUSPECT.
- L44 `MAV_CMD_SCRIPTING` param1 = 3 and restart while armed: "firmware does not check armed" is safety relevant, check it.
- L380 touch-down speed "1.6 m/s: a soft landing": it is over three times the 0.5 m/s `LAND_SPD_MS`; wording. SUSPECT.
- pytest of `examples/lua-protection` (needs `lupa`), one SITL run of `lua_lab.py` at 4.7.3.

### nav-indoor (risk 5) source: `AP_NavEKF_Source.cpp`, `AP_NavEKF3_{Measurements,PosVelFusion,Outputs}.cpp`, `AP_VisualOdom`, `AP_Beacon`, `GCS_Common.cpp`; PX4 `src/modules/ekf2`
- D1 first.
- Abort rule conflict: the card (L141) says mocap = finger on Stabilize, then "on drift ... switch to AltHold and land". With `EK3_SRC1_POSZ = 6` AltHold still uses the external height; only stale data (> 0.5 s) falls back to baro (`selectHeightForFusion`), a frozen or jumping pose does not. For mocap/VIO the abort must be Stabilize. Fallback logic CONFIRMED, behaviour SUSPECT.
- UWB row allows POSZ 4 (beacon): same question for the AltHold abort in B.
- Flow: `ArduCopter/ReleaseNotes.txt` 4.7.2 "Optical flow terrain scale height sign fixed (PR 34360)". The lesson never says "flow on hardware: 4.7.2 or newer", and its lab is on 4.6.3. CONFIRMED note exists; affected versions SUSPECT. Applies to est-alt-sources too.
- L69 speed limit `(EK3_FLOW_MAX - 1) * h`: formula CONFIRMED (`AP_NavEKF3_Outputs.cpp:403`); the claim "Loiter will not climb above `RNGFND1_MAX`" unchecked.
- L85 delay chain, 250 ms cap, `VISO_DELAY_MS` range 0-250 (CONFIRMED range), 20 ms interval (CONFIRMED); reset_counter list per message; 1.5 m gate arithmetic.
- L91 `AHRS_OPTIONS` bits 3/4 new in 4.7; `VisOdom: not healthy` 300 ms.
- Lab on 4.6.3 while `ap-sitl` made the student build 4.7.3: decide re-capture at 4.7.3 (`indoor.parm`: `ARMING_SKIPCHK 0`, `SIM_GPS1_ENABLE 0`) or add "build a second tree".
- PX4 table L101-124: driver parameters, `SENS_EN_SF1XX` 1-9, "fmu-v6x default build has no flow driver" at v1.18.0 (board `default.px4board`).

### est-alt-sources (risk 4)
- D1, D5.
- L54 `FLOW_TYPE` values (SITL 10 CONFIRMED), scaler sign; nav-indoor has the formula, this lesson does not.
- L31 `BARO1_WCF_*` and `EK3_DRAG_BCOEF_*` claim ("multirotors only with EKF3 and tuned drag").
- L37-40 sensor ranges and types 9/25/24, error figures: datasheets (TFmini-S, TF02-Pro, SF20, US-D1).
- L109 step 3: "Take off in Loiter" with `POSXY 0`, no origin, no commands, no reboot: beginner cannot run it; reuse the origin step from nav-indoor.
- L34 "Nothing compensates the weather drift ... except GPS altitude or a rangefinder": also `EK3_OGN_HGT_MASK`. SUSPECT.
- INAV block L70-83: `fc_msp_box.c`, `navigation_multicopter.c`, `settings.yaml` at 9.1.0 (200/100/1000).

### nav-terrain (risk 4) source: `AP_Terrain.cpp`, `AC_WPNav.cpp`, `mode_rtl.cpp`, `events.cpp`, `AP_SurfaceDistance`
- 5 s timeout, 30 m offset, margin 0.05, "expired" text, 24 Feb 2026, `WP_RFND_USE` semantics CONFIRMED. Still open: L45 `get_terrain_source()` no fallback, half of `WP_TER_MARGIN` and 1 % floor; L50 the two pre-arm texts; L68 "10 calls against 8".
- `plot_agl.py` (L79, L131) and the tile server script (L89) are not in the repository: the pass criterion "minimum about 24 m / 20 m" cannot be reproduced. CONFIRMED missing. Write them into `examples/` with a test, or give a MAVExplorer recipe.
- L151 item 3: the first flight sets `RTL_ALT_TYPE = 0`, `RTL_ALT_M` above the ridge + 30 m: check it says "relative to home", and that `RTL_CONE_SLOPE` 3 cuts the climb close to home (at 30 m from home RTL climbs only to 90 m; fine, but near home under a ridge it matters). SUSPECT.
- L151 abort "less than 10 m by eye" together with `TERR_BRK_ALT = 10`: two thresholds equal, no margin. SUSPECT, propose 15.
- L56 "no lower than 60 m on SRTM" is from the documentation; the lab mission itself is at 40 m (SITL only): say why.
- Port the lab to 4.7.3 or label it.

### aero-wing (risk 4) source: `ArduPlane/Attitude.cpp`, `AP_TECS.cpp`, `Parameters.cpp`, `takeoff.cpp`; INAV `settings.yaml`
- D6, D7.
- L122 row `TKOFF_THR_DELAY` "2, 0.1 s": CONFIRMED default; add "not below 2 for a pusher".
- L87-90 stall prevention: lower limit 25 deg, bit 16 of `FLIGHT_OPTIONS`, 34.3 deg at 11 m/s (script reproduces it) - check code lines at 4.7.3.
- L40 "V_s(phi) = V_s/sqrt(cos phi)" fine; L41 "minimum safe >= 1.2-1.3 V_s" against `aero-stability` "about 1.25": same family.
- L47 flying wing CG 15-20 % MAC with NP about 25 %: consistent with the 5-15 % margin.
- L278 `STALL_PREVENTION = 1` during the stall test: wings level it does not prevent the stall, say so. SUSPECT.

### ap-vtol-anatomy (risk 4) source: `ArduPlane/quadplane.cpp`, `AP_Arming_Plane.cpp`, `SRV_Channel_aux.cpp`, `tiltrotor.cpp`
- The parameter-file wording above.
- L325 item 5: hover in QSTABILIZE follows Motor Test with no failsafe test in between; `ap-quadplane` L150 puts the SITL + bench failsafe before the first hover. Add the step. CONFIRMED difference.
- L89 failsafe row: in Q modes QLAND, bits 5 and 20 of `Q_OPTIONS`; battery actions 4 and 6 (7 = AUTOLAND since 4.7).
- L131 first-enable trap: `set_aux_channel_default` only if the function is not on any output - safety relevant, check at 4.7.3.
- L67 which modes stop the lift motors (MANUAL, ACRO, TRAINING) and tilt-rotor behaviour with the throttle stick: a hand near the props; check `Tiltrotor::continuous_update()`.
- L131 names HeeWing; see naming rule in section 3.
- Reference block: 4.7.2 links, one 4.7.3.

### ap-ekf, ap-ahrs-choice (risk 3)
Findings are ready, see Appendix A and B (copied from the 24 Dec session: 2 HIGH + 6 MEDIUM + 12 LOW, and 6 MEDIUM + 12 LOW). The cold session only: checks each cited line, runs the two high claims in SITL at Copter-4.7.3 (static glitch 0.0001 deg for 5 s; `SIM_GPS1_ENABLE 0` gives `ERR` 17 about 8 s later; `EK3_SRC1_YAW 8` refuses LOITER on the ground), applies in three languages. One-look here: `SIM_GPS1_GLTCH` exists as a vector, default 0; `EK3_SRC1_YAW = 3` needs GPS yaw (nav-rtk L165 uses it correctly with two antennas): both agree with H2 and M1.

### ap-intro (risk 3) source: 4.6.3 and 4.7.3 metadata diff, `ReleaseNotes.txt`
- The rename table L36-113: generate both `apm.pdef.json` (4.6.3, 4.7.3) and check every row by script, not by eye. A wrong unit there (cm against m) is copied into `RTL_ALT_M`, `WP_SPD`.
- Lab card L224, L234, L248: SITL 4.6.3 and `ARMING_CHECK`, while the lesson and `ap-sitl` teach 4.7.3. Move to 4.7.3. CONFIRMED inconsistency.
- L28 item 1 "the update erases LittleFS logs" is marked as not verified: verify or cut.
- L30 item 3: `AVOID_ANGLE_MAX`, `SRn_*` not carried over: check `convert_parameters`.
- L159 "No GPS means no LOITER, RTL, or AUTO" against nav-indoor: add "or another position source".
- L173 ff. flash thresholds against `*_config.h`.

### nav-rtk (risk 2) source: `AP_GPS_UBLOX.cpp`, `AP_GPS.cpp`, `AP_NavEKF3_Measurements.cpp`; u-blox F9P documents
- 5 deg floor CONFIRMED (`:749`). Open: 20 % / 5 cm baseline check, `GPS_DRV_OPTIONS` bits 0, 3, 6, 7, `GPS_INJECT_TO` 127, `EK3_POSNE_M_NSE` 0.5.
- L48 datasheet figures, L60 message table, L93 RTK budget inputs: need the PDFs (hosts partly blocked here).
- L192, L204 `SIM_GPS1_HDG 4` in the 4.7.3 reference file; decide on 4.7.3 re-capture (scripts print `None` on 4.7).
- L328 rtk2go login "e-mail / none": check the current caster rules.
- L330 item 3 `GPS2_POS_Y 0.55` test must be undone afterwards: not said. SUSPECT, small safety value.
- Task `mb-baseline-check` (register A-121, metres against cm): confirm it is closed.

### ap-sitl (risk 2)
- SIM defaults in L91-117 CONFIRMED (engine mul 0, fail 0, wind dir 180, batt 12.6, RC fail 0, ESC telem 1, numsats 10, lag 100). Open: ports, `SITL_State.h:33`, `SITL_cmdline.cpp` lines at 4.7.3, 1200 Hz.
- L119-124 RTL cone formula CONFIRMED (`mode_rtl.cpp:540-555`) for `RTL_CLIMB_MIN_M = 0`.
- Step 6 bench L421-430: variant 2 is armed with the battery; order against `f-safety` stage 3 ("Testing failsafe") and `ap-safety-fs` L131 (RTL within 2 s against 3 s abort here): reconcile. CONFIRMED different numbers.
- Installation commands, 2.4.50, build size; example `examples/sitl-pymavlink`.

### ap-logs (risk 2)
- L278 and L228, L289 "a hexa or octa frame, which survives the complete failure of one motor" against ap-lua L380 (hexa comes down in 24 s). CONFIRMED contradiction. See section 3.
- L158 bits table (bit 14, 18-21), default 180222, `VIBE` limits 30/60, HDOP 1.5/2.0, L48 "fewer than 12 satellites is poor" (source?).
- L127-133 worked example: `BAT.Res` 0.09 ohm "is high" and 2.2 V sag at +35 A = 63 mohm: numbers do not match each other. SUSPECT.
- L191-210 AI analyzers list (Discourse topic, 16 entries, dated 22 Nov): re-date or generalise.

### ap-osd-video (risk 2) source: `AP_OSD*`, `AP_MSP`, `AP_VideoTX`
- L161-173 VTX: default ceiling `VTX_MAX_POWER` 800, `VTX_POWER` levels, options bits 0-3 (bit names CONFIRMED); a line "legal power first" next to the table, not only a link.
- L74-85 per-system table: DJI O3/O4 and Walksnail rows come from a forum, say A/B evidence; `bf-hd-osd-video` is audited, compare.
- L93-104 `OSD_SW_METHOD` rules and the 0.1-0.2 s / 1.2 s timing; L159 auto cell count formula; L175 "4.6 to 4.7 identical metadata": check by the same script as ap-intro.
- Register A-172 (task `osd-options-encode`) open/closed.

### est-attitude (risk 2)
- Script reproduced. Open: Betaflight `imu.c` constants (2500, x10, x100, 0.9-1.1 g, 20 deg/s, 15 deg/s, 250/500 ms), INAV 9.1.0 values, DCM constants, PX4 `ATT_EN`, `EKF2_EN`; "none of the four use Madgwick".
- L104 "Loiter starts moving in a spiral" from gyro yaw drift: with EKF3 the usual cause is the compass. SUSPECT wording.
- Flight recording L349: hover 2-5 m, 15/30 m rule present, fine.

### est-kalman (risk 1)
- Script reproduced. Open: D5 diagnostic line; 24 states; "`XKF4.SV..SM` = sqrt of the test ratio" (already verified in Appendix A); A-011 and A-140 in the register.

### ctl-guidance (risk 1)
- Script reproduced. Open: L45 formula and gain 4 zeta^2 (`AP_L1_Control.cpp`), S-curve 7.0/7.5 s, `WP_JERK` default; two links on `master` (L149, L151) to pin; step 4 has no commands and does not name `WP_JERK` as the knob to halve.

### tools-gazebo (risk 1)
- Plugin at f116b03: world names, `GstCameraPlugin`, RC6-RC8; `ros_gz_bridge` syntax; Classic end of life January 2025.
- L112-120 the test measures 30 s with `time.time()`; `ap-sitl` L72 teaches "use firmware time". With RTF < 1 it fails for no reason. CONFIRMED contradiction.
- L130 the second test (fence) has no code, no `FENCE_TYPE`/`FENCE_RADIUS`; beginner gap.
- L67 HITL "the motors do not spin": add "props off" for a real board. SUSPECT.

## 3. Contradictions with audited lessons

| Topic | Here | Audited | Resolve |
|---|---|---|---|
| Safe radius 15 m / 30 m (7"+, X8) | all 18 lessons use it the same way; VTOL and wing 30 m | f-safety L143 | no conflict found |
| Prop removal | every hardware section says props off first | f-safety | none; missing only: ap-vtol-anatomy failsafe test before the hover, tools-gazebo HITL |
| Indoor failsafe action | nothing (D1) | ap-safety-fs L31 lists the values, no indoor advice | add the indoor rule to nav-indoor and link from ap-safety-fs |
| Knob tuning | 2-3 m, +-20 % (ap-aux-tune) | ap-tuning L91: 5-10 m, steps <= 10 % | follow ap-tuning |
| Motor loss on a hexa | ap-logs: "survives"; ap-lua: comes down in 24 s in SITL, and L80 "in the field" | ap-heavy L119 octo only; el-redundancy L80 pass criterion "hexa and X8 hold altitude (loss < 5 m)", needs T/W >= 2; ops-applications L46 "survive" | one sentence for all: depends on T/W on five motors and layout; the default SITL hexa does not hold height; field test octo only. Run one SITL to settle el-redundancy L80 |
| RC failsafe reaction limit | ap-sitl step 6: stop after 3 s | ap-safety-fs card: no RTL/LAND within 2 s; f-safety: twice the expected time | use 2 s in the air, 3 s on the bench, or one number |
| Radio loss without position | ap-ekf L89 "Land or AltHold" | ap-safety-fs / code: Land only | Appendix A, M4 |
| GPS glitch gives EKF failsafe | ap-ekf step 2 | nav-resilience after #220 (A-464...A-471, glitch and 30 s loss described from the code) | copy the nav-resilience wording |
| `EK3_SRC1_YAW = 3` as insurance | ap-ekf L83, single GPS | ap-sensors L201 and nav-rtk: needs GPS yaw | Appendix A, M1 |
| Compass-less flight | ap-ahrs-choice, ap-ekf step 3 | ap-sensors L202 calls `COMPASS_USE = 0` + YAW 8 "legitimate for a plane" | consistent; keep "plane" |
| First flight height, wing | aero-wing 50 m stall test | aero-stability 80-100 m first flight, ap-setup-plane abort < 30 m | D6 |
| Hand launch | aero-wing silent | ap-setup-plane L328, L559 | D7 |
| Rangefinder as POSZ | est-alt-sources table | ap-ekf / nav-indoor: "2 low over a flat floor" only | D5 |
| SITL version | ap-intro card, nav-indoor, nav-rtk, nav-terrain on 4.6.3 | ap-sitl, ap-safety-fs, nav-resilience on 4.7.x | one decision for all four: re-capture on 4.7.3 |
| Real product name as the case | ap-ekf L22, L61 (HeeWing T1); ap-ahrs-choice L55, L184; ap-vtol-anatomy L131; quiz ap-ekf q6 | naming rule of 23 Dec | one question to the owner |

## 4. Proposed audit PRs, ordered by risk

A "step" = one small cold session. Every group: check list -> edits RU/UK/EN + quiz/tasks -> register rows -> reviewer.

| PR | Lessons | Shared source, opened once | Why now | Effort |
|---|---|---|---|---|
| P0 safety hotfix | D1-D8 lines only, in nav-indoor, est-alt-sources, est-kalman, ap-lua, ap-logs, ap-aux-tune, aero-wing | already checked above | live gaps, about 12 sentences x 3 languages + the one-shot flag in `esc_temp_guard.lua`; needs the owner's word | 2 steps |
| P1 | ap-ekf + ap-ahrs-choice | `AP_NavEKF3`, `AP_AHRS`, `ekf_check.cpp` | findings ready, a lab step that cannot be completed | 3 steps (1 SITL check, 1 per lesson) |
| P2 | ap-lua + ap-aux-tune | `RC_Channel`, `tuning.cpp`, `AP_Scripting/applets` | highest consequence of a wrong number | 4 steps |
| P3 | nav-indoor + est-alt-sources | `AP_NavEKF_Source`, height selection, flow, rangefinder | indoor flight near people | 4-5 steps (SITL re-capture is 1-2 of them) |
| P4 | aero-wing + ap-vtol-anatomy | ArduPlane tree, same metadata file | VTOL/wing limits, prop start | 3 steps |
| P5 | nav-terrain (+ missing `plot_agl.py` and tile feeder in `examples/`) | `AP_Terrain`, `AC_WPNav`, `mode_rtl` | terrain strike | 3 steps |
| P6 | ap-intro + ap-osd-video | metadata diff 4.6.3 -> 4.7.3 by one script | unit errors copied to a real vehicle | 3 steps |
| P7 | ap-sitl + ap-logs | `SITL.cpp`, `AP_Logger`, bench failsafe | many labs depend on them, mostly confirmed already | 3 steps |
| P8 | nav-rtk (alone) | `AP_GPS`, u-blox documents | no flight in the lab | 2-3 steps |
| P9 | est-attitude + est-kalman | BF/INAV/PX4 estimators | scripts already reproduced | 2 steps |
| P10 | ctl-guidance + tools-gazebo | L1/S-curve, PX4 1.18, plugin README | simulation only | 2 steps |

Total about 31-33 steps. P0 first, whatever the order of the rest. Before P1/P3/P7 one environment step: build SITL at Copter-4.7.3 once and keep the binary where the later sessions can reach it; without it every SITL claim stays "from source, not run".

## Appendix A. ap-ekf: findings of the 24 Dec session, copied unchanged
Origin: `working notes of an earlier session, audit-ap-ekf.md` (it also lists what was verified correct). Claims of a subagent: open each cited source line before editing.

### A. HIGH

#### H1. Step 2 item 4 cannot be completed as written: a position glitch does not lead to an EKF failsafe (from source, not run)
- Lines 111, 118, 121, 123 and the lab card lines 93, 96, 97, 98. Fragments: "Increase the glitch until the EKF failsafe triggers"; "A large, long glitch: the innovations do not come back, the variances rise above `FS_EKF_THRESH`, the EKF failsafe triggers (subsystem 17)".
- What is wrong: the simulator glitch parameter moves only the reported position (latitude, longitude, altitude); GPS velocity stays correct. Position variance alone never satisfies the failsafe test, which needs position plus one more, or two of three, or velocity at twice the threshold. Because velocity is still fused, the position is declared timed out after 10 s, and in the same filter step the EKF resets its position to the GPS and clears the timeout, so "no position" does not last the 10 consecutive checks either. Expected outcome of any size of static glitch: `ERR` 11/2 after about 1 s, an EKF position reset to the glitched GPS position at about 10 s, no `ERR` 17, no mode change. The pass criterion "failsafe triggered deliberately" is therefore unreachable with `SIM_GPS1_GLTCH_*`.
- Evidence: `libraries/SITL/SIM_GPS.cpp:558-561` (glitch added to lat/lon/alt only); `ArduCopter/ekf_check.cpp:142-159` (count logic, line 157); `libraries/AP_NavEKF3/AP_NavEKF3.h:493` (`posRetryTimeUseVel_ms` = 10000) and `AP_NavEKF3_Control.cpp:376-401`; `AP_NavEKF3_PosVelFusion.cpp:836-853` and `:172-183` (reset to GPS, `posTimeout = false`); `Tools/autotest/arducopter.py:2783-2807` (the suite's Loiter glitch test holds a 0.001 degree glitch for 20 s and describes it as an EKF reset; the suite produces EKF failsafes by disabling the GPS instead).
- Proposed wording (step 2 item 4 and step 4 bullet 2): "4. Remove the glitch, wait for `ERR` 11/0, then switch the simulated GPS off: `param set SIM_GPS1_ENABLE 0`. After 7 s EKF3 times out the position, and about 1 s later (10 checks at 10 Hz) the EKF failsafe triggers: `ERR` subsystem 17 and the `FS_EKF_ACTION` action. Confirm that it does what you selected." and "A large glitch held longer than 10 s does not cause a failsafe: velocity is still fused, so after 10 s EKF3 resets its position to the GPS (the position in `POS` jumps by the glitch) and carries on. The failsafe needs the loss of position, or two bad variances out of compass, velocity and position."

#### H2. Step 2 items 2-3 and step 4 bullet 1: glitch unit, minimum size and duration are missing, and "a few meters" is below the gate
- Lines 109, 110, 117. Fragments: "Inject a glitch with the simulator's `SIM_GPS*` parameters (get the current names with `param show SIM_GPS*`)"; "A small glitch (a GNSS position jump of a few meters): the EKF rejects the measurement ... The vehicle position in `POS` barely moves".
- What is wrong, three points:
  1. Unit. `SIM_GPS1_GLTCH_X` and `_Y` are added to latitude and longitude, so they are in degrees (`_Z` in meters). The lesson never names the parameter or the unit. A student who enters 5 for "5 m" moves the GPS by 5 degrees. Evidence: `SIM_GPS.cpp:559-561`; the autotest comments 0.001 as "about 100m" (`arducopter.py:15633`).
  2. Size. The position gate is `EK3_POS_I_GATE` = 500 %, i.e. 5 sigma of the summed N and E innovation variance, and the measurement variance is at least `EK3_POSNE_M_NSE`^2 = 0.25 m^2 per axis. The rejection threshold is therefore at least 5 * sqrt(2 * 0.25) = 3.5 m, about 4.2 m with a typical state variance of 0.1 m^2 (my computation from `AP_NavEKF3_PosVelFusion.cpp:746-751, 808-817`). A jump of "a few meters" is accepted: no `ERR`, and the vehicle in LOITER flies to the shifted position. `ERR` 11/2 also needs the test ratio to stay at or above 1 for more than 1 s (`AP_NavEKF3_VehicleStatus.cpp:299-317`).
  3. Duration. If the glitch stays for 10 s or more, the EKF resets to the GPS and `POS` jumps by the whole glitch (see H1). "Barely moves" is true only when the glitch is removed earlier.
- Proposed wording: "2. Shift the simulated GPS 11 m north: `param set SIM_GPS1_GLTCH_X 0.0001` (X and Y are degrees of latitude and longitude, 0.00001 degree is about 1.1 m; Z is meters). Keep it for 5 s, then set it back to 0. A jump under about 4 m passes the 5-sigma gate and is simply followed, so it shows nothing." and in step 4: "A short glitch above the gate (10 m or more, under 10 s): the EKF rejects the position and holds on GPS velocity and inertial data; `ERR` 11/2 appears about 1 s after the start and `ERR` 11/0 about 10 s after the glitch is removed."

### A. MEDIUM

#### M1. Worked example recommends `EK3_SRC1_YAW = 3` as insurance; that value needs a GPS that measures yaw
- Line 83: "with `EK3_SRC1_YAW = 3` (GPS with Compass Fallback) as insurance".
- What is wrong: sources 2 and 3 fuse a yaw angle reported by the GPS (dual-antenna, moving baseline). With an ordinary single-antenna GPS there is no such data, so 3 behaves as compass only and insures nothing. The compass-independent backup for a single GPS already runs by default: the GSF yaw estimator (`EK3_GSF_RUN_MASK` = `EK3_GSF_USE_MASK` = 3, up to `EK3_GSF_RST_MAX` = 2 resets), and the Copter EKF check asks for a yaw reset two iterations before it declares a failsafe.
- Evidence: `AP_NavEKF3_MagFusion.cpp:287-300` (GPS yaw branch reads stored yaw-angle data); `AP_NavEKF3.cpp:609-634`; `ArduCopter/ekf_check.cpp:68-72`.
- Proposed wording: "The fix: compassmot or moving the compass onto a mast (see the 'Interference' module). The insurance is already on by default: the GSF yaw estimator (`EK3_GSF_RUN_MASK`, `EK3_GSF_USE_MASK`) lets EKF3 reset its yaw from GPS velocity before the EKF failsafe fires. `EK3_SRC1_YAW = 3` (GPS with Compass Fallback) helps only with a dual-antenna GPS that reports yaw. Leave `FS_EKF_THRESH` alone."

#### M2. Step 3: with `EK3_SRC1_YAW = 8` the copter cannot arm in LOITER or GUIDED, and the step gives no procedure (from source, not run)
- Lines 113-114, 119: "Switch `EK3_SRC1_YAW` from 1 to 8 in SITL and see how the heading behaves on the ground and once the vehicle starts moving."
- What is wrong: with GSF as the only yaw source the yaw is not aligned on the ground, EKF3 does not start GPS aiding until it is, so there is no position estimate and arming in a position mode is refused ("Need Position Estimate"). Step 2 taught "take off in LOITER", which fails here. The sister lesson `ap-ahrs-choice` (EN line 206) states exactly this; `ap-ekf` does not.
- Evidence: `AP_NavEKF3_Control.cpp:590-596` (`readyToUseGPS` needs `yawAlignComplete`); `AP_NavEKF3_MagFusion.cpp:250-258` (alignment waits for a valid GSF history) and `:1455` (message "yaw aligned using GPS"); `ArduCopter/AP_Arming_Copter.cpp:464-468`.
- Proposed wording: "Set `EK3_SRC1_YAW 8` and reboot SITL. On the ground the yaw is not aligned and LOITER refuses to arm (`Need Position Estimate`): that is expected. Arm and take off in ALT_HOLD, fly straight for a few seconds, wait for `EKF3 IMU0 yaw aligned using GPS` and `is using GPS`, then switch to LOITER. Record the seconds and meters from the start of the straight flight to the first message."

#### M3. Pre-arm statement misses its condition
- Line 55: "The pre-arm check is stricter: any single variance above the threshold, height included, blocks arming".
- What is wrong: the variance check sits after an early return and runs only when the arming mode requires position, or a circle or polygon fence is enabled, or a location is required. Arming in STABILIZE or ALT_HOLD without a fence is not blocked by it.
- Evidence: `ArduCopter/AP_Arming_Copter.cpp:444-479` (early `return true` at 476-479), `:491-511` (the check; it uses the length of the compass variance vector, the failsafe uses the largest component).
- Proposed wording: "The pre-arm check is stricter, but only when you arm in a mode that requires position (or with a circle or polygon fence): then any single variance above the threshold, height included, blocks arming."

#### M4. Radio loss without position ends in Land, not AltHold
- Line 89: "No healthy position → RTL on radio loss degrades to Land or AltHold".
- What is wrong: the radio failsafe falls back from RTL to Land only, and with the radio failsafe active the EKF failsafe action 2 also lands instead of entering AltHold.
- Evidence: `ArduCopter/events.cpp:387-400`; `ArduCopter/ekf_check.cpp:202-207`.
- Proposed wording: "No healthy position → RTL on radio loss degrades to Land (`ap-safety-fs`)."

#### M5. Course rule on aircraft names (policy, not a factual error)
- Lines 22 and 61, and quiz question 6 in all three banks, name a real commercial VTOL airframe and describe a real configuration as the case. The course decision of 2026-12-23 is that teaching examples use only the imaginary Viking and ArduHEX.
- Proposed wording: line 22 "The practical example is a small VTOL wing with no compass and an unstable GPS."; line 61 "A small VTOL wing on a stock F405 board: ..."; quiz "Why was EKF3 disabled in the VTOL case?". Owner's call whether a product name counts under the rule.

#### M6. Beginner test: steps 1-4 contain no commands
A student without the development context gets no start command, no flight commands and no way to read the result. Concrete gaps:
- Step 1 (lines 102-105): not said how to start SITL and a ground station (the `sim_vehicle.py` line from `ap-sitl`), where the HUD EKF button is, that MAVProxy messages appear in the console window, or what to do next.
- Step 2 (lines 107-111): no commands for takeoff in LOITER (`mode loiter`, `arm throttle`, `rc 3 1700`), no parameter name, unit or value (H2), no way to end the test (remove the glitch, land), nothing on where the log file is (`logs/00000001.BIN` under the SITL start folder) or how to read `ERR`, `XKF3`, `XKF4`, `POS` from it (which tool, which command).
- Step 3 (lines 113-114): one sentence; no reboot, arming mode, messages to wait for, or what to measure (M2).
- Step 4 (lines 116-123): tells what to record but not how to get "time from glitch start to failsafe" (difference of two log timestamps: the `PARM` record of the glitch and the `ERR`).
- Step 5 is explained well (line 144). Remaining gaps: where the `examples/sitl-nav-labs` folder comes from (clone or download of the course repository); the meaning of the `-` and `""` arguments of `run_lab.sh` (no parameter file; no extra parameters); units of the printed columns `AX` (m/s^2), `GX` (deg/s), `core`, `roll err`; what `--times`, `--every`, `--t0-param`, `--tilt-int`, `--loiter` do in one line each; that `run_lab.sh` deletes an existing run folder of the same name; that five real-time simulators in parallel need a multi-core machine (on a slow one run them one after another, timing changes otherwise).

### A. LOW

- L1. Lines 44-45: the `POSZ` list omits 0 None, 4 Beacon, 6 ExternalNav; the `YAW` list omits 0 None and 6 ExternalNav, while the `POSXY` and `VELXY` lists are complete. Evidence: `libraries/AP_NavEKF/AP_NavEKF_Source.cpp:44, 58`. Proposed: "`EK3_SRC1_POSZ`: 0 None, 1 Baro, 2 RangeFinder, 3 GPS, 4 Beacon, 6 ExternalNav." and "`EK3_SRC1_YAW`: 0 None, 1 Compass, 2 GPS, 3 GPS with Compass Fallback, 6 ExternalNav, 8 GSF (...)."
- L2. Lines 53 and quiz question 5 explanation: "2 switches to AltHold" omits "if the current mode requires position" (step 4 has it) and the Land fallback. Evidence: `ArduCopter/Parameters.cpp:270`, `ekf_check.cpp:190, 204`. Proposed: "2 switches to AltHold if the current mode requires position (Land if the radio failsafe is also active)".
- L3. Line 80: "a plane without a compass fuses zero velocity instead". The code condition is an armed fly-forward vehicle with tilt aligned, not the absence of a compass (`AP_NavEKF3_PosVelFusion.cpp:642-643`, `AP_NavEKF3_Control.cpp:676-682`). Proposed: "(an armed fixed-wing in forward flight fuses zero horizontal velocity instead)".
- L4. Line 33: "Copter has none". Copter does use DCM before EKF3 has started and while EKF3 reports an internal filter fault (`libraries/AP_AHRS/AP_AHRS.cpp:2074-2085`). Proposed: "Copter has no health-based fallback: once EKF3 has started it stays on EKF3 unless the filter reports an internal fault; position problems go to the EKF failsafe instead."
- L5. Line 28: "hundreds of times per second". The EKF3 core predicts at about 83 Hz (`AP_NavEKF3_core.h:58-59`, 12 ms target step); only the output predictor runs at the IMU loop rate. Proposed: "about a hundred times per second (the output is propagated at the full IMU rate)".
- L6. Line 67: "`EK3_ALT_SOURCE`→`EK3_SRC1_POSZ`" sits in a list of parameters to tune, but `EK3_ALT_SOURCE` does not exist in 4.7.3 (`AP_NavEKF3.cpp:209`). Proposed: "`EK3_SRC1_POSZ` (was `EK3_ALT_SOURCE` before 4.1)". Same line and quiz question 8: `EK3_GLITCH_RAD` is compared with the filter's own position uncertainty while GPS is rejected, not with the measured disagreement (`AP_NavEKF3_PosVelFusion.cpp:839-840`); the lesson follows the parameter description, so this is a precision note. Optional addition: 0 clips innovations instead of rejecting them (`AP_NavEKF3.cpp:196`).
- L7. Line 64: "`SS` is the filter solution status bitmask (which sources are in use)". It is the navigation filter status: which outputs are valid plus flags such as using GPS, glitching, constant position mode (`libraries/AP_NavEKF3/LogStructure.h:190-191`). Proposed: "(which estimates are valid and which aiding is in use)".
- L8. References: line 202 links `AP_NavEKF_Source.cpp` on `master`, the other source links are pinned to the tag; pin it. Line 204 names `SITL.cpp` for the fault parameters; the bias, drift and compass-orientation parameters are there, the `SIM_GPS1_*` ones are in `libraries/SITL/SIM_GPS.cpp`. `examples/sitl-nav-labs/README.md` says ArduCopter 4.7.2 and "a run takes 1-2 minutes" in its header and usage block and has no `ap-ekf` commands, while the lesson says 4.7.3 and 2 to 3.5 minutes.
- L9. RU line 69 and UK line 69 (EN 67): "% высоты дальномера" / "% висоти далекоміра" for `EK3_RNG_USE_HGT`; EN says "% of the rangefinder's maximum range". Meaning shifts. Proposed RU "% от максимальной дальности дальномера", UK "% від максимальної дальності далекоміра". Terminology: RU and UK use "вариации/варіації" in the theory and "дисперсии/дисперсії" in the lab card (RU 101, UK 101) for the same term. UK keeps two source quotes in English (UK 78, 82) where RU translates them; meaning unchanged.
- L10. Safety wording, step 1 (lines 102-105): the lab card calls step 1 a ground-station step, item 2 speaks of arming. Proposed addition: "Step 1 needs no arming; if the ground station is connected to a real vehicle, do it with the propellers off." The case at line 61 could add one consequence: without a position estimate there is no RTL on radio loss.
- L11. Output block, line 156: the error in the 30 s row prints 6.55; recomputed from the rounded columns of the same row it is 6.54. Rounding of displayed inputs only, no change needed.
- L12. Line 50 (optional completeness): position and velocity variances are low-pass filtered before the test (`FS_EKF_FILT`, 5 Hz default; `ekf_check.cpp:129-130`, `config.h:114`).


## Appendix B. ap-ahrs-choice: findings of the 24 Dec session, copied unchanged
Origin: `working notes of an earlier session, audit-ap-ahrs-choice.md`.

### B. Verdict

- **Critical / high safety problems: none found.** Lab is SITL; hardware steps start with props off, forbid switching GPS off in the air, and the script is hard-wired to 127.0.0.1 with a "SITL only" warning.
- **Factual quality is high**: every parameter default, range, enum, bitmask, threshold, message string and log field I checked matches the 4.7.3 source, except the items below.
- Main problems: one wrong capability claim for 1 MB F405 boards (optical flow), one pass criterion that contradicts the lesson's own numbers, and reproducibility gaps in steps 6 and 7.
- Scripts were **not run against SITL** (no SITL build, pymavlink not installed and not allowed to install). See "Not verified".

### B. Medium

**M1. EN L189 (table row "1 MB board (F405)") + diagram `ahrs-choice-tree` leaf "плата 1 МБ" (`scripts/diagrams/s7_ahrs.py:47`)**
- Fragment: "GPS (3/3/1/3/1), flow 0/5/1/0/1, compass or GSF (8) | the sets and the switch are available"
- Wrong: on most F405 boards optical flow is compiled out too.
- Evidence: `libraries/AP_HAL_ChibiOS/hwdef/include/minimize_fpv_osd.inc:7` `define AP_OPTICALFLOW_ENABLED 0`. Of 64 hwdefs with `MCU STM32F4xx STM32F405`, 51 include that file (e.g. `MatekF405/hwdef.dat:164`, `speedybeef4v4/hwdef.dat:163`); 5 of them re-enable flow (CORVON405V2_1, JHEMCUF405PRO, MicoAir405Mini, MicoAir405v2, RadiolinkF405). Net: flow absent on 46 of 64. The same include also keeps only Benewake rangefinder drivers.
- Proposed: "GPS (3/3/1/3/1), compass or GSF (8). Optical flow only if the board's hwdef keeps it: most F405 FPV boards include `minimize_fpv_osd.inc`, which sets `AP_OPTICALFLOW_ENABLED 0` and leaves only Benewake rangefinders. Check that `FLOW_TYPE` exists in the parameter list, otherwise use a custom build." Diagram leaf: "EKF3: GPS, GSF; поток — не на всех F405; ExtNav и VIO вырезаны".

**M2. EN L496 (self-check 5) and L215 (lab card "yaw in 4–6 s")**
- Fragment: "`yaw aligned using GPS` came after 4–6 s of straight flight"
- Wrong: contradicts step 6 data (L426, L137). Speeds 1.0 m/s at 61.0 s, 2.4 at 62.0, 3.4 at 63.0 give a ≈ 1.2 m/s², so acceleration started at ≈ 60.2 s; alignment at 62.8 s is ≈ 2.6 s later. Cross-check: 4.5 m covered reaching 3.2 m/s at constant acceleration gives t = 2·4.5/3.2 = 2.8 s.
- Proposed: "`yaw aligned using GPS` came 2–4 s after the start of the forward acceleration (at about 3 m/s, 4–5 m travelled)". If 4–6 s is counted from the stick input, say so and give that time.

**M3. EN L459 + L507 (step 7 run instructions)**
- Fragment: "start `…/arduplane -S -w --model plane --defaults …/plane.parm`, set `SIM_WIND_SPD`, `SIM_WIND_DIR` and `ARSPD_USE`…" and "the same numbers in both runs: `ARSPD_USE` was changed without a restart".
- Wrong: `-w` wipes stored parameters on every start, and `Tools/autotest/models/plane.parm:12` has `ARSPD_USE 1`. A restart with the documented command silently restores `ARSPD_USE 1`, so the "without sensor" run cannot be reproduced as written.
- Proposed: "For the second run create `noarspd.parm` with one line `ARSPD_USE 0` and start with `--defaults …/plane.parm,noarspd.parm` (or restart without `-w`)."
- Also missing for a beginner: the binary waits for a TCP client on 5760 (give the MAVProxy line), the commands for TAKEOFF/LOITER, and how to switch GPS off at 110 s and on at 170 s (`param set SIM_GPS1_ENABLE 0` / `1`).

**M4. EN L413 (step 6) and L302 (recipe for steps 2 and 6)**
- No reproducible recipe for step 6. The printed output shows the first `is using GPS` only at 62.8 s, so the compass parameters were active from boot; but `ahrs_lab.py` starts SITL with `-w`, so they must come from a defaults file, not from `setp` after boot.
- Missing: the `.parm` file content (`COMPASS_USE 0`, `COMPASS_USE2 0`, `COMPASS_USE3 0`, `EK3_SRC1_YAW 8`) and how to add it to `--defaults`; the RC lines for "6 s climb" and "pitch 1300" (`rc[2] = …`, `rc[1] = 1300`); the command that prints `XKY0` (`mavlogdump.py --types XKY0 logs/<newest>.BIN`).
- `ahrs_lab.py` reads `exp = sys.argv[1]` (EN L231), so for steps 2 and 6 the student must still pass some word (`python3 ahrs_lab.py step2`), otherwise IndexError. Not stated.
- Proposed: add a `nocompass` mode to the script or a 6-line block for step 6, and one sentence "pass any word as the first argument for steps 2 and 6".

**M5. EN L338–351, L376–384, L391–396 (output blocks of steps 3, 4, 5)**
- The blocks are selections, but only step 7 says so. As printed the script emits an `EKF` line every 2 / 5 / 3 s (about 20 / 9 / 10 lines in my dry run) and `MODE GUIDED`, arming and `MODE LOITER` lines before the shown fragment.
- Proposed: before each block: "Selection from the output; the script also prints MODE and arming lines first and an EKF line every N s."
- Log-derived numbers (PARM 70.06 s, ERR 17/1 at 78.14 s, `SIM` drift 1.2 m / 4.3 m, `XKF3.ErSc`) have no command. Proposed: `mavlogdump.py --types PARM,ERR,MSG logs/<newest>.BIN` and say that `mavlogdump.py` is installed with pymavlink; say the step 5 log listing is re-formatted by hand.

**M6. Safety wording, EN L159 and L481**
- L159 "0 Report only (new in 4.7)" has no warning. With 0 a copter in Loiter that loses position gets only a text message and no mode change (`ArduCopter/ekf_check.cpp:181–195`).
- Proposed L159: "0 Report only (new in 4.7; no automatic action, the pilot must take over at once; do not use it for the flights of this lab)".
- Proposed addition to L481: "Before the flight: `FS_EKF_ACTION = 1`, `FS_EKF_THRESH = 0.8`, battery and RC failsafe set. On a compass-less copter, until `yaw aligned using GPS` there is no position: Loiter, RTL and the fence are unavailable and an RC failsafe ends in Land."

### B. Low

**L1. EN L47** "`AHRS_EKF_TYPE = 10` (new in 4.7)". The value already exists in Copter-4.6.3 (`AP_AHRS.h` enum `SIM = 10`); only the `@Values` documentation entry is new (4.6.3 `AP_AHRS.cpp:156` has no "10:Sim", 4.7.3 `AP_AHRS.cpp:174` has it). "SITL only" also omits SITL-on-hardware builds (`hwdef/CubeOrange-SimOnHardWare/defaults.parm:1`). Proposed: "`AHRS_EKF_TYPE = 10` (listed in the parameter docs since 4.7) | SITL and SITL-on-hardware builds".

**L2. EN L142** "the initial wind is taken head-on to the heading". True only when a fresh airspeed measurement exists (`AP_NavEKF3_Control.cpp:79–98`); otherwise only the variance is set. Proposed: "with a fresh airspeed reading the initial wind is set along the heading as ground speed minus TAS (a launch into wind is assumed); without one the wind states start with a large uncertainty".

**L3. EN L95** `EK3_GLITCH_RAD`: the reset is executed when a GPS sample passes the gate again, or on timeout or bad IMU data, and the position σ exceeds the radius (`AP_NavEKF3_PosVelFusion.cpp:836–842`). Proposed: "…the position uncertainty grows until GPS passes the gate again; if σ then exceeds this radius the filter resets its position to GPS instead of fusing (the same on a timeout)".

**L4. EN L153** "Ten failed checks in a row (1 s)". The counter goes up on a failed check and down on a passed one (`ekf_check.cpp:64–106`). Proposed: "when the fail counter (+1 per failed check, −1 per passed one) reaches 10, at best after 1 s".

**L5. EN L130** "values 5 and 6 … give the pre-arm failure". Only when the yaw source is not 2 (GPS) (`AP_NavEKF3.cpp:1158–1163`). Proposed: add "unless `EK3_SRCn_YAW = 2`".

**L6. EN L98** "bits 0–5 for six IMUs". At most 3 cores exist: `MAX_EKF_CORES 3` (`AP_NavEKF/AP_Nav_Common.h:22`), `INS_MAX_INSTANCES` = 3 + aux (`AP_InertialSensor_config.h:20`), `EK3_PRIMARY` range 0–2. Proposed: add "in practice no more than three cores".

**L7. EN L87** height row puts "rangefinder as the height source" under `EK3_ALT_M_NSE`; with rangefinder height the noise is `EK3_RNG_M_NSE` (`AP_NavEKF3_PosVelFusion.cpp:1341`). Proposed: "Height (baro)".

**L8. EN L55 and L184** name a real commercial VTOL airframe (the compass-less plane case of `ap-ekf`, where `ap-ekf` EN L61 names it with its model). Under the course naming rule this should be reworded, e.g. "the compass-less plane from `ap-ekf`". Same in RU/UK L57, L186.

**L9. EN L302** step 2 recipe has `pump(10)` between arming and the second `setp`, so it prints `SET AHRS_EKF_TYPE = 3` about 10 s after the arming attempt; the printed block shows 5.3 s (47.0 → 52.3). Use `pump(5)` or adjust the listing.

**L10. References (EN L536–539)** point to tag Copter-4.7.2 while the front matter says "checked against 4.7.3". All four paths exist at both tags. Files cited in the text but absent from the list: `ArduPlane/ekf_check.cpp`, `libraries/AP_NavEKF3/AP_NavEKF3_feature.h`, `libraries/AP_HAL_ChibiOS/hwdef/include/minimize_common.inc`, `libraries/RC_Channel/RC_Channel.cpp`.

**L11. Quiz** correct option is index 1 in 6 of 10 questions (1,1,1,1,0,2,2,0,1,1). Shuffle.

**L12. EN L479** `LOG_DISARMED = 1`: add "set it back to 0 afterwards"; say with which tool to compare `ATT.Yaw` and `AHR2.Yaw`.

### B. Beginner test, remaining gaps (beyond M3–M5)

- Step 1 script: good (file name, folder, dependency, venv hint, modes, duration, logs, SITL-only warning). Missing: which tag to check out and build; what the columns `vel/pos/hgt/mag` are (square roots of test ratios) at first use.
- Step 4 `flow.parm`: where to create it is said; no per-line meaning (`FLOW_TYPE 10` = SITL sensor, `RNGFND1_TYPE 1` analog with `PIN`/`SCALING`, `RC7_OPTION 90`).
- Step 7 `poserr.py`: run line and arguments are explained; the example window `100 180 5` gives timestamps different from the listing, which starts at 110.0.
- Hardware step 1: "`EK3_IMU_MASK` against the number of IMUs (`INS_*` in the sensor list)" does not say where that list is.

### B. RU / UK

- All 11 fenced blocks (2 scripts, `flow.parm`, 8 outputs) are byte-identical in EN, RU, UK.
- Numbers on every paired line match EN in both languages (automated token comparison, 0 mismatches).
- No meaning-changing mistranslation found in the paragraphs read (fallback conditions, glitch radius and timeouts, lane switching, EKF failsafe, `FS_EKF_ACTION`, lab-card safety). RU/UK `source_hash` equals the current EN hash (eca28c34c40b).
- Quiz and task banks: same answers, parameters and formulas in all three; only units are localised.

