# Competence map (slot 51: data; slot 52: page)

Progress today is a percentage of modules. The competence map says what the student **can do**: 26 skills in 6
domains, each linked to the modules that give the knowledge, the labs that give the practice and the qualification
gates that give accepted proof. Data: `data/competencies.json`, checked by `scripts/check_competencies.py` (publish
and CI), served translated as `api/v1/competencies.json` (RU, EN, UK).

## Skills

| Domain | Skills |
|---|---|
| Foundations and safety | flight-physics, power, propulsion, build, safety-ops |
| Radio and video | rc-link, fpv-video |
| Firmware: setup and tuning | bf-setup, bf-tuning, inav-setup, inav-wing, ap-setup, ap-missions, ap-tuning, fixed-wing-vtol, px4-setup |
| Control, estimation and navigation | control-theory, estimation, navigation |
| Code on board | mavlink, companion, embedded, eng-practice, ros2 |
| Perception | vision, vision-guidance |

Each skill has a `title`, a `can` line (one sentence: what the student does, in the words a reviewer can check),
`modules`, `labs` (a subset of its modules: the labs whose criteria exercise what the `can` line claims; two to four) and `gates` (qualification gates from `data/qualifications.json`, possibly none).

## Rules the checker holds

- Every one of the 176 modules belongs to a skill (today each to exactly one), so the map never hides part of the
  course.
- A skill has at least one lab; its labs are among its own modules.
- Gates are gates of the qualification, and every qualification gate confirms some skill (15 distinct gates; the
  field-safety gate of cap-perception, «real flight only with a geofence and a pilot», confirms safety-ops).
- Every domain has a skill; ids are unique.

## Levels of a skill (computed)

Computed from the progress document like the module statuses (`docs/PROGRESS-STATUSES.md`), never stored:

| Level | RU label | Holds when |
|---|---|---|
| knows | ЗНАЕТ | every module of the skill is studied (quiz ≥ 80 %, tasks solved) |
| can | УМЕЕТ | knows, and every lab of the skill is ПРОВЕРЕН as defined in `docs/PROGRESS-STATUSES.md` (each criterion has a record or a grader mark, and no record fails its limits) |
| proven | ПОДТВЕРЖДЕНО | can, and every gate of the skill is confirmed by an imported qualification record |

- **Gates and records.** A gate is confirmed by any imported record (`uav-qualification/1`) with verdict `accepted`,
  mode `peer` or `instructor`, and `gates["<capstone>:<criterion>"]` true; gates may come from several records (a
  Betaflight one and an ArduPilot one). `provisional` (PX4 in SITL only) and `self` records confirm nothing.
- **Honest limit.** The record is a file the student keeps, so its fields can be edited by hand, as a progress
  export can. ПОДТВЕРЖДЕНО therefore means "a reviewer's record was imported", and the page shows the reviewer's name
  and mode next to the level; acceptance that a cohort relies on is the instructor's own copy of the record.
- **Skills a student cannot prove.** A skill without gates stops at УМЕЕТ. So does a skill whose gates belong to a
  capstone or variant the student did not take (fixed-wing-vtol has only the VTOL gate; the X8 variant leaves it at
  УМЕЕТ). The page says why instead of showing a missing level as a failure.
- Partial progress shows as counts (modules studied n/N, labs verified n/N), so the next step is visible.
- The final exam of a direction is shown next to the skills it covers (the direction's modules), not counted in the
  level: it is a knowledge check of the same modules, and its result lives in the database, not in the progress
  document.

## Page (slot 52)

`pages/competencies.html` (`assets/competencies.js`, unit-tested in `tests/js/competencies.test.js`;
`assets/competencies-page.js`): the six domains with every skill's level, its `can` line, the counts (modules
studied, labs verified, qualification items confirmed) and one next step (the first unstudied module, then the first
unverified lab, then the qualification). Records are imported on the same page and kept in the progress document
under `quals` (`assets/progress-store.js`, `assets/account.js` `normQuals`, migration 0013), so they sync with the
account and travel in the progress export; at most 30, malformed files refused with a reason, only the fields the
map needs are kept (no scores or defense notes). A record can be removed. Linked from the progress page.
`tests/e2e/competencies.e2e.js` (11 checks, in CI): levels from a seeded document, self vs peer records, a refused
file, a lab losing a record, removal, English, 390 px.

## Changing the map

Add or move a module in the same change that adds it to `data/curriculum.json`; the checker fails the build
otherwise. New strings need EN and UK entries in `i18n/<lang>/data.json`.

## Review

An independent check on 6 December 2026 (fresh agent, read-only) found 3 high, 5 medium and low issues: the
fixed-wing-vtol labs did not practise its claims, ПОДТВЕРЖДЕНО could be self-awarded by editing a record, УМЕЕТ
ignored records outside limits, six modules in the wrong skill, labs that did not prove the `can` lines, gates on the
wrong skill, English and Ukrainian wording. All applied: modules moved (ctl-allocation and ctl-guidance to
control-theory, ap-sitl to ap-missions, per-mapping to vision, el-peripherals to build, tools-overview to
eng-practice), labs re-chosen against their criteria, gates swapped, the honest limit and the record rules written
above.
