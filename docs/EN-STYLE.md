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

## Second read (7 December)

Twelve lessons whose sentences without a dash had only been skimmed were read line by line against the Russian by
two agents: bf-rates-rc, bf-tuning-method, bf-features-tour, bf-gps-setup, bf-hd-osd-video, bf-led-buzzer,
bf-servos-pwm, inav-mixer-vtol, inav-mc-tuning, inav-sensors-extra, inav-cli-backup, inav-osd-hd. 238 lines changed
(verbless fragments, articles, word order, calques). Three meaning mismatches found and fixed: "five quantities"
above a six-row table in bf-tuning-method (wrong in the Russian too), an added "only" in bf-features-tour, a dropped
"in an unexpected switch position" in the inav-mixer-vtol lab card. Table rows and headings of the second six files
were read in English only.
