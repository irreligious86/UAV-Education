# 3. Engineer / designer / math / el-kicad: 25 lessons not fact-audited yet

> Prep note of 24 December 2026 for the steps of `docs/PLAN.md`. Leads, not verdicts: CONFIRMED was seen in the source or run,
> SUSPECT was not. Open the cited line before you edit. Line numbers are of `d6b37a11`. Groupings and effort figures inside are
> superseded by the plan. Four lessons listed here as unaudited are done and wait in `four-audits.patch`: `bf-rates-rc`,
> `link-digital-video`, `link-telemetry-radios`, `per-fpv-footage`.

Tree: `the repository` @ d6b37a11. Paths: EN = `i18n/en/content/<stack>/<id>.md`; line numbers below are EN.
Stacks: `companion/` = comp-*, mav-*, emb-basics, payload-gimbal, fw-reading, eng-*; `ardupilot/ap-companion`; `betaflight/bf-custom`; `foundation/ops-applications`; `design/` = des-sizing, aero-stability, ctl-allocation; `math/`; `electronics/el-kicad`.
Skim, not an audit. CONFIRMED = primary source read or code run; SUSPECT = to check. All 25 had only the lab-safety sweep of 4–5 Dec (register audit log).

## 0. Dangerous or live-wrong, fix before the audits

1. **bf-custom: removing GPS from a 4.5.3 build can hang the flight controller on RC loss. CONFIRMED in source; not run on a board or SITL.**
   The lab builds firmware without `GPS` and restores the old `diff all` (theory l.112–135, lab l.268–269). The lesson never mentions `failsafe_procedure`.
   - The CLI accepts `set failsafe_procedure = GPS-RESCUE` in such a build: the value table in `src/main/cli/settings.c:322` has no `#ifdef`. The course's own `examples/bf-custom/lab.py --diff` answers `saved: True`, 0 errors.
   - 4.5.3 does not reset it: the fix in `config/config.c:368–372` is inside `#ifdef USE_GPS_RESCUE`. `bf-cli-automation` l.59 already says 4.5.3 has no such check, but not what follows.
   - On stage 2, `flight/failsafe.c:306–346` has no `case` for value 2, the phase stays `FAILSAFE_RX_LOSS_DETECTED`, `reprocessState = true`, and `receivingRxData` is read once before the `do … while`. That loop never ends, armed, in flight. A C copy of just the phase logic confirms it (values 0 and 1: one pass, 2: endless).
   - 4.5.5 and 2025.12.5 are safe: `>= FAILSAFE_PROCEDURE_COUNT` → `DROP`.
   - Fix: after any build without GPS set `failsafe_procedure = DROP` (or AUTO-LAND), `get failsafe_procedure`, repeat the bench failsafe test of `f-safety`; prefer 4.5.5. Add the line to bf-custom, one sentence to `bf-cli-automation` l.59 and `bf-failsafe`. First reproduce in 4.5.3 SITL (GPS Rescue is not built into SITL, so it should hang there).
2. **comp-mavlink step 2: the script reports a failure while the vehicle arms. CONFIRMED by running it** (pymavlink 2.4.50 against a stub vehicle that ACKs everything).
   `m.set_mode()` (l.138) sends `COMMAND_LONG` 176 in `mavutil.set_mode_apm`, so its ACK arrives first; `command()` (l.133) takes any ACK and raises `no ACK for 400`. The vehicle had received `[176, 400]`: arm went through, takeoff was never sent. The lesson allows this script on a real vehicle on the bench (l.96, l.125), where "failed" would mean spinning motors. The self-check (arm = 0, l.171) and the refused-arm exercise (result 4, l.159) cannot be reached as printed. Fix: filter by command, as `cmd()` in ap-companion or the lesson's own worked example does.
3. **mav-multi-vehicle step 3: the supervisor "stops" a conflict with LOITER, with no pilot. CONFIRMED contradiction** with audited `per-tracking` l.55/136/155 and `per-vision-pipeline` l.89/256, and with mav-sdk l.115: without a pilot LOITER takes the climb rate from the throttle stick and descends; use BRAKE (17). l.95 `LOITER = 5`, l.50. A stopped vehicle sinking through altitude layers defeats the lesson. Also `held.add(b)` (l.117) after one unacknowledged command: one lost packet and that vehicle is never commanded again. SITL-only today, but students copy it.

None of the three needs new content; together one small PR (S). It changes safety text, so it needs the owner's word.

## 1. Table

Risk 5 = a student runs parameters or code on a real vehicle with props/flight/fire. Bank = task count.

| Lesson | Risk | EN words | Bank | Scripts to run | Text claims → check against | Size |
|---|---|---|---|---|---|---|
| bf-custom | 5 | 5881 | 2 | `examples/bf-custom/lab.py` (Python + BF source); board bench | BF 4.5.3, Configurator 10.10, 2025.12.5 → same tags + 4.5.5; "ArduPilot 4.5+" → Copter/Plane-4.7.3 | M |
| ap-companion | 5 | 7315 | 2 (A-175) | inline 3 (SITL + MAVProxy); `examples/ap-companion/companion_field.py` (real flight) + tests | 4.7.3, lab on 4.7.2 → Copter-4.7.3 | L |
| ctl-allocation | 5 | 5360 | 4 | inline `alloc.py` + `demo.py` (Python); PX4 SIH; BF mmix, AP Lua (real vehicle) | PX4 v1.18.0 with 1.17 quotes, 4.7.3, 2025.12.5 → those tags | L |
| mav-sdk | 4 | 5535 | 3 | inline 2 (ArduCopter SITL + mavsdk 4.2.1); then field flight | MAVSDK v4.2.1, 4.7.2 → v4.2.1 and Copter-4.7.3 (PyPI latest is 4.7.0 on 22 Dec) | L |
| aero-stability | 4 | 4523 | 4 | inline `aero_stability.py` (Python); field flight | ArduPlane 4.7.3, INAV 9.1.0 → Plane-4.7.3, 9.1.0 | M |
| comp-mavlink | 4 | 2599 | no | inline 5 (SITL) | 4.7.3 → Copter-4.7.3, pymavlink 2.4.50, mavlink master | S |
| des-sizing | 3 | 4782 | 4 | inline `sizing.py` (Python); hover | none in header; MN4014 and P45B datasheets, Copter-4.7.3 | M |
| payload-gimbal | 3 | 3354 | 1 | inline 1 (SITL with mount); hover with payload | 4.7.3, PX4 v1.18.0 → same | M |
| mav-multi-vehicle | 3 | 2796 | 1 | inline supervisor (3 × SITL) | none in checks → Copter-4.7.3, PX4 v1.18.0 | S |
| eng-ci-configs | 3 | 6373 | 1 | inline checker, CI script (Python), `sitl_fs_test.py` (SITL) | 4.7.2/4.7.3, BF 4.5.3/2025.12.5 → same | M |
| el-kicad | 3 | 4130 | 3 | none (KiCad, bench) | KiCad 8+, 4.7.3 → docs.kicad.org, INA226 and MP1584 datasheets, FMUv2 sheet | M |
| mav-component | 2 | 2125 | no | `examples/mavlink/virtual_rangefinder.py` + tests; SITL; ESP32 C | 4.7.3, v1.18.0 → same | S |
| comp-intro | 2 | 2468 | no | inline observer (SITL) | 4.7.3 → same | S |
| ops-applications | 2 | 6081 | 6 (A-170) | none (`calc.py` is not in the course, said so) | Copter-4.7.3, FAA/EASA/CAA/HSE pages, DJI datasheets | M |
| mav-routing | 2 | 2525 | 2 | student writes `link_probe.py`; netem | 4.7.3 → `MAVLink_routing.cpp`, mavlink-router `endpoint.cpp` | S |
| mav-protocol | 1 | 2500 | 3 | `examples/mavlink/decode_frame.py`, tests | mavlink master, PX4 v1.18.0 signing, 4.7.3 | S |
| mav-services | 1 | 2498 | no | `examples/mavlink/` tests; SITL | same | S |
| emb-basics | 1 | 2567 | no | inline C (ESP32, ESP-IDF) | BF 2026.6.2, 4.7.3, ESP-IDF docs | S |
| fw-reading | 1 | 2358 | no | none (reading + SITL build) | BF 2025.12.5/2026.6.2, 4.7.3 | S |
| eng-systems | 2 | 9043 | 2 | inline trace/FMEA/FTA script (Python) | INCOSE, NASA handbooks, NUREG-0492, Copter-4.7.3 | M |
| eng-docs | 1 | 6655 | 2 | `examples/capstone/check_package.py` | own capstone files, Fluke 115 manual | S |
| eng-career | 1 | 5759 | 3 (A-173) | none | FAA, EASA, CAA, ÚCL, BLS pages, CONTRIBUTING files | M (web) |
| math-linalg-rot | 1 | 2768 | 3 | inline test for the student's `rot.py` | AP_Math 4.7.3, REP-103 | S |
| math-ode-dyn | 1 | 4552 | 3 | inline `axis.py` | BF 2025.12.5 filter.c, PX4 v1.18.0 | S |
| math-prob-est | 1 | 2680 | 3 | inline `allan_dev` | EKF3 4.7.3, EKF2 v1.18.0, ICM-42688 datasheet | S |

All 25 have a quiz. No bank: comp-intro, comp-mavlink, mav-services, mav-component, emb-basics, fw-reading.

**Scripts already run here (24 Dec), output equal to the lesson:** aero-stability, des-sizing, ctl-allocation (all 4 blocks), eng-systems, eng-ci-configs cases A–E, bf-custom `lab.py` on real 4.5.3 source, `examples/mavlink` 12 tests, `examples/capstone` 0 problems, mav-protocol hex frame, math-linalg-rot test with a correct `rot.py`, math-ode-dyn reference numbers (delay limit, kd table for 20 ms), math-prob-est Allan 0.00033 and rotated covariance. The auditor need not repeat them. Not run: anything with SITL, mavsdk, ESP32.

## 2. What the auditor checks first

**bf-custom** — item 0.1 first. Then: `GPS_RESCUE` switch on AUX is lost too (config.c removes BOXGPSRESCUE), say so. l.156 `git clone … && cd` takes master, while l.158+ shows a `4.5.3` hex name: add `--branch` (SUSPECT). l.145 HeeWing case: "neither RTL nor geofence" without GPS; altitude fence and Plane GPS checks in Plane-4.7.3 `AC_Fence`, `AP_Arming_Plane`. Header says ArduPilot 4.5+ while the course is on 4.7.3.

**ap-companion**
- l.66 "LOCAL_NED in meters relative to home": CONFIRMED wrong, it is the EKF origin (`ArduCopter/GCS_MAVLink_Copter.cpp:1010–1048`, only the offset frames add the position). Origin and home differ after a re-arm elsewhere. Affects the (20, 0, −10) extension, l.404–407.
- l.141 "first real tests use only position targets; velocity comes later" against l.77 (velocity is safer, it times out) and the field step 3, which starts with velocity. CONFIRMED contradiction; choose one.
- `companion_field.py` `preflight()` checks FENCE_ENABLE, RADIUS, ALT_MAX but not `FENCE_TYPE` (circle and altitude bits) or `FENCE_ACTION` (0 = report only). CONFIRMED by reading; add with tests. This is the script for a real vehicle.
- l.59 "a script without its own HEARTBEAT may not receive replies": see mav-routing.
- `GCS_Common.cpp` line numbers (l.44–55): 4179, 4224, 4342, 7439, 7456, 7182 and 2808 match 4.7.3 (CONFIRMED). About 10 mentions of 4.7.2: rerun the lab on 4.7.3 or keep "recorded on 4.7.2".
- A-175 (task `guided-lost-setpoints`).

**ctl-allocation** — signs of mmix and `add_motor_raw` against 2025.12.5 `mixer_init.c` and `AP_MotorsMatrix` (looked right). Step 6 quotes PX4 1.17 (l.90, l.283) while the header says 1.18.0: redo for v1.18.0 `failure motor off`, `FD_ACT_EN`, `MOTFAIL_*`, `COM_ACT_FAIL_ACT`; `CA_FAILURE_MODE` 0/1 and airframe 10044 exist in v1.18.0 (CONFIRMED). BF mmix throttle 1.071 > 1: check how the mixer clips (SUSPECT). ArduPilot thrust-loss numbers from `AP_MotorsMatrix`/`crash_check.cpp`.

**mav-sdk** — the hardware path (l.356) deletes `arm()` and `takeoff()`, but the script then waits only 40 s for 9 m (l.272) and still ends with `return_to_launch()`: spell out the order pilot/script (SUSPECT). Five pitfalls against MAVSDK v4.2.1 `telemetry_impl.cpp`, `mission_impl.cpp`, `action_impl.cpp`, `system_impl.cpp` (Hold → BRAKE). PyPI list l.41 is old by five releases: pin and say so, do not chase. PX4 rows `COM_OF_LOSS_T`, `COM_OBL_RC_ACT`, `NAV_RCL_ACT` v1.18.0. Step 4 is unrun by the lesson's own words.

**aero-stability**
- l.212, l.86, l.218 dive test: flown in FBWA it proves nothing about the CG, FBWA commands level pitch when the stick is released (`ArduPlane/mode_fbwa.cpp`). CONFIRMED; it needs MANUAL at height, or drop it as an acceptance criterion.
- l.226 lists "flying wing balanced at a quarter of the root chord" as a cause of an **aft** CG; l.204 correctly says it puts the CG 74 mm **ahead**. CONFIRMED self-contradiction.
- First flight has no failsafe, geofence or RC-loss line in the card (l.88); compare `ap-plane-tuning`, `inav-wing`.
- INAV `fw_level_pitch_trim`, FW_AUTOTRIM on 9.1.0; sign of `PIDP.I`. Parameter names PTCH_TRIM_DEG, STAB_PITCH_DOWN, TRIM_THROTTLE, SERVO_AUTO_TRIM 20 % exist in 4.7.3 (CONFIRMED).

**comp-mavlink** — item 0.2; then step 3 reads the first `PARAM_VALUE` without checking the name; `MAV_RESULT` table; stream arithmetic (40/40/41 bytes).

**mav-multi-vehicle** — item 0.3; FOLL_* in Copter-4.7.3 `AP_Follow.cpp`: new `FOLL_TIMEOUT` (3 s) is not in the lesson, leader loss = hold (CONFIRMED `mode_follow.cpp`); `FOLL_DIST_MAX` default 100. `--mcast`, `--auto-offset-line` in `sim_vehicle.py`. PX4 ports v1.18.0.

**des-sizing** — l.83 and l.237 "hexa survives a motor failure" at T/W 2.01: see section 3. MN4014 table rows (1430 g at 173.2 W; 1073 g at 4.8 A) and P45B (16.2 Wh, 70 g) against the datasheets. `ATC_ANGLE_MAX` default 30 in 4.7.3. Hover log fields `BAT`, `CTUN.ThO`.

**payload-gimbal** — MNT1_TYPE 0–14, DEFLT_MODE, CAM1_TYPE, RCx 163/212–214 match 4.7.3 (CONFIRMED). Check: PX4 part (section "PX4: `MNT_*`", `MNT_TAU`) v1.18.0; ACK and yaw-lock behaviour on a servo mount in SITL; `CAM1_TRIGG_DIST` count; drop (l.93) has no site, height or people rule. Reference l.173 points at PX4 `main`, others are pinned.

**eng-ci-configs** — `check_configs.py` l.266: RTL at exactly the obstacle height passes (25 m over a 25 m tree), no margin (CONFIRMED by reading). l.269 and case B demand `INS_HNTCH_ENABLE = 1` alone, "if a notch is needed" in l.60: a config with a notch and no frequency setup goes green (SUSPECT). l.59 promises checks for `motor_poles`, `dshot_bidir`, `vbat_min_cell_voltage`, the script has none. The GPS-RESCUE rule looks only at `feature -GPS`, not at a build without GPS (item 0.1). Action SHAs with `git ls-remote`.

**el-kicad**
- Shunt l.71: 0.5 mΩ, 5 W at 100 A "so use a 2512": usual 2512 ratings are 1–3 W. SUSPECT, heat/fire; give a rating rule and derating.
- l.113: INA226 fed from +5 V of the I2C connector with 3.3 V pull-ups; the datasheet's input-high level is a fraction of VS (0.7 VS as I remember), i.e. 3.5 V. SUSPECT, the board may not talk. ti.com is blocked from this environment: use a mirror or ask.
- l.70 "up to 36 V, i.e. up to 8S" together with a TVS: an 8S-rated TVS clamps above the chip's absolute maximum. SUSPECT; cap the example at 6S.
- l.74 names no parameters: they are `BATT_SHUNT` and `BATT_MAX_AMPS` (CONFIRMED `AP_BattMonitor_INA2xx.cpp`). IPC-2221 widths CONFIRMED (0.78 / 2.77 / 7.19 mm). MP1584 and FMUv2 numbers against the PDFs.

**mav-routing** — l.105, l.39, l.120 and the pass criterion: "a script without its own heartbeat does not receive its COMMAND_ACK". CONFIRMED wrong in source: ArduPilot `learn_route()` (`MAVLink_routing.cpp:351–396`) and mavlink-router (`endpoint.cpp:246`) learn the route from **any** packet, the command itself included. The step 1 experiment will not show what it promises. True only for a script that sends nothing. Same idea softer in mav-component l.28 and ap-companion l.59.

**mav-component** — l.29 asks for `COMPONENT_INFORMATION`, deprecated since 2022 in favour of `COMPONENT_METADATA` (CONFIRMED in common.xml). C call against c_library_v2 (`NULL` quaternion). 500 ms timeout and `NVAL` CONFIRMED in 4.7.3.

**mav-protocol / mav-services** — message ids checked and right (256, 345, 385, 282, 1000, 224, 2000, 12900; ArduPilot still sends `MISSION_REQUEST`). Left: PX4 v1.18.0 signing paragraph (mav-protocol l.92), `PARAM_ERROR` behaviour on both stacks (mav-services l.55), `capabilities` flags.

**comp-intro** — l.121 asks for an interval request that the printed observer does not contain, and the lesson that explains it comes next: add three lines. l.73 and the reference answer: "targets stop → the vehicle stops" holds only for velocity/accel/angle; ap-companion says a position target has no timeout.

**emb-basics** — step 3 (l.128): on a dual-core ESP32 an unpinned `xTaskCreate` lets the sensor task run on the other core, so a priority 11 busy-wait will not give the promised millisecond jitter. SUSPECT, strong; pin both tasks. l.110 `printf` at 1 kHz is about 20–25 kB/s, above 115200 baud: samples drop from the queue. SUSPECT. No SITL needed, an ESP32 is.

**fw-reading** — paths on 2025.12.5: `obj/main/betaflight_SITL.elf` (l.61) does not match the Makefile, which builds `obj/<fork>_<target name>.elf` (CONFIRMED l.398); filter order was fixed in audited bf-filters (A-407), compare.

**ops-applications** — A-170; l.46 hexa claim; `SPRAY_*` arithmetic; regulatory dates move (Part 108 status after 7 Dec, EU 2025/0409, UK SORA). **eng-career** — A-173; certificate and BLS tables checked by the author on 22 Nov, recheck dates only.

**eng-systems** — `R-SAF-01` numbers against `RC_FS_TIMEOUT`; `ThrottleFailsafe` at `arducopter.py:897` CONFIRMED. **eng-docs** — Fluke 115 tolerance; tables must equal `examples/capstone/worked`. **math-*** — no suspicion; only names and defaults (`EK3_GYRO_P_NSE` 0.015 CONFIRMED), ICM-42688 noise.

## 3. Contradictions with audited lessons

| Here | Against | Status |
|---|---|---|
| mav-multi-vehicle: LOITER by a script with no pilot | per-tracking, per-vision-pipeline: BRAKE or zero velocity | CONFIRMED |
| des-sizing l.83/237, ops-applications l.46 (hexa survives a motor failure) | el-redundancy l.29/71/116 (only with T/W ≥ 2 on the remaining motors); ctl-allocation l.252 ("by itself does not protect you") | CONFIRMED; the 15″ hexa has T/W 2.01 on six |
| el-redundancy l.29: "remaining five hold altitude and roll/pitch" | ctl-allocation step 4: the opposite motor goes to 0, four carry, zero torque margin in one roll and one yaw direction | CONFIRMED difference; el-redundancy is audited, decide with SITL `-f hexa` |
| ap-companion l.66: LOCAL_NED from home | ros2-ardupilot l.60 says the same of `/ap/pose/filtered`; check both against the source | first CONFIRMED wrong, second SUSPECT |
| comp-intro l.73: all targets time out | ap-companion | CONFIRMED (wording) |
| bf-custom silent on failsafe | bf-cli-automation l.58–59, bf-failsafe | CONFIRMED |
| 15 m / 30 m radius without the X8 in payload-gimbal, ap-companion, mav-sdk, eng-ci-configs, ctl-allocation (2 places each) | f-safety; register A-508 | CONFIRMED; ride with A-508's decision |

No contradiction found with comp-esp32, px4-ros2, ros2-px4 in the parts read (GUIDED/Offboard timeouts, streams).

## 4. Audit PRs, in order

Each group is ru + en + uk, one review.

| # | PR | Lessons | Shared sources | Register | Effort |
|---|---|---|---|---|---|
| 0 | Safety hotfix | bf-custom, comp-mavlink, mav-multi-vehicle (section 0) | BF 4.5.3/4.5.5, pymavlink | new rows | 1 session, S |
| 1 | MAVLink control | ap-companion, comp-mavlink, mav-multi-vehicle, comp-intro | Copter-4.7.3 GCS_MAVLink + mode_guided, SITL, pymavlink | A-175, A-508 | L, 2–3 sessions |
| 2 | Firmware and configs | bf-custom, eng-ci-configs, fw-reading, emb-basics | BF tags, 4.7.3, one SITL run | A-508 | L, 2 sessions |
| 3 | Designer | ctl-allocation, aero-stability, des-sizing | PX4 v1.18.0 allocator, AP_Motors, Plane-4.7.3, datasheets; hexa SITL run also settles el-redundancy | A-508 | L, 2 sessions |
| 4 | SDK and gimbal | mav-sdk, payload-gimbal | MAVSDK v4.2.1, AP_Mount, PX4 gimbal, SITL | A-508 | M–L, 2 sessions |
| 5 | Board and papers | el-kicad, eng-docs, eng-systems | INA226/MP1584 datasheets, `examples/capstone`, NASA/NUREG | – | M, 1–2 sessions |
| 6 | MAVLink protocol | mav-routing, mav-component, mav-protocol, mav-services | mavlink XML, `MAVLink_routing.cpp`, mavlink-router, `examples/mavlink` | – | M, 1–2 sessions |
| 7 | Applications and career | ops-applications, eng-career | FAA, EASA, CAA, HSE, BLS pages | A-170, A-173 | M, 1 session |
| 8 | Math | math-linalg-rot, math-ode-dyn, math-prob-est | code already run; names and defaults | – | S, 1 session |

SITL is needed in 1, 2, 3, 4; build it once and keep the binary. For a 3-hourly "one small step" rhythm: one lesson per step, PR closed when its group is done. Hotfix 0 changes safety text and needs the owner's own word.
