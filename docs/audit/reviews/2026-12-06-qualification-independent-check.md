# Independent check: practical qualification (plan slot 50)

Date: 2026-12-06. Reviewer: a fresh agent, read-only; it checked `data/qualifications.json`, `docs/QUALIFICATION.md`,
the referenced capstones in `data/curriculum.json` and the EN/UK translations.

Result: gate indices all match; every capstone used has 4 rubric rows. 1 high, 5 medium, 5 low; all applied the same day.

| # | Severity | Finding | Applied |
|---|---|---|---|
| 1 | high | A defense question the student could not answer only lowered a rubric row, so a student unable to explain their own failsafe could pass at 75 % | a failed question about a gated criterion leaves that gate unconfirmed: not accepted |
| 2 | medium | VTOL safety criterion (cap-heavy-or-vtol 3) not a gate | gate with `variant: "VTOL"` |
| 3 | medium | ArduPilot defense question presupposed a companion-failure test that cap-perception does not require | question names the alternative: timeouts in the safety protocol and their trigger in SITL |
| 4 | medium | ardupilot + cap-own-logic did not gate criterion 1 (both-side guards), engineer did | gate added |
| 5 | medium | INAV question asked for identical arming flags after restore on another board (flags depend on hardware state) | asks for an identical `diff all` and arming with no new blockers |
| 6 | medium | JSON did not say that only the chosen one-of capstone's gates count | stated in the JSON comment and the doc |
| 7 | low | row counts vague | named per direction |
| 8 | low | two questions assumed an anomaly or a Flight Review warning | fallback added |
| 9 | low | no verdict for PX4 provisional acceptance | `provisional` verdict |
| 10 | low | peer reviewer needed only the final exam | peer must have passed the qualification; first submissions accepted by an instructor |
| 11 | low | doc table dropped the PREARM part of the Betaflight gate | mirrored |
| — | UK | case ("прийманням"), calque "при перевіряльнику", "відмова companion-комп'ютера", "у логу" | fixed |

Not changed: INAV's RTH landing within 5 m (criterion 3) stays a rubric matter, not a gate (two INAV gates already
cover the restore and the failsafe RTH).
