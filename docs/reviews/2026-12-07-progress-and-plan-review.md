# Progress and plan review, 7 December 2026

The first weekly plan review (Alex, 7 December: once a week, in the night from Sunday to Monday Kyiv
time, before the midnight audit's own report). A Fable agent read the plan, the reports, the audit
register, the language survey and the terminology list, and proposed a revised plan. This file is my
checked version of that: every number below I either verified myself or marked unverified, and where I
disagree with the agent I say so. Reviewed at `acc9bd1`; the fixes of queue row 3 landed in `8eedc73`
while this was being written.

## What I verified myself

| Claim | Verified |
|---|---|
| Every checker green, 0 errors; 57 Python tests pass | yes, ran both this run |
| `labs: 176/176`, `audit coverage: 19/176 lessons` | yes, `publish.py` prints both |
| Slots 58 and 59 are committed (`91e3705`, `c816db5`) but still `[ ]` in `DEV-PLAN-4W.md` L241–242 | yes — ticked in this run |
| `i18n/uk/ui.json` holds 1052 keys against 1241 in `i18n/en/ui.json` | yes: 189 keys are absent from the Ukrainian catalog, not empty in it |
| The build prints `/uk/: … interface strings missing 20` beside `check_i18n`'s `ui 1052/1052` | yes, two different measures in the same run |
| `i18n/uk/data.json` holds 2913 keys, 1084 of them empty; English has 2983 | yes: 1084 empty **plus** 70 absent |
| `signupOpen: true` in `assets/backend-config.js` since 7 December | yes |
| `LANGUAGES.md` is stale: `foundation` 24.6 (now 0.6), uk diagrams 1299 (now 1705), "1027/1052" against "1052/1052" in its own table | yes |
| `CONTRIBUTING.md` L29 still says Ukrainian "is frozen"; `docs/I18N.md` opens "written in Russian (the source language)" | yes |
| `DEV-PLAN-4W.md` D4 default is "accounts stay disabled" while accounts are live; D5 was due at slot 53, which is done | yes |
| Slot 97 says "deploy to Pages … switch the Pages source" while the same file's correction says Pages only forwards and the VPS pulls | yes |
| The re-plan after L1 part 4 was skipped: queue row 1 was work already committed in `4cd6966`, and the log's top entry was still part 3 | yes |

**Not verified, and recorded as unverified:** the live server; the CI history before this run (the red
episode is taken from `9a097ca` and register A-106); anything before 5 December (the agent's clone was
shallow). The agent measured `.git` at 69 MB and the tree at 108 MB against the plan's "248 MB"; here
`.git` is 73 MB and the tree 108 MB, of which `m/` 15 MB, `en/` 19 MB and `uk/` 21 MB — so the plan's
figure is out of date, and the generated trees are 55 MB of the 108 MB.

## Where the project stands

Slots 1–25, 27–28, 29–41, 47–54, 57, 58, 59 are done; 26 is open on six dead links and two sources
that need fetches Alex approves; 60–112 are not started, with 99, 100 and 106 superseded and 71 merged
into 68. Measured cadence: slots 1–59 between 3 December 19:20 and 7 December 17:17 UTC, about fifteen
plan steps a day alongside Alex's own requests.

**The dated calendar in the slot tables is dead.** At the measured rate the fifty-odd remaining
original slots are about three and a half days of work, not the twenty-four days the dates allot.
Throughput is not the constraint. The constraints are Alex's decisions, checking, and the Ukrainian
work, which is larger than the whole remaining original plan.

**Where reports ran ahead of the facts** — three places, and all three are mine to fix:

1. **"English reads as English"** rests on a dash count. The L1 diff over 23 lessons is +934 −926,
   mostly a dash replaced by a comma, "and" or "that is"; the agent found "This is the very 'hover
   throttle'" and "enable it from the starting value" still standing in `f-mechanics.md`, and read an
   unpassed lesson (`eng-systems`, 6.7 per 100) that is already good English. So the metric ranks
   punctuation, not prose. `check_en_style` is still worth keeping as a floor, but it must stop being
   quoted as a quality measure.
2. **"The Ukrainian interface is complete"** was measured against a catalog 189 keys short.
3. **"All modules audited"** (brief §9, first acceptance criterion) stands at 19 of 176.

**English is the source only in policy.** Every English lesson carries `source: content/…` and a hash
of the Russian file; all 176 are line-for-line the same length as the Russian; editing Russian marks
English stale and never the reverse; the three catalogs are keyed by Russian strings; heading ids are
transliterated Russian; `build_site.py` has 399 lines with Cyrillic. That is the real state, and D3 is
the decision that changes it.

## Risks, most likely to hurt first

1. **`main` is production, with no gate.** The VPS pulls every ten minutes and does not wait for CI;
   new migrations run as database superuser automatically. Today CI was red for twelve runs unnoticed,
   and migration 0014 went live before its independent check found three broken deletions and a
   `psql -c` injection (both fixed in 0015). The dumps sit on the same disk as the database, there is
   one superadmin, and sign-up is open.
2. **Work outruns checking.** 47 commits today. Every independent check so far has found real errors.
   The whole `foundation` English pass is published unchecked, and the re-plan rule was skipped once.
3. **Ukrainian volume.** 51,517 lines with no measured translation rate and no native reader named.
   Stale Ukrainian pages also share only `h2` ids with the source, so a Ukrainian reader's notes under
   sub-headings move when a lesson is refreshed.
4. **A-037 is still open with sign-up open:** until `refresh-web.sh` runs, one person guessing
   passwords can use up the login limit for everyone. *Closed 8 December: `refresh-web.sh` ran, Auth now limits per visitor.*
5. **Self-assessment.** Quizzes are graded in the browser and the answers ship with the page, so
   "final exam" and "ПОДТВЕРЖДЕНО" promise more than they deliver until D6.
6. **Generated site in git**: 55 MB of the 108 MB tree, and each Ukrainian batch rewrites its pages.
7. **Image licensing.** The three hero masks derive from CC BY-SA photographs while `README` licenses
   the project CC BY-NC-SA. A BY-SA derivative cannot be relicensed NC. This needs D1 before more
   images are made, and it is the one finding that stops an in-flight workstream.

## Where I disagree with the agent

- **"P8 is done in fact."** No. Its own row requires sign-up, confirmation mail and password reset
  tested end to end on the live site, and only Alex can do that. `signupOpen: true` is one line of it.
  The row stays `[ ]`, with a note of what is already done.
- **"D3 decides whether Ukrainian is done once or twice" is overstated.** I accept this: English and
  Russian are line-paired, so a Ukrainian file hashed against Russian can be re-pointed at English by
  a script. L7 needs D7, not D3. The queue is changed accordingly.
- **Order of the audit against the translation.** The agent would run the lesson audit (brief §7)
  section by section *ahead* of the big Ukrainian pass, because a fact corrected after translation
  costs three files instead of two. I think it is right on the arithmetic, and it cuts against Alex's
  "languages first", so it goes to Alex rather than into the plan.
- **"Slot 106's invalid quiz is moot."** Not shown: `check_i18n` reporting 0 errors says nothing about
  a quiz whose answer is wrong. Slot 106 stays superseded for its original reason, not this one.

## The revised plan

The weekly calendar is replaced by an ordered queue with sizes, in `docs/NEXT-STEPS.md`. In outline,
with sizes in hourly steps:

| # | Step | Size | Needs Alex |
|---|---|---|---|
| 1 | Make the documents true (ticks, stale rules, `LANGUAGES.md`, register statuses) | 1 | no |
| 2 | Gate production: the VPS deploys only a commit CI has passed; a migration is pushed only after its check | 1–2 | yes, one server command |
| 3 | L1 check: fresh read of the 23 `foundation` lessons against the Russian | 2 | no |
| 4 | Ukrainian catalogs made honest: the 189 interface and 70 data keys added and the interface ones translated | 1 | no |
| 5 | English sampling: a fresh reader grades two lessons from each unpassed section on prose, not dashes | 1 | no |
| 6 | English passes only where the sampling fails | 0–25, expected under 10 | scope |
| 7 | L6: the 1084 empty Ukrainian data strings | 4–5 + 1 check | D7 |
| 8 | L7 pilot: `math` and `design`, to measure the translation rate | 3 | D7 |
| 9 | Flip dry run in a worktree with a frozen heading-id map (slot 99), not pushed | 2 | no to run, D3 to apply |
| 10 | L7: the other 169 lessons, section by section with a check each | about 50, revise after the pilot | D7 |
| 11 | L8: 3129 diagram strings, 59 quizzes, 85 task banks | 12–17 | D7 |
| 12 | Slots 60–65, then 66–84 as shrunk by `GAPS.md` | about 22 | no |
| 13 | Audit of the 157 unaudited lessons against brief §7 | about 50 full, or 6 for a 20-lesson sample | scope |
| 14 | Platform slots 85–98, 101–105, 107, 110–112 | about 20 | D1, D2 |

About 170–230 hourly steps in all, eleven to fifteen days at the measured cadence — which fits before
31 December only if the decisions arrive this week.

## For Alex

- **D7** — unfreeze Ukrainian. Everything from queue row 7 down waits on it.
- **D3**, split three ways, because the agent is right that it is three decisions: which language sits
  at the root URL (cheap, visible, breaks every link friends already hold); which files are the build
  source (expensive, invisible to visitors); and which way staleness points (cheap, and gives "English
  is the source" in practice without moving a file).
- **D2 as a production gate** — one command on the server, and the biggest risk closed.
- **D6** — private exam items.
- **D1 together with the image licence**: the hero masks are BY-SA derivatives under an NC project
  licence. Until this is settled, no more lesson images.
- **Audit scope**: all 157 unaudited lessons, or a 20-lesson sample.
- **Whether the lesson images continue at all** — they are an unplanned workstream, 3 of 176 so far,
  each needing Alex's approval and his computer.
- **Off-site backups and a second administrator.**
- **Order**: the lesson audit before the big Ukrainian pass, or languages first as asked.
