# Stages 1, 5, 6 — statement of work, propulsion and energy (adopted from `des-sizing`)

Nothing here is a new calculation. The vehicle is the one the sizing lab of `des-sizing` converges on; this file
quotes its inputs and its output, checks every figure the rest of the folder uses against the lesson with
arithmetic you can redo by hand, and lists what does not agree.

Reproduced on 2026-12-15: the script of "Шаг 2. Скрипт" copied out of `content/design/des-sizing.md` and run with
Python 3 prints exactly the block quoted in "Шаг 3. Вывод (реальный запуск)" (`diff` empty). That run is test
**T-01** in `tests.csv`.

## Stage 1. Statement of work (mission in numbers)

From "ТЗ в числах" (`des-sizing`, theory), unchanged:

| # | Requirement | Value | Goes to |
|---|---|---|---|
| 1.1 | Payload | 1.0 kg (camera and gimbal) | R-MIS-01, bom `payload` |
| 1.2 | Endurance | 25 min of hover down to a 20 % reserve | R-MIS-01 |
| 1.3 | Wind | work at 10 m/s, return at 15 m/s (1.5 × wind) | R-MIS-02 |
| 1.4 | Thrust margin | T/W ≥ 2 on a sagged pack | R-PRF-01 |
| 1.5 | On-board power | 10 W (FC, GPS, receiver, gimbal) | power-budget.csv |
| 1.6 | Operating radius | 3 km — **not in the des-sizing table**; the figure of `eng-systems` R-LNK-01 ("mission 3 km") | R-LNK-01 |

Assumptions of the lab (step 1), each one later checked on hardware: motor 171 g with wires (MN4014 datasheet),
prop 20 g and ESC 30 g per motor (estimates), avionics 250 g, frame 18 % of take-off mass, 6S·nP of P45B with
+10 % for assembly, DoD 85 %, reserve 20 %, CdA = 0.06 m², 20.4 V under load.

## Stage 5. Propulsion — the script output

The first eighteen lines of the real run, the three layouts compared (the rest of the block — the parallel-count
table and the wing — is in the lesson):

```
--- 4 x MN4014 KV330 + 15x5: FM_sys per row 0.550 0.547 0.574 0.570 0.585
it1: m=3.000 kg  P=  281 W  E_need= 172 Wh  6S2P  m_bat=0.924  -> 3.729
it2: m=3.729 kg  P=  386 W  E_need= 236 Wh  6S3P  m_bat=1.386  -> 4.293
it3: m=4.293 kg  P=  474 W  E_need= 290 Wh  6S3P  m_bat=1.386  -> 4.293
=> m=4.29 kg, FM=0.557, hover 474 W, 6S3P (1.39 kg), endurance 25.1 min
disc loading 92 N/m2, per motor 1073 g, P_table 475 W vs model 464 W (+10 W avionics)
hover current 21.4 A @22.2 V; T/W at 20.4 V: 1.51; return at 15 m/s: drag 8.3 N, tilt 11.1 deg, thrust use 67 %
VERDICT: FAIL (need T/W >= 2.0, thrust use <= 80 %, endurance >= 25 min)
--- 4 x MN4014 KV330 + 17x5.8: FM_sys per row 0.529 0.574 0.597 0.560 0.570
=> m=4.29 kg, FM=0.567, hover 413 W, 6S3P (1.39 kg), endurance 28.8 min
disc loading 72 N/m2, per motor 1073 g, P_table 430 W vs model 403 W (+10 W avionics)
hover current 19.4 A @22.2 V; T/W at 20.4 V: 2.05; return at 15 m/s: drag 8.3 N, tilt 11.1 deg, thrust use 50 %
VERDICT: PASS (need T/W >= 2.0, thrust use <= 80 %, endurance >= 25 min)
--- 6 x MN4014 KV330 + 15x5: FM_sys per row 0.550 0.547 0.574 0.570 0.585
=> m=4.83 kg, FM=0.557, hover 462 W, 6S3P (1.39 kg), endurance 25.7 min
disc loading 69 N/m2, per motor 805 g, P_table 458 W vs model 452 W (+10 W avionics)
hover current 20.6 A @22.2 V; T/W at 20.4 V: 2.01; return at 15 m/s: drag 8.3 N, tilt 9.9 deg, thrust use 50 %
VERDICT: PASS (need T/W >= 2.0, thrust use <= 80 %, endurance >= 25 min)
```

**The vehicle:** quadcopter, 4 × T-Motor MN4014 KV330 with 17×5.8 props, 6S3P Li-Ion (Molicel P45B),
take-off mass 4.29 kg. Why the quad on 17″ and not the other two: ADR-001 in `architecture.md`.

## Stage 6. Energy budget

| Step | Arithmetic | Value |
|---|---|---|
| Cell | P45B: 4500 mAh × 3.6 V | 16.2 Wh, 70 g max |
| Pack | 6S3P = 18 cells × 16.2 Wh | 291.6 Wh |
| Pack mass | 18 × 70 g × 1.10 | 1386 g |
| Usable | 291.6 × 0.85 (DoD) × 0.8 (reserve) | 198.3 Wh |
| Endurance (model) | 198.3 Wh / 413 W × 60 | **28.8 min** ≥ 25 → R-MIS-01 |
| Current per cell | 19.4 A / 3 = 6.47 A; / 4.5 Ah | 1.44C ≤ 1.5C → R-PWR-01 |

## Reconciliation: every figure this folder uses, against the lesson

| Figure in the folder | Check | Agrees? |
|---|---|---|
| Mass 4.29 kg | (1.0 + 0.25 + 4 × (0.171 + 0.020 + 0.030) + 1.386) / (1 − 0.18) = 3.520 / 0.82 = 4.293 | yes |
| Frame 773 g (bom) | 0.18 × 4293 g | yes; bom sums to 4293 g |
| Endurance 28.8 min | 198.3 / 413 × 60 = 28.8 | yes |
| Hover current 19.4 A | P_table 430 W / 22.2 V = 19.37 A | yes (the model's 413 W would give 18.6 A) |
| 4.8 A per motor | 19.4 / 4 = 4.84 A; 19 % of 25 A continuous, below the course's 40 % | yes (lesson: "около 4.8 А") |
| T/W 2.05 | 2600 g × (20.4 / 22.2)² × 4 / 4293 g = 8782 / 4293 = 2.05 | yes |
| Disc loading 72 N/m² | 4.293 × 9.81 / (4 × π × 0.2159²) = 42.11 / 0.5858 = 71.9 | yes |
| 61 W, +3.7 min vs 15″ | 474 − 413 = 61 W; 28.8 − 25.1 = 3.7 min | yes (theory: "13 % мощности", 61 / 474 = 12.9 %) |
| 10.7 g/W (theory, 17″) | 4293 g / 403 W = 10.65 g/W (without the 10 W avionics) | yes |
| `MOT_THST_HOVER` ≈ 0.4–0.5 | 1 / 2.05 = 0.49 | yes |
| Max current 17.0 A per motor | last row of the 17×5.8 table: 377.40 W / 22.2 V = 17.0 A (at 22.2 V; less on a sagged pack) | derived here, not printed by the lesson |
| On-board power 10 W | `power_lab.py` branches B5 + B12: 3.45 W / 0.88 + 8.40 W / 0.90 = 13.25 W at the pack | **no** — see 1 below |

### What disagrees, and what it does

1. **On-board power: 13.25 W, not 10 W.** The two branches the course already computes (`el-power-design`,
   FC + RX + GPS + LEDs and the analog VTX + camera) take 13.25 W from the pack in hover and 16.1 W at peak,
   before any gimbal. Endurance with the model's 403 W: 198.3 / (403 + 13.25) × 60 = **28.6 min**, still ≥ 25.
   The gimbal's current is not in any lesson: **datasheet needed**. The budget left for it at 25 min is
   198.3 × 60 / 25 − 403 − 13.25 = 60 W at the model's figures — a large margin on paper, eaten by item 3.
2. **Model against table: 6 %.** The script's own line: model 403 W, table 430 W. With the table and 13.25 W of
   avionics: 198.3 / (430 + 13.25) × 60 = **26.8 min**. The lesson calls this acceptable for a sketch ("для
   эскиза годится, окончательные цифры — по таблице и логу").
3. **Tables are optimistic by 5–10 %** (`des-sizing`, "Ветер и запас тяги"; `des-thrust-stand` measured 8–9 %
   below T-Motor). Table +5 %: 198.3 / (451.5 + 13.25) × 60 = 25.6 min; table +10 %: 198.3 / (473 + 13.25) × 60
   = **24.5 min, below R-MIS-01**. R-MIS-01 is therefore *not proven* until the hover log (T-05) and the thrust
   stand (T-03) say which end of that range this motor is at.
4. **No mass margin.** `eng-systems` asks for a mass budget "with 10 % margin", `f-components-choice` step 6 for
   15 %; the des-sizing loop has neither (the frame fraction is the only allowance). Running the lesson's own
   `size()` with 0.43 kg (10 % of 4.29 kg) added to the payload and `n_p=3` fixed: m = 4.82 kg, 488 W, 24.4 min,
   T/W 1.82 — **FAIL**. Connectors, main leads, ESC capacitors and the GPS mast are in no group of the budget.
   Weighing (T-02, criterion ±10 %) decides; this is the lesson's step 5 "sensitivity" in one line.
5. **The templates' example vehicle is not this one.** `examples/capstone/README.md` (and the slot-60 brief)
   describe "a 7″ 6S quadcopter with a 1.2 kg payload that des-sizing converges on", and the template rows carry a
   F90 1300KV / 7×4×3 / LiPo 6S 6000 vehicle at 22.8 min. `des-sizing` converges on the 17″ quad with 1.0 kg
   described above (as `docs/END-TO-END-PROJECT.md` and `docs/audit/GAPS.md` A4 say). The 7″ in the templates
   comes from `power_lab.py`, whose example is a 7″ 6S. This worked example follows the lesson; the template rows
   were left as they are.
6. **Battery peak current per cell.** Full throttle 68.0 A / 3 = 22.7 A per cell. The course's 0.6 rule is
   stated for the P42A (0.6 × 45 A = 27 A); the P45B's continuous rating is not quoted in any lesson:
   **datasheet needed** before the 0.6 check can be closed.
