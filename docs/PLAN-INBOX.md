# Plan inbox: Alex's corrections for the scheduled runs

Every scheduled slot reads this file before its step (rule 0 in `docs/DEV-PLAN-4W.md`).
New notes go to "Open" with the date and the target: "next run", a slot number, or "standing"
(applies to every run from now on). A run that applies a one-off note moves it to "Done"
with the slot number and commit; standing notes stay in "Standing".

## Open

- 2026-12-08 (Alex): **pause for 24 hours from midnight Kyiv** (22:00 UTC 8 Dec to 22:00 UTC 9 Dec), usage limits are running out. Tonight's midnight audit runs as the last act; no hourly step or image runs inside the pause and none is armed for it. The chain resumes with the hourly step at 22:10 UTC on 9 Dec (already scheduled), which re-arms +1/+2 h as usual.

- 2026-12-04 (Alex): token and workflow optimization plan saved in `docs/OPTIMIZATION-PLAN.md`; **do not adopt any item until Alex says which**.

## Standing

- 2026-12-03 (Alex): run one plan step every hour, not every 6 hours. Keep the hourly chain armed (two tasks ahead) at the start of each run.
- 2026-12-04 (Alex): after every hourly step, re-plan the next hourly runs from the results so far and from these notes. The run executes the top row of `docs/NEXT-STEPS.md` and ends by rewriting that file (rules there).
- 2026-12-04 (Alex): the command «автозапуск вне очереди» in chat means: run the top row of `docs/NEXT-STEPS.md` now, as an hourly run would (including the re-plan at the end); the hourly chain is not shifted.
- 2026-12-04 (Alex): every midnight (Europe/Kyiv) an audit run: what was done in the day, what is planned, what lags; report in `docs/daily/YYYY-MM-DD.md`, NEXT-STEPS updated. Each audit run arms the next one («UAV plan: midnight audit»).
- 2026-12-04 (Alex): the midnight audit is also sent to Alex by email (irreligious86@gmail.com, Gmail connector): a short summary in Russian with the link to the day's report in the repository. Nothing else is ever mailed without a new request.
- 2026-12-08 (Alex): images are made every hour, not only while his desktop is linked: **each hourly run, besides the top row of the queue, styles one lesson with a hero image** (one lesson per hour). Images are rendered in the container (`tools/img/render3d/`, `docs/GRAPHIC-STYLE-PLAN.md` § "Hourly image"), next lesson from that section's order; each image goes to Alex with a link for approval.

## Done

- 2026-12-08 (Alex): «включи в план разработки перевод на нужные языки также диаграммы» — English diagrams are already complete; Ukrainian diagrams (L8a) moved from last into the queue as row 3 of `docs/NEXT-STEPS.md`, with a per-batch count and check (`docs/audit/LANGUAGES.md`).
