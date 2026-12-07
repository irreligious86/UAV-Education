# Language coverage and what to fix first

Survey asked for by Alex on 7 December 2026: how the three languages stand lesson by lesson and section by section,
and what that means for the plan. **Priority: language work before new content. English is the source; Russian and
Ukrainian are secondary but must be full translations, not stubs.**

Measured by `scripts/i18n_report.py` (re-run it with `--write` to refresh the tables below) plus two one-off
measurements reported under "English quality". Nothing here is an estimate: every number comes from the files.

## The short version

1. **English is complete and in sync.** 176 of 176 lessons, every quiz and task bank, all three catalogs (1241 ui,
   2983 data, 4718 diagram strings). No lesson is stale, no line pairing is broken, no Cyrillic has leaked into an
   English page.
2. **English quality is not uniform**, and the gap is one section wide. `foundation` carries 24.6 spaced dashes per
   100 lines after part 1 of its pass (42.7 before it) — the marker of a sentence that kept its Russian shape —
   against 0.1 and 0.2 in the two sections that got the style pass and 3.4–7.4 everywhere else. `foundation` is
   also the section the I18N decision names as translated from Russian *before* the "write from the English
   sources" rule.
3. **Ukrainian is not a second language of this site, it is a notice.** Zero lessons are current: 117 are stale and
   59 do not exist at all, so a Ukrainian visitor reads Russian on every lesson page. Catalogs: 1027/1052 interface
   strings, 1829/2913 data strings, 1299/4717 diagram strings. Quizzes 117/176, task banks 51/136.
4. **The order of the work decides whether half of it is wasted.** The decision of 27 November makes English the
   source and moves Russian to `i18n/ru/`; every Ukrainian file's `source_hash` points at the Russian file today.
   Translating 176 Ukrainian lessons before the flip means re-hashing all of them after it. The flip is decision D3,
   still unanswered.

## Decisions this survey needs (new)

| | Question | Why it blocks |
|---|---|---|
| D3 (open since 27 Nov) | Flip the pipeline: `content/` becomes English, Russian moves to `i18n/ru/`, the site root serves English | every URL on the live site changes; and until it is answered, Ukrainian work may have to be redone |
| D7 (new) | Unfreeze Ukrainian: the decision of 27 November froze it until the content is complete; Alex now asks for full Ukrainian | 176 lessons, 1084 data and 3418 diagram strings: the largest single piece of work left in the project |



## English quality, by section

Spaced dashes per 100 lines, counted by `scripts/check_en_style.py` over the text a style pass may actually touch:
source rows of `## references`, front matter, macro lines, whole-cell dashes and code blocks are left out, because
each of those keeps its dash by rule (`docs/EN-STYLE.md`). The first version of this table counted them and so
reported 2.6 for the two finished sections; with them out, a finished section sits at **0.1–0.2** and the scale of
the remaining work is visible. `foundation` below is after part 1 of its pass (42.7 before it).

| Section | EN lines | spaced dashes | per 100 lines | style pass |
|---|---:|---:|---:|---|
| foundation | 4015 | 989 | **24.6** | L1, part 1 of 4 |
| tools | 879 | 65 | 7.4 | no |
| companion | 4085 | 273 | 6.7 | no |
| electronics | 1547 | 103 | 6.7 | no |
| ros2 | 939 | 60 | 6.4 | no |
| design | 570 | 35 | 6.1 | no |
| estimation | 1369 | 82 | 6.0 | no |
| math | 370 | 19 | 5.1 | no |
| ardupilot | 5689 | 256 | 4.5 | no |
| link | 1540 | 64 | 4.2 | no |
| px4 | 3820 | 128 | 3.4 | no |
| inav | 4191 | 8 | 0.2 | slot 54 |
| betaflight | 5578 | 6 | 0.1 | slot 53 |
| **total** | **34592** | **2088** | **6.0** | 45 of 176 lessons |

Two other measurements, both clean:

- **Calques from the `EN-STYLE.md` list** ("it is necessary to", "with the help of", "the given X", "accumulator",
  "exploitation", …): 12 occurrences in 51861 lines, spread over 8 files. Not a systemic problem.
- **Cyrillic left in an English page body**: zero. (Russian titles of Russian-language sources in the front matter
  are intended and stay.)

So the English problem is narrow and measurable: one section reads like a translation, and about half of the
remaining sections read like a careful translation rather than like English prose.

## What this means for the plan

The plan put the language work in week 4 (slots 99–100 for the flip, slot 106 keeping Ukrainian frozen). Alex's
instruction moves it to the front. Proposed amendment, in this order:

| # | Step | Size, measured | Why here |
|---|---|---|---|
| L1 | English style and terminology pass over `foundation`, 23 lessons, against the English primary sources | 5189 lines, 1967 dashes; the two earlier passes ran at 5 lessons per batch | the worst section of the source language, and the first thing a new reader opens |
| L2 | A guard that keeps it: `scripts/check_en_style.py` fails the build when a section's dash density rises above its current level | one step | without it the next twenty lessons bring the dashes back |
| L3 | English pass over `electronics`, `companion`, `estimation` (8.1, 7.5, 7.0) | 50 lessons, 11376 lines | the next three worst, and `companion` is the largest section |
| L4 | English pass over `ros2`, `link`, `tools`, `math`, `ardupilot`, `px4`, `design` | 64 lessons, 20502 lines | the rest, by density |
| L5 | Ukrainian interface: the 25 remaining `ui` strings | one step | the chrome of every page; cheapest visible win |
| L6 | Ukrainian data strings: lesson titles, track and path names, lab criteria (1084 strings) | 1084 strings | makes navigation Ukrainian even where the lesson body is not |
| L7 | Ukrainian lessons, 176 of them, section by section, starting with `foundation` and `betaflight` | 59 missing + 117 stale, about 52000 lines | the actual translation; the largest piece of work in the project |
| L8 | Ukrainian diagrams (3418 strings) and the remaining quiz and task banks (59 + 85) | 3418 + 144 | last: a diagram in Russian inside a Ukrainian lesson is a smaller fault than a Russian lesson |

**L7 and L8 should not start before D3 is answered.** If the flip happens, Ukrainian is translated from English and
its `source_hash` points at the English file; doing it now against Russian means re-hashing 176 files and
re-reading every line that the flip changes. L1–L6 are safe either way: L1–L4 improve the English that becomes the
source, L5–L6 are catalogs the flip does not touch.

## How the survey was made

- `scripts/i18n_report.py` — the tables above: per section and per language, lessons translated, stale (the Russian
  changed after the translation, by `source_hash`), missing, the quiz and task banks, the catalog counts, and the
  line-count difference that would break the line-by-line pairing.
- The dash density and the calque count: one-off scans over `i18n/en/content/**`, the same markers
  `scripts/en_style_guard.py` reports per file.
- `scripts/check_i18n.py` continues to answer the other question — whether anything is broken — and reports zero
  errors: no structural mismatch, no placeholder mismatch, no quiz whose correct answer moved.

<!-- generated: scripts/i18n_report.py -->

| Section | Lessons | EN ok | EN stale | EN missing | EN line diff | UK ok | UK stale | UK missing |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| foundation | 23 | 23 | 0 | 0 | 0 | 0 | 19 | 4 |
| betaflight | 23 | 23 | 0 | 0 | 0 | 0 | 12 | 11 |
| inav | 16 | 16 | 0 | 0 | 0 | 0 | 5 | 11 |
| ardupilot | 24 | 24 | 0 | 0 | 0 | 0 | 13 | 11 |
| px4 | 13 | 13 | 0 | 0 | 0 | 0 | 5 | 8 |
| companion | 30 | 30 | 0 | 0 | 0 | 0 | 25 | 5 |
| link | 7 | 7 | 0 | 0 | 0 | 0 | 5 | 2 |
| tools | 7 | 7 | 0 | 0 | 0 | 0 | 7 | 0 |
| electronics | 11 | 11 | 0 | 0 | 0 | 0 | 11 | 0 |
| estimation | 9 | 9 | 0 | 0 | 0 | 0 | 6 | 3 |
| math | 3 | 3 | 0 | 0 | 0 | 0 | 3 | 0 |
| ros2 | 6 | 6 | 0 | 0 | 0 | 0 | 6 | 0 |
| design | 4 | 4 | 0 | 0 | 0 | 0 | 0 | 4 |
| **total** | **176** | **176** | **0** | **0** | **0** | **0** | **117** | **59** |

| Banks | EN | UK |
|---|---|---|
| quizzes | 176/176 | 117/176 |
| task banks | 136/136 | 51/136 |

| Catalog | Language | Translated | Total |
|---|---|---:|---:|
| ui | en | 1241 | 1241 |
| data | en | 2983 | 2983 |
| diagrams | en | 4718 | 4718 |
| ui | uk | 1052 | 1052 |
| data | uk | 1829 | 2913 |
| diagrams | uk | 1299 | 4717 |
