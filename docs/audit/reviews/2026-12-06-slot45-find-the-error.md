# Slot 45: find-the-error items, electronics and power (2026-12-06)

Seven application items (`kind: "apply"`): a student's calculation or bench procedure with one error decidable from
it. Russian, English, and Ukrainian where the module has a Ukrainian bank (all but f-starter-kit). No correct option
is the unique longest one. The foundation track had no application items before this slot.

| Module | Error | Checked against (the lesson's own rule) |
|---|---|---|
| f-power | capacity in mAh instead of Ah: 2880 min instead of 2.88 min | f-power: time, min = 0.8 × capacity, Ah / current, A × 60 |
| f-electricity-101 | heat taken as I·R (volts) instead of I²·R = 16 W | f-electricity-101: P = U·I = I²·R = U²/R |
| el-battery-packs | capacity multiplied by the series count: 345.6 Wh instead of 86.4 Wh | series adds voltage, parallel adds capacity (el-battery-packs) |
| el-power-design | LDO heat taken as U_out·I instead of (U_in − U_out)·I ≈ 40 W | el-power-design: "Линейный (LDO) … P = (U_in − U_out)·I" |
| rf-link-budget | doubling power called +6 dB and double range | rf-link-budget: 3 dB ≈ ×2 power; each doubling of range costs 6 dB |
| el-measure | ammeter (10 A jack) across the battery terminals: a short | el-measure: current is measured in series through the 10 A jack |
| f-starter-kit | charger power from one cell's 3.7 V instead of the pack at 4.2 V per cell: ≈ 33 W | f-starter-kit: 16.8 V × 3.25 A = 54.6 W (pack voltage at 4.2 V per cell) |
