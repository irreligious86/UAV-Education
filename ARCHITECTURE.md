# Architecture

UAV Education is a **modular monolith on static hosting**: one build, one deploy, strict internal
boundaries. The site is static HTML committed to `main`; the VPS (`learn.voron-cloud.uk`) serves it
together with a small accounts backend (`docs/DEPLOY-VPS.md`), and the GitHub Pages copy only forwards
visitors there. This document is the **single source of truth for the repository layout**: which
directories are sources, which are generated, what builds what, and the contracts between the layers.
Other files (`README.md`, `CONTRIBUTING.md`, `archive/`, `content/README.md`)
point here instead of repeating the tree.

## Repository layout

```
Sources (edited by hand)
  content/                 Russian build source (decision D3: the build source has not moved yet)
    <section>/<id>.md        lessons; sections: foundation, math, estimation, electronics, design, link,
                             betaflight, inav, ardupilot, px4, companion, ros2, tools
    quiz/<id>.json           quiz banks (docs/QUIZZES.md)
    tasks/<id>.json          numeric task banks (docs/TASKS.md)
    pages/<name>.html        hand-written pages: checklists, compare, prerequisites, resources, setup-cards
    notes/                   empty placeholders (.gitkeep) for secondary-source notes; not built
    README.md, article-template.md   authoring rules and the lesson template
  i18n/                    translations and languages (docs/I18N.md)
    languages.json           site languages; the first is the source, built at the root
    <lang>/content/...       translated lessons, quizzes, task banks, pages (same paths as content/)
    <lang>/{ui,data,diagrams}.json, <lang>/terms.md   interface strings, data and diagram texts, term list
  data/                    course structure: curriculum.json (tracks, paths, prerequisites, labs, capstones),
                           content-manifest.json (lessons by stack), glossary.json, formulas.json, projects.json,
                           qualifications.json, competencies.json, en-style-baseline.json (check_en_style),
                           references.json (empty, unused by the build)
  assets/                  site CSS/JS: site.css, app.js, progress-store.js, grading.js, account.js, user-data.js,
                           uav-quiz.js, uav-tasks.js, search.js, nav.js (quick jump, lesson bar), offline.js, *-page.js, widgets/*.js,
                           course-3d.js + course-3d.css (3D course structure, pages/course-3d.html; loaded by that page only),
                           vendor/supabase/, img/lessons/ (lesson header masks, docs/LESSON-IMAGES.md),
                           backend-config.js (public anon key only)
  scripts/                 build and checks (publish.py runs them in order); scripts/diagrams/ = diagram sources
  lib/ground-control-ui/   design system, git submodule pinned to a release tag (never main)
  curriculum/curriculum.css, curriculum/growth.html, curriculum/growth.css   maintainer pages' hand-written parts
  examples/                lab starters, graders and the capstone templates (examples/README.md)
  tools/                   vps/ (deploy, backend, upkeep), lua/ (EdgeTX test harness), img/ (lesson images),
                           shorts/ (renderers of the short videos)
  supabase/                migrations/ (database schema, append only), tests/ (access-rule tests, PostgreSQL)
  tests/                   py/ (pytest), js/ (node --test), e2e/ (browser tests), fixtures/, sitl/ (field scripts)
  docs/                    plans, audit (docs/audit/), reviews, daily notes, reports; see CONTRIBUTING.md
  .github/                 workflows/ (CI) and ISSUE_TEMPLATE/
  archive/                 first-stage leftovers: stubs/*.md (old file names), references.json (archive/README.md)
  root files               README.md, CONTRIBUTING.md, ARCHITECTURE.md, ROADMAP.md (pointer to docs/PLAN.md),
                           LICENSE, AI-ARTICLE-PROMPT.txt, publish.sh / publish.bat, .nojekyll

Generated (committed, served as-is, never edited by hand)
  index.html               course map                     m/<id>.html       one page per module
  ref/                     reference by stack             pages/<name>.html built and hand-written pages
  cap/<id>.html            capstone pages                 path/<id>.html    firmware paths
  projects/                project catalogue              quiz/<id>.json    quiz banks (localized copy)
  tasks/<id>.json          task variants                  api/v1/*.json     static API (see Contracts)
  en/, uk/                 the same tree per language (dir from i18n/languages.json)
  ua/                      redirect pages from the former Ukrainian URL directory (oldDirs)
  sw.js, manifest.webmanifest   offline worker and web manifest
  assets/diagrams/         SVG diagrams, assets/diagrams/<lang>/ per language
  assets/i18n/<lang>.js    interface catalogs for the browser
  curriculum/curriculum.html    maintainer overview of the course
  i18n/.build-keys.json, i18n/.diagram-keys.json   key lists for i18n tools (git-ignored)
```

### What builds what

`python scripts/publish.py` runs every step below in order and stops at the first failure:

| Step | Reads | Writes |
|---|---|---|
| `scripts/diagrams/build_diagrams.py` | `scripts/diagrams/s*.py`, `i18n/<lang>/diagrams.json` | `assets/diagrams/` (only the ids it owns; hand-drawn SVGs may also live there) |
| `validate_content.py`, `check_diagrams.py` | `content/`, `data/`, `assets/diagrams/` | nothing (checks) |
| `build_site.py` | `content/`, `i18n/`, `data/`, `assets/img/lessons/` | `index.html`, `m/`, `ref/`, `pages/`, `cap/`, `path/`, `projects/`, `quiz/`, `tasks/`, `api/v1/`, `en/`, `uk/`, `ua/`, `assets/i18n/`, `sw.js`, `manifest.webmanifest` |
| `build_curriculum_page.py` | `data/`, `content/`, `docs/`, `examples/` | `curriculum/curriculum.html` |
| `check_i18n.py`, `check_en_style.py`, `check_links.py`, `check_rendering.py`, `check_js.py`, `check_contrast.py`, `check_labs.py`, `check_measure.py`, `check_qualifications.py`, `check_competencies.py`, `audit_status.py` | sources and the built site | nothing (checks) |

Not a publish step: `build_activity.py` turns git history into the growth data of `curriculum/growth.html`.
`promote.yml` runs it after every green commit on `main` and publishes the files to the `activity` branch
(one commit, replaced each time); `docs/activity/` is git-ignored.

**Files every lesson changes merge by line.** `sw.js` (a hash per file), `api/v1/search.json`, `headings.json`,
`lessons.json` and `pages/fails.html` (a row per lesson) keep an unchanged line between entries, so branches that edit different
lessons merge without a conflict (`tests/py/test_generated_merge.py`). After a merge still run `publish.py`:
CI compares the result with a fresh build.

CI (`.github/workflows/ci.yml`, workflow `content-ci`) rebuilds and fails when any generated path
differs from what was committed; it also runs `tests/`, the `examples/`
self-tests and `supabase/tests`. Other workflows: `promote.yml` (moves the `production` branch, which
the VPS deploys, to a `main` commit whose `content-ci` passed, and refreshes the `activity` branch), `links.yml` (weekly external links),
`field-sitl.yml` (`tests/sitl` against ArduCopter SITL), `ros2-image.yml` (`examples/ros2-docker`).

Rules:

1. **Nothing is edited in generated output.** `python scripts/publish.py` rebuilds everything;
   CI fails if the committed output is stale.
2. **Data files are the source of truth for structure.** Adding a module = Markdown file +
   manifest entry + curriculum placement. The validator refuses stubs, placeholders,
   broken prerequisites, orphan articles, malformed quizzes.
3. **Design system is external.** Anything reusable goes to Ground Control UI as a release;
   `assets/site.css` holds only layout specific to this site and uses `--gc-*` tokens only.
4. **Pages never touch storage directly.** All per-student state goes through `window.UAVProgress`.

## Contracts

### Static API (`api/v1/`)

| File | Shape | Future server endpoint |
|---|---|---|
| `curriculum.json` | groups → modules (id, title, level, hours, status, prerequisites, objectives, lab, url) | `GET /api/v1/curriculum` |
| `search.json` | documents (id, type, title, url, group, level, summary, headings, text, tags; a module also has `section`, the key the firmware filter `assets/fw-filter.js` reads) | `GET /api/v1/search?q=` (server-side ranking) |
| `quiz/<id>.json` (site root, not under `api/v1/`) | module, pass, questions[{q, options, answer, explain}] | `GET /api/v1/quiz/<id>` — note: a server should strip `answer` and grade server-side |
| `grading.json`, `headings.json`, `qualifications.json`, `competencies.json` | grading inputs per module; lesson heading ids and names; qualification and competency data for their pages | none planned |
| `nav.json` | `[url, title, track or section, section key]` (the key is `""` for a path; read by the firmware filter `assets/fw-filter.js`) of every path and published lesson, for the quick jump (`assets/nav.js`) | none planned |

These files are produced by `scripts/build_site.py` (once per language: `en/api/v1/`, `uk/api/v1/`) and define
the JSON a server must return.
Pages read them with plain `fetch()`; the base path is `document.body.dataset.base`.

### ProgressStore (`assets/progress-store.js`)

```
getDone()               -> Promise<Set<moduleId>>
setDone(id, bool)       -> Promise<void>
getChecks(prefix)       -> Promise<Set<checkId>>     checkId = "<moduleId>:<kind>:<n>"
setCheck(id, bool)      -> Promise<void>
getQuiz(moduleId)       -> Promise<{correct,total,ts}|null>
setQuiz(moduleId, res)  -> Promise<void>

Proposed, not implemented (docs/proposals/interactivity.md, idea 1 "spaced review"):
getReview()             -> Promise<{"<moduleId>:<index>": {box, due, fp, ts}}>   ts per entry: later sync merges entry by entry
setReview(key, state)   -> Promise<void>     state null deletes the entry
```

Today: `LocalProgressStore` (localStorage, one browser). Later: `ApiProgressStore` with the
same methods over HTTP, selected by one line at the bottom of the file. Module ids, capstone
ids (`cap-*`) and check ids are stable strings; a server stores them as-is.

### Grading (`assets/grading.js`, `api/v1/grading.json`)

Pure functions, no DOM, same inputs a server would have:

- module score = 40 × quiz% (best attempt) + 60 × (lab criteria checked / total); modules without lab or quiz use the other part at 100%
- module **освоен** (earned) when quiz ≥ 80% **and** all lab criteria are checked
- manual "done" mark = **отмечен** (self-marked): counts for completion display, shown with a different chip, score unaffected
- group (track / path / course) score = mean of module scores; "освоено N из M" counts earned + self-marked
- capstone **сдан** when all criteria checked (or self-marked)
- `grading.json` carries per-module quiz presence and lab size so pages don't parse curriculum at runtime

`pages/progress.html` is the student transcript and the shape of a future mentor view. Export/import of the raw store JSON lets a student carry progress between devices or send it to a mentor before a server exists.

## Migration to our own server

Status (December 2026): the accounts backend runs on the VPS: a self-hosted Supabase core (PostgreSQL,
GoTrue, PostgREST) with the schema and access rules in `supabase/migrations/` (`docs/DEPLOY-VPS.md`,
`docs/MULTIUSER-PLAN.md`). `assets/account.js` pushes the localStorage progress to the signed-in user's
row and merges on login; exams are graded by database functions. `ApiProgressStore` was not needed.
The plan below is the original one and is kept for its reasoning.

1. **Keep the static site.** Host it from the same server (nginx) or keep GitHub Pages; the
   API moves, the pages don't.
2. **progress-api** (FastAPI): `GET/PUT /api/v1/progress/{student}` returning
   `{done: [...], checks: [...], quiz: {...}}` — the exact object `LocalProgressStore` keeps in
   localStorage today. Add `ApiProgressStore`, switch the one line, done.
3. **Auth**: simplest workable — magic link by e-mail, session cookie. Students are few and known.
4. **Quiz grading server-side**: serve banks without `answer`, add `POST /api/v1/quiz/{id}/attempt`.
   `<uav-quiz>` gets a second code path; the UI stays.
5. **Mentor view**: one page reading `/api/v1/progress/*` — who is where, which labs are open.
6. **Search**: optional; the static index is fine up to a few hundred modules.
7. **Offline**: a service worker precaching `lib/`, `assets/`, `api/v1/*.json` and visited pages.

Each step is independent and reversible. None requires changing content or the build.

## What is deliberately *not* here

- No framework, no bundler. The site is HTML + CSS + small scripts, same policy as Ground Control.
- No database contents in the repo: only the schema (`supabase/migrations/`) and its tests. Student state
  lives in the browser and, for signed-in users, in the VPS database.
- No analytics. If ever added, it goes through the same API boundary, not into pages.

## Scripts the browser may run (Content-Security-Policy)

Every page carries its own policy in a `<meta>` tag (`csp_meta` in `scripts/build_site.py`): script files from this site and the
inline scripts the build puts in the head, listed by hash. Anything else (another host's script, an inline script or an `onclick`
in lesson text, a `javascript:` link, `eval`) does not run. So a page script goes to a file in `assets/`, and a handler is added
there with `addEventListener`. The policy limits scripts only; styles, pictures, frames, form targets and connections are open. It stands in the page
and not in `tools/vps/learn.caddy` because the hashes change with the scripts (a new theme changes one), and a merge publishes
the pages but not the Caddy file. To switch it off, revert the commit that added it. `examples/` (lab starters for a student's own
computer) and the demo inside `lib/ground-control-ui` have no policy. Checks: `tests/py/test_csp.py` (every page), `tests/e2e/csp.e2e.js` (Chromium).

## Offline (PWA)

`scripts/build_site.py` emits `sw.js` (service worker) and `manifest.webmanifest`. The worker precaches
`assets/` (lesson header images excluded), the pinned Ground Control dist and the tree of the visitor's language:
pages and API/quiz/task JSON (`sw.js?lang=<code>`; the source-language tree only for its own readers). The cache is
named by a hash of the per-file content hashes it lists, so a publish that changes anything yields a new cache and the old one
is deleted on activate; files whose hash did not change are copied from the old cache, only changed files are
downloaded, and an install that was cut short goes on where it stopped. Except for pages, a file whose bytes do not match its
hash (the server was still writing it) is not trusted: it comes from the server until the next publish. Fetch strategy: a saved
page and everything it loads → from the cache, without waiting for the server, so a page starts with the scripts of its
own version; pages that are not saved (another language), with what they load, and the files collected from every lesson
(`search.json` and the like) → network first, the cache when offline. A publish reaches a reader like this: opening any page
makes the browser look for a new `sw.js`, which saves the changed files and takes over; the next page opened is new, and a page
that is open and has changed gets a "show the new version" bar (`assets/offline.js`), not a reload, which would lose a half-done quiz.
Until then, a few seconds on a normal connection, the earlier text is on the screen. One case does not wait: a saved page that
does not know the theme it has to show (`THEME_BOOT`) makes the worker take everything from the server until the next install
and loads itself once more; offline the saved copy still opens. The accounts
API and cross-origin requests are left to the network.
Query strings (`?path=`) are ignored for cache matching. Progress remains in localStorage, so quizzes and
labs work offline; for signed-in users `assets/account.js` syncs with the server when back online.
