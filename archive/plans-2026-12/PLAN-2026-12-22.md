# Plan

**The single current plan of the project.** Written 22 December 2026 on the owner's decision: every earlier
development plan is cancelled and archived in `archive/plans-2026-12/` (see the README there). Basis: the
whole-course review of 22 December on `main` @ `b67b1f1`. Findings live in `docs/audit/REGISTER.md`; this file
orders the work. If another document disagrees with this one about what to do next, this one wins.

## 1. Status snapshot (22 Dec 2026, `main` @ `b67b1f1`)

| What | Number |
|---|---|
| Lessons written and published, RU / UK / EN | 191 / 191 (9 tracks + 4 electives, 704.5 study hours) |
| Quizzes | 191 lessons, 1670 questions |
| Lab cards | 191 lessons, 702 acceptance criteria |
| Numeric task banks | 147 / 191 lessons (511 tasks); 44 lessons have none |
| **Fact audit** | **74 / 191 lessons (39 %)**; 117 lessons had only the lab safety review |
| Lessons never fact-audited, by block | engineer 24, autonomy 16, integrator 14, inav 13, perception 11, estimation 9, px4 8, operator 6, designer 4, ros2 4, electronics 3, math 3, foundation 2 |
| Audit register | 232 findings: 209 closed, 23 active (0 critical, 0 high, 2 medium, 21 low) |
| Stale translations | 2 (quiz `bf-modes-osd`, lesson `comp-field-updates`; text is current, source hash is not stamped) |
| Hero images | 43 / 191 |
| Labs confirmed on real hardware | no record in the repository |
| Open PRs | #39 (reliability, 119 commits behind `main`), #51 (A-209); #85 (UI redesign) is being merged |
| Unmerged branches with work | `fix-emi-vtx-notes`, `mobile-long-words` (overlaps #85) |
| Readiness for v1.0 | about 70 % (weights in the review of 22 Dec); written 100 %, audited 39 % |

Known risk: the "191 / 191 labs safety-reviewed" counter is not a guarantee. On 21 December a full audit found a
critical error (A-223) in a lesson whose lab already counted as reviewed. The audit of 55 lessons on 17–22
December gave about one finding per lesson. Expect 100–130 more findings, a few of them high or critical, in
the 117 unaudited lessons, which are published today.

## 2. Who does what

| Executor | Gets |
|---|---|
| **Fable 5.2** | architecture and global decisions; revisions of this plan; final review of safety-critical lessons and fixes; redesign-level work; the readiness review before the tag |
| **cheaper model** | the bulk: audit triples, translations, fact fixes, task banks, register and docs upkeep, routine PRs |
| **local neural networks** | every image and hero picture. Claude does not generate images. Format and pipeline: `docs/LESSON-IMAGES.md` |
| **owner** (Alex) | lab runs on real hardware, decisions, server commands, merges that need his word (section 4) |

Rules for every executor: `CLAUDE.md` (think first, simplest change, surgical, verifiable) and `CONTRIBUTING.md`.

## 3. Work queue

Ordered: safety first, then known errors, then the rest of the audit, then what the v1.0 tag needs. A "run" is
one agent session that ends in one PR. Take the top open item unless the owner says otherwise.

| # | Item and scope | Done when | Runs | Executor |
|--:|---|---|--:|---|
| Q1 | **Stamp the two stale translations**: quiz `bf-modes-osd` and lesson `comp-field-updates`, RU and UK. Compare with English, then stamp the hashes | `check_i18n` reports 0 stale | 0.5 | cheaper model |
| Q2 | **Audit the unaudited lessons whose labs involve propellers, flight or high current**, in triples: `des-thrust-stand` (with A-165, A-166), `ap-tuning`, `ap-heavy` → `ap-quadplane`, `ap-vtol-modes`, `ap-vtol-anatomy` → `px4-setup-vtol`, `inav-gps`, `inav-wing` → `inav-setup-wing`, `inav-mc-tuning`, `bf-filters` → `bf-pid`, `bf-tuning-method`, `bf-motor-balance` → `bf-features-tour`, `bf-rpm-filter`, `px4-rc-tuning` → `ap-missions` | all 19 have a register log row with a scope wider than lab safety; no open critical or high finding in them | 7 | cheaper model audits; Fable 5.2 reviews every safety fix; owner's word to merge those |
| Q3 | **Fix the known content errors**: rebase and merge `fix-emi-vtx-notes` (`el-emi` "USB 3.0 harmonics at 1.5 GHz", `link-vtx` wording) with a register row; close the open content findings A-116, A-164, A-170 to A-176, A-211, A-212 in one batch | the error is gone from `main` in three languages; those rows are `fixed` or `accepted` with a reason | 2 | cheaper model |
| Q4 | **PR #39 (reliability)**: rebase on `main` from the English sources, reconcile with the 21 Dec audit of `el-redundancy` (#71), fresh review. It contains safety statements (X8 safety radius, ESC rule), so the earlier reviewer pass does not count | merged, or closed with the reason written here | 2 | cheaper model rebases; Fable 5.2 reviews; owner merges |
| Q5 | **Onboard Linux** (`comp-resilient-linux`, `comp-field-updates`, `comp-own-distro`): add an explicit "not verified on a Raspberry Pi 5" note in three languages, then fact-audit the three lessons | note visible on the built pages; three register log rows | 1–2 | cheaper model; the hardware check is the owner's (section 6) |
| Q6 | **Audit the remaining 98 lessons by falling risk**: `estimation` and `nav-*` → rest of `autonomy` → `inav`, `px4` → `integrator` → `operator`, `electronics`, `foundation` → `engineer` → `perception` → `ros2`, `math`, `designer`. Each audit re-checks the lab's safety even where it was reviewed before | fact audit 191 / 191; no open critical, high or medium finding | ≈33 | cheaper model; Fable 5.2 reviews safety fixes; owner's word for those |
| Q7 | **Register and docs upkeep**: verify and close A-003, A-005 (their slots are merged), A-027, A-028; regenerate `docs/audit/LAB-GAPS.md`; rename the coverage line of `audit_status.py` to "fact-audited" and count full audits separately; let "planned" rows name a queue item of this file; rebuild PR #51 on fresh `main` or close it; update the 176-lesson tables in `docs/CONTROL-TESTS.md` and `docs/FINAL-EXAMS.md` | register statuses match `main`; no document quotes an old lesson count | 1–2 | cheaper model |
| Q8 | **Noisy generated output out of git, minimal form** (owner, 20 Dec): decide which generated directories leave the repository and how the server still gets them, then do it | repository tree smaller; production deploy green; rollback written down | 1 design + 2 | Fable 5.2 designs; cheaper model implements; owner merges (platform) |
| Q9 | **Mobile check after the redesign (#85)**: run the 320 px overflow check on every page type; fold the three CSS rules of `mobile-long-words` in if still needed; delete that branch | 0 pages overflow at 320 px | 1 | cheaper model (Fable 5.2 only if the layout itself must change) |
| Q10 | **Task banks where numbers are the point**: `bf-failsafe`, `bf-pid`, `ap-tuning`, `ap-safety-fs`, `ap-ekf`, `est-sensors`, `est-alt-sources`, `nav-resilience`, `el-emi`, `el-redundancy`, `rf-link-quality`, `px4-control`. After a lesson's audit, not before | 12 banks in three languages, validator green | 4–6 | cheaper model |
| Q11 | **Final exams**: graded banks for the 5 directions, kept out of the public repository. Blocked by decision D6 (section 5) | banks exist and the e2e exam tests pass, or the owner accepts the public-only review in writing | 3–6 | Fable 5.2 sets the blueprint; cheaper model writes; owner decides D6 |
| Q12 | **Platform before the tag**: production-gate command, off-site backup, second administrator, sign-up and invite test on a real phone, A-042 | each confirmed in section 7 | 1 | owner (server); cheaper model prepares commands |
| Q13 | **Extend `per-yolo`** (data and labelling) **and `comp-raspberry`** (Pi 5). Not before Q6 is done: no new material while the audit tail is open | merged after a separate review | 2–3 | cheaper model writes; separate reviewer; owner's word |
| Q14 | **Readiness review and the `v1.0` tag** against section 8, then the lesson-versioning mechanics | tag on `main`; versioning pieces merged | 2 + 5 | Fable 5.2 reviews readiness; owner tags; cheaper model builds versioning |
| Q15 | **After the tag**: spaced review of quiz questions (first interactivity item, `docs/proposals/interactivity.md`), then sync with the existing VPS backend, then criteria tagging (702 criteria), short starter lessons for Betaflight, INAV and PX4 | separate cycle; this plan is revised first | — | Fable 5.2 revises the plan and reviews the sync design; cheaper model implements |
| Q16 | **"My firmware path" filter** (owner, 22 Dec; runs now, ahead of the queue). Today the settings choice changes nothing on the page. Layer 1: on hubs, the course map and lesson lists, with a firmware chosen, the lessons of the other three firmwares (`bf-`, `inav-`, `ap-`, `px4-` sections) fold into one grey bar per list that opens on a tap; lessons of no firmware always stay; "not chosen" or no JS shows everything. Layer 2: in shared lessons, mark the blocks that belong to one firmware (RU, UK, EN) and fold the other firmwares' blocks the same way; unmarked text always stays | layer 1 and layer 2 merged; tests and `publish.py` green; checked at 320 px | 1 + 2–4 | cheaper model; platform: separate reviewer, owner's word to merge |

To the tag: about 60–70 runs, about 40 of them audit.

**Images** are outside the queue: 148 lessons have no hero image. They are produced by local neural networks on
the owner's machine when he chooses; an agent only places delivered files and credits per
`docs/LESSON-IMAGES.md`. Open questions G1–G3 (licence, scope, batch approval) stay with the owner.

## 4. Process rules in force

**Audit by triples.**

1. One PR per triple of lessons, one review, one word from the owner where a word is needed, one report line.
2. Every error found is searched for in all lessons, RU, UK and EN, and fixed everywhere in the same PR.
3. When the English source changes, the RU and UK hashes are stamped in the same PR.
4. The register row and the audit log row are updated in the same PR as the fix.
5. Each audit re-checks the safety of the lab, whatever the earlier counter says.

**Merges.**

| Change | Who merges |
|---|---|
| clean lesson (no findings), small fact fix, translation, link, register or log row | the auditor, on green CI; author's self-check plus CI counts as the review |
| anything touching safety, a new lesson or new material, the platform (build, CI, site code, server) | a separate reviewer passes the exact commit, then the owner says the word |

`main` is protected: pull request and status check required. Every PR that is not in the first row goes through
a reviewer before merge.

**Other standing rules.**

- English is the source; Russian and Ukrainian are translated from it (`docs/I18N.md`).
- No new lessons until Q6 is done.
- Usage limits come first: no extra helper agents without the owner's word; when his weekly limit is reached,
  work stops until he says otherwise. Cadence is set by him in chat and is not recorded here.
- Decisions made in chat are written into this file the same day (section 5 or 7).

## 5. Owner's decisions that stand

| Date | Decision |
|---|---|
| 16 Dec | Stronger oversight: PRs go through a reviewer; merges on his word (amended 20 Dec as in section 4) |
| 16 Dec | Versioning starts at the ready tag (section 8) |
| 20 Dec | Audit all lessons, gradually, riskiest first (power, failsafe, soldering, LiPo); the audit is the first content priority |
| 20 Dec | Noisy generated output out of git, in the minimal form (Q8) |
| 20 Dec | #39 and #51 get a fresh review, then merge on his word (Q4, Q7) |
| 20 Dec | First interactivity item is spaced review; sync with the VPS backend later; criteria tagging later (Q15) |
| 20 Dec | Old backlog keeps its defaults until he reopens it: licence unchanged (D1), graded exam banks wait (D6), Russian «вы» / «ты» and the Ukrainian term pairs unchanged; nits of old slots 73–74 postponed |
| 20 Dec | `PROJECT-DIRECTIVES.md` goes to the archive (done 22 Dec) |
| 22 Dec | Efficient audit: the four points of "Audit by triples" above and the self-merge row of the merge table |
| 22 Dec | All earlier development plans are cancelled; this file replaces them |
| 22 Dec | Images: local neural networks. Global decisions: Fable 5.2. Bulk work: a cheaper model (section 2) |

## 6. Hardware verification (owner's track, parallel to the queue)

No agent can close this. For the riskiest lessons the repository should say who ran the lab, when, and on what.
Start with the lessons whose labs spin propellers, fly, or carry high current (the Q2 list plus
`bf-failsafe`, `bf-arming-safety`, `el-battery-packs`, `el-bench-power`), then the three onboard-Linux lessons on
a Pi 5 and the SITL runs for the diagnostics block. Record each run as a row here:

| Lesson | Run by | Date | Hardware or SITL | Result |
|---|---|---|---|---|
| — | — | — | — | — |

## 7. Waiting for the owner

| Item | Blocks |
|---|---|
| D6: who writes the private exam items (owner, Claude outside the repo, or accept public-only review) | Q11, readiness criterion 6 |
| Production-gate server command; off-site backup; second administrator | Q12, readiness criterion 7 |
| Sign-up and invite letter tested on a real phone | Q12, readiness criterion 8 |
| `failsafe_delay` 15 or 10 in the `bf-failsafe` lab | one lab |
| 25 lessons that are in tracks but in no firmware path: add to a path or mark optional | navigation for path students |
| Task banks for the 32 remaining lessons without one (intro lessons may not need them) | scope of Q10 |
| Deleting about 79 merged branches on origin | repository hygiene only |
| Images G1–G3 | the remaining hero images |

## 8. Definition of ready and what follows the tag

The course is declared ready and tagged `v1.0` when all of these hold:

1. All lessons are merged in three languages.
2. Every lesson has passed the fact audit (Q6), and its findings are closed.
3. No open critical, high or medium finding; low ones are closed or accepted with a reason.
4. Every lesson has a lab safety review, repeated during its audit.
5. English is the source in the mechanics (done 17 Dec).
6. Graded banks exist for the final exams, or the owner accepts the public-only review in writing.
7. The production gate is on and an off-site backup exists.
8. Sign-up, invite and password reset are confirmed end to end on a real phone.
9. The tag marks the commit; every lesson starts at version 1 from it.

From the tag on (owner, 16 Dec): every lesson carries a version; a grade stays tied to the version passed; minor
fixes do not touch progress; a major addition gets an "updated" badge and a delta quiz on the new material
only; reference articles never affect grades. The pieces to build are listed in
`archive/plans-2026-12/AUDIT-2026-12-16.md` §5 and belong to Q14.

## 9. Keeping this plan current

- This is the only plan file. Do not create another plan, roadmap, next-steps or inbox document; change this one.
- After each batch (a merged triple or a closed queue item) the same PR updates the numbers in section 1 that
  changed and marks the queue row, with the PR number, in the log below.
- Reordering the queue, adding or dropping an item, or changing a rule is a plan revision: Fable 5.2 drafts
  it, the owner approves it.
- Run `python3 scripts/audit_status.py` for the live audit numbers; if this file and the script disagree, the
  script is right and this file is corrected.

## Log

| Date | Change |
|---|---|
| 22 Dec 2026 | Plan created from the review of 22 Dec; earlier plans archived |
