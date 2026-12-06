# Slot 43: find-the-error items, Betaflight and INAV (2026-12-06)

Nine application items (`kind: "apply"`) added to the public module quizzes, in Russian, English and (where the
module has a Ukrainian bank) Ukrainian. Each fragment is a `diff` or CLI paste with one fault decidable from the
fragment alone; distractors are plausible but wrong. Specification: `docs/CONTROL-TESTS.md`.

| Module | Fault | Checked against |
|---|---|---|
| bf-blackbox | `blackbox_sample_rate = 1/16` at 8 kHz PID gives a 500 Hz log, below the 1 kHz minimum for filter work | Betaflight 2025.12 `blackbox/blackbox.c` `blackboxInit()` (P interval `1 << sample_rate`, I interval 32 ms = 256 cycles at 8 kHz); `cli/settings.c` lookup `1/1 … 1/16`; lesson bf-blackbox |
| bf-rpm-filter | `dshot_bidir = OFF`: no eRPM, the RPM filter stays at 0 harmonics whatever `rpm_filter_harmonics` says | 2025.12 `flight/rpm_filter.c` `rpmFilterInit()` returns before setting harmonics when DShot telemetry is off |
| bf-failsafe | `failsafe_procedure = GPS-RESCUE` without a GPS module: arming disabled (GPS) | 2025.12 `fc/core.c` (ARMING_DISABLED_GPS when `gpsRescueIsConfigured()` and no fix), `flight/gps_rescue_multirotor.c` `gpsRescueIsConfigured()`, `pg/gps_rescue_multirotor.c` `allowArmingWithoutFix = false`; lookup `AUTO-LAND, DROP, GPS-RESCUE` |
| bf-led-buzzer | `resource LED_STRIP 1 B07` on the pin of `MOTOR 4` | 2025.12 `drivers/resource.c` owner names `MOTOR`, `LED_STRIP`; `cli/cli.c` resource format `%c%02d` |
| bf-modes-osd | `aux 0 0 0 900 1300 0 0`: ARM on the switch's resting position | 2025.12 `cli/cli.c` aux format (7 fields), `fc/rc_modes.h` BOXARM = 0, BOXANGLE = 1; `fc/core.c` ARMING_DISABLED_ARM_SWITCH |
| inav-missions | `nav_rth_alt_mode = CURRENT` ignores `nav_rth_altitude` | INAV 9.1.0 `fc/settings.yaml`: `nav_rth_altitude` "used in EXTRA, FIXED and AT_LEAST", unit cm, default 1000; `failsafe_procedure` values `LAND, DROP, RTH, NONE` |
| inav-setup-wing | `platform_type = MULTIROTOR` on a flying wing | INAV 9.1.0 `fc/settings.yaml` `platform_type`; `flight/servos.c` (smix speed 0 = no speed limit); lesson inav-setup-wing (smix format) |
| inav-cli-backup | paste ends with `exit`, no `save` | INAV 9.1.0 `fc/cli.c` `cliExit()` "Leaving CLI mode, unsaved changes lost."; `nav_wp_radius` 10–10000 cm |
| inav-wing | reverse done on the radio: stabilisation deflects the wrong way (bench line and explanation corrected after the independent check: tilt right → right elevon must go down) | lessons inav-setup-wing and inav-wing (reverse in `servo`/`smix`, radio channels straight) |

Option lengths: in no new item is the correct option the unique longest one (any language); `validate_content.py`,
`check_i18n.py` and the full build pass. An independent check of the slot 43–46 items is queued after slot 46.
