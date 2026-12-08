# Terminology to verify, and the ones already settled

Where the terminology findings of the English passes live (`docs/EN-STYLE.md` sends them here). A style pass may
not change what a term means, so every doubt it raises is written down instead, and closed later against the
primary source — the firmware's own UI, a datasheet, the regulator's document.

**Status**: `open` — not checked against a source yet · `fixed` (commit named) · `decision` — needs Alex, because
it is a choice between two correct words · `rejected` — the term as it stands is right (the reason named).

## Found by the foundation pass, part 1 (7 December)

| # | Where | As it stands | What the source says | Status |
|---|---|---|---|---|
| T-01 | `diag-troubleshooting` tree 1 | `RX_FAILSAFE`, `CMS_MENU`, `BOOT_GRACE_TIME`, `MOTOR_PROTOCOL` | `runtime_config.c` prints `RXLOSS`, `CMS`, `BOOTGRACE`, `MOTOR_PROTO`; `BADRX` is the pre-4.x name, and `f-safety` L103 and L376 already use `RXLOSS` | fixed in both languages, and the lesson's own lead-in sentence and the `arming-tree` diagram already had the short names |
| T-02 | `f-esc-firmware` L153 | "Braking strength" | ESC Configurator / Bluejay label, `PGM_BRAKING_STRENGTH` | open |
| T-03 | `f-starter-kit` L76, L98 | "binocular goggles" | the market term is "low-profile goggles" (against "box goggles") | open |
| T-04 | `f-starter-kit` L96 | "a step-up BEC" | "boost BEC" / step-up regulator | open |
| T-05 | `f-power`, `f-safety`, `f-starter-kit` | "cell spread" | chargers and English guides say "cell imbalance" / "cell delta" | open |
| T-06 | `f-starter-kit` L66 | "four radio chips" | "RF chips" | open |
| T-07 | course-wide | «паспорт аппарата» is "aircraft log"/"record" in `betaflight`, "logbook" in `f-safety`, "spec sheet" in `foundation` | — | decision: one word for the whole course |
| T-08 | `f-esc-firmware` L52, L162 | "spin direction" | closed by part 2: `DSHOT_CMD_SPIN_DIRECTION_*` is the protocol's own name, "Motor Direction" is the Configurator dialog; both are right in their place | rejected (part 2) |

## Found by the foundation pass, part 2 (7 December)

| # | Where | As it stands | What the source says | Status |
|---|---|---|---|---|
| T-09 | `f-regulations` L52, L54 | "aircraft class C0–C4", "identification (Remote ID / class C)" | EASA: "class identification label"; the UK part of the same lesson already says "class mark" | open |
| T-10 | `f-regulations` L52 | "an online A1/A3 exam, an additional one for A2" | EASA: "online theoretical examination" and, for A2, an "additional theoretical examination" for the "A2 certificate of competency" | open |
| T-11 | `f-regulations` L53 | "an exam, a Remote Pilot certificate" | FAA: "aeronautical knowledge test"; "Remote Pilot Certificate with a small UAS rating" | open |
| T-12 | `f-regulations` L53, L63 | "an observer" | FAA: "visual observer"; EASA: "UA observer" (both used correctly elsewhere in the same lesson) | open |
| T-13 | `f-regulations` L65 | "Part 108 (routine BVLOS operations)" | the NPRM's title is "Normalizing Unmanned Aircraft Systems Beyond Visual Line of Sight Operations" | open |
| T-14 | `f-regulations` L100 | "swarm-capable" | the FCC notice says "capable of swarming" | open |
| T-15 | `f-regulations` L104 | "The ISM bands (2.4 GHz, 5.8 GHz, 868/915 MHz)" | 868 MHz is an SRD band in EU wording, not ISM | open |
| T-16 | `ops-field` L94 vs `f-regulations` L104 | "licence-free" vs "license-exempt" | the regulators say licence-exempt (CAA) / license-exempt (FCC) | open |
| T-17 | `ops-pilot-training` L116 | `ALTHOLD` | Betaflight displays "ALT HOLD" (`BOXALTHOLD` internally); it sits in a code span, so it is a content step | fixed in both languages: `ALT HOLD`, next to the `POS HOLD` the same sentence already spelled with a space. The INAV lessons keep `ALTHOLD` — that is INAV's own spelling |
| T-18 | `f-motors-esc` L97, L102, L120 | "a current limiter (bulb or smoke stopper)" | "smoke stopper" is right; the bulb method is "a light bulb in series" / lamp limiter | open |
| T-19 | `f-motors-esc` L44 | "the EMF induced in the unpowered phase" | "back-EMF", which the same lesson uses correctly at L72 | open |
| T-20 | course-wide | «наблюдатель» is "observer" in `f-regulations`, "spotter" in `ops-pilot-training`, "Observer (spotter)" in `ops-field` | field usage is "spotter"; the regulators say "visual observer" / "UA observer" | decision: one word, and whether the legal sections use the regulator's |
| T-21 | course-wide | «вылет» is "sortie" throughout | civil English usage is "flight" / "flight session"; consistent as it stands | open, low |

Checked and correct as they stand, so nobody re-opens them: EASA "open/specific/certified categories", "assemblies
of people", "uninvolved people"; FAA "Part 107", "Remote ID", "TRUST", "FRIA", "FAA-recognized community-based
organization (CBO)", "LAANC"; CAA "Flyer ID", "Operator ID", "class mark", "Operational Authorisation"; GUM/JCGM
"standard uncertainty", "Type A/B", "expanded uncertainty", "guard band", "guarded acceptance"; VIM 2.25
"measurement reproducibility"; EdgeTX "USB Joystick", "Interface mode", "SD Logs"; Betaflight "Center Sensitivity",
"Max Rate", "Expo", "ACRO TRAINER", "PREARM", "BEEPER", "`beacon RX_LOST`", "RPM filter", "notch", "desync", "motor
timing", "Bluejay", "AM32"; aerodynamics "actuator disk", "advance ratio", "pitch speed", "g/W", "tlog".

## Found by the foundation pass, part 3 (7 December)

| # | Where | As it stands | What the source says | Status |
|---|---|---|---|---|
| T-22 | `f-remote-id-security` L46 (EU row) | "direct Remote ID" | EASA / Regulation (EU) 2019/945: "direct remote identification"; the UK row's "Direct Remote ID" does match the CAA page | open |
| T-23 | `f-remote-id-security` L44 | "designated FRIA zones" | FAA: "FAA-Recognized Identification Area (FRIA)" — "FRIA zones" doubles "area" | open |
| T-24 | `f-remote-id-security` L44, L50, L53–L55 | "an external broadcast module" | FAA: "Remote ID broadcast module"; the full name appears nowhere in the lesson | open, low |
| T-25 | `f-remote-id-security` L37 | "It is a broadcast, with no connection to a server" | ASTM F3411 names the two methods "Broadcast Remote ID" and "Network Remote ID"; the lesson draws exactly that distinction without using either label | open, low |
| T-26 | `f-fc-sensors` L53, L163 | "the board sits on rubber dampers" | the English term for the practice is "soft-mounting" (a soft-mounted FC) | open |
| T-27 | `f-fc-sensors` L56 | "a configurable hardware anti-aliasing filter" | the ICM-42688-P datasheet: "anti-alias filter (AAF)" | open, low |
| T-28 | `f-electricity-101` L55, L104 vs L83 | "an inter-turn short" vs "shorted turns" in one lesson | one word for «межвитковое замыкание» | open, low |
| T-29 | `f-physics` L82 | "crashflip" and "turtle mode" in one paragraph | Betaflight's current name is "Crash Flip" (`crashflip_motor_percent`, FLIP OVER AFTER CRASH); "turtle mode" is the older community name | open |
| T-30 | `f-physics` L82 | "prop wash" | Betaflight docs and the community write "propwash" | open, low |
| T-31 | `f-physics` L118 | "centidegrees/s²" | ArduPilot's parameter docs write "centidegrees/s/s" | open, low |
| T-32 | `f-micro-whoop` L123 | "the Binding phrase field" | the ExpressLRS / Betaflight label is "Binding Phrase" | open, low |
| T-33 | `f-components-choice` L69 vs `f-micro-whoop` L109 | "a burned MOSFET in one channel" vs "a burned FET in one ESC" | two words for «ключ» across two lessons | open, low |

Also checked by part 3 and right as they stand: ASTM F3411, ASD-STAN EN 4709-002, OpenDroneID, FAA "Part 89",
"14 CFR 48.15", CAA "UK0…UK6", MAVLink "message signing", SROS2, "DDS Security", ArduPilot "secure bootloader";
"gyroscope", "accelerometer", "barometer", "magnetometer", "angular rate", "MEMS", "unified target", "hwdef",
"DroneCAN", "softserial", "MSP DisplayPort"; "internal resistance", "open-circuit voltage", "voltage sag",
"balance charger", "continuity", "C rating", "BEC", "PDB", "LiHV", "parallel charger"; "thrust-to-weight ratio",
"reaction torque", "props in / props out", "air mode", "mixer scaling", "lift-to-drag ratio", "blade-pass
frequency", "dead time".

## Found by the foundation pass, part 4 (7 December)

| # | Where | As it stands | What the source says | Status |
|---|---|---|---|---|
| T-34 | `ops-maintenance` L105 | "clearance of the aircraft for flight" | maintenance English is "return to service" / "release to service"; "airworthiness" occurs nowhere in the English course | open, low |
| T-35 | `ops-case-studies` L26, L52, L61, L72 | "government boards", "the board noted" | the three bodies differ: the AAIB is a Branch, the STSB/SUST and the NTSB are Boards; the generic English is "investigation authority" / "the investigators" | open, low |
| T-36 | `f-mechanics` L41, L49, L109 | "tilt throttle compensation" | only INAV names it that way (`throttle_tilt_comp_str`); Betaflight's label for `thr_corr_value` is "throttle correction", ArduPilot's is "angle boost" (`ATC_ANGLE_BOOST`) | open, low |
| T-37 | `ops-weather` L57 | "supercooled drizzle and fog" | METAR wording is "freezing drizzle (FZDZ)" and "freezing fog (FZFG)"; "supercooled" belongs to cloud droplets | open, low |

Added to rows that already exist: **T-05** also clashes inside one lesson — `ops-maintenance` says "cell imbalance"
at L37 and "cell spread" at L59. **T-07** left one leftover outside `foundation`:
`i18n/en/content/estimation/est-gnss.md` still says "build passport"; it waits for the course-wide decision rather
than being fixed section by section.

Also checked by part 4 and right as they stand: "stiffness", "resonance", "second moment of area", "cantilever
beam", "runout", "circlip", "bell", "standoff", "damping plate"; "service life", "failure rate", "MTBF", "bathtub
curve", "FMEA", "battery wrap", "quarantine", "fireproof bag"; "flight termination system", "kill switch", "EKF
lanes", "EKF innovations", "DataFlash", "ASTM F3322", "MTOW"; "gust factor", "density altitude", "pressure
altitude", "ISA", "mechanical turbulence", "lee / windward side", "temperature/dew point spread", "QNH",
"broken clouds (BKN)", "anti-icing", "visual line of sight".

A content gap rather than a term, found while checking: `f-frame-mech` names no fastener, no preload, no torque
value and no thread locker, in either language — a mechanics lesson about frames that never says how tight.

## Found by the independent L1 check, batch A (8 December)

A fresh reviewer read 12 `foundation` lessons (diag-troubleshooting, eng-method-101, f-aero-props,
f-components-choice, f-electricity-101, f-esc-firmware, f-fc-sensors, f-frame-mech, f-mechanics, f-micro-whoop,
f-motors-esc, f-physics) against the Russian. Line structure, numbers, code spans, links and every safety condition
were intact. Two meaning changes made by the pass (a dash turned into "means" or "since") and one wrong
cross-reference were fixed, with 22 style items; the content errors it found in both languages are below.

| # | Where | As it stood | What is right | Status |
|---|---|---|---|---|
| T-38 | `f-aero-props` L69 (both languages) | a 4S motor on 6S: "power and current about 3.4 times" | power ∝ n³ = 3.4×, but the voltage also rose 1.5×, so battery current = P/U grows 2.25×; phase current follows torque ∝ n², also 2.25× | fixed: "thrust and current about 2.25 times, power about 3.4 times" |
| T-39 | `f-mechanics` L36 (both languages) | 30° bank: "+15.5% throttle" | +15.5 % is the extra *thrust*; the lesson's own L45 puts the stick at about +4 % at 40 % hover throttle | fixed: "thrust" / «тяги» |
| T-40 | `f-mechanics` L31 (both languages) | "350 gf … This is the very 'hover throttle' in the log" | 350 gf is thrust; the log shows throttle | fixed: "the thrust behind the 'hover throttle'" |
| T-41 | `diag-troubleshooting` L37 (both languages) | "below, some of the flags are named as in the documentation" | since `8eedc73` the list uses the CLI's short names throughout | fixed |
| T-42 | `f-components-choice` L45 vs `f-aero-props` L107 | 7" is "8–10 g/W" in one lesson, "~6–9 g/W" (worked example ≈ 6) in the other | `f-aero-props`'s band, 6–9: its worked 7" example (2806.5 1300KV, 7×3.5, 6S, 350 g per motor at 55–65 W) gives ≈6, inside it and outside 8–10; the 10–15" caveat that explains the higher figures in `f-components-choice` was never given for 7" | fixed: `f-components-choice` says 6–9, both languages. Settled by the course's own worked numbers — no new external thrust table was opened |
| T-43 | `f-components-choice` L61 (EN only, before the pass) | (`link-elrs`, "Choosing a mode for the mission") | the English heading is "Choosing a mode for the job" | fixed |
| T-44 | `f-fc-sensors` L58, `f-motors-esc` L113 (EN only) | (`bf-filters`, "What the firmware will change by itself") | the English section says "What the firmware changes by itself" | fixed |

## Found by the independent L1 check, batch B (8 December)

The other 11 `foundation` lessons (f-power, f-regulations, f-remote-id-security, f-safety, f-starter-kit,
ops-applications, ops-case-studies, ops-field, ops-maintenance, ops-pilot-training, ops-weather), read by a fresh
reviewer against the Russian. Numbers, units, code spans, links and line structure intact; every worked example
re-computed and correct. One meaning change on a safety line (f-safety: the pass attached the three abort
conditions to "disarm" alone; in the Russian they govern the whole abort), one price scope (f-starter-kit), three
cross-references, 20 style items — all fixed. Content errors found in both languages:

| # | Where | As it stood | What is right | Status |
|---|---|---|---|---|
| T-45 | `f-safety` L61 (both languages) | spare batteries of 100–160 Wh: "no more than 2 per device" | IATA's passenger guidance says, as far as the reviewer knows, two spares **per person** | open: needs the IATA table opened before it changes (a fetch Alex approves) |
| T-46 | `f-starter-kit` L97/L99 (both languages) | FCC exemptions "until 1 January 2027" | `f-regulations` (DA 26-761, 21 July 2026, in its reference list) extends them to 1 January 2028 | fixed: 2028, matching `f-regulations` |
| T-47 | `ops-field` L157/L159 (both languages) | the worked protocol: «Армлю» → «Чисто» | the lesson's own radio table: «Борт 1, арм?» → «Арм разрешён»; «Чисто» answers «Сажусь» | fixed: the table's phrases |
| T-48 | `ops-pilot-training` L194 (RU) | "exercise 9 done on the ground" | the English and the lesson's own L251 say "once" | fixed: «один раз» added to the Russian |

## Found by the full English pass check (8 December)

| # | Where | As it stands | What the source says | Status |
|---|---|---|---|---|
| T-49 | course-wide | «журнал дрона / журнал аппарата» (the build's own record) is "drone's log" in `betaflight`, `bf-failsafe`, `f-regulations`, "drone log" elsewhere, and "logbook" in `link-vtx`, `f-physics`, `ops-maintenance`, `rf-link-budget`; "logbook" is also `f-safety`'s word for «паспорт аппарата» (T-07) | "log" alone collides with the flight log (Blackbox, DataFlash) | decision, together with T-07: one English word for each of the two Russian terms |
| T-50 | `eng-career` reference answer, mistake #2 (both languages) | counting a partial skill as whole hides the gaps in `ap-safety-fs`, `ctl-theory` and `ap-logs` | the worked example has four partial skills, so `emb-protocols` (from the buses skill) disappears too | open: recount the example, both languages |

## How these get closed

A terminology item is not closed by a style pass. It is closed by a step that opens the primary source — the
regulator's document, the firmware's UI or source, the datasheet — and then changes **both** languages together,
because most of these read the same way in Russian. Fetching those pages needs Alex's approval while he is away
(standing rule), which is why the list waits here instead of being guessed at.
