# Cold-reader task sample, 17 Dec 2026 (stage 3)

Plan: `archive/plans-2026-12/AUDIT-2026-12-16.md` §6 stage 3, queue row 1 of 17 Dec. Question: can a person solve a task from its
statement alone, and does the checker accept every reasonable reading?

**Method.** 20 tasks drawn from the 497 tasks of the 140 English banks (`en/tasks/*.json`) with
`random.Random(20261217).sample(range(497), 20)` over the banks sorted by file name, tasks in file order; the first
variant of each. A fresh reader (one helper on opus, no access to the repository or the lessons) got only the title,
statement and unit, solved each task and rated it; for firmware behaviour it read the firmware source or official
documentation and named it. Its answers were then compared with the answer key and the checker's tolerance
(`assets/uav-tasks.js`: accepted if |x − answer| ≤ max(|answer|·tol, abs)). The dead-zone question (task 20) was checked
by Claude against PX4 v1.17.0 `src/modules/rc_update/rc_update.cpp`.

**Result.** 19 of 20 cold answers are accepted by the checker. One task has two reasonable readings and the checker takes
only one (A-170, medium). Two tasks are solvable only with a rule or table from the lesson (A-171, A-172, low). Four
have wording or data to tidy (A-173…A-176, low). No firmware fact in the sample was found wrong. Fixes are not made
here: the banks are translation files and wait for D3c (`archive/plans-2026-12/NEXT-STEPS.md`), then go into ru, en and uk together.

| # | Module | Task | Key | Cold answer | Accepted | Reader's rating | Verdict |
|---|---|---|---|---|---|---|---|
| 1 | `ap-outputs` | `servo-angle-us` | 1785 µs | 1785 | yes | clear | — |
| 2 | `inav-mc-tuning` | `rate-curve` | 64.8 °/s | 64.8 | yes | clear | within tolerance (64.64 analytic) |
| 3 | `data-python` | `overshoot-pct` | 39.7436 % | 39.74 | yes | clear | — |
| 4 | `eng-career` | `coverage-weighted` | 37.5 % | 37.5 | yes | clear, English | A-173 |
| 5 | `px4-setup-vtol` | `vtol-backtrans-distance` | 48.1667 m | 48.17 | yes | clear | — |
| 6 | `ap-missions` | `item-lat` | −353611948.75 | −353611949 | yes | rounding vs cast | accepted: abs tolerance 2 takes both |
| 7 | `bf-tuning-method` | `effect-to-se` | 0.948683  | 0.949 | yes | clear, English | A-174 |
| 8 | `el-peripherals` | `gps-uart-load` | 26.875 % | 26.875 | yes | clear | — |
| 9 | `bf-arming-safety` | `small-angle` | 30.5987 ° | 30.6 | yes | clear, data | A-176 |
| 10 | `ops-applications` | `delivery-endurance` | 38.8148 min | 36.39 | no | ambiguous | A-170 |
| 11 | `ap-aux-tune` | `debounce-time` | 1300 ms | 1300 | yes | needs the lesson | A-171 |
| 12 | `px4-safety-return` | `rtl-cone-alt` | 25.7341 m | 25.73 | yes | clear | — |
| 13 | `ctl-theory` | `settling` | 0.077295 s | 0.0773 | yes | clear | within tolerance (0.0778 exact envelope) |
| 14 | `ap-companion` | `guided-lost-setpoints` | 38 pcs | 38 | yes | clear, wording | A-175 |
| 15 | `px4-setup-vtol` | `vtol-turn-min-airspeed` | 13.8642 m/s | 13.86 | yes | clear | — |
| 16 | `per-mapping` | `shot` | 5.45435 m | 5.45 | yes | clear | — |
| 17 | `per-fpv-footage` | `nd-stops` | 8 stops | 8 | yes | clear | — |
| 18 | `ap-osd-video` | `osd-options-encode` | 40  | 40 | yes | needs the lesson | A-172 |
| 19 | `el-measure` | `ap-pervlt` | 70 A/V | 70 | yes | clear | — |
| 20 | `px4-rc-tuning` | `rc-normalise` | -0.020408  | -0.0204 | yes | asked about a dead zone | no finding: PX4 v1.17.0 `rc_update.cpp` reads no dead-zone parameter and maps min/trim/max to −1/0/+1 (`interpolateNXY`) |
