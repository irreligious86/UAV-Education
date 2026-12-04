# Next steps (rolling plan)

The working plan for the next hourly runs. **Every hourly run ends by rewriting this file** (Alex,
2026-12-04): it re-plans from what the run just found, from Alex's notes in `docs/PLAN-INBOX.md`, from the
audit register and CI, and from the backlog in `docs/DEV-PLAN-4W.md` (priority queue, then slot tables).
The next run executes the top row of the queue. The four-week plan stays the backlog and the record:
a finished step is still ticked there.

## How a run re-plans (last step of every run, after the commit of its work)

1. **Results of this run.** What was finished, what the checks found, what is left half-done. A
   half-done step stays on top; new findings of High severity or above go in right after it; an
   independent check that changed facts makes the next similar step include its own check.
2. **Alex's notes.** Every open note in `PLAN-INBOX.md` marked "next run" or with a slot number goes
   into the queue at the place it names; standing notes change the rules below.
3. **Blocked items.** Anything waiting for Alex (a command on the server, an answer to D1–D5, SMTP)
   moves to "Waiting for Alex" and never blocks the queue; when the answer arrives it goes on top.
4. **Health.** A red CI run or a failing check goes on top of the queue before any content work.
5. **Backlog.** The rest of the queue is filled from the priority queue, then the earliest open slots,
   keeping a check step after every content step that changes facts.
6. Rewrite the queue (6 rows), "Waiting for Alex", and add one entry at the top of the re-plan log
   (what changed and why; keep the last 12 entries). Commit with the run's work.

## Queue

| # | Step | From | Why now |
|---|---|---|---|
| 1 | Foundation batch A: apply the slot 13 findings, English first, then Russian; publish. Order: A-047 (high, EDT frames per ESC firmware), then A-048…A-055 (medium), then the 11 lows (A-056) | slot 14 | the checker's evidence is fresh; one high finding |
| 2 | Batch A web-only claims the checker could not reach (fetches timed out): Oscar Liang KV table, BLHeli_32 and BLHeli_S manuals, T-Motor MN4006 data, Gens Ace datasheet, PX4 controller-diagrams page, Beard BYU paper; fix what does not hold | new, from slot 13 | the check is incomplete without them; needs web fetches, so it runs while Alex may answer permission prompts |
| 3 | Foundation re-check, batch B (`f-power`, `f-frame-mech`, `f-components-choice`, `f-safety`, `f-regulations`, `f-remote-id-security`) | slot 15 | next batch; covers this week's edits of `f-power`, `f-safety`, `f-components-choice` |
| 4 | Foundation batch B: apply fixes, publish | slot 16 | |
| 5 | Foundation re-check, batch C (`diag-troubleshooting`, `eng-method-101`, `ops-maintenance`, `ops-weather`, `ops-case-studies`, `ops-field`) | slot 17 | |
| 6 | Foundation batch C: apply fixes, publish | slot 18 | |

## Waiting for Alex

| Item | What Alex does | Unblocks |
|---|---|---|
| Server upkeep | run `tools/vps/install-upkeep.sh` once (applies migration 0009 too) | automatic migrations, nightly verified backups, health report |
| New Caddy headers | run `tools/vps/refresh-web.sh` | CORS only for the site, HSTS and framing protection live (A-038, A-039) |
| Live backend review | run `tools/vps/review-backend.sh`, send the output | queue P5 live part; Auth rate limits behind the proxy (A-037) |
| SMTP | Brevo SMTP key, then `set-smtp.sh` | queue P8: open sign-up, confirmation mail |

## Re-plan log

| When (UTC) | After | Change and reason |
|---|---|---|
| 2026-12-04 06:30 | slot 13 (batch A check) | 9 medium-or-higher findings (A-047…A-055, one high) and 11 lows registered; the checker read firmware source but could not fetch 7 web sources, so a new step 2 verifies them right after the fixes instead of leaving the batch half-checked. Batches B and C move down one place. |
| 2026-12-04 06:00 | system set up | Rolling plan introduced on Alex's request; first queue built from the open slots 13–18; four items moved to "Waiting for Alex" so they do not stall the hourly runs. |
