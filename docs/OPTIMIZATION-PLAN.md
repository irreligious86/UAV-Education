# Token and workflow optimization plan

**Status: saved, not adopted.** Alex, 2026-12-04: "пока ничего, но план оптимизации сохрани". Nothing below is
in force until Alex says which items to adopt. Drafts for items 3, 7 and 9 are in `docs/optimization-drafts/`
(`.draft` files: not read by the build, not active rules).

Source of the idea: a post with ten rules for saving tokens in Claude Code, mapped onto this project.

| # | Rule | Today | Proposed change | Draft |
|---|---|---|---|---|
| 1 | Set auto-compaction to your own threshold | default compaction; one long session grows until it compacts | mostly solved by item 8 (a fresh session per step) | — |
| 2 | Each agent its own model | every agent runs on the strongest model | firmware-source and safety checks stay on the strongest model; fetching and comparing a few web pages goes to a mid model (Sonnet) | table in `AGENT-BRIEF.md.draft` |
| 3 | Scripts where a model is not needed | build and checks are scripts, but the test commands are retyped every run | one `check.sh` (build, all checks, e2e; `fast` mode without e2e) | `check.sh.draft` |
| 4 | Forbid extra work | side edits sometimes ride along | rule: do only the queue row in hand | in `CLAUDE.md.draft` |
| 5 | Plan first, then execute | in place: `docs/NEXT-STEPS.md` | — | — |
| 6 | Name the end goal | the queue has "Why now", no "Done when" | add a "Done when" column to the queue | — |
| 7 | Clear requirements for agents | each brief written from scratch | brief template: goal, inputs, limits, output format, done-when | `AGENT-BRIEF.md.draft` |
| 8 | Clear context between tasks | **biggest leak**: every hourly run lands in the same long session | hourly runs as fresh sessions (clone, read `CLAUDE.md` and the queue, do the step, end); the midnight audit stays in the working session for the email | — |
| 9 | Keep CLAUDE.md short | there is none; rules are spread over PLAN-INBOX, CONTRIBUTING, the plan | a ~30-line `CLAUDE.md` that points to the other files | `CLAUDE.md.draft` |
| 10 | Lower thinking effort on simple tasks | same effort for everything | an effort mark per queue row; mechanical steps (publish, tick, re-plan) on low | — |

## Costs and risks to weigh before adopting item 8
- A fresh session knows only what is written in the repository, not this conversation: item 9 has to come first.
- If the fresh-session runs are not set to approve automatically, a night run stops at the first approval prompt.
- The Gmail connector may be unavailable in a fresh session: keep the midnight audit in the working session.

## Suggested order if adopted
9 → 3 → 7 and 2 → 6 and 10 → 4 → 8 (item 8 last, once a fresh session can work from the files alone).
