# English sampling of the ten unpassed sections (8 December 2026)

Queue row after the weekly review: decide by reading, not by dash density, how much of the English work in the ten
sections without a style pass is real. A fresh reader graded two lessons per section, drawn at random with a fixed
seed (`random.seed(20261208)` over `data/content-manifest.json`), reading at least the theory, the practice and the
self-check of each against `docs/EN-STYLE.md`, and the Russian where meaning was in doubt.

Grades: 5 = reads as written by a native technical author; 4 = occasional awkward phrasing, nothing a reader trips
on; 3 = noticeably translated; 2 = frequently unidiomatic; 1 = machine-like.

| Section | Lessons | Sampled | Grades | Mean | Dash density | Recommendation |
|---|---:|---|---|---:|---:|---|
| ros2 | 6 | ros2-app-arch, ros2-nav | 4.5, 4.5 | 4.5 | 6.4 | fine |
| ardupilot | 24 | ap-aux-tune, ap-sitl | 4, 4.5 | 4.25 | 4.5 | fine (borderline) |
| tools | 7 | ctl-signals, tools-overview | 4, 4.5 | 4.25 | 7.4 | fine (borderline) |
| electronics | 11 | el-dronecan, el-peripherals | 4.5, 4 | 4.25 | 6.7 | fine (borderline) |
| px4 | 13 | px4-intro, px4-rc-tuning | 4, 4 | 4.0 | 3.4 | light pass |
| link | 7 | link-edgetx, link-vtx | 4.5, 3.5 | 4.0 | 4.2 | light pass; link-vtx full |
| estimation | 9 | est-alt-sources, est-gnss | 4, 4 | 4.0 | 6.0 | light pass |
| math | 3 | math-ode-dyn, math-prob-est | 4, 4 | 4.0 | 5.1 | light pass |
| design | 4 | aero-stability, des-sizing | 4, 4 | 4.0 | 6.1 | light pass |
| companion | 30 | mav-sdk, per-vision-pipeline | 4, 3 | 3.5 | 6.7 | light pass; per-vision-pipeline full |

**What this settles.**

- **No section needs a full pass as a whole.** All 20 lessons graded 3 or above, 18 of them 4 or above. Expected
  size: a full pass for about 10–15 of the 114 lessons (most likely in `companion`), a light pass for the rest.
  With two lessons per section the order between sections and the full-pass count are low-confidence; that no
  section is broadly at 2–3 is fairly confident.
- **Dash density does not rank prose.** `tools` has the most dashes and reads near the top; `px4` has the fewest
  and is average. Most of the dashes in these sections sit in the lab-card rows, which follow one template in every
  section. So the planned L3/L4 order "by density" is dropped.
- **Most of what is left is course-wide and mechanical**, and goes in one sweep rather than section by section:
  1. the "Place in the system" block: one heading and one pair of labels (now "Receives/Provides", "Takes in /
     Hands off", "Takes in / Puts out" and a non-idiomatic "Hands on" by section);
  2. one spelling: the body text is US English and the lab cards are British (centre, behaviour, analyser,
     practise, labelled, metres, take-off) — the cards follow the body;
  3. "cure / is cured by / is treated with" for fixes → "fix", "remedy";
  4. terms: ArduPilot's "batch sampling" (not "batch logging"), one spelling of I2C;
  5. self-check paragraphs of 100+ words in one sentence split into lists;
  6. verbless fragments ("Here: …", "Rule: if in doubt, a …"), stacked colons, nested parentheses.
- **«паспорт»** is "passport" in 13 places over 6 files of these sections, "datasheet" once (wrong: it is the
  student's own measurement) and "logbook" once — the open decision T-07 in `docs/audit/TERMS.md` gets worse the
  longer it waits.

**Meaning problems found and fixed in this run** (English only): `ros2-app-arch` "the mission does not abort in an
emergency" (the Russian: the mission is not aborted at all), twice; `est-gnss` "a spread in place of a meter or two"
(the Russian: the scatter while stationary), twice; `est-alt-sources` "Checking it, the OSD warnings … are covered"
(a list turned into a dangling participle). No numbers, conditions or safety wording were lost in the sample.

The full report, with three worst sentences per lesson and their rewrites, was the reviewer's hand-back of this run;
the rewrites are applied when each section's light pass reaches them.

## After the sampling (8 December)

- **Full passes done:** `link-vtx` and `per-vision-pipeline` (`a70abba`), independently checked against the Russian:
  no number, identifier or safety condition changed; one merged pair of checks split back ("compare in MHz *and*
  check against the field's table"), a double colon and a list ambiguity the pass had introduced removed, and 16
  further sentences recast from the reviewer's list.
- **The `companion` sub-families the sample missed were screened** (comp-*, emb-*, eng-*, fw-reading; 11 lessons):
  all graded 4–4.5, none a full-pass candidate. So the full-pass estimate drops from 10–15 lessons to the two
  already done, plus whatever the light passes turn up; everything else is light-pass work.
