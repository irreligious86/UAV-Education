# eng-ci-configs sample fleet files

Ready craft configs for the `eng-ci-configs` lab, for students who skipped the two labs that produce
them. "viking" (Betaflight quad) and "ArduHEX" (ArduCopter) are imaginary teaching crafts, not real aircraft.

| File | What it is | Produced by |
|---|---|---|
| `fleet/viking/betaflight/diff-all.txt` | `diff all` of Betaflight 4.5.3 SITL after the batch `craft_name = viking`, `failsafe_delay = 10`, `failsafe_procedure = GPS-RESCUE`, `d_roll = 30`, `d_min_roll = 20`, `feature -GPS` | `bf_cli_lab.py` from the `bf-cli-automation` lesson (file `viking_4.5.3_diff.txt`) |
| `fleet/arduhex/ardupilot/params.param` | the 1015 non-`SIM_*` parameters of ArduCopter 4.7.2 SITL (`Copter-4.7.2`, fb773567) flown as a hexacopter X (`FRAME_CLASS,2`, `FRAME_TYPE,1`), `NAME,VALUE` per line, read from the `PARM` messages of the log | a separate run of `make_log.py` from the `data-python` lesson: the same scenario, with `--model hexax` and `FRAME_CLASS 2`, `FRAME_TYPE 1` added to its `lab.parm` (that lab itself flies a quad `+`) |

Both files come from real SITL runs and are not edited by hand. The Betaflight build date in the version
line is the day of the run. `FS_THR_ENABLE,0` is there because that lab drives the copter with MAVLink RC
override; the `eng-ci-configs` CI is meant to catch it.

Copy `fleet/viking` and `fleet/arduhex` into the `fleet/` repository from step 1 of the lesson, next to
`fleet.yaml`, to the paths the manifest names.

Checked on these files:
- `check_configs.py` from the lesson, case A: `1 ERROR(S)` for `viking` (GPS-RESCUE without `feature GPS`)
  and `5 ERROR(S)` for `arduhex` (`FS_THR_ENABLE`, `BATT_FS_LOW_ACT`, `FENCE_ENABLE`, `RTL_ALT_M` 15 < 25 m,
  `INS_HNTCH_ENABLE`); cases B–D give the lesson's results.
- `sitl_fs_test.py` from the lesson on ArduCopter 4.7.2 SITL, with `--model hexax` to match the frame: the fixed file gives
  `PASS: mode RTL 1.0 s after RC loss`, the mutant (`FS_THR_ENABLE,0`) gives `FAIL: mode still GUIDED 5 s after RC loss`.

`tests/test_samples.py` pins the values the lesson relies on, so a careless edit of a sample fails CI.
