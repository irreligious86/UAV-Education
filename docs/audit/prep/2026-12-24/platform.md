# 5. Platform, tests, CI (tree d6b37a11, checked 24 Dec 2026, 19:10–19:40 UTC)

> Prep note of 24 December 2026 for the steps of `docs/PLAN.md`. Leads, not verdicts: CONFIRMED was seen in the source or run,
> SUSPECT was not. Open the cited line before you edit. Line numbers are of `d6b37a11`. Groupings and effort figures inside are
> superseded by the plan. Four lessons listed here as unaudited are done and wait in `four-audits.patch`: `bf-rates-rc`,
> `link-digital-video`, `link-telemetry-radios`, `per-fpv-footage`.

No dangerous error live on the site was found in this area. Closest: A-506 (`examples/ros2-skeleton`) sends body-frame
velocity into world-frame topics and never releases control. The lesson says SITL only, so it is not a live hazard, but do not
let anyone run it on a real aircraft before P9.

Marks: CONFIRMED = run or read here. SUSPECT = inferred, not run.
Counts are for d6b37a11, not for `main` (b53300a9), which lacks the train.

## 1. Tests — CONFIRMED (run in a standalone copy, Python 3.13, Node 22)

| What | Result |
|---|---|
| `python3 scripts/publish.py` | rc 0 in 41 s, tree unchanged after it (the build is in sync) |
| `pytest tests/py` | 151 tests, 22 s, all pass once the submodule is initialised. Slowest: `test_i18n_extract::test_dry_run_writes_nothing` 11 s |
| `node --test tests/js/*.test.js` | 124 pass, 1 s |
| example suites | 24 of 25 suites have no failure; `px4-log-report` could not load (`pyulog` absent here, CI installs it). Skips here: `lua-protection` and 1 in `tx16s-companion` (no `lupa` or toolchain), 6 in `bf-*` (need firmware trees, CI clones them) |
| `examples/sitl-pymavlink/test_check_lab_log.py` | pass |
| `tests/e2e`, `supabase/tests`, `tests/sitl` | not run here (no Chromium; Postgres and SITL not started). Green in CI |

- **Trap for a cold session:** without `git submodule update --init`, 1 Python and 1 JS test fail (`ground-control.css` missing). In a `git worktree` that command writes into the shared `.git/config`; use a real clone.
- `scripts/build_site.py`: Python warns "invalid escape sequence" (`\/`, `\.`) in the `sw = f"""…"""` template that starts at line 2582. The regexes sit at about lines 2618, 2633 and 2640. Harmless today, an error in a future Python. Fix: double the backslashes there; `sw.js` must stay byte-identical.
- **Examples with Python and no test at all:** `ap-vtol-modes/vtol_lab.py`, `elrs-uid/uid_lab.py`, `nav-vtrn/` (3 scripts), `sitl-nav-labs/` (16 `.py`), `ros2-skeleton/` (2). They only get `compileall`. `ab-update`, `capstone`, `store-forward`, `yolo-intro` are tested from `tests/py`.

## 2. CI — CONFIRMED from the API

- `content-ci`, latest 300 of 546 runs since 22 Dec (these cover 23 Dec 07:20 – 24 Dec 19:09): median **7.0 min**, max 12.2. 4 failures, all "Built site must be committed in sync".
- Job `validate-and-build` median 423 s, `database-access-rules` 37 s (25 PR runs). One step dominates: **account UI end-to-end, 282 s = 67 %**. In 4 logs: Chromium install 13–28 s, twelve e2e scripts run one after another about 4 min 3 s, of which `responsive.e2e.js` about 70 s. So caching Playwright (the A-023 idea) saves only about 20 s; parallel or skipped e2e saves minutes.
- `ci.yml` has no path filter: every PR runs everything. Of 90 merges to `main` since 22 Dec 19:00 UTC, **64 touched no UI code, script, test, or database file** (only content and generated pages); 1 was docs-only.
- **Do not use `paths:` on the workflow:** the check is required on `main`, and a skipped workflow leaves it pending (SUSPECT for this repo: branch-protection settings are not readable from here). Skip the step, not the workflow.
- `field-sitl.yml`: 16 runs in all, exactly **one 429**: run 51625827977 attempt 1, job 159572708799, `curl: (22) … error: 429` in "ArduCopter SITL (published binary)", passed on re-run. The step makes two downloads (`firmware.ardupilot.org`, `raw.githubusercontent.com`) and `curl -s` does not name which one refused. Other failures: 51619094699 was a real mismatch (`setup-scratch`, lesson lines not printed by the script), 47503372971 (5 Dec) was connection refused on start.
  Smallest fix: `curl -fsSL --retry 5 --retry-delay 10 --retry-all-errors` on the 4 curl lines. Also pin `copter.parm` to a release tag instead of `master`: today it moves under a stable binary.
- `ros2-image.yml`: no failure in the last 8 runs, 12 min. `links.yml`: weekly; issue #1 open since 21 Dec with 23 dead URLs, at least 12 of them old `raw.githubusercontent.com/betaflight/betaflight.com/master/docs/wiki/…` paths.

## 3. Merge friction — CONFIRMED by replaying merges with `git merge-tree`

| Period | Merges | With conflict | Files |
|---|--:|--:|---|
| 22 Dec → #210 | 241 | 148 | `sw.js` 147, `search.json` 27 per language, `docs/activity` 18, `curriculum.html` 9, `headings.json` 5 |
| after #210, both sides contain it | 37 | 21 | **`docs/audit/REGISTER.md` 17**, `sw.js` 6, `files/uav-course-files.zip` 2, pages of the same lesson 2, source texts 1–2 |

- #210 works. All 6 remaining `sw.js` conflicts are entries of lessons edited on **both** sides; a rebuild solves them. No conflict now in `curriculum.html`, `search.json` or `headings.json`.
- The register is the one remaining systematic conflict: every branch appends at the same two places (end of Findings, end of Audit log).
- **With one step per 3 hours, one PR at a time, nearly all of this disappears by itself.** It comes back only if PRs wait open for the owner's word. So do the cheap fix (P2) and no more.

Still generated and committed: **91 MB of 133 MB, 3261 of 5709 files** (`uk/` 28.8, `en/` 23.2, `m/` 18.8, `assets/diagrams`, `api/` 3.3, `pages/` 2.2, `files/` 1.9). In the merges after #210, generated output is roughly 45 % of changed lines and 60 % of changed files (some PRs landed as one merge, so this is approximate).

| Conflict | Smallest change | Touches | Risk for production |
|---|---|---|---|
| REGISTER.md | new `.gitattributes` with `docs/audit/REGISTER.md merge=union` | 1 line; no script | none, `docs/` is not part of the page build. Replayed on 16 of the 17 conflicts: 0 duplicate ids, 15 give exactly the hand-merged rows. In the 16th, 14 rows were missing from the hand merge; all 14 are in the tree now, so nothing is lost. Limit: if both sides change the **same** row, both versions stay; `audit_status.py` then fails with "duplicate id". SUSPECT: GitHub's own merge button may ignore the attribute; a local merge honours it |
| alternative | `docs/audit/findings/*.md`, one file per batch | `audit_status.py` (`REG`, `table()`), links in PLAN and CONTRIBUTING | none, but more work; only if union proves not enough |
| `sw.js`, zip, same-lesson pages | `scripts/merge_main.py`, about 30 lines: merge `origin/main`; stop if a source file conflicts; otherwise take either side of generated paths, run `publish.py`, commit | new script + 1 test; the list of generated paths is already in `ci.yml`, "Built site must be committed in sync" | none, CI still compares with a fresh build |
| all generated output | build at deploy: `promote.yml` builds and pushes a built tree to `production`; pages leave `main` | `promote.yml` (its fast-forward and ancestor logic no longer fits), the `ci.yml` sync step, about 6 tests that read built pages, `.gitignore`, `CONTRIBUTING.md`, `ARCHITECTURE.md`, `DEPLOY-VPS.md` | **high.** `tools/vps/update-site.sh` already does `fetch --depth 1` + `reset --hard`, so the server would cope, but its fallback to `main` would serve a site with no pages. GitHub Pages serves `main` as is and the forwarder lives in the built pages, so old Pages links would break. **After the tag, not before** (this is D2 / A-022) |

## 4. Repository size — CONFIRMED

- Pack 160 MiB (the register says 248 MB), working tree 141 MB without `.git`. Largest files: `api/v1/search.json` 2.4 MB (ru, uk), 1.6 (en); `pages/fails.html` about 1 MB per language; `files/uav-course-files.zip` 1.0.
- 173 branches on origin. **155 can be deleted**: the tip is exactly the head of a merged PR and no PR is open. List: `merged-branches.txt`. Nothing was deleted; it needs the owner's word (PLAN section 7 still says "about 79").
- Look before deleting: `a037-test`, `audit/explain-w2-1` (0 commits ahead of `main`); `claude/inline-lists-b3`, `claude/project-thread-008m56`, `-yp2su4`, `-a8t16d` (closed PRs), `-dcmc7s`, `el-bench-power` (1 commit, no PR).
- Keep: `main`, `production`, `activity`, `fix-emi-vtx-notes` (PLAN Q3), `mobile-long-words` (PLAN Q9), 5 open-PR branches.

## 5. 320 px overflow

- **Not measured: no Chromium or Firefox here** (Playwright is installed without a browser, downloads are off; the remote browser cannot go below 500 px).
- CI has `tests/e2e/responsive.e2e.js`: **360**, 768, 1280 px × 18 pages × 2 themes. There is no 320 px check anywhere.
- Last measurement (17 Dec, before the redesign #85): 44 of 991 pages. They are 11 pages × 4 trees: lessons `bf-gps-setup`, `ctl-allocation`, `fw-reading`, `inav-osd-hd`, `mav-protocol`, `mav-services`, `payload-gimbal`, `px4-setup-vtol`, `ros2-from-ros1`; pages `compare`, `prerequisites`.
- Branch `mobile-long-words` (1 commit, 1017 behind) has three CSS rules. `assets/site.css` still has no `overflow-wrap` on `.site-main`, so SUSPECT the 11 pages still overflow. Copy the rules by hand; do not merge the branch.

## 6. List markers in light themes — CONFIRMED by token values, fine

`assets/site.css:662` colours markers with `var(--sec)`. Contrast on surfaces 000 and 100 is at least 4.5:1 in every theme (`check_contrast.py`, 0 failures). On `--gc-surface-200`, theme `daylight` drops to **4.08:1** (`link`, `tools`, `math`); `soft-light` 4.60. That passes the 3:1 rule for graphics and misses 4.5:1 only for step numbers in a list inside a surface-200 box. No step needed; close the note.

## 7. Stale quiz hash `bf-modes-osd` — CONFIRMED, texts match

`check_i18n`: "banks current 337/338 (+1 stale)" for ru and uk; stamped `c96197ed1103`. I compared all 9 questions, options, answers and explanations in en, ru, uk: same meaning, same answer index. Fix, tested in the copy (338/338, two lines changed, no page rebuilt):
```
python3 scripts/stamp_bank_hash.py ru content/quiz/bf-modes-osd.json
python3 scripts/stamp_bank_hash.py uk i18n/uk/content/quiz/bf-modes-osd.json
python3 scripts/publish.py
```
The other half of PLAN Q1, `comp-field-updates`, is already current (modules 191/191).

## 8. Gates and old register rows

| Item | State |
|---|---|
| Deploy gate, backups, second administrator, phone test | the repository side works (`production` follows `main`); the rest is the owner's hour on the server, `docs/DEPLOY-VPS.md` |
| A-003 badges | **done** (`tests/py/test_earned_badges.py`) → close |
| A-005 export and reminder | **done** (`tests/js/backup.test.js`, `tests/e2e/backup.e2e.js`) → close. It counts as an open medium, so this also helps readiness criterion 3 |
| A-027 README vs directives | **done**: directives are in `archive/plans-2026-12/`, README calls them archive → close |
| A-028 duplicate docs | half: `archive/stubs/` (9 files) and eight `docs/COURSE-PLAN*.md` remain. `COURSE-PLAN.md` points to PLAN as current → `accepted (history)`, or move stages 2–6 to `archive/` and fix the 15 referring files outside docs/COURSE-PLAN* |
| A-024 dead links | true by design; the live work is the 23 URLs in issue #1 (P5) |
| A-023 CI split | still true; replace its fix text with P3 |
| A-042 redirect list | still true: `tools/vps/backend/install-backend.sh:113`. The repo edit is one line, but the **server's** env file must be changed by the owner too |

For the closed rows `audit_status.py` wants a commit hash in the status (`fixed <sha>`).

## 9. Spaced review: what exists and the split

Exists: quiz banks (stable order), `UAVControlTest.spread()` (no two neighbours from one lesson), a page pattern (`control-page.js`), export/import, account sync. The contract is already in `ARCHITECTURE.md` (`getReview`, `setReview`), the design in `docs/proposals/interactivity.md` §1 and §2.1. **No code yet.**

**Trap:** unknown keys are dropped in two places: `progress-store.js` `_read()` (lines 64–77) and `account.js` `norm()` / `merge()` (125–187). If the page ships before both know `review`, the first sync wipes a signed-in student's schedule. `<uav-quiz>` keeps only the best score, not per-question answers, so the schedule has to start from the review page itself.

| Step | Content | Done when |
|---|---|---|
| R1 | `assets/review.js`: pure scheduler (1, 3, 7, 16, 35 days) and picker of 10 | `tests/js/review.test.js`: right moves up, wrong goes to box 1, no neighbours from one lesson, changed fingerprint resets |
| R2 | English-question fingerprints per bank in `grading.json` (`grading_meta`, `build_site.py:2322`) | test: same list in 3 languages; an edit to an English question changes one entry |
| R3 | store + merge + optional shape migration (`progress_shape` allows unknown keys today, so nothing blocks) | merge, export and import tests keep `review`; `supabase/tests` green |
| R4 | `pages/review.html`, 3 languages | e2e: a wrong answer comes back tomorrow; added to `responsive.e2e.js` |
| R5 | home card "N due" | shown only when N > 0; e2e |

Owner's word is needed (platform). PLAN Q15 puts it after the tag; keep it there.

## 10. Lesson versioning (audit of 16 Dec, §5)

The rule starts **on the day of the tag**, and every lesson is version 1 from it. So no code is needed before the tag: a missing `version` can simply mean 1.
- **Before the tag:** one sentence in `CONTRIBUTING.md` defining minor and major. Optional.
- **After:** V1 `version`/`updated` front matter + validator (a major bump needs a delta quiz); V2 progress rows store the version passed (same two traps as section 9); V3 badge and "passed version N"; V4 delta quiz `content/quiz/<id>.v<N>.json` + grading; V5 reference-article kind, never graded. One PR each. V2 before the first major bump.
- The only tag today is `UAV-Education/pre-relise`.

## 11. Open code findings

| ID | Smallest fix | Files | Test | Size |
|---|---|---|---|---|
| A-407 | text only. CONFIRMED against Betaflight 2025.12.5 (`gyro.c:434`, `gyro_filter_impl.c:49–72`): LPF2 → RPM → static notches → LPF1 → dynamic notch | `assets/widgets/filter-response.js:4,35,54`; the hint is also the **key** in `i18n/en/ui.json:180` and `i18n/uk/ui.json:181`, so change key and value | `check_i18n` ui 1461/1461; rebuild | S, 20 min |
| A-506 | The README promises 5 files that do not exist and the code has real bugs. (a) S: correct the README tree and commands. (b) M: rotate body → ENU (MAVROS) and body → NED (PX4) with yaw; `release()` really sets BRAKE (ArduCopter) or Hold (PX4), and the timer stops publishing; add `package.xml`, `setup.py`, launch. Pure frame helpers exist in `examples/ros2-docker/ws/src/uav_ros2_labs/uav_ros2_labs/frames.py` | `examples/ros2-skeleton/*`, `per-tracking` ×3, `files/ros2-skeleton.zip` | plain pytest on rotation and the release state machine, no ROS needed; add to `ci.yml` | (b) M; split in two PRs |
| A-461 | `process_stand.py` cannot read the firmware log (`ms,thr,…` vs `t_s,thr,…`). Add a short converter script that also cuts the ramps out of `thr` | new `examples/thrust-stand/`, lesson ×3 | round trip: generator data → firmware format → converter → same k and g/W table | M |
| A-462 | sender/logger `stand_run.py` (repeats the command at ≥ 5 Hz, writes CSV, disarms on exit). Drop the claim of a reproducible PC check, or ship the stubs separately | same directory, lesson item texts ×3 | fake serial port: cadence ≥ 5 Hz, disarm on Ctrl-C and on `#TRIP`. **Drives a real motor: separate reviewer and owner's word** | M |
| A-431 | Steps 3–4: exact MAVProxy commands, `sysid_from_log.py` (reads `RATE.ROut`, `RATE.R`, resamples, calls `identify`), captured output | `ctl-sysid` ×3, new `examples/ctl-sysid/` | synthetic log fixture; plus one real SITL run | M; needs SITL (the binary may be blocked in a cloud session, then use `field-sitl.yml`) |

## Proposed steps (each = one session, one PR)

S under 1 h, M 1–3 h of agent time. "Word" = platform or safety code: needs the owner's "влей".

| # | Step | Done when | Size | Word |
|---|---|---|---|---|
| P1 | Stamp quiz `bf-modes-osd`; close A-003, A-005, A-027; A-028 accepted with a reason; correct PLAN Q1, Q7, the branch count | `check_i18n` 338/338 for ru and uk; `audit_status.py` 0 errors and no `planned` row left for these ids | S | no |
| P2 | `.gitattributes`, `merge=union` for the register; one line in CONTRIBUTING | two test branches that each append a row merge locally with 0 conflicts, `audit_status.py` 0 errors | S | yes |
| P3 | Faster CI: on `pull_request`, skip the e2e step when no `assets/` (without `diagrams`, `img`, `i18n`), `scripts/`, `tests/`, `supabase/`, `lib/` or workflow file changed; on push to `main` always run it | a content-only PR is under 4 min (now 7); the push run on `main` still shows the e2e step, so the production gate is unchanged | S | yes |
| P4 | `field-sitl.yml`: curl retries, `copter.parm` pinned to a release tag; fix the escape warnings in `build_site.py` | `python3 -W error -m py_compile scripts/build_site.py` passes, `sw.js` unchanged, `field-sitl` green | S | yes |
| P5 | 23 dead links of issue #1, in 3 languages | `check_external_links.py` in CI (`workflow_dispatch`) reports 0 dead | M | no |
| P6 | A-407 widget hint | ui 1461/1461, hint shows LPF2 → RPM → LPF1 → dynamic notch in 3 languages | S | yes |
| P7 | 320 px guard: add 320 to `SIZES` and the 11 known pages to `PAGES` in `responsive.e2e.js`; port the 3 CSS rules | e2e green at 320 px. It can only be seen in CI; expect 2–3 pushes | M | yes |
| P8 | Full 320 px sweep of all lesson pages, one manual CI run | 0 pages overflow; branch `mobile-long-words` deleted | S–M | yes |
| P9 | A-506 (a) + frame rotation with tests | pytest for yaw 0, 90, 180° in both adapters; README lists only files that exist | M | yes |
| P10 | A-506: release to BRAKE/Hold, stop publishing, package files | state-machine test: no setpoint after release; row A-506 fixed | M | yes |
| P11 | A-461 converter + `examples/thrust-stand/` | round-trip test green; lesson ×3 names the command | M | yes |
| P12 | A-462 sender/logger | cadence and disarm tests; separate review | M | yes |
| P13 | A-431 script + fixture test | K, T, τ from the fixture within 10 % | M | yes |
| P14 | A-431 SITL run, captured output in lesson ×3 | output from a real run pasted, run id in the register | M | no |
| P15 | Tests for untested examples: `elrs-uid`, `ap-vtol-modes`, `nav-vtrn/vtrn_lab.py` (pure parts) | 3 suites in `ci.yml` | M | yes |
| P16 | A-042: repo line 113 + the exact server command for the owner | grep finds no `github.io` in the allow list; the owner pastes the server line | S | yes |
| P17 | Delete the 155 merged branches (list file; re-check each sha) | 18 or fewer old branches left | S | yes |
| O1 | **Owner**, one sitting on the server: check the gate, run `install-upkeep.sh`, copy a dump off the server, second admin, phone sign-up + invite + reset. An agent prepares one page of commands first | five results recorded in PLAN section 7 | 1 h of his time | — |

Before the tag: P1, P5, P7, P8, P9–P14 (open mediums A-506, A-461, A-462, A-431 block criterion 3), O1. Useful early because they make every later step cheaper: P1–P4.
After the tag: R1–R5, V1–V5, build at deploy (D2), P15, P17 any time.
