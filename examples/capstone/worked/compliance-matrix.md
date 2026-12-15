# Stage 15 — compliance matrix

Every requirement of `requirements.csv`, the tests that close it (`tests.csv`), the evidence that exists today,
and one of the three verdicts of `eng-method-101` §6:

- **met** — the result minus its uncertainty clears the limit (y − U ≥ L for "at least", y + U ≤ L for "at
  most"), and every test the requirement names is done;
- **not met** — the result plus its uncertainty is on the wrong side of the limit;
- **not proven** — anything else: a test not run, or a result whose interval straddles the limit.

State on 2026-12-15: three analyses done (T-01, T-06, T-12), nothing measured — there is no hardware. A requirement
whose method includes T (test) cannot be met by its analysis alone.

## Summary

| Verdict | Count | Requirements |
|---|---|---|
| met | 3 | R-MIS-02, R-PWR-02, R-LNK-01 |
| not met | 0 | — |
| not proven | 9 | R-MIS-01, R-PRF-01, R-MAS-01, R-PWR-01, R-PWR-03, R-PWR-04, R-ESC-01, R-SAF-01, R-SAF-02 |

All three "met" are analyses (method A only). Every requirement with a test in its method is "not proven", and
two of them (R-PRF-01, R-PWR-01) are predicted by the course's own figures to be close to failing.

## The matrix

| Requirement | Method | Tests | Evidence | Verdict | Reason and what closes it |
|---|---|---|---|---|---|
| R-MIS-01 — hover ≥ 25 min with 1.0 kg to a 20 % reserve | A;T | T-01 pass; T-05 not run | des-sizing run (T-01): 28.8 min; `sizing.md` items 1–3: 28.6 min with 13.25 W of avionics, 26.8 min with the table's 430 W, 24.5–25.6 min if the table is 5–10 % optimistic | **not proven** | The analysis range 24.5–28.8 min straddles 25 min, and the test half has not run. Closed by T-05 (hover log, `BAT` and `CTUN`); T-03 predicts it: P₁ ≤ 115.7 W per motor at hover thrust ([T-03](protocols/T-03.md)). |
| R-MIS-02 — return at 15 m/s against 10 m/s wind uses ≤ 80 % of max thrust | A | T-01 pass | des-sizing: thrust use 50 % | **met** | Analysis is the method. Margin survives the two known risks together: thrust −10 % and mass +10 % give 50 × 1.10 / 0.90 = 61 % ≤ 80 %. |
| R-PRF-01 — T/W ≥ 2.0 at 20.4 V | A;T | T-01 pass; T-03 not run; T-05 not run | des-sizing: T/W 2.05 from the table. With `eng-method-101` step 7 for table data (−10 % ± 5 %, u = 2.9 %), 1.5 % for four motors of a batch, and the unweighed mass known only to ±10 % (u = 5.8 %): 1.84 ± 0.24 (k = 2), interval 1.60 … 2.09 | **not proven** | The interval straddles 2.0, its centre below. No mass margin (`sizing.md`, item 4): a 10 % heavier vehicle gives T/W 1.82, FAIL. Closed by T-02 (weighing) and T-03 on all four motors at 20.4 V: met needs a mean of ≥ 2160 g per motor at m = 4293 g, not met below 2133 g (table: 2195 g). |
| R-MAS-01 — weighed take-off mass within 10 % of 4.29 kg | I | T-02 not run | budget 4293 g (`bom.csv`); connectors, leads, ESC capacitors and the GPS mast are in no group | **not proven** | Inspection not done. Note the budget has no margin: the sizing that sets R-PRF-01 already fails at +10 %, so passing R-MAS-01 does not protect R-PRF-01. Closed by T-02. |
| R-PWR-01 — hover battery current ≤ 20.25 A | A;T | T-01 pass; T-05 not run | analysis 20.0 A (19.4 A motors + 0.6 A converters, `power-budget.csv`) | **not proven** | (20.25 − 19.97) / 20.25 = 1.4 % of margin on paper (19.377 A of motors + 0.597 A of converters before rounding). The table-optimism range of `sizing.md` item 3 (+5–10 % power) gives 20.9–21.9 A — over the limit; the `des-thrust-stand` specimen drew 5 % more current than its table. Closed by T-05; T-03 predicts it (≤ 4.91 A per motor). |
| R-PWR-02 — each converter rated ≥ 1.5 × branch peak | A | T-06 pass | 5 V: 2.0 A ≥ 1.5 × 0.84 = 1.26 A; 12 V: 2.0 A ≥ 1.27 A | **met** | Met on the design ratings. Converter models are not bought yet: the datasheet of each must show ≥ 2.0 A (or at least 1.26 / 1.27 A) and a minimum input below 18.0 V; re-check at stage 9. |
| R-PWR-03 — 5 V ripple < 100 mV p-p at hover load | T | T-07 not run | none; the course range is < 50–100 mV p-p typical | **not proven** | No measurement. Closed by T-07 condition C ([T-07](protocols/T-07-T-08.md)): y + U ≤ 100 mV. |
| R-PWR-04 — main lead drop ≤ 0.222 V at 68.7 A | A;T | T-06 pass; T-08 not run | analysis: 0.107 V (wire only, cold); with a new XT90-S and a wire at 80 °C: 0.153 V | **not proven** | The analysis half passes with margin; the test half has not run. Closed by T-08: measured loop resistance ≤ 2.614 mΩ including its uncertainty ([T-08](protocols/T-07-T-08.md)). A burnt connector (3 mΩ) would fail it: 0.339 V. |
| R-ESC-01 — ESC rated 6S and ≥ 22.1 A continuous | A | T-04 not done | ESC is a class, not a model (`bom.csv`: datasheet needed) | **not proven** | An analysis of a part nobody has chosen cannot pass. Closed by T-04 once the ESC is chosen. The requirement stays at 22.1 A: that is the flight rule (`f-components-choice` step 3). The 1.5 × fuse rule of `des-thrust-stand` is a rule of the stand, not of the vehicle, but T-03 runs the vehicle's own ESC on the stand, so the ESC is bought at ≥ 37.5 A (1.5 × the 25 A stand fuse); T-04 checks both figures on the datasheet ([T-03](protocols/T-03.md), "Why these instruments"). |
| R-SAF-01 — RC lost > 1 s → RTL | T | T-09 not run; T-10 not run | expectation only: the course's SITL run (`f-safety`) — RTL after 0.99 s, ground disarm in about 1 s, default parameters | **not proven** | The SITL run is not this vehicle's `.param` file. Closed by T-09 (SITL on this vehicle's parameters, RTL ≤ 1.5 s) and T-10 (bench, props off: the real receiver and FC, disarm ≤ 1.5 s, [T-10](protocols/T-10.md)); the field stage of `f-safety` follows both. |
| R-SAF-02 — pack < 18.0 V under load for > 10 s → RTL | T | T-11 not run | none | **not proven** | Closed by T-11 in SITL (`SIM_BATT_VOLTAGE`, `ap-safety-fs`) with `BATT_LOW_VOLT` = 18.0 V and `BATT_LOW_TIMER` = 10 s on this vehicle's parameters. Like R-SAF-01, a safety requirement closed only in SITL is an analysis (`eng-systems`): a hardware stage will be needed. |
| R-LNK-01 — RC link margin ≥ 12 dB at 3 km in free space | A | T-12 pass | ADR-004: 20.3 dB at 3 km (FSPL from `rf-link-budget`) | **met** | Met by analysis, which is what the requirement asks ("in free space"). Ground reflection, Fresnel zone and the field range test (`link-elrs`) are not part of this requirement; they belong to a field requirement if the mission needs one. |

## What the matrix says about the design

1. **No mass margin is the root of two "not proven".** R-PRF-01 has 0.05 of T/W margin on paper and the sizing
   carries no mass allowance (`eng-systems` asks for 10 %, `f-components-choice` for 15 %). The weighing (T-02)
   and the stand on four motors (T-03) decide it; if either goes the wrong way, the fix is a design change
   (lighter frame, or a 6S4P/hexacopter re-run of `des-sizing`), not a retest.
2. **25 min of endurance is not proven** and cannot be until T-05: the analysis spans 24.5–28.8 min depending on
   how optimistic the motor table is. The stand (T-03) narrows the range before the first flight.
3. **R-PWR-01 is closer to failing than it looks.** 19.97 A (20.0 rounded) against 20.25 A is 1.4 %; every source of optimism in
   the course points the same way.
4. **Safety requirements stay open until the vehicle exists.** R-SAF-01 and R-SAF-02 have expectations from the
   course's SITL runs and nothing about this vehicle.

## How this file is checked

`tests/py/test_capstone_templates.py` asserts that every requirement in `requirements.csv` has exactly one row
here, that each row names the requirement's tests, that the verdict is one of the three words, that a "met"
requirement has every test passed in `tests.csv`, and that the summary counts agree with the rows.
