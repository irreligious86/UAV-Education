# Slot 44: find-the-error items, ArduPilot and PX4 parameter files (2026-12-06)

Six application items (`kind: "apply"`) added to the public module quizzes in Russian and English (Ukrainian for
ap-safety-fs, the only one of the six with a Ukrainian bank). Each fragment is part of a parameter file with one
fault decidable from it. No correct option is the unique longest one.

| Module | Fault | Checked against |
|---|---|---|
| ap-outputs | `SERVO4_FUNCTION,35` repeats Motor3, Motor4 (36) unassigned | ArduPilot `libraries/SRV_Channel/SRV_Channel.h` (`k_motor1` = 33 … `k_motor4` = 36) |
| ap-safety-fs | `FENCE_TYPE,1` enables only the altitude ceiling, the 150 m circle is off | `libraries/AC_Fence/AC_Fence.cpp` (`FENCE_TYPE` bitmask 0 max alt, 1 circle, 2 polygons, 3 min alt; `FENCE_RADIUS` m, 30–10000) |
| ap-setup-scratch | `FS_THR_ENABLE,0`: radio failsafe action is NONE | `ArduCopter/Parameters.cpp` (`FS_THR_ENABLE` values), `ArduCopter/events.cpp` `failsafe_radio_on_event()` (`FS_THR_DISABLED` → `FailsafeAction::NONE`) |
| px4-outputs-servos | `PWM_MAIN_FUNC4 103` repeats Motor 3, Motor 4 (104) unassigned | PX4 v1.18 `src/lib/mixer_module/output_functions.yaml` (Motor 101…112, Servo 201…215) |
| px4-safety-return | `NAV_RCL_ACT 6` = Disarm on radio loss | PX4 v1.18 `src/modules/commander/commander_params.yaml` (`NAV_RCL_ACT` 1 Hold, 2 Return, 3 Land, 5 Terminate, 6 Disarm, 7 Hold without failsafe; `COM_LOW_BAT_ACT` values) |
| px4-setup-scratch | `BAT1_N_CELLS 4` on a 6S pack keeps the voltage-based charge near 100 % | PX4 v1.18 `src/lib/battery/battery.cpp` (voltage-based SoC interpolated per cell over `n_cells`), `src/lib/battery/module.yaml` (`BAT${i}_CAPACITY` −1 … 100000 mAh) |
