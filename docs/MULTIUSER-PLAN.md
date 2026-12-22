# Multi-user system: accounts, roles, progress on a server

This is the specification of the accounts system as built. What is still to do: `docs/PLAN.md`.

Status: phases 1–3 implemented behind a feature flag (2026-11-09); notes, bookmarks, settings sync, reading history
sync and feedback added 2026-11-26 (section 14). The site keeps working exactly as
before until a backend is configured in `assets/backend-config.js`.

## 1. Requirements (from Alex)

- A person registers with **email, username (login) and password**.
- **Only the person themselves creates their account** (self-registration). Nobody — not an admin, not the
  superadmin — creates accounts for others.
- The superadmin **makes admins** out of registered users (and can return them to students).
- Their grades (quizzes, numeric tasks, labs, completed modules) are visible **to them and to the
  administration**, nobody else.
- Roles: **student**, **admin**, **superadmin**. There is exactly **one** superadmin.
- Different access per role.

## 2. Backend choice

The site is static (GitHub Pages) and offline-first. A multi-user system needs a server that owns
identities and enforces access. Options considered:

| Option | Auth | Access control | Cost / ops | Verdict |
|---|---|---|---|---|
| **Supabase** (hosted Postgres + Auth) | email + password, email confirmation, password reset built in | Postgres Row Level Security — enforced in the database, not in the browser | free tier fits a course; no server to run | **chosen** |
| Firebase | built in | Firestore rules (own language) | free tier; vendor lock-in, no SQL for admin reports | no |
| Own server (FastAPI/Node + Postgres on a VPS or Alex's Raspberry Pi) | write it ourselves | write it ourselves | a machine online 24/7, backups, TLS, patching | later, if ever |
| PocketBase (single binary) | built in | rules per collection | still needs a host | fallback if leaving Supabase |

Why Supabase: the security model lives in SQL (`supabase/migrations/`) that we test in CI against a
real Postgres; the browser only gets the public *anon* key, which is safe to publish because every
table is protected by RLS. Moving to self-hosted Supabase or plain Postgres later keeps the same SQL.

## 3. Roles and access

| Action | student | admin | superadmin |
|---|---|---|---|
| Register, log in, reset password | ✓ | ✓ | ✓ |
| Create an account for someone else | — | — | — |
| Read / write **own** progress | ✓ | ✓ | ✓ |
| Read own profile, change own username | ✓ | ✓ | ✓ |
| Read **all** profiles and progress (grades table) | — | ✓ | ✓ |
| Change anyone's progress | — | — | — |
| Make a user admin / back to student | — | — | ✓ |
| Change the superadmin's role, create a second superadmin | — | — | — (impossible by design) |
| See the role-change audit log | — | ✓ | ✓ |
| Create / delete study groups, add or remove students | — | ✓ | ✓ |
| See the names of **own** groups | ✓ | ✓ | ✓ |
| See who else is in a group | — | ✓ | ✓ |
| Own notes, bookmarks, settings, reading history: read / write | ✓ | ✓ | ✓ |
| Someone else's notes, bookmarks, settings, history | — | — | — |
| Send feedback (signed in, **confirmed email**, ≤ 10/h, ≤ 50/day) | ✓ | ✓ | ✓ |
| Read own feedback and its status (not the staff note) | ✓ | ✓ | ✓ |
| Read all feedback, change status and staff note | — | ✓ | ✓ |
| Edit the text of a feedback message | — | — | — |
| Delete a feedback message (spam) | — | — | ✓ |

Rules enforced in the database:
- `profiles.role` cannot be changed by an UPDATE from the browser (column privileges); only
  `set_role()` changes it, and only when the caller is the superadmin.
- A unique partial index allows at most one row with `role = 'superadmin'`.
- `set_role()` refuses to touch the superadmin row and refuses to grant `superadmin`.
- The first superadmin is assigned once from the Supabase SQL editor with
  `bootstrap_superadmin(email, username)`, which the browser roles cannot execute. It accepts only a
  *confirmed* email whose account has exactly that username, drops sessions issued before the promotion,
  and refuses to run once a superadmin exists.
- `progress.data` must have the shape the pages expect (arrays of strings, objects of objects), so one
  malformed row cannot break the admin table; `updated_at` is set by the server on insert and update.
- Unconfirmed sign-ups do not appear in the admin view.
- Progress rows are writable only by their owner; admins read them, nobody else.

## 4. Data model

```
auth.users (Supabase)            1 ── 1  profiles(id, username, email, role, created_at)
                                         │
                                         1 ── 1  progress(user_id, data jsonb, updated_at)
role_audit(id, actor, target, old_role, new_role, at)
view student_progress (security_invoker): profiles ⋈ progress — RLS of both tables applies

profiles 1 ── n  user_notes(user_id, module_id, anchor, label, body ≤ 8000, created_at, updated_at)   cap 2000/user
profiles 1 ── n  user_bookmarks(user_id, module_id, anchor, label, created_at, updated_at)          cap 1000/user
profiles 1 ── 1  user_settings(user_id, data jsonb: readyOnly, resumeOnOpen, notesPanel, firmwarePath)
profiles 1 ── 1  user_history(user_id, items jsonb ≤ 30 lessons)
profiles 1 ── n  feedback(id, user_id → set null, module_id, section_key, anchor, kind, body, page_lang,
                          status, staff_note, created_at, updated_at)
```

`progress.data` has the same shape as the browser store (`done`, `checks`, `quiz`, `tasks`, `labs`), so the
existing pages keep their interface (`window.UAVProgress`).

## 5. Sync rules (browser ↔ server)

- Logged out: `LocalProgressStore` as today.
- Logged in: `ServerProgressStore` keeps a local copy for offline use and pushes the merged document.
- First login on a device merges local and server progress: union of done modules, checks, solved tasks
  and imported lab results; best quiz result per module. Nothing is lost when a student who studied
  anonymously creates an account.

## 6. Honest limitation: grades are self-reported

Quizzes and numeric tasks are graded in the browser, and their answers ship with the page. A determined
student can write any score into their own progress row. That is fine for self-study and fine for an
admin who wants to see who is working; it is **not** an exam. Phase 3 moves grading for scored work to a
server function (answers stay on the server, the function writes the score), and lab results already
carry the grader's JSON (`uav-lab-result/1`) that a server can re-verify.

## 7. Phases

| # | Phase | Done when |
|---|---|---|
| 1 ✅ | Schema, roles, RLS, superadmin rules — `supabase/migrations/`, tests in CI against Postgres 16 | policy tests pass for every cell of the access table |
| 2 ✅ | Account page (register/login/logout/reset), server progress store with merge, admin page (grades table, per-student detail), superadmin role management — behind the feature flag | Playwright tests with a fake backend pass; site unchanged with the flag off |
| 3 ✅ | Exams with private banks graded in the database (section 11) | an exam score cannot be written or answers read from the browser |
| 4 | Groups/cohorts (admin sees own group, section 12), CSV export, deadlines | cohorts done; CSV export and deadlines open |

## 8. Going live (done 2026-12-03, self-hosted)

The accounts run on Alex's VPS, not on supabase.com: PostgreSQL 17, Supabase Auth (GoTrue) and PostgREST
under systemd on `127.0.0.1`, behind Caddy at `https://learn.voron-cloud.uk` (`/auth/v1`, `/rest/v1`).
The full record, scripts and checks are in `docs/DEPLOY-VPS.md`; this section keeps only what matters
for the access rules.

1. The order was kept: the superadmin was created through the Auth admin API on localhost and
   promoted with `bootstrap_superadmin` **before** the API routes were added to Caddy and the anon key was
   published in `assets/backend-config.js` (`tools/vps/backend/setup-superadmin.sh`).
2. Migrations `0001`–`0009` are applied by `tools/vps/backend/apply-migrations.sh`; after the upkeep
   install (`tools/vps/install-upkeep.sh`) new files are applied automatically after each site update.
3. Public sign-up is off (`GOTRUE_DISABLE_SIGNUP=true`, `signupOpen: false` in the site config) until SMTP
   works: confirmation mail cannot be sent yet. Minimum password length 10.
4. Secrets (JWT secret, database passwords, SMTP key) exist only in `/etc/uav-backend` on the server.
   The repository holds only the public anon key. Never put the `service_role` key in the repository.
5. Live review of the deployed backend: `tools/vps/review-backend.sh`, findings A-037…A-042 in
   `docs/audit/REGISTER.md`.

Known limits: sign-up requires a username, so dashboard invites, magic links and OAuth sign-ups are
rejected by the profile trigger (by design for now). Usernames can be probed through rename errors —
accepted: it reveals who is enrolled, not emails or grades.

## 9. Files

| Piece | File |
|---|---|
| Schema, roles, RLS | `supabase/migrations/0001_accounts_roles_progress.sql` … `0009_profile_avatar.sql` |
| Policy tests (Postgres 16, CI job `database-access-rules`) | `supabase/tests/test_rls.py`, `test_exams.py`, `test_cohorts.py`, `test_language.py`, `test_notes_bookmarks_feedback.py`, `test_zz_concurrency.py` (races, several connections), `supabase_stub.sql` |
| Notes, bookmarks, settings, history: local store and sync | `assets/user-data.js` (merge rules tested in `tests/js/userdata.test.js`) |
| Lesson-page bar, heading buttons, notes panel, feedback dialog, lists | `assets/notes.js`; lists on `pages/progress.html`, `pages/account.html`; feedback panel on `pages/admin.html` |
| Feature flag and keys | `assets/backend-config.js` |
| Auth, sync, merge, staff API | `assets/account.js` (merge rules tested in `tests/js/merge.test.js`) |
| Pages | `pages/account.html` + `assets/account-page.js`, `pages/admin.html` + `assets/admin-page.js` |
| supabase-js 2.45.4 (MIT), vendored, loaded only when enabled | `assets/vendor/supabase/` |
| UI end-to-end with an in-memory fake backend | `tests/e2e/accounts.e2e.js`, `exams.e2e.js`, `cohorts.e2e.js`, `notes.e2e.js`, `fake-supabase.js` |

Login is by email; the username is the public handle shown to the administration (logging in by
username would need a lookup that reveals which emails exist).

## 10. Security review (2026-11-09)

An independent review (`docs/reviews/security-2026-11-09.md`) found no way to exceed the access matrix
and six edge issues, all fixed with tests: bootstrap could promote an unconfirmed pre-registration of the
owner's email (M1); a malformed progress row could blank the admin table (M2); another account's local
progress on a shared browser could merge into the next account (M3); unconfirmed sign-ups listed as
students and CSV formula injection (L1); forged `updated_at` (L2); username probing accepted (L3).

## 11. Exams: real grading

Module quizzes cannot hide their answers: the repository and the site are public. Real grading therefore
uses **exams whose question banks exist only in the database** (`supabase/migrations/0002_exams.sql`).

| Who | Can |
|---|---|
| admin, superadmin | upload a bank (JSON, the course quiz format plus exam settings), publish or unpublish it, delete it while nobody has taken it, see every attempt and export CSV |
| student | see published exams, start an attempt (random subset of questions **without answers**, timer), resume it after a reload, submit once |
| database | grades the submission, enforces the deadline (+30 s grace, never past `closes_at`), the attempt limit (also under parallel requests) and the exam window, freezes a bank and the grading settings once anyone has taken it, shows the answer review only after the last allowed attempt or after the exam closes |
| nobody | read the bank from the browser as a student, write or change a score, delete an attempt — not even the superadmin |

Bank format (`pages/admin.html` → "Загрузить банк JSON"):

```json
{"title": "Final: power and batteries", "pass_pct": 70, "questions_per_attempt": 10,
 "time_limit_min": 20, "attempts_allowed": 2, "show_review": true,
 "questions": [{"q": "...", "options": ["...", "..."], "answer": 1, "explain": "..."}]}
```

Keep real exam banks **out of the repository** — a bank committed to a public repo is a published answer key.
Tests: `supabase/tests/test_exams.py` (22), `tests/e2e/exams.e2e.js` (upload → publish → take → resume →
grade → admin results).

## 12. Study groups (cohorts)

A group is a label for filtering, not a permission: staff already read every student, so groups change
nothing in the access matrix (`supabase/migrations/0003_cohorts.sql`).

| Who | Can |
|---|---|
| admin, superadmin | create and delete groups (renaming is allowed by the database, no button yet); add a student to several groups, remove them; filter the grades table by group or "без группы"; CSV of exactly what the table shows, with a `groups` column |
| student | see the names of their own groups on the account page — not the other members, not other groups |
| nobody | join or leave a group by themselves, forge who added whom or when (set by the database) |

Deleting a group deletes only the memberships; grades and accounts stay. A demoted admin loses access to
groups at once (the policies call `is_staff()` on every query).
Tests: `supabase/tests/test_cohorts.py` (11), `tests/e2e/cohorts.e2e.js` (create → add → filter → CSV per
group → student view → remove → delete).

## 13. Security review of exams and cohorts (2026-11-09)

Second independent review (`docs/reviews/security-2026-11-09-exams-cohorts.md`), all findings fixed in
`supabase/migrations/0004_exam_hardening.sql` and the pages, each with a regression test that fails without the fix:
parallel `exam_start` calls could exceed the attempt limit and harvest the key from a second attempt (H1);
staff could move questions out of a frozen bank and regrade running attempts (M1); the deadline ignored
`closes_at` (L1); answers were stored unbounded and odd numbers aborted the submit (L2); a taken exam's title
and grading settings could change (L3); the review of attempt 1 was the key for attempt 2 (L4); exam picks
survived logout on a shared browser (L5); browser roles kept sequence privileges; CSV quoting missed `\r`.
Cohorts were found sound.


## 14. Notes, bookmarks, feedback, settings

Migration `supabase/migrations/0007_notes_bookmarks_feedback_settings.sql`, tests
`supabase/tests/test_notes_bookmarks_feedback.py` (52), `tests/js/userdata.test.js`, `tests/e2e/notes.e2e.js`.
Independent review (2026-11-26) fixes are folded in: conflict copies instead of overwrites, versioned saves on
every push, no cap-state oracle, Unicode white space in feedback, kept unsynced rows on an expired session,
per-row pushes, settings tied to their account, staff paging.

### What the student gets

- On every lesson page: «☆ В закладки» for the lesson, «✎ Конспект» (a side panel; a bottom sheet on a phone),
  «⚑ Сообщить разработчику», and the same three as small buttons in every section heading.
- Notes are plain text (≤ 8000 characters per note: one for the whole lesson, one per section), saved
  automatically after a pause, with a visible saved / not saved state and a counter near the limit.
- `pages/progress.html`: «Закладки» and «Конспекты» with search, a course-section filter, editing in place,
  delete, and one `.md` export of every note. `pages/account.html`: the newest five of each, the settings, and
  the student's own feedback with its status.
- `pages/admin.html` (staff): «Обратная связь» with filters by status, type and section, a link to the exact
  place (lesson + heading anchor), status change and an internal staff note.

### Anchors

A place in a lesson is `(module_id, anchor)`; `anchor` is the id of a section heading, `''` = the whole lesson.
Section headings (`h2`, `h3`, `h4.md-subheading` anywhere inside the lesson body `.module-body`, diagnostics
cards included — the selector of `assets/history.js` `headings()`) have stable ids from the build
(`scripts/content_pipeline.py` `assign_heading_ids`, since 2026-11-27; `scripts/check_rendering.py` fails a page
where one is missing, `tests/py/test_heading_ids.py`): a slug of the heading text — Cyrillic transliterated,
`[a-z0-9-]`, at most 60 characters, `-2`, `-3` for a repeated text on the same page — so adding a heading above no
longer moves the anchor. Renaming a heading does (its notes stay listed with the saved `label`, unattached), and so
does inserting a second heading with the same text above an existing one (the `-2` moves). Neither a slug nor a
`-N` suffix ever looks like `sec-N`.
Across languages: a page that shows the source text (module not translated) or a translation that matches the
current source (`source_hash` fresh) reuses all source-language ids when its heading structure is the same; a
stale translation reuses only the `h2` ids (the fixed skeleton Теория, Практика, Диагностика, … — when the `h2`
count matches) and its sub-headings get slugs of their own text, because a stale translation can have the same
number of steps with different content and a note must never open on a different section. So a note on a section
heading follows the user into another language where that language's translation is up to date (and on `h2`
sections always); elsewhere it stays in the lesson's notes, unattached. Capstone and project pages have
build-generated headings and always share their ids.
Before that the ids were positional (`sec-N`, assigned in the browser). Data saved then is migrated in the browser
on the lesson page, where the headings are known: `UAVUserData.migrateAnchors()` (`assets/user-data.js`
`migrateRows`, unit-tested) moves notes, bookmarks and their copies (`sec-N-copy-K`, always together with their
original) to the new ids — by the saved heading text when the lesson changed since, else by position — and the
next push sends them under the new anchor and deletes the old server row (a row the server never saw is just
dropped), so old and new rows never coexist. Reading history needs no migration (the lesson's entry is rewritten
on every visit) and feedback is server-only; for both, and for any old `#sec-N` link (progress and account lists,
staff feedback list), the lesson page resolves `sec-N` on load (and on an in-page change to such a hash) — by the
heading text saved with it in this browser (history entry, not yet migrated note or bookmark), else the N-th
heading — and fixes the address. Sync must send the migrated anchors; the server needs no change (the anchor
check `^[A-Za-z0-9_-]{0,80}$` of 0007 accepts both forms; no user data existed before the change). Text highlights (phase B) need a different
anchor (text quote + offsets) and will get their own table; nothing here blocks that.

### Sync rules

- Guests and accounts-off: everything lives in localStorage (`uav-student:notes:v1`, `…:bookmarks:v1`,
  `…:settings` + `…:ready-only`, `…:history:v1`). The site works exactly as before with `enabled: false`.
- Signed in: after login the browser pulls its rows, merges and pushes; each local change is pushed after a
  short pause (history after 10 s). Logout pushes first and refuses (as for progress) when something would be
  lost; then notes, bookmarks and history are wiped from the browser (settings stay).
- The row version is the server's `updated_at` (`clock_timestamp()`); the browser compares it only with the
  version it last saw, never with its own clock.
- At login and when the tab comes back into focus (at most once a minute) the browser pulls and merges: unchanged
  server row → ours goes up; clean local row → the server's comes down.
- Every push of a note goes through `save_note(module, anchor, label, body, expected)`, which writes only over the
  version the browser saw and otherwise returns the stored one. So two signed-in devices never overwrite each
  other; a conflict is merged on the spot.
- A conflict (at login or on a push) never loses text: equal texts → nothing to do; otherwise one note with both
  texts, the server's first and this device's under «— копия с этого устройства, … —». If both together exceed
  8000 characters, the server note stays untouched and this device's text becomes its own note with the anchor
  `<anchor>-copy-N` (`copy-N` for the whole lesson) and the label «(копия с другого устройства)» — both live on the
  server. A note deleted on one device and edited on another survives (the delete is conditional on the version).
- Each row is its own request: a row the server refuses (shape) stays local with the reason shown on the progress
  page and in the logout message, and does not hold the other rows back.
- A session that ends by itself (expired or revoked token) keeps the notes and bookmarks that never reached the
  server, together with the owner mark; the same account pushes them at its next login, any other account wipes
  them first (as for progress, review 2026-11-09 M3). Only a logout by the user wipes everything.
- Settings: last write wins (row level). They carry the id of the account that last synced them
  (`uav-student:settings-owner`); another account signing in on the same browser gets its own settings (or the
  defaults), never the previous person's. A guest's change makes them a guest's settings again, which the next
  login takes into that account. History: newest `at` per lesson wins, 30 lessons at most.

### Feedback rules

Only `send_feedback()` creates a message: caller signed in, email confirmed (`profiles.confirmed_at`), at most
10 per hour and 50 per 24 h (the caller's profile row is locked, so parallel calls cannot exceed it), type
`error / unclear / idea / other`, up to 4000 characters with at least 10 that are not white space of any kind
(newlines, tabs, NBSP and other Unicode spaces do not count), a lesson or a course section.
The author reads their messages and the status; `staff_note` is an internal working note and is not granted to
the browser role — staff read it through `feedback_for_staff()` and change status and note through
`feedback_set()` (no direct UPDATE grant, so nobody edits the text). `feedback_for_staff(p_before, p_limit)` pages
by date (500 per page, «Показать более старые» on the admin page). The superadmin can delete a message
(`feedback_delete()`, spam). Deleting an account deletes notes, bookmarks, settings and history and keeps
feedback without an author.

### Security review of the new tables (2026-11-26)

- RLS on all five tables; every function `security definer` with `set search_path = ''`; default Supabase grants
  revoked; column-level grants: the browser cannot write `created_at` / `updated_at` (set by the server) or
  `staff_note`, cannot insert or update `feedback` at all; sequences without browser privileges.
- Personal data is owner-only for every role, staff included (notes can be private thoughts; history is not a
  grade, so it is not in `progress.data`, which staff read).
- Abuse limits: row caps by trigger (2000 notes, 1000 bookmarks, serialised per user with an advisory lock, an
  upsert of an existing row passes at the cap; a row for another user is left to RLS, so the trigger reveals
  nothing about other users' rows and takes no lock on their key), size checks on every text and jsonb column, settings accept known
  keys and types only, history accepts ≤ 30 objects with `id` and `at`.
- Rendering: notes and feedback are shown with `textContent` / escaped HTML only, never as markup.
- Accepted: an anchor follows its heading's text, so renaming a heading orphans its notes (still listed, with the saved label); a student can write any text into their own notes (only they
  see it); feedback text is visible to staff with the author's username (said in the dialog).

## 15. Sign-up errors a student sees (7 December 2026)

Alex hit a sign-up that did nothing on the phone: the form was filled in, the button did nothing, nothing was said.

**Cause, two faults on top of each other.**

1. The name field was `pattern="[a-z0-9_]{3,32}"`, and an HTML pattern is case-sensitive. The iOS keyboard
   capitalises the first letter of a plain text field unless the field says otherwise, so `jarikon1234` was typed as
   `Jarikon1234` and the pattern refused it. `account.js` lowercases the name itself, so the form was stricter than
   the code behind it.
2. **Why nothing was said.** `gc-button` is not form-associated, so the page submits by hand with
   `form.requestSubmit()` — and `requestSubmit()` runs the browser's own validation first: when a field fails it, the
   browser shows its bubble and **never fires `submit`**. The page's own handler, with its `reportValidity()` and its
   messages, was never reached. The bubble is drawn next to the field, and on a phone the keyboard covers it. So
   *any* field the browser refused — a short password, a mistyped address — produced a button that does nothing, on
   every form of the page. The capitalised name is simply the one Alex ran into first.

Every form of the page is now given `novalidate` at runtime (`form.noValidate = true`, in `wireSubmit` and in the
preview path), so the submit always reaches the page, and the page writes the reason into
`[data-acc-msg]` where the student is already looking for messages.

**Fixed:**

- the name field takes capitals (`[A-Za-z0-9_]{3,32}`) and `assets/account-page.js` lowercases it while it is typed,
  so the student sees the name he will actually get;
- `autocapitalize="none" autocorrect="off" spellcheck="false"` on the name and e-mail fields of every form, so the
  keyboard stops capitalising and correcting them (the same silent refusal was waiting for the e-mail on Android);
- the page says what is wrong itself (`UAVAccount.invalidReason`, shared with the admin page) instead of trusting the browser's bubble, and names the
  characters to remove when the name has any;
- `tests/e2e/accounts.e2e.js` case 3 holds the line: a capitalised name is lowercased and accepted, and a short
  password and a forbidden character each produce a Russian message in the page;
- a `title` on the name and password fields, and a hint under the name field that says capitals become small letters;
- the form says the confirmation letter comes from `noreply@voron-cloud.uk`, to look in the spam folder, and that a
  repeat letter is sent once a minute.

**Server messages, in Russian.** GoTrue answers in English, and `humanError` now translates the ones a student runs
into (texts checked against `https://learn.voron-cloud.uk/auth/v1/signup` on 7 December 2026 — two probes that
created nothing and sent no mail):

| GoTrue | What the student reads |
|---|---|
| `Password should be at least 8 characters.` (`weak_password`) | the password is short: at least 10 characters |
| `Unable to validate email address: invalid format` | the address needs the form name@domain, no spaces, no non-Latin letters |
| `For security purposes, you can only request this after N seconds` | wait N s; a letter goes out once a minute |
| `Error sending confirmation email` | the server could not send the letter, the account was not created |
| `email rate limit exceeded` | the server has used up today's letters |

The site's own minimum is 10 characters and the server's is 8, so the site's number is shown; a server that asks for
more wins (`Math.max`).

**Not closed.** The exact line Alex saw on the phone is still unknown: `journalctl -u uav-auth` is unreadable as
`sudev` (the user is in neither `adm` nor `systemd-journal`), so the server's own view of that attempt is not
available. The fix above covers the only failure that reproduces from the markup; if a sign-up still fails after it,
the next step is to add `sudev` to `systemd-journal` and read the attempt.

## 16. Adding a user as the superadmin (7 December 2026)

Alex: «еще понадобиться механизм добавления пользователя средствами суперадмина».

**What cannot be done, and why.** An account lives in `auth.users`, which belongs to Auth: it hashes the password,
keeps the identities and sends the mail. The only way to create one from outside a sign-up form is the admin API
(`POST /auth/v1/admin/users`, `POST /auth/v1/invite`), and that needs a `service_role` token. That key is the whole
database with the rules switched off, so it stays on the server (`/etc/uav-backend`, minted for 300 s by
`jwt.py` when a script needs it) and never reaches a page. **The admin page therefore cannot create an account**, and
no amount of UI changes that.

**What is done instead.** The database holds the half that can live in it: `public.invites` (migration 0014) is the
roster of people who are expected — the address, the name they should get, the role and the group. `handle_new_user`
consumes the row when the account appears, whichever way it appeared:

| Path | Who does it | Account created by | Password |
|---|---|---|---|
| the roster row **and the letter** (default since 8 December) | superadmin, on the admin page | Auth, when the letter is sent; the link confirms the address | his own, asked for on the account page after the link |
| the roster row alone | superadmin, on the admin page | the student, on `pages/account.html` | his own, at sign-up |
| `add-user.sh --invite` | superadmin, on the server | Auth, which e-mails an invitation link | his own, after the link |
| `add-user.sh --password` | superadmin, on the server | Auth, e-mail already confirmed | temporary, handed over in person |
| `add-user.sh --row-only` | superadmin, on the server | the student, on `pages/account.html` | his own, at sign-up |

- **The row:** `email` (lower case, the primary key), `username` (optional — empty means the student picks it; set
  means the roster's name wins over the one he types), `role` (`student` or `admin`, never `superadmin`),
  `cohort_id`, `note` for staff, and `used_at` / `used_by` written by the database. `created_by` is
  `coalesce(auth.uid(), new.created_by)`: a logged-in client cannot name anybody but itself, while a server-side
  insert (`add-user.sh` runs `psql` as `postgres`, where there is no JWT) may say who asked for it.
- **Checked while the form is open:** an address that already has an account and a name that is taken are refused
  there and then, not at the student's sign-up.
- **Rules:** staff read the roster (an admin running a group has to see who is expected), **the superadmin alone
  writes it** — an invite carries a role, so whoever writes one can hand out `admin`. A used row is history: it
  cannot be edited, only deleted.
- **The audit log** gets the row when an invite hands out `admin`, with the superadmin who wrote the invite as the
  actor: a role never appears without a name against it.
- **An invitation link** signs the student in with no password of his own, so `account.js` reads `type=invite` from
  the hash and shows the "new password" form (as it does for a recovery link). The link has to land on
  `/pages/account.html`: that form lives in `account-page.js`, which the home page does not load, so `add-user.sh`
  sends `redirect_to` with the invitation — without it the student arrived signed in with nothing asking for a
  password.
- **Migrations 0014 and 0015 apply themselves** once `tools/vps/install-upkeep.sh` has run (it applies pending
  migrations after every site update). Until then the admin panel is there but the table is not; PostgREST answers
  `Could not find the table 'public.invites' in the schema cache`, which `humanError` turns into the "not enabled on
  the server yet" line (it knew only the missing-column form until the check of 7 December).

**Tests:** `supabase/tests/test_invites.py` (19 cases: who may write, the checks, the consumed row, a deleted invite,
a deleted group, a sign-up with no invite), `tests/e2e/accounts.e2e.js` case 14 (the panel, a refused address and
name, an admin who may not write one).

**The letter (8 December).** Alex wrote an invite on the admin page and nothing arrived: the roster row alone sends
nothing, and the page said so only in a paragraph nobody reads before pressing the button. The form now sends the
letter by default (a "Send the letter" tick, and a button on every row to send it later or again). It needs no key:
`account.js` `mailInvite` calls the public sign-in-by-mail endpoint (`signInWithOtp`, `shouldCreateUser: true`),
which anyone may call while sign-up is open. In GoTrue v2.177.0 (`internal/api/magic_link.go`) an address without a
confirmed account goes through the ordinary `Signup` with a random 33-character password and the `data` passed
along, so the account appears at once, `handle_new_user` consumes the roster row, and the mail is the standard
"confirm your sign-up" letter; for an address that is still unconfirmed the same call sends it again. The account
needs a name from the start, so a row without one gets a name made from the address, free among the accounts the
superadmin's page has loaded. The metadata carries `invited: true`; `account.js` shows the "new password" form
while that flag is set and `password_set` is not, and `updatePassword` sets `password_set`. When sign-up is closed
the server answers "Signups not allowed for otp" and the page says that the letter did not go out. Tests:
`tests/e2e/accounts.e2e.js` cases 14 (the letter with the row, without it, from the list, the made-up name) and 16
(the invitee is asked for a password once).

**Deliberately not built:** a page that creates the account itself. It would need either the service_role key in the
browser (the whole database, in a page) or a new service on the VPS holding that key and trusting a JWT — a second
backend to secure, for a button the superadmin presses a few times a term. The two paths above cover the cases
without that risk, and `main`'s rule stays: no secret in the repository, no secret in a page.

### What the independent check of 7 December found

The privilege model held: a student or an admin could not read, write or alter an invite, the early `return new` in
`stamp_invite` turned out unreachable from any client (the column grants leave `used_at` and `used_by` to the definer
function alone), no `search_path` hole, no half-created profile on any failure path, no secret and no XSS. What it
broke was the other half — `stamp_invite`'s "a used row is frozen" rule fires on PostgreSQL's own referential
actions, so **three ordinary deletions failed**: a cohort an invited student had joined (any admin, from a button),
a student who used an invite (the Auth admin API would 500), and the profile that wrote any invite — which made the
superadmin undeletable as soon as he wrote one. Migration 0015 runs the trigger only at `pg_trigger_depth() = 0`,
replaces `invites_used_together` with "used_by implies used_at", fixes the `FOUND` guard, keeps the roster's name
only while it is free, and keeps `cohort_members.added_by`. Register: A-099 … A-105.

## 17. Usernames as people write them (8 December 2026)

Alex: «Пусть будет имя с большой или маленькой буквы, это пользователю решать. И латиница, и кириллица. И давай
спецсимволы разрешим самые ходовые для имён, кроме опасных».

- **Allowed** (migration 0016, `public.valid_username()`, mirrored by `usernameProblem()` in `account.js`): Latin and
  Cyrillic letters, Ukrainian і ї є ґ included; digits; inside the name space, `_`, `-`, `.` and the apostrophe
  (`'` or `’`, as in Мар'яна). It starts and ends with a letter or a digit, has no double space, 3–32 characters.
  The case is kept as typed. Everything else is refused, and the page names the characters to remove: `< > " & / \`
  `` ` `` `$ ; % { }`, emoji, control and invisible characters — nothing that could break a page, a CSV export or a log.
- **Uniqueness** is on a skeleton, `public.username_key()` (mirrored by `usernameKey()`): lower case, the Cyrillic
  letters that look like Latin ones folded onto them (а е о р с у х к м т в н з і ї ё ґ), every separator folded onto
  one. So "Voron", "voron", "Vоron" with a Cyrillic о, and Cyrillic "Ворон" against Latin "Bopoh" cannot coexist and
  pose as each other, while "Ворон" and "Voron" can. The old case-sensitive unique constraints are replaced by unique
  indexes on the skeleton; the invite trigger, the sign-up trigger and the one-time superadmin bootstrap compare by it.
- **Existing names** (all lower-case `a-z0-9_`) are valid under the new rule and collide with nothing, so the migration
  only replaces constraints.
- **Tests:** `supabase/tests/test_rls.py` (18 refused names, 14 accepted ones, six look-alike pairs, the same name in two
  scripts), `test_invites.py`; `tests/e2e/accounts.e2e.js` cases 1c and 14.
