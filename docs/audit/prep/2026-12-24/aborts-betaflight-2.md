# Aborts in the other Betaflight lessons (step S014)

Checked 30 Dec 2026 on tree `0b729d747`. Source: Betaflight 2025.12.5 (`N:` = `src/main/` at tag `2025.12.5`) and 4.5.3 (`O:`), read, not run. Lesson lines are English lines on `0b729d747`; RU and UK are EN + 2. `[SW]` and `[FS]` are the key lines of `aborts-betaflight-1.md`. The one FALSE row (`bf-rates-rc`, "switch back to position 1") was fixed by step S009 (register A-435, PR #242: ANGLE on its own switch as the way out). The GAP rows are fixed in the same pull request as this file (edits M and B; edit X adds the slot warning to `bf-rates-rc` and `bf-tuning-method`; register A-101401, A-101402).

## Table

| Lesson, EN line | Abort as written | From which state | Does the firmware leave it | Source | Verdict |
|---|---|---|---|---|---|
| bf-rates-rc 288, 590 | switch back to position 1 | blind flight, ACRO | No: a rate profile, not a mode | S009; `N:fc/core.c:1024`, `O:fc/core.c:971` | FALSE there, edits there |
| bf-rates-rc 288, 552 | `rxrange` stop outside 885…2115: limits back to 100 % | bench | – | – | BENCH |
| bf-blackbox 246, 264; bf-filters 122, 144; bf-pid 156, 184; bf-tuning-method 190, 584–587; bf-motor-balance 169, 444–451; bf-hd-osd-video 166, 445–450 | land, disarm, back to the last setting | ANGLE or ACRO, manual flight | pilot action; disarm by switch always works with a live link | [SW] | TRUE |
| bf-pid-reg-in-bf 230, 301 | land at once, previous value | manual flight ≥ 15 m | the same | [SW] | TRUE |
| bf-pid-reg-in-bf 230, 410 | 2 s flat fall from 40 m, catch before 20 m; motors squeal: land at once | throttle zero, airmode | Yes: the throttle is the stick, nothing holds it down. 2 s of free fall = 19.6 m, so the timer and the 20 m limit agree | computed; `N:flight/mixer.c` | TRUE |
| bf-pid 168–186; bf-tuning-method 575–582 | profile back only on the ground: land, disarm, switch | disarmed | Right: no switch or adjustment changes the PID profile, the stick command works only disarmed | `N:fc/rc_controls.c:285-296`, `O:` 271-282; no profile function in `fc/rc_adjustments.c` | TRUE |
| bf-tuning-method 585 | wrong profile or value in the OSD: land | `adjrange` value on AUX4 | pilot action; the switch down also gives A back in flight (absolute adjustment, read all the time) | `N:fc/rc_adjustments.c:790-835` | TRUE |
| bf-hd-osd-video 442–443, 448 | overheat, smell: stop the session | bench, props off | – | – | BENCH |
| bf-modes-osd 237, 324–330; bf-custom 201; bf-ports; bf-rpm-filter 150, 178; bf-cli 253, 383, 392, 450; bf-tuning-method 575; bf-motor-balance 438–442 | props off, do not fly | bench | – | – | BENCH |
| bf-cli-automation 154, 492 | `###ERROR`: do not send `save`; board not found: no second write | CLI, no battery | Yes: without `save` nothing is written; inside a batch with an error the firmware refuses `save` itself | `N:cli/cli.c:4268-4275, 4309-4315` | TRUE (BENCH) |
| bf-intro 335; bf-blackbox 295; bf-filters 126; bf-motor-balance 439 | none | motors on the sliders, props off | No timeout: USB or app hung, the motors keep the last value until the battery is off | S013 row "sliders" | **GAP** (bench) → M |
| bf-cli 148, 203 | `motor 0 1000`, `motor 255 1000` | `motor 0 1100` in the CLI, props off | Yes, and leaving the CLI also resets the motors. USB pulled or hung: no | `N:cli/cli.c:4099-4118, 6914-6915`; `O:cli/cli.c:4036-4041, 3587` | TRUE; detail → M |
| bf-pid-reg-in-bf 407–409 | none | armed on the bench, aircraft secured, no props | disarm works | [SW] | TRUE (BENCH) |
| bf-intro 344 | none | bench failsafe, radio off, AUTO-LAND or Rescue: the motors run on | AUTO-LAND: ends 0.5 s after the radio is back. Rescue: the arming switch is not read until a stick is moved ≥ 30 %. With the throttle at zero since arming, AUTO-LAND is replaced by an immediate disarm | [FS], [SW] | **GAP** (bench) → B |
| bf-cli-automation, bf-custom, bf-ports, bf-rpm-filter: other steps | – | calculation, SITL | – | – | no abort |

Edit letters: M what stops the motors (`bf-intro`, `bf-cli`); B how the bench failsafe of `bf-intro` ends; X `adjrange` replaces the student's slots.
