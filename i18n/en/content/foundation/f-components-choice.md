---
id: f-components-choice
title: "Choosing Components for the Mission and Budget"
level: L1
readingTime: 35 min
firmware: any firmware
status: published
added: 2026-11-08
image:
  src: f-components-choice.webp
  kind: render
  alt: "Build parts laid out in rows: four motors, props of two kinds, a stack board, a video transmitter with its antenna, a receiver and a LiPo"
  caption: "What a build is chosen from: motors, props, the stack, video, the receiver and the battery"
  license: CC BY-NC-SA 4.0
  license_url: https://creativecommons.org/licenses/by-nc-sa/4.0
  source_url: https://github.com/irreligious86/UAV-Education/blob/main/tools/img/render3d/scenes/f-components-choice.js
tags:
  - components
  - specification
  - budget
  - selection
related:
  - f-aero-props
  - f-power
  - f-motors-esc
  - eng-method-101
next:
  - eng-method-101
source: content/foundation/f-components-choice.md
source_hash: 1d2215e9e9fc
---

## summary
Eighty percent of real engineering work is not tuning but selection: what to buy so that the aircraft does the job, stays within budget and doesn't fall apart. The module gives you a method: the mission in numbers → aircraft class → frame and props → motors and ESC → battery → FC and peripherals → mass and T/W check → two alternatives. With a T/W and flight-time calculator and a walkthrough of two specifications: a long-range 7" and a cargo 10".

## theory
### Step 0: the mission in numbers
As long as the mission sounds like “I want to fly far”, there is nothing to choose. You need numbers:

| Parameter | Example: long-range 7" | Example: cargo 10" |
|---|---|---|
| Payload | camera 30 g | cargo 1000 g |
| Flight time | ≥ 15 min | ≥ 12 min with cargo |
| Range | 5 km | 1 km |
| Cruise speed | 15–20 m/s | 8 m/s |
| Conditions | wind up to 8 m/s | wind up to 6 m/s |
| Budget | €400 | €700 |
| Constraints | mass < 900 g (C1/UK1 class limit) | foldable |

Each number will become a requirement with an ID in the engineering folder (next module).

### Step 1: class and frame
The prop size determines everything else. Rule: the payload mass and time set the required efficiency (g/W), and the efficiency sets the prop diameter (the aerodynamics module): 5" is 4–6 g/W, 7" is 6–9, 10" is 12–15, 15" is 15–20 (for 10–15" this is the top of the range: a small fraction of maximum thrust; with cargo at working hover it is 10–14, see `f-aero-props`). Long hover with cargo needs large props; speed and maneuvering need small ones.

Frame: 4–5 mm carbon arms for a 5" (arm resonance 300–500 Hz, above the motor harmonics in hover), 5–6 mm or tubes for 10"+. On a 7" a 5 mm arm resonates at 150–250 Hz, within the band of the hover harmonics (`f-frame-mech`, “Natural frequencies”), and 6 mm instead of 5 raises the frequency by only ~20 %: thickness alone does not solve this problem. The rule for a 7": after assembly, tap the arm (method in `f-frame-mech`); if its frequency coincides with the 1st or 2nd hover harmonic, use a static notch or a different motor mounting point (worked example in `f-frame-mech`). Look at weight, free space for the battery and payload, protection of the electronics, availability of spare parts (an arm must be purchasable separately), a 20×20 or 30.5×30.5 mm stack.

### Step 2: motors and props
From the manufacturer's thrust table for the chosen prop and voltage: the hover throttle must fall within the band for its class (`f-physics`, “Hover throttle”): for freestyle and racing (T/W ≥ 6) no higher than 30–41 %, for long range and cinematic (T/W 3–4) 41–58 %, for cargo (T/W 2–2.5) 56–71 %; the limit for any class is 65–71 % (T/W 2); the current in hover must be no higher than 40 % of the continuous rating. KV follows the rule from `f-aero-props` (“KV for the prop and cell count”): a prop is designed for certain RPM, RPM ≈ k × KV × U, so with fewer cells the KV is higher. Oscar Liang's guidelines for 6S: 1700–2100 KV for a 5" (freestyle), 980–1300 for a 7" (long range) or 1200–1400 (freestyle), about 900 for a 10"; 2806/2807 motors for a 7", 3110/3115 for a 10". A 15" on 6S uses 4008–4114 at 320–400 KV (course estimate; the example table is MN4006 380KV in `f-aero-props`). The motor mass goes into the mass budget.

{{diagram:component-choice-tree|Powertrain guidelines for typical aircraft classes.}}

### Step 3: ESC
ESC continuous current ≥ 1.3 × the maximum motor current from the table (course guideline: the thrust table is measured on a test stand with a fresh battery and a short run, while an ESC in the frame heats up and runs on a sagging battery; a smaller margin, like 45 A at a 38 A peak in the `f-motors-esc` example, only works because the peak lasts seconds, and counts as “cutting it close”); voltage with margin (6S → an ESC rated for 6S, not “up to 6S” at the limit). A 4-in-1 is compact, but one crash = replacing everything; individual ESCs are repairable, but you need to route the power. What to take (course guideline): a 4-in-1 up to and including 7" (AIO or stack, Step 5a); individual ESCs on the arms for 10" and larger and for an X8, where the prop airflow cools them and replacing one channel is cheaper than a board. The firmware determines telemetry and the RPM filter: AM32 or Bluejay, and BLHeli_32/BLHeli_S on older ESCs.

### Step 4: battery
Capacity from current: I_avg (from the table for cruise/hover × number of motors + electronics) × t / 0.8. Chemistry: LiPo for current, Li-Ion for energy per kilogram (but low current capability: the rated continuous current of a 21700 is 3–11C per cell, and for heat the average current is kept no higher than 1.5C, `el-battery-packs`). LiPo for current (the rule is in `f-power`, “Capacity and C rating”): capacity goes by the average current, as above; the label's C × Q ≥ peak current is only a filter; the cell resistance decides: R_cell ≤ 0.5 V / I_peak. Check: does the battery mass fit the mass budget? Otherwise iterate: heavier battery → more current → even more battery. This loop does not always converge; if it doesn't, change the class.

### Step 5: FC, receiver, video, GPS
FC: an F4 is enough for Betaflight without extras. INAV 9.1.0 works in full on an F405 (1 MB of flash; it is the most common MCU among INAV targets, with 117 build targets in 88 board directories); on boards with ≤ 512 KB of flash (F411, F722) some features are disabled at build time, including geozones, and on F411 also the second mixer profile (`target/common.h`). For ArduPilot 4.7.3, an H7 is the choice: for 65 of 82 flight controllers on F4 (AP_Periph boards not counted) the build is trimmed by `minimize_*.inc` files (no built-in FFT, some GPS and telemetry drivers missing), for H7 it is 2 of 118 (`hwdef`). With GPS, compass and logs, the number of UARTs ≥ consumers + 1; a black box (flash/SD) for log-based tuning. Receiver: ELRS, with the band set by the mission (`link-elrs`, “Choosing a mode for the job”): 2.4 GHz for freestyle, racing and line of sight; 900 MHz for a wing, forest and long routes (the longer wavelength diffracts around obstacles and penetrates foliage better; the price is a longer antenna and the regulatory domain for your country, `link-elrs`, “Regulatory domains”); 2.4 GHz 150 Hz or 900 MHz 100 Hz for a long-range 7–10". Video goes by the mission too (`link-digital-video`, “How to choose”): analog or HDZero for racing and flying in a crowd (constant low latency, many channels), DJI or Walksnail for freestyle and filming (image and recording), digital plus a separate RC link and OSD for long range on autopilot. GPS: with a compass on a mast for INAV/ArduPilot.

### Step 5a: AIO or an FC + ESC stack
An AIO is a flight controller and a 4-in-1 ESC on one board; a stack is two boards on shared standoffs. The decision is made on four inputs, in order; the first “no” sends you to a stack.

1. **Current.** ESC continuous current ≥ 1.3 × the maximum motor current from the table (Step 3). An example AIO for 3–6S: the SpeedyBee F405 AIO, rated 40 A continuous, 25.5 × 25.5 mm mounting, 33 × 33 mm, 13.6 g (the board's README in the ArduPilot 4.7.2 tree). So a 40 A AIO is fine as long as the motor current is no more than 40 / 1.3 ≈ 31 A.
2. **Mounting.** The board's holes match the frame. The 25.5 mm pattern is on whoops and some 3″; for 20 × 20 and 30.5 × 30.5 frames a stack is more common (estimate based on the product range as of November 2026, not verified).
3. **MCU and ports.** The Step 5 rule does not change: Betaflight on F4; INAV on F405, F745/F765 or H7 (not F411/F722 with 512 KB of flash); ArduPilot on H7; UARTs ≥ consumers + 1. H7 AIOs exist (`MicoAir743-AIO` pairs an H743 with a 35 A AM32 4-in-1 and is among the ArduPilot 4.7.2 boards), but on a typical F411 AIO one or two UARTs are free (`f-micro-whoop`).
4. **Cost of failure.** A burned MOSFET in one channel means replacing the whole board together with the flight controller; with a stack only the ESC is replaced. An aircraft that crashes often (training, freestyle), with current near the limit, takes a stack.

| Aircraft | Motor I_max | 1.3 × I_max | Conclusion |
|---|---|---|---|
| Whoop 65–75 mm, 1–2S | a few A (estimate) | — | AIO, there is almost no choice (`f-micro-whoop`) |
| 3–3.5″, I_max ≤ 31 A | ≤ 31 A | ≤ 40 A | AIO, if the mounting matches and there are enough UARTs |
| 5″ freestyle, 2207 1750KV, 5.1×3 (`f-motors-esc`) | 38 A | 49.4 A | stack: 40 A is too little, ESC ≥ 50 A |
| 7″ long range, 2806.5 1300KV (`f-motors-esc`) | 22 A | 28.6 A | an AIO passes on current; UARTs and an H7 for ArduPilot/INAV decide, and that usually means a stack |

How to check the choice after the first flights: the channel's peak current from the log (ESC telemetry in Blackbox or `ESC` in the ArduPilot log) is no more than the ESC continuous current divided by 1.3; if it is more, the board is running “close to the edge”, like the 45 A ESC at a 38 A peak in `f-motors-esc`.

### Step 6: mass budget and check
A table: part, mass, price. Result: takeoff mass → T/W from the motor table → hover current → flight time → comparison with the requirements. Rule: if T/W < 2 at full load, redo it. A 15% margin in the budget for props, hardware, wires, repairs.

### Trade-offs
- **Price vs mass**: cheap components are heavier; mass is flight time and current.
- **Repairability**: an aircraft built from small, available parts lives longer than an exotic one.
- **Margin**: 30 % on ESC current (ESC ≥ 1.3 × the motor's I_max, a course guideline, Step 3) and at least 20 % to maximum thrust in the heaviest mode (a course guideline, `f-mechanics`) pay for themselves on the first windy day.
- **Availability**: a part that is out of stock six months later is a problem at the first repair.

The calculator below computes T/W, hover current and flight time from your numbers; use it in step 6.

### Place in the system

- **Receives:** g/W and the thrust table for the chosen prop (`f-aero-props`); thrust and current by mode (`f-mechanics`); battery chemistry properties (`f-power`); the board's number of UARTs and BEC current (`f-fc-sensors`).
- **Provides:** a specification with a mass budget, T/W and flight time to the requirements with IDs (`eng-method-101`); currents per rail to the power circuit (`el-power-design`); the same loop as a calculation from a statement of work in `des-sizing`.
- **If you get it wrong here:** T/W less than 2 at full load → hovering on most of the throttle range, no margin in wind (`f-physics`, `ops-weather`). Li-Ion chosen for an average current above 1.5C per cell → the cells overheat over a long flight, and the cells age faster, so their resistance and sag grow pack by pack (`el-battery-packs`). Fewer UARTs than consumers → nowhere to connect the GPS or VTX (`bf-ports`).

## practice
> **Lab card**
> - **Goal:** draw up an aircraft specification with numeric requirements, a T/W and flight-time calculation and a justified choice between two alternatives
> - **Equipment and software:** paper and the `tw-calc` calculator only; manufacturers' thrust tables, datasheets, a scale for weighing components
> - **Input data:** your own aircraft idea; the calculator defaults: 1400 g, 4 motors of 1200 g, 6.5 g/W, 6S 4000 mAh, 0.8 A for the electronics
> - **Steps:** 1–4 are paper and calculation (requirements, specification, calculation, alternatives)
> - **Expected result:** an 8–12 row requirements table, a specification with mass, price and data source, a calculation of T/W, hover throttle, current and time, a table of two alternatives with weighted criteria
> - **Pass criteria:** worked calculation reproduced (T/W 3.43, ≈ 10.5 A, ≈ 18 min; with 400 g load, 2.67, 13.3 A, ≈ 14.5 min); wire and hardware mass added (5–10 %); T/W ≥ 2; 4–6 weighted criteria; in full in the self-check at the end
> - **Typical errors:** a requirement without a number (“flies a long time”); mass without wires, connectors and hardware is understated; T/W 3 on paper but hover above 60 % throttle means the thrust table is for another voltage or prop, or the real mass is higher
> - **Safety:** no hardware, so no physical risk

{{widget:tw-calc}}

### Step 1. Requirements
A mission-in-numbers table for your own aircraft idea (as in the theory), 8–12 rows.

### Step 2. Specification
A component table: model, mass, price, a link to the data source (thrust table, datasheet). Totals for mass and price.

### Step 3. Calculation
With the calculator: T/W, hover throttle, current, flight time. Compare with the requirements, write down which ones are met.

### Step 4. Alternatives
Two options (for example, 7" Li-Ion vs 7" LiPo; or a 10" quad vs a 7" with less cargo) in one table by criteria: time, price, mass, repairability, risk. Justify the choice.

### Worked calculation
The calculator's default values: mass 1400 g, 4 motors with 1200 g of maximum thrust each, 6.5 g/W in hover, 6S 4000 mAh, electronics 0.8 A.
- T/W = 4 · 1200 / 1400 = 3.43, hover throttle ≈ 1 / 3.43 ≈ 29 % in the linear “thrust ∝ throttle” approximation; thrust grows faster than throttle (T ∝ n²), so the real hover throttle is higher: with the `MOT_THST_EXPO = 0.65` curve it is about 45 %.
- Motor power in hover: 1400 g / 6.5 g/W ≈ 215 W; current 215 / (6 · 3.7) + 0.8 ≈ 10.5 A.
- Hover on 80 % of the capacity: 4 · 0.8 / 10.5 · 60 ≈ 18 minutes. In flight with maneuvers and wind it is 20–40 % less (a course guideline; it depends on the flying style and the wind: the real figure comes from the average current in your log, `f-power`).
- Added 400 g of cargo (1800 g): T/W 2.67, throttle ≈ 54 % on the same curve (38 % in the linear approximation; the calculator shows exactly that, i.e. the fraction of thrust, not the throttle), current 13.3 A, hover ≈ 14.5 minutes. That is the price of every gram in minutes of flight; 54 % is already the cargo band, and there is little margin left to the 65–71 % limit (T/W 2).

### What to write down and how to check yourself
- **Requirements table:** every row has a number and a unit of measurement. “Flies a long time” is not a requirement, “≥ 15 minutes of hover with a 300 g cargo” is.
- **Specification:** every component has a source for its numbers: the manufacturer's thrust table, a datasheet, weighing. A mass without wires, connectors and hardware is underestimated by 5–10 %; add this as a separate row.
- **Calculation:** note which requirements are met and which are not, and by how much. If T/W is below 2, the aircraft has no margin for wind and maneuvering, and the specification changes, not the requirement.
- **Alternatives:** a table of 4–6 criteria with weights and a total. The choice is justified by numbers, not by “I like it”.

### Lab
A specification with requirements, a calculation and a comparison of two alternatives is the first document of the engineering folder.

Self-check: the lab is done when your calculation on the default values reproduces the worked one (T/W 3.43, current ≈ 10.5 A, hover ≈ 18 minutes; with a 400 g cargo, 2.67, 13.3 A, ≈ 14.5 minutes), every requirement has a number and a unit, every component in the specification has a price, a mass and a data source, the mass of wires, connectors and hardware is added as a separate row (5–10 %), T/W and flight time are calculated with it included and T/W is not below 2, every requirement is marked “met” or “not met, by how much”, and the two alternatives are brought together in a table of 4–6 criteria with weights and a total, and the chosen option is the one with the higher total.

## diagnostics
- **Symptom:** the flight-time calculation doesn't converge: the battery grows, the time doesn't
  - Possible cause: the mass → current → mass loop diverges; the aircraft class is too small for the mission.
  - What to do: fit a bigger prop or frame, or lower the requirements.
- **Symptom:** T/W is 3 on paper, but hover is above 60 % throttle (for T/W 3, 50–58 % is expected, `f-physics`)
  - Possible cause: a thrust table for a different voltage or prop; the real mass is higher.
  - What to do: reweigh, recalculate from your own table, check the voltage under load.
- **Symptom:** not enough UARTs for all the peripherals
  - Possible cause: the FC was chosen without counting the ports.
  - What to do: an FC with more UARTs or combining functions (for example, ESC telemetry on one port).
- **Symptom:** the budget is exceeded twofold
  - Possible cause: props, hardware, the charger, spare parts were not accounted for.
  - What to do: a 15–20% margin in the budget, postpone what is optional (digital video) to the next iteration.

## references
- Choosing a MultiCopter Frame — ArduPilot Copter | https://ardupilot.org/copter/docs/choosing-a-frame.html | primary | A
- UIUC Propeller Database (efficiency data by diameter) | https://m-selig.ae.illinois.edu/props/propDB.html | primary | A
- ArduPilot Copter-4.7.2 hwdef SpeedyBeeF405AIO README (40 A continuous, 25.5 mm, 33 × 33 mm, 13.6 g) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.2/libraries/AP_HAL_ChibiOS/hwdef/SpeedyBeeF405AIO/README.md | primary | A
- ArduPilot Copter-4.7.2 hwdef MicoAir743-AIO README (H743 + AM32 35A) | https://github.com/ArduPilot/ardupilot/blob/Copter-4.7.2/libraries/AP_HAL_ChibiOS/hwdef/MicoAir743-AIO/README.md | primary | A
- How to choose motors for FPV drones — Oscar Liang | https://oscarliang.com/quadcopter-motor-propeller/ | secondary | B

## checklist
- The mission is written down in numbers, not words
- The prop diameter is chosen from the required efficiency
- The motors are chosen from the thrust table: hover throttle within the band for the class (`f-physics`), KV for my cell count (`f-aero-props`)
- The battery is calculated from current and time, the mass converged
- AIO or stack chosen by current (1.3 × I_max), mounting, UARTs and cost of failure
- Two alternatives compared, the choice justified
