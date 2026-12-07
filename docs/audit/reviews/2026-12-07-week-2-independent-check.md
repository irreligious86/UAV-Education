# Independent check of week 2 (plan slot 55)

Date: 2026-12-07. Week 2 batches already checked by a fresh agent on the day they were made: lab spot check
(slot 38), find-the-error items (A-091), configuration checker (A-092), practical qualification, competence map.
This check covers what was left: quiz answer balance, English/Russian number parity, the measure specs and the
final-exam page.

## Mechanical checks (run here)

| Check | Result |
|---|---|
| Position of the correct option, 1527 questions (RU and EN banks) | index 0: 367, 1: 814, 2: 242, 3: 104. Module quizzes and control tests shuffle options, so it does not show there. **The exam page did not shuffle**: a bank built from the course quizzes had the right answer second 53 % of the time. Fixed: the exam page shows options in an order fixed per attempt and question (value = bank index, grading unchanged); `tests/e2e/exams.e2e.js` checks the order survives a reload. |
| Correct option uniquely the longest | RU 13 %, EN 19 %, UK 18 % of all questions; find-the-error items RU 13 of 85, EN 24 of 85. Below the 25 % a random layout gives; no action. |
| Number parity RU vs EN, all lessons (`check_number_parity.py`) | 50 lines flagged, all read: date formats (9), thousands separators "14 000" vs "14,000" (35), a numeral written as a word in one language (6). No real mismatch. |
| English style passes (slots 53–54) | `en_style_guard.py`: 0 changes of numbers, code, parameter names, URLs or line pairing in 39 lessons. |

## Measure specs (fresh agent, read-only): 25 criteria, 55 fields

No invented limits, no unit mismatches, no unsafe value accepted; every `source` is found word for word and is the
sentence that states the limit. Findings:

| # | Severity | Finding | Status |
|---|---|---|---|
| 1 | medium | ap-payload p2, p4: ±1 µs accepted 1755 and 1573, which the lesson names as the typical rounding error | fixed: 1753–1754, 1571–1572 |
| 2 | medium | Voltage error fields had min 0 while the mAh error is signed: a correct −0.03 V was rejected (5 labs); same for the bf-servos-pwm tilt error | fixed: min = −max |
| 3 | low | uart_load max 49.9 rejected a valid 49.95; tx-lua-widgets accepted 0 instructions | fixed: 49.99; min 1 |
| 4 | low | Unclear labels: endpoints (which channel), PX4 battery thresholds 1/2/3, "with CENT", "worst point" where only one point is measured | fixed, English added |
| 5 | medium | px4-setup-vtol criterion 0: six of eight airspeed values have no field | fixed 7 Dec: six fields, min = max |
| 6 | medium | 30 of 55 fields have no `source` of their own (the checker asks for one per criterion) | fixed 7 Dec: every field has a source; the checker requires it and that it names a number within the limits |
| 7 | low | Missing fields: bf-servos-pwm period, bf-tuning-method numbers, f-starter-kit reference numbers, ap-payload angle; inav-setup-scratch RTH distance has one limit for hardware and SITL | fixed 7 Dec: fields added (71 in all); the RTH label names the hardware limit and the 3 m SITL limit |

Items 5–7 were done in the next hourly step (measure specs, round 3).

## Still open after this check

- Articles and word order in sentences without a dash: seven Betaflight lessons (bf-rates-rc, bf-tuning-method,
  bf-features-tour, bf-gps-setup, bf-hd-osd-video, bf-led-buzzer, bf-servos-pwm) and five INAV lessons
  (inav-mixer-vtol, inav-mc-tuning, inav-sensors-extra, inav-cli-backup, inav-osd-hd) were read once, not checked
  against the Russian. Queued as its own step.
- The configuration checker has no real PX4 export to test against.
