# English style pass (plan slots 53–54)

The English lessons (`i18n/en/content/**`) were translated from Russian and keep Russian sentence shapes. The style
pass fixes wording only. Facts, numbers, parameter names, code and links stay exactly as they are;
`scripts/en_style_guard.py` enforces that against the last commit.

## Hard rules

- **One line in, one line out.** Never join or split lines: English line i is paired with Russian line i − 2
  (`check_i18n.py`, `check_number_parity.py`). Edit within a line only.
- Do not touch the front matter, fenced code blocks, inline code, URLs, numbers, units, parameter and command names,
  `{{diagram}}` lines or link targets.
- Do not change meaning: no added claims, no dropped conditions, no softened or sharpened safety wording.
- Table cells: fix prose inside cells, but a lone `—` meaning "none" or "empty" stays.
- Source titles in the front matter (`- title: "Getting Started — Betaflight Documentation"`) stay: they are the
  pages' own titles.

## Patterns to fix

1. **Copular dash** (Russian «X — это Y», «X — Y» with the verb dropped). Give the sentence its verb or use a colon.
   - "the last two — from 2025.12" → "the last two since 2025.12"
   - "the PID profile — on the ground" → "the PID profile is switched on the ground"
   - "No OSD after flashing — the wrong target" → "If there is no OSD after flashing, the target is wrong"
2. **Definition lists.** "- **Gyro task** — reading the gyro" → "- **Gyro task**: reading the gyro". Use a colon after
   a bold or code term that is defined; keep the rest of the item as is.
3. **Dashes that are real English dashes** (an aside or an abrupt break) may stay, but no more than one pair per
   sentence; prefer commas, a colon or parentheses when the aside is short.
4. **Calques from Russian:**
   - "on the table" → "on the bench" (when it means the workbench);
   - "it is necessary to" → "you need to" or the imperative;
   - "with the help of X" → "with X" or "using X";
   - "in the case of" → "for" or "if";
   - "pay attention to" → "check" or "note";
   - "exploitation" → "operation";
   - "the given X" → "this X";
   - "makes sense" stays when it is idiomatic; "has sense" → "makes sense";
   - "accumulator" → "battery";
   - "in order that" → "so that".
5. **Articles and word order:** add missing articles, put adverbs where English puts them, prefer active voice where
   the Russian used an impersonal passive. Do not rewrite whole paragraphs.

## What the dash count does not include (7 December 2026)

The first batch of the `foundation` pass showed that the plain count of spaced dashes counts work that must not be
done, so `scripts/check_en_style.py` leaves these out, and so should you:

- **`## references` rows.** `- Battery Monitors — ArduPilot Copter | URL | primary | A` is a page's own title, like
  a source title in the front matter. A lesson with thirty sources can never reach the target otherwise:
  `ops-applications` ends at 29 dashes purely from its reference list, and the finished `betaflight` and `inav`
  sections sit at 0.1 and 0.2 per 100 lines once these rows are left out, not at 2.6.
- **Front matter**, including `firmware:` lines that carry prose (`beacon — per 4.5.3`).
- **Any `{{...}}` macro line**, not only `{{diagram}}`: `{{lesson:...|...}}` carries prose too.
- **A whole table cell holding one dash**, wherever it sits in the row, not only in the last cell.
- **Fenced code blocks**, which the hard rules already forbid touching.

Two patterns the guide did not answer, settled by that batch:

- **Number → source lists inside a table cell** (`1 — Land; 2 — AltHold; 3 — Land from any mode`) are definition
  lists: use a colon. When a colon already governs the clause, drop the inner punctuation instead of writing two
  colons in one sentence.
- **A long aside that already contains parentheses** cannot be parenthesised again: reword the sentence rather than
  nesting brackets.

## Check

```
python3 scripts/en_style_guard.py            # every changed English lesson against HEAD
python3 scripts/publish.py                   # build, i18n line pairing, links
```

The guard prints the number of changed lines and of spaced dashes before and after.

## Progress

| Section | Files | Status |
|---|---|---|
| betaflight | 23 | done (slot 53, 5 parts, 7 Dec): 1094 lines changed, spaced dashes in the section about 1980 → 246 (source titles, empty table cells, macro lines, two headings). Sentences without a dash were only skimmed in bf-rates-rc, bf-tuning-method and the last five files: articles and word order there go to the slot 55 check |
| inav | 16 | done (slot 54, 3 parts, 7 Dec): 793 lines changed, spaced dashes 1318 → 140 (source titles, empty table cells, macro lines, a few asides). Sentences without a dash were read once; an article-by-article check goes to slot 55 |

## foundation pass (plan step L1, 7 December)

The section the I18N decision names as translated from Russian before the "write from the English sources" rule.
Measured by `scripts/check_en_style.py`, which leaves the rows above out of the count.

| Part | Lessons | Lines changed | Dashes |
|---|---|---:|---|
| 1 | f-esc-firmware, f-safety, f-power, diag-troubleshooting, f-starter-kit, ops-applications | 384 | 841 → 114 (whole section 42.7 → 24.6 per 100 lines) |

Also found by part 1, and not fixed there because none of it is a style question:

- **Arming-flag names in `diag-troubleshooting`** (tree 1): `RX_FAILSAFE`, `CMS_MENU`, `BOOT_GRACE_TIME`,
  `MOTOR_PROTOCOL` are not the strings Betaflight prints (`BADRX`, `CMS`, `BOOTGRACE`, `MOTOR_PROTO` — the names
  `f-safety`'s own table in this repository uses). The Russian lesson has the same long forms, so fixing it changes
  both languages: a content step, queued.
- **Terminology that reads as a back-translation**, to verify against the primary sources before changing: "spin
  direction" vs motor direction, "braking strength" vs brake strength, "binocular goggles" vs low-profile goggles,
  "step-up BEC" vs boost BEC, "cell spread" vs cell imbalance, "radio chips" vs RF chips.
- **One course-wide inconsistency**: «паспорт аппарата» is "the aircraft log"/"record" in `betaflight`, "logbook" in
  `f-safety`, "spec sheet" elsewhere in `foundation`. Part 1 made `foundation` internally consistent on "spec
  sheet" and left the choice between sections open.
- **One meaning difference against the Russian**, fixed in English: `f-power` dropped «по нагреву» from the 1.5C
  guideline, which is where the number comes from.

## Second read (7 December)

Twelve lessons whose sentences without a dash had only been skimmed were read line by line against the Russian by
two agents: bf-rates-rc, bf-tuning-method, bf-features-tour, bf-gps-setup, bf-hd-osd-video, bf-led-buzzer,
bf-servos-pwm, inav-mixer-vtol, inav-mc-tuning, inav-sensors-extra, inav-cli-backup, inav-osd-hd. 238 lines changed
(verbless fragments, articles, word order, calques). Three meaning mismatches found and fixed: "five quantities"
above a six-row table in bf-tuning-method (wrong in the Russian too), an added "only" in bf-features-tour, a dropped
"in an unexpected switch position" in the inav-mixer-vtol lab card. Table rows and headings of the second six files
were read in English only.
