# Electronics audit (slot 66)

Audit of the 11 modules in `content/electronics/` (Russian sources) and their mirrors in
`i18n/en/content/electronics/` against the electronics list of the brief,
`docs/reviews/2026-12-03/02-audit-and-development-brief.ru.md`, §3.4 "Электроника и схемотехника" (14 topics and
4 lab instruments). Inputs: `docs/audit/GAPS.md` section C (C1–C12), `archive/plans-2026-12/AUDIT-2026-12-16.md` §3.1,
`archive/plans-2026-12/DEV-PLAN-4W.md` slots 66–72. Base: main 830753f, 17 Dec 2026.

Method. Every `###` heading of the 11 English mirrors was listed; the sections that bear on §3.4 were read in
full in English and the quoted lines were checked in the Russian source. Formulas and worked numbers in those
sections were recomputed by hand (list at the end). Sources marked "opened" below were opened on 17 Dec 2026.

Verdicts: **covered** (theory with numbers and a lab or task), **thin** (present, but a part a builder needs is
missing), **missing** (no section teaches it). Topics that another branch is writing now are marked
**slot 68/69/72 (in progress)** and are not proposed again here.

## 1. Coverage of the brief's list

| # | Brief §3.4 item | Module, sections | Depth | Verdict |
|---|---|---|---|---|
| 1 | Reading circuit schematics | none of the 11. `eng-docs` (companion) teaches the *wiring* schematic ("The vehicle wiring schematic", "read by power first, then by signals"); `el-kicad` "The KiCad cycle" teaches *drawing* (symbols, nets, ERC); `f-fc-sensors` reads a pinout | no section reads a component-level schematic: symbols, reference designators, nets and power symbols, a regulator's typical application circuit | **missing** (and absent from GAPS C) |
| 2 | DC-DC converters | `el-power-design`: "Linear vs switching BEC" (85–95 %, ripple at the switching frequency), "Load map" (I_in = U_out·I_out/(η·U_in), minimum input below the sag), script block 1 | buck only, as a black box; no duty cycle, inductor ripple, output ripple, light-load mode, UVLO, absolute maximum input; no boost or buck-boost | **thin** |
| 3 | Linear regulators | `el-power-design`: "Linear vs switching BEC" (P = (U_in − U_out)·I, 17 W vs 0.57 W), "buck to 5.5–6 V then LDO" | heat only; no dropout, PSRR against frequency, output-capacitor stability, quiescent current | **thin** |
| 4 | Reverse-polarity protection | `el-power-design` "Protection": Schottky vs P-MOSFET, TI SLVA139 circuit, gate limit and Zener (AOD4185), script blocks 6–7 | circuit, numbers, diagnostics row | **covered** (slot 67, GAPS C1) |
| 5 | Over-voltage and short-circuit protection | `el-power-design` "Protection": TVS by VR and VC (SMBJ), 8S-by-mistake case, fuse 1.33× with Littelfuse rules, smoke stopper; `el-redundancy` "Powering a heavy aircraft" (ANL/MIDI, DC rating, interrupting rating) | over-voltage and fuse are full; branch protection (PTC, eFuse, a BEC's own current limit) and the pack's short-circuit current as a number are absent | **covered**, one small add (S4) |
| 6 | Supply filtering | `el-power-design` "Ripple and the capacitor" (class table, FETtec/Holybro), "LC filter for video" (f₀, Q, ESR trade-off, I_sat) | full | **covered**; bench part in slot 68 (in progress) |
| 7 | Voltage ripple | `el-power-design` (U = L·dI/dt, ripple current I²·ESR); `el-measure` "Oscilloscope" (AC coupling, ground spring, 20 MHz limit), "Step 3. BEC ripple" | full | **covered**; ripple lab in slot 68 (in progress) |
| 8 | Oscilloscope measurement | `el-measure` "Oscilloscope", "Sampling and aliasing", "DShot on the oscilloscope", steps 2–4 | full | **covered**; extended in slot 68 (in progress) |
| 9 | Thermal calculation | none (no θJA, junction temperature or derating in any of the 11) | — | **missing → slot 68 (in progress)**, GAPS C5, `el-bench-power` |
| 10 | Choosing components by ratings | scattered margins: BEC 1.5×, fuse 1.33×, capacitor 1.98×, I_sat 1.5× (`el-power-design`), Amass connector ratings; "absolute maximum" appears only for VGS and the BEC input | no single table, no absolute-maximum vs recommended-operating explanation | **thin → slot 69 (in progress)**, GAPS C12 |
| 11 | EMC/EMI | `el-emi` (three paths, B = μ₀I/2πr with twisted-pair table, `compassmot` thresholds, C/N0, techniques, before/after tests); `el-kicad` "Layout for EMC" | full | **covered** |
| 12 | Practical PCB design | `el-kicad` "Layout for current" (IPC-2221, Kelvin shunt), "Layout for EMC", "Fab capabilities", INA226 example | full for the course level | **covered** |
| 13 | KiCad | `el-kicad` "The KiCad cycle", steps 2–4 (ERC, DRC, Gerber Viewer) | full | **covered** |
| 14 | Connectors, contacts, assembly quality | `el-wiring` "The contact…", "Crimping versus soldering", "Connectors", "Checking", "5″ build order", step 3b (voltage-drop method); `el-power-design` connector table (Amass); `rf-antennas` "Connectors" | full | **covered**; additions in slot 69 (in progress) |
| L1 | Multimeter lab | `el-measure` "Multimeter" (accuracy, input resistance, burden voltage, True RMS), step 5 calibration; `el-wiring` step 3b | full | **covered** |
| L2 | Lab power supply lab | used, not taught (`el-wiring` step 3b "current-limit mode at 5 A", `el-kicad` step 5) | — | **missing → slot 68 (in progress)**, GAPS C9 |
| L3 | Oscilloscope lab | `el-measure` steps 2–4, `el-power-design` "Moving to real hardware" item 3 | full | **covered**; extended in slot 68 (in progress) |
| L4 | Electronic-load lab | used, not taught ("a resistor bank or electronic load", `el-power-design`, `el-measure`, `el-kicad`) | — | **missing → slot 68 (in progress)**, GAPS C8 |

Counts (18 items): **covered 11**, **thin 3** (items 2, 3, 10), **missing 4** (items 1, 9, L2, L4). Of the
seven thin or missing items, four (9, 10, L2, L4) are being written in slots 68/69; three (1, 2, 3) are on no
list and are the subject of section 2.

Modules with no §3.4 item of their own: `el-battery-packs` (brief §4.6, done in earlier slots), `el-dronecan`,
`el-peripherals`, `el-redundancy`, `rf-antennas`, `rf-link-budget`. They were read for candidate findings only.

Note on GAPS C. Section C of `docs/audit/GAPS.md` has 12 rows and omits the brief's first item, reading
schematics; it also treats DC-DC and linear regulators as one row (C4, covered) by the heat comparison alone.
This audit splits C4 into items 2 and 3 and finds both thin.

## 2. Sections to add

Ranked by how often a pilot or builder meets the question. Sizes: paragraphs and plan steps (one step = one
helper slot, three languages, rule of 13 Dec). None of these overlaps slots 68/69/72: thermal derating, the
absolute-maximum table and connector work stay there; S1 and S3 link to them.

| Rank | Id | Target module, proposed heading | What it must contain | Primary sources (opened) | Size |
|---|---|---|---|---|---|
| 1 | S1 | `el-power-design`, new `### How a buck BEC works and how to read its datasheet` (after "Load map") | (a) Buck operation: switch, inductor, diode or synchronous FET; D = U_out/(U_in·η); inductor ripple ΔI_L = (U_in − U_out)·D/(L·f_s); peak switch current I_out + ΔI_L/2 against the IC's current limit; output ripple ΔU ≈ ΔI_L/(8·f_s·C) + ESR·ΔI_L, worked on the 5 V branch of the module's 7″ example. (b) Datasheet lines a builder checks: recommended input range, absolute maximum input, UVLO rising/falling, switching frequency, light-load pulse skipping (ripple and noise change at low load), cycle-by-cycle current limit and foldback. Worked case: an MP1584-class module (recommended 4.5–28 V, absolute maximum 30 V) on 6S: 25.2 V full charge leaves 4.8 V to the absolute maximum, and the 30 V limit is far below the SMBJ26A clamp of 42.1 V, so the TVS of "Protection" cannot save it: it needs a pre-regulator or a part rated for 36–60 V input. (c) Boost and buck-boost: boost D = 1 − U_in·η/U_out and I_out,max = (I_lim − ΔI_L/2)·(1 − D) (why a boost from 1S gives far less current than its switch rating); buck-boost when the pack spans the output (2S Li-Ion at 2.5–4.2 V per cell is 5.0–8.4 V against a 5 V rail). One script block in `power_lab.py`: D, ΔI_L, peak current, output ripple for the 5 V branch. | TI SLVA477C, Basic Calculation of a Buck Converter's Power Stage, https://ti.com/lit/pdf/SLVA477 ; TI SLVA372D, Basic Calculation of a Boost Converter's Power Stage, https://ti.com/lit/pdf/SLVA372 ; TI SLVA535B, Basic Calculations of a 4-Switch Buck-Boost Power Stage, https://www.ti.com/jp/lit/an/slva535b/slva535b.pdf ; MPS MP1584 datasheet r1.1 (marked not recommended for new designs, so use it as a reading example only), https://www.monolithicpower.com/pub/media/document/MP1584_r1.1.pdf | 8 par. + script block + 2 diagnostics rows; **1 step** |
| 2 | S2 | `el-power-design`, new `### Linear regulators: dropout, PSRR and stability` (after "Linear vs switching BEC"; the heat bullet stays there) | Dropout: the input–output difference at which regulation stops, U_drop = I·R_on in dropout; check it at the end-of-flight sag and for the "buck to 5.5–6 V, then LDO" chain. PSRR: output ripple / input ripple, in dB, falls with frequency; TI SLVA079 notes that the 100 kHz–1 MHz band that matters behind a switching regulator is exactly where PSRR is poor, so an LDO after a buck needs a ferrite or LC in front of it or a part with a rated high-frequency PSRR. Stability: the output capacitor's ESR window from the datasheet (SLVA079's example: 0.2–9 Ω), so a ceramic swapped in for a tantalum can make an old LDO oscillate. Quiescent current only for 1S and standby loads. Fixes candidate finding F1. | TI SLVA079, Understanding the Terms and Definitions of LDO Voltage Regulators, https://edgeworker.ti.com/lit/pdf/slva079 ; MP1584 datasheet above for the buck side | 4 par. + 1 table row in the formula table; **0.5 step** |
| 3 | S3 | `el-kicad`, new `### Reading a schematic before drawing one` (before "The KiCad cycle"); short cross-link from `eng-docs` "The vehicle wiring schematic" | What a component schematic shows that a wiring schematic does not: symbols (resistor, capacitor, inductor, diode, Zener, TVS, MOSFET, regulator), reference designators and values, nets and net labels (local, global, hierarchical), power symbols and no-connect flags, "NS"/DNP parts. Reading order: power input → protection → regulators → loads, then signals. Worked example 1: the MP1584 typical application circuit (C1 input, D1 catch diode, L1, C2 output, C4 bootstrap, R1/R2 divider to the 0.8 V reference, C3/R3 compensation): find U_out from R1/R2 and say which part sets each S1 number. Worked example 2: the power input section of the open Pixhawk FMUv2/FMUv3 reference schematic (power-path selection between power module, USB and servo rail, as `el-redundancy` describes). Exercise: mark the reverse-polarity and TVS parts of `el-power-design` on a drawn input stage. | KiCad 10.0 Schematic Editor manual ("Power symbols", "Labels", "Reference designators and symbol annotation", "No-connection flags"), https://docs.kicad.org/10.0/en/eeschema/eeschema.html ; MP1584 datasheet above (typical application, Figure 5); Pixhawk open reference designs FMUv2/FMUv3, listed at https://docs.px4.io/main/en/hardware/reference_design , files in https://github.com/pixhawk/Hardware | 6 par. + 1 diagram + 1 practice step; **1 step** |
| 4 | S4 | `el-power-design` "Protection", two bullets after "Fuse" | (a) Short-circuit current of the pack as a number: I_sc ≈ U/R_loop, e.g. 25.2 V over the module's 14.5 mΩ (pack + lead) is about 1.7 kA, the figure the fuse's interrupting rating is checked against. (b) Branch protection on 5–12 V: a PTC by hold and trip current (both fall with ambient temperature, useful upper limit about 85 °C per Littelfuse; trips in milliseconds; its resistance rises after each trip) against an eFuse (current limit set by a resistor, short-circuit response under 200 ns, also over-voltage and reverse-current blocking in some parts), and the BEC's own cycle-by-cycle limit as the first line on a branch short. | Littelfuse PolySwitch product page (hold/trip current, rerating, 85 °C), https://littelfuse.com/products/polyswitch-resettable-ptcs.aspx ; TI SLVA862A, Basics of eFuses, https://ti.com/lit/SLVA862 ; MP1584 datasheet (current limit 4.0–4.7 A, frequency foldback) | 3 par.; **0.5 step** |

Total: **3 plan steps** (S1 1, S2 0.5, S3 1, S4 0.5), each in ru/en/uk with its quiz questions; the slot-70
fact-check covers S1–S4 together with C1, C2, C5, C12. S1 and S2 can share one helper and one PR.

Sources tried and not used: Littelfuse application note EC327 (PolyFuse PTC selection guide) did not load;
TI SLAA414A "LDO PSRR Measurement Simplified" returned only its title and contents, so it is not cited.

## 3. Candidate findings

Not entered in `docs/audit/REGISTER.md` (owned by another helper); for that helper to triage.

| # | Module, section | Quote (en mirror; ru source line) | Why | Severity |
|---|---|---|---|---|
| F1 | `el-power-design`, "Linear vs switching BEC" | "Unsuitable for high voltages and currents, but ripple-free, which is good for the gyro and RF." (ru l. 52: "зато без пульсаций"); l. 54 "a buck down to 5.5–6 V, then an LDO to 5 V for the sensitive part" | An LDO adds no switching ripple of its own, but it passes input ripple attenuated by its PSRR, and TI SLVA079 states that PSRR is poor in the 100 kHz–1 MHz band where a buck switches. "Ripple-free" invites the conclusion that an LDO behind a buck removes the buck's ripple. Suggested wording: "it adds no switching ripple; how much input ripple it passes is its PSRR, which falls at the buck's frequency". Fixed by S2. | medium |
| F2 | `el-power-design`, "Protection", "Inrush current and antispark"; diagnostics "a spark and a snap" | "The energy in the capacitor is ½CU² = 0.33 J …, and the same amount is lost in the wires and contacts while charging, as a spark on the connector pins." (ru l. 101) | The total is right (charging through any resistance loses ½CU²), but it divides over every resistance in the loop in proportion to its share: with the script's 12 mΩ pack + 2.5 mΩ lead + 20 mΩ ESR, most of it heats the capacitor ESR and the pack, not the pins. The spark gets the share of the arc and contact resistance during the first microseconds. Suggested: "lost in the loop resistances, part of it as a spark on the pins". | low |
| F3 | `el-emi`, "Techniques", "Shield"; reference "Fair-Rite — Cable Snap-Its" | "for Fair-Rite, material 31 suppresses 1–300 MHz, 43 suppresses 25–300 MHz, 61 suppresses 200–1000 MHz; interference on GNSS at 1.2–1.6 GHz lies above all these ranges" (ru l. 60) | The ranges come from a distributor page. Fair-Rite's own table (https://fair-rite.com/general-considerations-suppression/) gives 43 as 20–300 MHz and 61 as "200+ MHz" with no upper limit; the 61 data sheet says "above 200 MHz"; Digi-Key's 61 highlight says "between 200 MHz and 1 GHz". The conclusion about GNSS rests on the 1 GHz ceiling that the maker does not state. Suggested: cite Fair-Rite's table and say "no Fair-Rite cable material is rated for 1.2–1.6 GHz; check the impedance curve of the part". | low |

Checked and found correct (no finding): LC filter f₀ 1565 Hz, Z₀ 0.216 Ω, Q 3.6; Zener 1.32 mA; SMBJ24A/26A/28A
VR, VBR, VC; inrush 730 A and τ 10.4 ms; wire resistance by AWG and 1.236× at 80 °C; IPC-2221 widths 0.8 / 2.8 /
7.2 mm (recomputed); INA226 CAL 2048; DShot frame 1046 → CRC 6, 0x82C6; CRSF length 0x18; True-RMS 2.78 V on a
±2.5 V square; aliasing 24 kHz → 4 kHz; Betaflight 2025.12.5 `acc_lpf_hz` = 25 (checked in
`src/main/sensors/acceleration_init.c`); twisted-pair field 14 / 3.6 / 0.9 µT; X8 arm drop 3.1 mΩ and 3.2 W;
dipole pattern table, SWR losses, FSPL table, RG178 3.6 dB/m at 5.8 GHz; CAN 60 Ω check; P42A pack numbers
(6S4P 38 mΩ, 363 Wh).

## 4. Open doubts

- The brief's first item may have been left out of GAPS C on purpose, as covered by `eng-docs`. This audit reads
  "принципиальные электрические схемы" as component-level circuit schematics, which `eng-docs` itself
  distinguishes from the wiring schematic; the owner should confirm S3 before it is scheduled.
- The exact contents of slots 68 and 69 on the other branch were not read; the boundaries above follow the slot
  texts in `archive/plans-2026-12/DEV-PLAN-4W.md` and GAPS C5, C8, C9, C12. If slot 69's ratings table already explains UVLO or
  the absolute maximum of a BEC, S1 part (b) shrinks to a cross-link.
- The MP1584 is marked "not recommended for new designs" by MPS. It stays a good reading example because it is
  in many hobby BEC modules; if a current part is preferred, the S1 worked case can move to MPS's suggested
  successor, the MP2338, after its datasheet is read.
- F2 and F3 are wording issues rather than wrong numbers; F1 is the only one that can lead a builder to a wrong
  design choice.
