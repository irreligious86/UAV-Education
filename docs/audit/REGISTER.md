# Audit register

One row per finding. Every claim from the external reviews in `docs/reviews/2026-12-03/` is entered
with a verdict, and every later check adds its findings here (plan rule 7, `docs/DEV-PLAN-4W.md`).
`python3 scripts/audit_status.py` validates the tables and prints the summary.

**Severity** (brief, section 7): `critical` dangerous or fundamentally wrong advice · `high` significant
technical error · `medium` incompleteness or an incorrect simplification · `low` editorial or interface.

**Status**: `open` confirmed, not fixed · `planned` confirmed, scheduled in the plan (slot or queue item named) ·
`fixed` (commit named) · `rejected` the claim does not hold (evidence named) · `outdated` was true, is no
longer · `decision` needs Alex (D-number in the plan) · `accepted` true, kept on purpose (reason named).

**Module** is a lesson id, or `site`, `repo`, `ci`, `docs`, `platform` for things outside lessons.

**Source** of the finding: R1 site landing review, R2 audit brief, R3 repository review A,
R4 repository review B (all in `docs/reviews/2026-12-03/`), or `slot N` for a finding made by a plan step.

## Findings

| ID | Module | Fragment | Type | Severity | Source | Verdict and evidence | Fix | Status |
|---|---|---|---|---|---|---|---|---|
| A-001 | site | Home card «Инженерный путь: 5 треков» | counter | low | R1, R2 4.1 | Confirmed: hard-coded string, `data/curriculum.json` has 9 tracks | count computed from data, test `tests/py/test_counters.py` | fixed 90fb4ede |
| A-002 | site | Path step counts 44/20/54/19 on home vs 60/35/87/53 inside | counter | low | R2 4.1 | Stale numbers: all 235 path steps are published and both pages show 60/35/87/53. Latent cause confirmed: `app.js` counted only published steps for «шаг i из n» | one `path_step_count()`; app.js gets every step with a published flag | fixed 90fb4ede |
| A-003 | site | «ПРОЙДЕН / СДАН» shown before any progress | interface | low | R1 | Partly: badges are in static HTML with `hidden`, so a person never sees them, but a text reader or scraper does | render badges only when earned | planned slot 92 |
| A-004 | site | `/#/fails` returned PERMISSION_DENIED | interface | low | R1 | Rejected: the site has no hash routing; the page is `pages/fails.html` and loads. The error came from the reviewer's tool | — | rejected |
| A-005 | platform | Progress lives only in this browser, no export | platform | medium | R1, R2 6 | Outdated: progress page has export, import and reset (`assets/progress-page.js`); accounts with server progress are being deployed (`docs/DEPLOY-VPS.md`) | round-trip test and a backup reminder | planned slot 91 |
| A-006 | platform | No external review: quizzes, tasks and projects are self-graded | method | medium | R1, R2 3.1 | Confirmed, by design (Alex, 2026-11-18: pure self-study). Graders exist for some labs only | lab standard with pass criteria, statuses studied/performed/verified/credited, rubrics usable by a peer or instructor | planned slots 29–52 |
| A-007 | site | Operator track mixes EdgeTX Lua widgets, digital video and field topics with ports and failsafe | method | medium | R1 | Partly: `tx-lua-widgets`, `link-digital-video`, `per-fpv-footage` sit in the same 21-module track as `bf-ports`, `bf-failsafe`. Order is safety-first (failsafe is step 6) but optional topics are not marked | mark optional modules or move them to electives | planned slot 57 |
| A-008 | site | Designer track: 4 modules, ~22 h, big jumps | method | medium | R1 | Confirmed: `des-sizing`, `des-thrust-stand`, `aero-stability`, `ctl-allocation` | decide in the gap analysis whether sections are enough | planned slot 57 |
| A-009 | f-physics | Hover throttle from T/W | simplification | medium | R2 4.2 | Partly: the lesson already separates thrust share from throttle and gives the thrust-curve model; it lacks an explicit applicability note (voltage sag, ESC, prop) and a pointer to measuring the real value | applicability note, estimate vs measurement | fixed 0c2febce |
| A-010 | bf-failsafe | Failsafe test method across labs | safety | high | R2 4.3 | Partly: ground steps exist (`px4-safety-return` step 2 is on the bench), but no common method with abort criteria and test-area rules; `px4-setup-scratch` step 14 is an in-air test inside a setup list | one staged method in `f-safety` (slot 5); Betaflight and INAV labs (slot 6); ArduPilot and PX4 labs (slot 7) | fixed b47ac4d3 |
| A-011 | est-kalman | Scalar model limits, two-state model | simplification | medium | R2 4.4 | Partly: the code example already runs a 3-state filter (height, speed, accel bias); the theory jumps from scalar to «the same with matrices» without the two-state walk-through or stated limits | two-state walk-through and limits of the scalar model (slot 8, 4e31310c); independent check (slot 9): math, hand step and code output confirmed, wording fixed (bias claim, optimality conditions, DWNA naming, lag range); quiz question and task added | fixed 831e616e |
| A-012 | ap-sitl | What SITL proves and what it does not | simplification | medium | R2 4.5 | To check across all SITL labs | one table, linked from every SITL lab (61 lessons, added by the build) | fixed 25b504bb |
| A-013 | el-battery-packs | «1.5C for Li-Ion», «0.6 of rated continuous current» read as universal | numbers | medium | R2 4.6 | Confirmed: rules stated without origin or conditions in `el-battery-packs`, `f-power` | origin and conditions for every battery number (slot 11, el-battery-packs; checked in slot 12, wording and figures corrected, f-power and f-components-choice aligned) | fixed 9b3468b6 |
| A-014 | repo | Stray files in the root (`0`, `a.json`, `b.json`, `sec11.png`) | repository | low | R3, R4 | Confirmed: not used by the build | deleted | fixed d8d05178 |
| A-015 | docs | No CONTRIBUTING; draft → published process undocumented | docs | low | R3 | Confirmed | `CONTRIBUTING.md` | fixed d8d05178 |
| A-016 | repo | Zip backup inside `archive/` | repository | low | R4 | Outdated: no zip in the tree; README and archive/README still mentioned it | mentions removed | fixed d8d05178 |
| A-017 | repo | `ua/` duplicates `uk/` | repository | low | R3 | Rejected: `ua/` holds redirect pages for old links (`oldDirs` in `i18n/languages.json`) | — | rejected |
| A-018 | repo | Content duplicated in `content/`, `curriculum/`, `en/`, `uk/`, `docs/` | repository | low | R3 | Rejected for content: `en/`, `uk/`, `curriculum/` are generated; sources and translations live in `content/` and `i18n/`. Documented in CONTRIBUTING | — | rejected |
| A-019 | repo | Quiz format in `docs/QUIZZES.md` duplicates `content/quiz/*.json` | docs | low | R3 | Rejected: one is the format specification, the other the data; the validator enforces the specification | — | rejected |
| A-020 | repo | Lesson file names and `content-manifest.json` can drift | repository | low | R3 | Rejected: `validate_content.py` checks the manifest against lesson files | — | rejected |
| A-021 | docs | Translation process not described | docs | medium | R3, R4 | Outdated: `docs/I18N.md` (decision of 2026-11-27, English as source) and `check_i18n.py` with source hashes | — | outdated |
| A-022 | ci | CI rebuilds and commits the site | ci | low | R3 | Rejected as stated: CI does not commit; it fails when the committed site is stale. Generated pages in `main` are a real cost (noisy diffs, 248 MB `.git`) | deploy from CI instead of committing pages | decision D2 |
| A-023 | ci | One CI job with ~15 steps, Playwright install on every push | ci | low | R4 | Confirmed | split into jobs with caching | planned slots 89–90 |
| A-024 | ci | Dead external links only open an issue, can accumulate | ci | low | R3 | Confirmed, by design (external sites must not block a build) | link pass in the plan | planned slot 26 |
| A-025 | repo | Validator checks the source format, not source quality | method | medium | R3 | Partly: every reference must carry `primary/secondary` and a tier `A/B/C`, but the tier is the author's claim, not verified | source checks in every fact-check pass | accepted (fact-checkers verify sources) |
| A-026 | repo | Duplicate validators (`content_pipeline.py`, `validate_content.py`) | repository | low | R4 | Rejected: `content_pipeline.py` is the shared parsing library; `validate_content.py` is the validator that uses it | — | rejected |
| A-027 | docs | README and PROJECT-DIRECTIVES describe different structures | docs | low | R4 | Confirmed: the directives' architecture section describes the first, flat site | one source of truth for the structure | planned slot 95 |
| A-028 | docs | Documentation duplicated (`archive/stubs`, several COURSE-PLAN files, ROADMAP, DIRECTIVES) | docs | low | R4 | Confirmed | review in the documentation step | planned slot 95 |
| A-029 | docs | Language policy not stated | docs | low | R4 | Outdated: `docs/I18N.md`, decision of 2026-11-27 | — | outdated |
| A-030 | repo | CC BY-NC-SA for code and examples | licence | low | R3, R4 | Confirmed as a question: NC is unusual for code | MIT for code, CC BY-NC-SA for text | decision D1 |
| A-031 | repo | Design-system submodule pinned to a tag must be updated by hand; a deleted tag breaks the build | repository | low | R3, R4 | Confirmed, by design: pinning is deliberate and CI checks the tag | — | accepted (deliberate pin) |
| A-032 | platform | PWA precache invalidation on frequent updates | platform | low | R3 | Rejected: `sw.js` carries a content-hash cache version and deletes older caches on activate | — | rejected |
| A-033 | platform | Static `api/v1` will need a backend | platform | low | R3 | Accepted: the backend is being deployed for accounts (`docs/DEPLOY-VPS.md`); the static API stays for course data | — | accepted (backend added alongside) |
| A-034 | platform | Grader results are imported by hand | platform | low | R3 | Accepted for now: no server existed; the accounts backend makes server-side re-verification possible (`docs/MULTIUSER-PLAN.md`) | — | accepted (until accounts go live) |
| A-035 | repo | Python build is one more language in the stack | repository | low | R3 | Rejected: a design choice, not a defect | — | rejected |
| A-036 | docs | Stale-site check fails on manual edits of generated HTML | docs | low | R4 | Accepted: generated files must not be edited; now stated in CONTRIBUTING | — | accepted (documented) |
| A-037 | platform | Auth rate limits behind Caddy and Cloudflare | security | medium | P5 | To confirm on the live server: Auth runs on 127.0.0.1 behind Caddy, and `GOTRUE_RATE_LIMIT_HEADER` is not set, so per-address limits on `/token` likely count every visitor as one address (one person guessing passwords could lock everyone out of logging in). The Auth README says the header must come from a trusted proxy, `x-forwarded-for` is spoofable. `tools/vps/review-backend.sh` section 3 shows which address Auth sees | Caddy passes the Cloudflare client address in a header of its own, Auth limits on it; origin reachable only through Cloudflare | open |
| A-038 | platform | API CORS allowed any origin | security | low | P5 | Confirmed in `tools/vps/learn.caddy`: `Access-Control-Allow-Origin *` for `/auth/v1` and `/rest/v1`, kept for the GitHub Pages copy, which now forwards to the server before any API call. Tokens are in headers, so no cookie leak, but any site could drive login attempts from its visitors' browsers | only `https://learn.voron-cloud.uk` | fixed 3df16e89 (Caddy block, live after refresh-web.sh) |
| A-039 | platform | No HSTS, no framing protection, no permissions policy | security | low | P5 | Confirmed in `tools/vps/learn.caddy`: only `nosniff` and `Referrer-Policy`; the account and admin pages could be framed by another site | `Strict-Transport-Security`, `frame-ancestors 'self'`, `X-Frame-Options`, `Permissions-Policy` | fixed 3df16e89 (Caddy block, live after refresh-web.sh) |
| A-040 | platform | What the anon key can reach | security | high | P5 | Rejected on a replica (PostgreSQL 16, Supabase stub with the same default grants as `tools/vps/backend/bootstrap.sql`, migrations 0001–0009): anon has no table or view privilege and no function in `public`; authenticated has 10 functions, each checking the caller. Live check: `review-backend.sh` section 4 | — | rejected (replica; live check pending) |
| A-041 | platform | Password policy | security | low | P5 | Minimum 10 characters (`GOTRUE_PASSWORD_MIN_LENGTH`), no character classes, no leaked-password check in self-hosted Auth. Length is the main factor; sign-up is closed until SMTP | keep 10, revisit with SMTP | accepted (length is the main factor; sign-up closed until SMTP, queue P8) |
| A-042 | platform | Auth redirect allow list still lists the GitHub Pages copy | security | low | P5 | Confirmed: `GOTRUE_URI_ALLOW_LIST` in `install-backend.sh` includes `irreligious86.github.io/UAV-Education/**`; harmless while that copy only forwards, but a redirect target outside the server | drop it with the SMTP step | planned queue P8 |
| A-043 | site | After a publish the account page kept showing the old preview | deploy | medium | P6 | Confirmed 2026-12-03: the service worker served cached pages and scripts first, and Cloudflare cached them too, so a new page could run with an old script | service worker network-first for html, js, css, json; Caddy `Cache-Control: no-cache` for them | fixed 449ecaaf |
| A-044 | platform | Login failed with «Failed to fetch» | deploy | high | P6 | Confirmed 2026-12-03: the API answered without CORS headers for the GitHub Pages copy and Auth sent its own conflicting ones; the browser blocked every request | Caddy answers preflight and sets one set of headers (later narrowed to the site, A-038) | fixed 9a1be8df |
| A-045 | site | Path card showed «1» and a bar instead of the next step | interface | low | P6 | Confirmed 2026-12-03: slot 2 changed the step format to id, published flag and title joined by bars; a cached old `app.js` read the new page | `app.js` reads both formats; network-first service worker (A-043) | fixed e32df5a0 |
| A-046 | site | Text contrast in the editor-palette themes | accessibility | medium | P7 | Confirmed by `scripts/check_contrast.py` (WCAG 2.x, 4.5:1 for text): 32 pairs failed in 8 themes, worst Nord red 2.46:1 and Solarized red 2.81:1; status colours (`--gc-danger`, `--gc-success`) had no per-theme value | failing colours lightened just enough per theme, status colours set per theme, the check runs in `publish.py` | fixed 7b79d100 |

## Audit log

Which lessons have been checked against the brief's criteria (section 7: correctness, currency,
completeness, explanations, formulas, numbers, labs, safety, sources, level), when and how deeply.
A lesson counts as audited once it has a row here. The November 2026 English-source migration
fact-checked every lesson's facts batch by batch (see the commit history, «English source text: …»);
it did not cover the other criteria, so those lessons start here as not yet audited.

| Module | Date | Scope | By | Result |
|---|---|---|---|---|
