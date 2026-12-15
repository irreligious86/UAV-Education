# Stage 2 — architecture

Blocks, the interfaces between them, and the four decisions that fix the vehicle. Pin-level wiring is stage 9
(`wiring.csv`, not in part 1): it needs the FC model, and the FC is chosen here only as a class.

## Block diagram

```mermaid
flowchart LR
  BAT["Battery 6S3P Li-Ion P45B<br/>25.2 / 21.6 / 18.0 V"] -->|"XT90-S, 12 AWG, 20.0 A hover / 68.7 A peak"| BUS["Main bus + PDB<br/>50 V low-ESR cap at each ESC"]
  BUS --> ESC["4 x ESC 6S, >= 22.1 A (bought >= 37.5 A)<br/>on the arms"]
  ESC -->|"3 phases"| MOT["4 x MN4014 KV330<br/>17x5.8"]
  BUS --> B5["Buck 5 V, >= 1.26 A"]
  BUS --> B12["Buck 12 V, >= 1.27 A<br/>+ LC filter"]
  B5 --> FC["FC, H7 class, >= 4 UART<br/>ArduPilot 4.7.3"]
  B5 --> RX["ELRS 2.4 GHz RX"]
  B5 --> GPS["GPS + compass on a mast"]
  B12 --> VTX["Analog VTX 800 mW + camera"]
  FC -->|"motor commands"| ESC
  RX -->|"CRSF 420 000 baud, UART"| FC
  GPS -->|"UART + I2C"| FC
  FC -->|"OSD"| VTX
  FC -.->|"gimbal control: datasheet needed"| PAY["Payload 1.0 kg<br/>camera + gimbal"]
  BUS -.->|"gimbal power: datasheet needed"| PAY
```

## Interfaces (stage 2 level; pins and wire colours come in stage 9)

| From → to | Physics | Protocol | Power | Requirement / test |
|---|---|---|---|---|
| Battery → main bus | XT90-S, 12 AWG, 0.30 m loop | — | 20.0 A hover, 68.7 A peak | R-PWR-04 / T-06, T-08 |
| Main bus → 4 ESC | 6S, cap ≥ 50 V at each ESC | — | 17.0 A per ESC at full throttle | R-ESC-01 / T-04 |
| FC → ESC | signal, 3.3 V | DShot or PWM: decided in stage 12 | — | stage 12 |
| ELRS RX → FC | UART, 3.3 V | CRSF 420 000 baud (`eng-systems`, ICD) | 5 V branch | R-SAF-01 / T-09, T-10 |
| GPS → FC | UART + I2C, 3.3 V | datasheet needed | 5 V branch | stage 9 |
| 5 V buck → FC, RX, GPS, LEDs | 20 AWG | — | 0.69 A typ, 0.84 A peak | R-PWR-02, R-PWR-03 / T-06, T-07 |
| 12 V buck → VTX, camera | 22 AWG, LC 22 µH + 470 µF | — | 0.70 A typ, 0.85 A peak | R-PWR-02 / T-06 |
| FC / bus → gimbal | datasheet needed | datasheet needed | datasheet needed | open (sizing.md, item 1) |

UART count (`f-components-choice` step 5: UART ≥ consumers + 1): ELRS, GPS and the gimbal if it is serial — three
consumers, so at least 4 UARTs.

## Decision records

### ADR-001: quadcopter on 17″ props
Status: accepted (2026-12-15)
Context: R-MIS-01 (25 min, 1.0 kg), R-PRF-01 (T/W ≥ 2 at 20.4 V); des-sizing step 3 ran three layouts on the same motor.
Decision: 4 × MN4014 KV330 + 17×5.8: 4.29 kg, 413 W, 28.8 min, T/W 2.05, 50 % of thrust in the 15 m/s return.
Consequences: frame of 700–800 mm diagonal inside 773 g (18 %); a motor failure is a crash (quad row of the
"Схема аппарата" table); T/W margin is 0.05, so any mass growth shows first as T/W (sizing.md, item 4).
Alternatives: quad 15×5 — 25.1 min but T/W 1.51, FAIL; hexacopter 15×5 — 4.83 kg, 25.7 min, T/W 2.01, survives a
motor failure, rejected because the payload is not expensive enough to pay 0.54 kg for it ("вопрос цены отказа").

### ADR-002: 6S, Li-Ion 6S3P P45B
Status: accepted (2026-12-15)
Context: the only thrust table the course has for this motor is at 22.2 V (6S, MN.00026); KV 330 × 22.2 V =
7326 rpm unloaded, 5400 rpm with 17×5.8. R-MIS-01 needs 25 min of hover.
Decision: 6S3P of P45B: 291.6 Wh, 1386 g, 28.8 min; hover 6.47 A per cell = 1.44C.
Consequences: within the 1.5C heat rule of `el-battery-packs` by 0.06C; flight longer than 15 min, so Li-Ion is
the right chemistry by the same rule; landing at 18.0 V (3.0 V per cell) sets R-SAF-02; the peak 22.7 A per cell
needs the P45B rating (datasheet needed); 6S with a ≥ 1000 µF bus is the course's case for antispark (XT90-S).
Alternatives: 6S2P — 23.6 min, below R-MIS-01; 6S4P — +0.57 kg for +3.3 min (the "battery ceiling" of step 4);
another voltage — no thrust table in the course, so it would need a different motor and a new stand run.

### ADR-003: H7 flight controller, separate ESCs on the arms
Status: accepted (2026-12-15)
Context: ArduPilot (the lab compares with `BAT`, `CTUN`, `MOT_THST_HOVER`); 17.0 A per motor at full throttle.
Decision: FC of the H7 class with ≥ 4 UARTs and logging; four separate 6S ESCs rated ≥ 1.3 × 17.0 = 22.1 A
continuous (R-ESC-01, the flight rule of `f-components-choice` step 3), bought at ≥ 37.5 A so that the same ESC
can run on the T-03 thrust stand (the stand rule of `des-thrust-stand`: ESC ≥ 1.5 × the stand's 25 A fuse).
Consequences: on 65 of 82 F4 boards ArduPilot 4.7.3 is a `minimize_*.inc` build (no on-board FFT), on H7 2 of
118 (`f-components-choice` step 5); separate ESCs need their own power runs and a capacitor each (`el-power-design`,
row "10″ и X8"); ESC mass is the 30 g per motor estimate of des-sizing until weighed — a 37.5 A class ESC may
weigh more, and every gram counts against R-PRF-01 (no mass margin, sizing.md item 4).
Alternatives: F405 — cut build; 4-in-1 stack or AIO — the course's choice up to 7″, and one burnt channel means a
new board (step 5a, "Цена отказа").

### ADR-004: ELRS 2.4 GHz for control, analog 5.8 GHz for video
Status: accepted (2026-12-15)
Context: R-LNK-01 — 12 dB at 3 km; line of sight over a hover point; `f-components-choice` step 5: 2.4 GHz for
line of sight, 900 MHz for forest and long routes.
Decision: ELRS 2.4 GHz, 250 Hz, 250 mW. Budget of `rf-link-budget` ("Пример RC": 24 dBm, antennas 2 and 0 dBi,
1 dB cable, 3 dB polarisation) moved from 10 km to 3 km: FSPL at 2440 MHz (the lesson's script) is
20·log10(3) + 20·log10(2440) + 32.44 = 109.7 dB, so 24 + 2 + 0 − 1 − 109.7 − 3 = −87.7 dBm against S = −108 dBm:
**20.3 dB margin** (the script's 10 km row, 9.8 dB, plus 20·log10(10/3) = 10.5 dB; the lesson's prose rounds
the 10 km figure to −98 dBm and 10 dB). Video, the same lesson's 800 mW example at 3 km: FSPL at 5800 MHz
117.3 dB, 29 + 2 + 8 − 1.5 − 117.3 = −79.8 dBm against −90 dBm: 10.2 dB.
Consequences: free-space figures; ground reflection, Fresnel zone and the field range test are not done (the
lesson's "Почему расчёт не сходится с полем"); the RSSI warning goes at S + 10 = −98 dBm.
Alternatives: ELRS 900 MHz — better through foliage, longer antenna and a regulatory domain; nothing in this
mission needs it. Digital video — the course's choice for filming; rejected here because the payload carries its
own camera and the FPV feed is only for orientation (a choice, not a figure: revisit if the payload has no recorder).
