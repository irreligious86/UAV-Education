# Plan inbox: Alex's corrections for the scheduled runs

Every scheduled slot reads this file before its step (rule 0 in `docs/DEV-PLAN-4W.md`).
New notes go to "Open" with the date and the target: "next run", a slot number, or "standing"
(applies to every run from now on). A run that applies a one-off note moves it to "Done"
with the slot number and commit; standing notes stay in "Standing".

## Open


- **2026-12-17 (Alex): «экономный» режим на 18–24.12** — 2 шага в день (09:00 и 21:00 по Киеву), аудит раз в двое суток без письма, письмо только с недельным пересмотром (ночь на 21.12), картинки только при живом ПК; 16.12 всё ставили на паузу. Список выброса из плана (обзор 13.12) — ещё ждёт ответа.
- 2026-12-04 (Alex): token and workflow optimization plan saved in `docs/OPTIMIZATION-PLAN.md`; **do not adopt any item until Alex says which**.

## Standing

- 2026-12-16 (Alex): **language rule** — «английский первичный, если первоисточник был на английском; русский и украинский — перевод из первоисточника; переводить на английский из других языков допустимо лишь если первоисточник не был на английском». English first from the source, Russian and Ukrainian translated from the English; the full wording is in `docs/I18N.md` (section "The language rule").
- 2026-12-11 17:35 UTC (Alex): **cadence one step every 6 hours for the coming week** (to save usage limits). Each step: one queue row and one lesson render, kept small — no large parallel agent waves. Replaces the 3-hour cadence of 11 Dec 09:19; the next step is 21:00 UTC. The midnight audit stays. (Applied 11 Dec, `792d54b`; standing for the week; the cadence after about 18 Dec waits for Alex — review 13 Dec.)
- 2026-12-11 09:17 UTC (Alex): **stop using Fable for any task** (usage limits). The session runs on `claude-opus-5-5`; every helper agent is launched with `model: "opus"`; the weekly review (7 Dec rule) also runs on opus — the midnight-audit prompt was updated. Agents stopped on Fable are not resumed: fresh opus agents pick their work up from disk. This answers the 10 Dec question on the translators' model. (Applied 11 Dec, `25a5478`.)
- 2026-12-03 (Alex): run one plan step every hour, not every 6 hours. Keep the hourly chain armed (two tasks ahead) at the start of each run. (superseded 11 Dec: 6-hour cadence)
- 2026-12-04 (Alex): after every hourly step, re-plan the next hourly runs from the results so far and from these notes. The run executes the top row of `docs/NEXT-STEPS.md` and ends by rewriting that file (rules there). (superseded 11 Dec: 6-hour cadence — the re-plan after every step holds)
- 2026-12-04 (Alex): the command «автозапуск вне очереди» in chat means: run the top row of `docs/NEXT-STEPS.md` now, as an hourly run would (including the re-plan at the end); the hourly chain is not shifted. (superseded 11 Dec: 6-hour cadence — the command now runs as a scheduled step would; the 6-hour chain is not shifted)
- 2026-12-04 (Alex): every midnight (Europe/Kyiv) an audit run: what was done in the day, what is planned, what lags; report in `docs/daily/YYYY-MM-DD.md`, NEXT-STEPS updated. Each audit run arms the next one («UAV plan: midnight audit»).
- 2026-12-04 (Alex): the midnight audit is also sent to Alex by email (irreligious86@gmail.com, Gmail connector): a short summary in Russian with the link to the day's report in the repository. Nothing else is ever mailed without a new request.
- 2026-12-08 (Alex): images are made every hour, not only while his desktop is linked: **each hourly run, besides the top row of the queue, styles one lesson with a hero image** (one lesson per hour). Images are rendered in the container (`tools/img/render3d/`, `docs/GRAPHIC-STYLE-PLAN.md` § "Hourly image"), next lesson from that section's order; each image goes to Alex with a link for approval. (superseded 11 Dec: 6-hour cadence; since 12 Dec images are drawn on Alex's local GPU and skipped when his PC is offline)

- 2026-12-16 (Alex): **versioning after readiness** — lessons carry versions; a grade stays tied to the version passed; minor fixes leave progress alone; a major addition gets an "updated" badge and a delta quiz on the new material only; reference articles never affect grades. «пока еще вносим плановые правки, а вот с момента полной готовности начнём уже работать по этой схеме»: it starts at the ready tag (`docs/AUDIT-2026-12-16.md` §5, stage 8).

## Done

- 2026-12-16 (Alex): detailed audit and a plan to finish development, with the two change streams after readiness — done in `docs/AUDIT-2026-12-16.md` (PR #21); «Утверждаю» 16 Dec 09:28 UTC, the stages of §6 order the queue. «Мержи» 09:42 UTC: #17–#21 merged.
- 2026-12-16 (Alex): logs across the four firmwares, tools and methods — done as P9: `px4-logs`, `inav-blackbox`, `diag-logs` with quizzes and task banks.
- 2026-12-16 (Alex): short beginner articles from ardupilot.org — P10: `ap-quick-firmware`, `ap-quick-calib`, `ap-quick-prearm` merged 16 Dec (PRs #17 → #19 → #20).

- 2026-12-11 09:19 UTC (Alex): **cadence: one step of the plan every 3 hours** (send_later «UAV plan: step», each step arms the next at +3 h), **and every step makes one stylised render for a lesson that has none yet** — the hourly-image pause of 10 Dec ends. The hourly chain is retired. Ukrainian stays first in the queue; between steps the running translation and check batches continue. — **superseded 11 Dec 17:35 UTC** by the 6-hour cadence (note in Standing); the render per step moved to Alex's local GPU on 12 Dec; Ukrainian first is done (13 Dec).

- 2026-12-10 17:05 UTC (answered 11 Dec: no Fable): five parallel translators on `claude-fable-5-2` used up the 5-hour limit at about 16:40 UTC; five agents stopped mid-batch and were resumed after the 17:00 reset, three at a time. Throughput is bounded by the limit, not by the number of agents. Question to Alex: may translators and checkers run on a lighter model (opus) to get more lessons per limit window, or does everything stay on Fable. — **answered 11 Dec**: no Fable for anything, helpers on opus (note in Standing).

- 2026-12-10 16:20 UTC (Alex): **urgent, first priority: the Ukrainian translations** — every lesson and section translated and checked, and a Ukrainian caption under every graphic. Until Ukrainian is complete the queue is only this: lessons (L7), data strings (L6), quizzes and task banks (L8b), captions; several agents run in parallel (overrides "one agent at a time" for this work) and batches follow one another without waiting for the next hour. Alex switched the session to `claude-fable-5-2` the same minute: helper agents inherit the session's model (no `model` argument). — **done 13 Dec** (`47a5d86`): lessons, data strings, quizzes, task banks and captions translated and checked; the Fable switch was reversed on 11 Dec.

- 2026-12-10 (Alex): **hourly steps run on this model specifically** (the session model, `claude-opus-5-5`). The hourly chain is delivered into this session, so the steps run here; agents a step launches must not fall back to another model. Answered 10 Dec: **helper agents (translator, checker) stay, on this model too** — launch them with `model: "opus"`, never another model. The weekly Fable review (7 Dec rule) is his earlier explicit choice and stays until he says otherwise. L7 batch 6 was stopped mid-way on 10 Dec at 15:30 UTC; nothing of it is committed. — **answered**: the model part stands and was widened on 11 Dec (no Fable anywhere, the weekly review on opus too); the hourly chain was superseded by the 6-hour cadence on 11 Dec.

- 2026-12-09 (Alex): **cadence until 17:00 Kyiv on 10 Dec: one step every 3 hours** (limits). Steps at 17:00, 20:00, 23:00, 02:00, 05:00, 08:00, 11:00, 14:00 Kyiv (15:00, 18:00, 21:00, 00:00, 03:00, 06:00, 09:00, 12:00 UTC); **from 17:00 Kyiv on 10 Dec (15:00 UTC) hourly again**, as before. Each step: the top row of `docs/NEXT-STEPS.md` plus one lesson image, then the re-plan. Chain rule while this holds: a run keeps the next step armed (+3 h, two steps ahead at most; the step that lands on 15:00 UTC 10 Dec switches back to +1 h and +2 h). The midnight audit keeps its 22:00 UTC slot. (Replaces the pause note of 8 Dec: that pause ended at 15:00 UTC 9 Dec on Alex's word.) — **done**: eight 3-hour steps ran; hourly cadence resumed at 15:00 UTC 10 Dec.

- 2026-12-08 (Alex): «включи в план разработки перевод на нужные языки также диаграммы» — English diagrams are already complete; Ukrainian diagrams (L8a) moved from last into the queue as row 3 of `docs/NEXT-STEPS.md`, with a per-batch count and check (`docs/audit/LANGUAGES.md`).
