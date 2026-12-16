# English style pass (plan slots 53–54)

The English lessons (`i18n/en/content/**`) written before 27 November were translated from Russian and keep Russian
sentence shapes; that is history, not the rule. New and changed English text is written from the English primary
sources and Russian and Ukrainian are translated from it (the language rule in `docs/I18N.md`). The style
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

## The three shapes that come up in every batch

Settled in practice by parts 1 and 2 of the `foundation` pass; writing them down makes the rest mechanical.

- **Lab-card rows.** `**Steps:** 1–4 — paper` → `1–4 are paper`; `**Safety:** no hardware — no physical risk` →
  a comma list.
- **Diagnostics and "Typical errors" rows.** `X — Y` → `X means Y`.
- **"Place in the system" bullets.** `A — to B` → `A to B`; `X — they determine Y` → `X, which determine Y`.

And one more, extending part 1's note on number → source lists: the same shape appears in prose governed by a colon
(`UK0 (< 250 g) and UK1 (< 900 g) — subcategory A1`). Give the mapping a verb or a preposition (`in`, `is`), or use
gapping after the first item; never write two colons in one sentence.

## Five more shapes, settled by part 3

- **A colon after a bold term, when the item already has one.** Rule 2 and "never two colons in one sentence"
  collide in `- **UART** — a serial port: receiver, GPS, VTX…`. Use a verb or a preposition instead of the second
  colon: "a serial port **for** the receiver, GPS…", "not detected **because of** the wrong firmware".
- **Terse cells of a parameter table** (`before 2025.12 — dshot_idle_value`, `no figure; estimate — a few mΩ`). A
  full clause is too heavy for a cell: use the shortest verb that fits (`is`, `gives`, `needs`, `estimated at`), or
  drop the dash where the cell is already a list.
- **Long key → value lists** (five items and more) break part 1's "drop the inner punctuation". Two ways out:
  gapping after the first item only (`UART1 **is** RX with an inverter, UART2 GPS, UART4 VTX…`), or, when the two
  sides can be swapped, invert the mapping and put a preposition on every item (`2.4 GHz **for** freestyle, racing
  and line of sight; 900 MHz **for** a wing, forest and long routes`).
- **Safety boilerplate inside a parenthesis is the exception** to "do not nest brackets": `nobody within 15 m
  (30 m for 7″ and larger)` is the same string across the course and identical in the Russian. Leave it nested;
  rewording it would be rewriting safety text.
- **A quoted record format in a lab card** (`a “resource — purpose — note” table`) counts toward the floor below,
  like one in prose. A non-zero per-file figure is not unfinished work by itself.

## Two more, settled by part 4

- **A copular or appositive dash inside a parenthesis** (`(coincides with the 1st–2nd harmonics — the danger
  zone)`): "do not nest brackets" and "never two colons in one sentence" rule out both obvious fixes. Use a comma,
  `such as`, or move the appositive out of the brackets.
- **`X — Y` → `X means Y` only when X is a noun phrase.** When X is a full clause, `if X, Y` is the right form
  ("if the peak did not change, …", not "the peak did not change means …").

## The floor is not zero

Rule 3 lets a genuine English aside keep its dashes, and the counter cannot tell one from a Russian copula. A
quoted record format (`“date — what was done — numbers”`) is not style to fix either. So a few dashes per lesson
are the expected floor: a finished section lands near 0.1–0.2 per 100 lines, not at 0. Do not rewrite good English
to push a number down.

## Terminology

A style pass may not change what a term means. Every doubt goes to `docs/audit/TERMS.md` as a row — where, as it
stands, what the source says — and is closed later by a step that opens the primary source and fixes **both**
languages. Two of those rows are decisions for Alex, not lookups: one word for «паспорт аппарата» and one for
«наблюдатель» across the course.

## Check

```
python3 scripts/en_style_guard.py            # every changed English lesson against HEAD
python3 scripts/check_en_style.py            # the per-section ceiling; it must not rise
python3 scripts/publish.py                   # build, i18n line pairing, links
```

The guard prints the number of changed lines and of spaced dashes before and after. **A batch does not run
`check_en_style.py --update`**: the baseline is one file for the whole pass, and the step that commits the batch
records the new ceiling.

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
| 2 | f-regulations, eng-method-101, ops-pilot-training, f-motors-esc, ops-field, f-aero-props | 229 | 494 → 89; countable 414 → 9 (section 24.6 → 14.5) |
| 3 | f-physics, f-components-choice, f-fc-sensors, f-electricity-101, f-micro-whoop, f-remote-id-security | 188 | 380 → 33; countable 349 → 2 (section 14.5 → 5.9) |
| 4 | f-frame-mech, ops-maintenance, ops-case-studies, f-mechanics, ops-weather | 124 | 251 → 37; section 5.9 → **0.6**, the level of a finished section |

Part 4 was mechanical: every sentence fell under a shape the guide already names, which is what the four batches
were for. Of the 37 dashes it left, 17 are `## references` rows, 6 are macro lines and 12 are six genuine English
aside pairs that the Russian has as well.

Also found by part 1, and not fixed there because none of it is a style question:

- **Arming-flag names in `diag-troubleshooting`** (tree 1): `RX_FAILSAFE`, `CMS_MENU`, `BOOT_GRACE_TIME`,
  `MOTOR_PROTOCOL` are not the strings Betaflight prints (`BADRX`, `CMS`, `BOOTGRACE`, `MOTOR_PROTO` — the names
  `f-safety`'s own table in this repository uses). The Russian lesson has the same long forms, so fixing it changes
  both languages: a content step, queued.
- **Terminology that reads as a back-translation**, now kept in `docs/audit/TERMS.md` (T-01 … T-21): parts 1 and 2
  together found 21 items, of which one was closed as correct and two are decisions for Alex. Part 2 added the
  regulators' own labels in `f-regulations` (class identification label, aeronautical knowledge test, visual
  observer) and found zero lexical calques from rule 4's list in six files — what remains is structural.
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

## What the independent check of the `foundation` pass found (8 December)

Two fresh readers went through all 23 lessons against the Russian (`docs/audit/TERMS.md`, T-38 … T-48). Numbers,
code spans, links and line structure survived the pass everywhere. Its three meaning changes were all the same
move — a Russian dash replaced by a connective that asserts more than the dash did:

- **"means" before a condition or an order.** «больше 30 % — найдена и записана причина» is a pass condition;
  "more than 30 % means the cause is found" is an inference. `X means Y` stays reserved for a noun phrase Y.
- **"since" for an aside.** «— Bluejay сам поднимает тайминг» added a fact; "since Bluejay raises the timing" made it
  the reason for the step before it. An aside goes in brackets or its own sentence.
- **A trailing condition that now binds to the last verb only.** «Прервать — вернуть управление … или дизармить, —
  если …» became "take control back … or disarm, if …", so the conditions read as belonging to "disarm". Put the
  condition first: "Abort if …: take control back … or disarm."

Every later pass checks these three shapes on its own diff before it is committed.

## Course-wide conventions (8 December, from the sampling)

- **Spelling: US**, in the body and the lab cards alike (center, behavior, analyze, labeled, meter, takeoff).
  Left as published: firmware identifiers and messages (`initialising` in ArduPilot's notify states, log lines),
  proper names ("Ministry of Defence"), titles in `## references`.
- **The "Place in the system" block** is one heading and one label pair everywhere, as the Russian is:
  `### Place in the system`, `- **Receives:**`, `- **Provides:**`.
- **I2C**, not I²C. **"the fix is"**, not "the cure is". ArduPilot's term is **batch sampling**.
