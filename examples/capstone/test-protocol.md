# Test protocol T-07 — voltage drop on the main lead

One protocol per test. Copy the file, keep the headings, fill in every line. The header down to "Abort if" is
written before the run; "Result", "Verdict" and "Who checked" after it. A protocol with an empty "Result" or
"Verdict" line is not a record: it is a plan.

| Field | Value |
|---|---|
| Test id | T-07 |
| Requirement | R-PWR-02 — the main lead shall drop no more than 0.45 V at 80 A |
| Date | 2026-12-05 |
| Vehicle | project-01, 7″ 6S quad, frame #3 |
| Firmware | Betaflight 4.5.6, target MATEKH743 |
| Stage | bench, no propellers (thrust stand with a load bank) |
| Instrument | Fluke 115 multimeter (cal. 2026-04), Mastech MS2108A clamp meter, 0.5 % shunt |
| Conditions | 21 °C, battery at 24.9 V resting, two 0.15 m 12 AWG leads, XT60 pair |
| Pass criterion | drop ≤ 0.45 V at 80 A, read at 8 s of the step; written before the run, not after |
| Abort if | lead or connector above 80 °C, smell or smoke, load current above 85 A, anyone in front of the bench; the load is cut at the load bank switch |

## Method

1. Battery charged to storage + 15 min rest; resting voltage written down.
2. Measure between the battery terminal and the PDB pad, with the clamp meter on the positive lead.
3. Ramp the load bank in four steps: 20, 40, 60, 80 A, 10 s at each step, read both meters at 8 s.
4. Repeat the 80 A step after a two-minute cool-down to see whether the connector has warmed.

## Result

| Current, A | Drop, V | Lead temperature, °C | Note |
|---|---|---|---|
| 20 | 0.10 | 24 | |
| 40 | 0.20 | 29 | |
| 60 | 0.30 | 38 | |
| 80 | 0.41 | 51 | connector pair 44 °C |
| 80 (repeat) | 0.42 | 53 | +0.01 V, within the meter's resolution |

Calculated in `power_lab.py`: 0.38 V at 80 A for 0.30 m of 12 AWG. The measured 0.41 V is 8 % higher; the
difference is the connector pair, which the calculation leaves out (0.3 mΩ ⇒ 0.024 V at 80 A) and the wire warming
to about 50 °C (+12 % resistance).

## Verdict

**Met.** 0.42 V against the 0.45 V limit of R-PWR-02, with 7 % of margin. The margin is smaller than the 20 %
the design rule asks for, so the entry stays in the fault log: at 60 °C ambient the drop would reach the limit.

## Who checked

Name, role, date. A test somebody else repeated: their name and date too.
