# Plan inbox: Alex's corrections for the scheduled runs

Every scheduled slot reads this file before its step (rule 0 in `docs/DEV-PLAN-4W.md`).
New notes go to "Open" with the date and the target: "next run", a slot number, or "standing"
(applies to every run from now on). A run that applies a one-off note moves it to "Done"
with the slot number and commit; standing notes stay in "Standing".

## Open

(none)

## Standing

- 2026-12-03 (Alex): run one plan step every hour, not every 6 hours. Keep the hourly chain armed (two tasks ahead) at the start of each run.
- 2026-12-04 (Alex): after every hourly step, re-plan the next hourly runs from the results so far and from these notes. The run executes the top row of `docs/NEXT-STEPS.md` and ends by rewriting that file (rules there).

## Done

(none)
