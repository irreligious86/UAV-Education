# Contributing to UAV-Education

This file tells a new contributor, human or AI agent, where things live, what may be edited
by hand, and how a change gets from an idea to the published site.

## Source and generated files

The site is static and committed to `main`. The VPS (`learn.voron-cloud.uk`) deploys the `production`
branch, which `.github/workflows/promote.yml` moves only to `main` commits whose CI passed, and serves it
as it is; the GitHub Pages copy only forwards visitors to the VPS (`docs/DEPLOY-VPS.md`). Edit sources only.
The build overwrites everything generated, and CI fails when generated files differ from what the sources produce.

Which directories are sources and which are generated, and which script writes what: **`ARCHITECTURE.md`**,
section *Repository layout* (the one place this is described). Rules on top of it:

- Nothing listed there as generated (for example `m/`, `en/`, `uk/`, `ref/`, `pages/`, `api/`) is edited by hand.
- Diagrams: edit the sources in `scripts/diagrams/`, not the SVGs they write to `assets/diagrams/`.
- Database: `supabase/migrations/` is append only; never edit an applied migration. The server applies new
  files within 10 minutes of their deployment, so run `supabase/tests` locally first.
- Design system: `lib/ground-control-ui` is not edited here; update the pinned release tag instead.

## Languages

English is the base language whenever the original source is English (the language rule in
`docs/I18N.md`): such content is written in English first, from the primary source (firmware source,
official documentation, datasheets), and Russian and Ukrainian are translated from the English. Translating
into English from another language is allowed only when the original source was not in English (no lesson has
such an original yet; see `docs/I18N.md` for what has to come first). In the build, Russian is still the file
source: `content/` is Russian, but since D3c (16 December) the Russian and Ukrainian lessons carry `source:` and
`source_hash:` of the English file in their front matter, the English carries neither, and `check_i18n` reports a
translation as stale when the English changes. Moving the build source itself is decisions D3b and D3a
(`docs/I18N.md`).
Ukrainian must become a full translation (Alex, 7 December), and the freeze of 27 November is lifted
(decision D7, 8 December): Ukrainian lessons are translated section by section, each batch independently checked;
new and changed Ukrainian text is translated from the English when the source is English. Where each language stands:
`docs/audit/LANGUAGES.md`.

## Lesson lifecycle

1. `python scripts/new_article.py <stack> <id> "<title>" <level>` (for example
   `python scripts/new_article.py inav inav-gps-fix "GPS fix" L2`) creates the lesson from
   `content/article-template.md` and adds it to `data/content-manifest.json`.
   File name = lesson id = `<stack>-<topic>`.
2. Write every section the template has (`summary`, `theory`, `practice`, `diagnostics`,
   `references`, `checklist`). Every number needs a source or a stated condition; every lab needs
   safety steps and pass criteria.
3. Add a quiz (`content/quiz/<id>.json`, rules in `docs/QUIZZES.md`) and, where the lesson has
   numbers, a task bank (`docs/TASKS.md`).
4. Place the lesson in a track in `data/curriculum.json`.
5. Have the facts checked by someone who did not write them (for agents: a separate checker).
6. Set `status: published` only after the check. `planned` shows a stub, `draft` stays off the site.

## Build and checks

```bash
git submodule update --init          # once, after cloning
python scripts/publish.py            # diagrams, validation, site, i18n, links, rendering, JS
```

`publish.py` must end with no errors before a commit. CI (`.github/workflows/ci.yml`) also runs
the heading-id tests, example and grader self-tests, the database access-rule tests on PostgreSQL,
and the browser end-to-end tests (on a pull request only when it touches more than lesson text (`.md`), lab files, docs,
pictures and generated pages; on `main` always). Run the relevant ones locally when you touch that area:

```bash
python -m pytest -q tests/py
python -m pytest -q supabase/tests          # needs a local PostgreSQL, see supabase/tests/conftest.py
node --test tests/js/*.test.js
```

## Commits

- Commit sources and the regenerated site together, after `publish.py` passed.
- Commit only verified work: facts checked, tests run.
- Never commit secrets: no Supabase service-role key, JWT secret, database or SMTP passwords.
  `assets/backend-config.js` holds only the public anon key.
- Messages in English, imperative mood, one topic per commit.

## Where plans live

| File | What |
|---|---|
| `docs/PLAN.md` | the single current plan: status, work queue, who does what, merge rules, owner's decisions |
| `docs/audit/REGISTER.md` | every audit finding with severity, evidence and status (`scripts/audit_status.py`); a local merge keeps the rows of both sides (`.gitattributes`) |
| `docs/DEPLOY-VPS.md` | VPS deployment and the accounts backend |
| `docs/I18N.md` | languages and translation workflow |
| `docs/MULTIUSER-PLAN.md` | accounts, roles and access rules |
| `ARCHITECTURE.md` | repository layout, site layers, contracts |
| `archive/plans-2026-12/` | plans cancelled on 2026-12-22 (old roadmap, four-week plan, rolling queue, inbox, first-stage directives); history only, `docs/` wins on any conflict |
