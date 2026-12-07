# Terminology to verify, and the ones already settled

Where the terminology findings of the English passes live (`docs/EN-STYLE.md` sends them here). A style pass may
not change what a term means, so every doubt it raises is written down instead, and closed later against the
primary source — the firmware's own UI, a datasheet, the regulator's document.

**Status**: `open` — not checked against a source yet · `fixed` (commit named) · `decision` — needs Alex, because
it is a choice between two correct words · `rejected` — the term as it stands is right (the reason named).

## Found by the foundation pass, part 1 (7 December)

| # | Where | As it stands | What the source says | Status |
|---|---|---|---|---|
| T-01 | `diag-troubleshooting` tree 1 | `RX_FAILSAFE`, `CMS_MENU`, `BOOT_GRACE_TIME`, `MOTOR_PROTOCOL` | Betaflight prints `BADRX`, `CMS`, `BOOTGRACE`, `MOTOR_PROTO` — the names `f-safety`'s own table uses | open: the Russian has the same long forms, so it changes both languages |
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
| T-17 | `ops-pilot-training` L116 | `ALTHOLD` | Betaflight displays "ALT HOLD" (`BOXALTHOLD` internally); it sits in a code span, so it is a content step | open |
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

## How these get closed

A terminology item is not closed by a style pass. It is closed by a step that opens the primary source — the
regulator's document, the firmware's UI or source, the datasheet — and then changes **both** languages together,
because most of these read the same way in Russian. Fetching those pages needs Alex's approval while he is away
(standing rule), which is why the list waits here instead of being guessed at.
