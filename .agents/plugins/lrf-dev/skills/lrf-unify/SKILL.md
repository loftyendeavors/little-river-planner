---
name: lrf-unify
description: >-
  Use this skill for the daily unification check of the Little River Farm Planner (the scheduled
  "Daily unification check", 7:05 am ET), or when asked whether the project's rules, decisions and
  work in progress agree with docs/PRODUCT.md.
---

# The daily unification check

Owner's word, Dec 18, 2026: check every morning, before the day's work starts, that the project is one project. `docs/PRODUCT.md` is the single source of truth; this check finds what disagrees with it and either mends it or brings it to the owner. It never makes a decision of its own.

## What runs on a schedule

Each owns one job. A scheduled prompt holds only its safety rules and points to a skill here; the rules live in this repository.

| Name | Where | When (ET) | Job | Skill |
|---|---|---|---|---|
| LRF queue | Antigravity cloud automation (set up by the owner) | hourly | One conversation, one item | `/lrf-queue` |
| Antigravity feeder (laptop) | Claude scheduled task, the laptop's Chrome | hourly at :47, 7:47 am to 11:47 pm | Opens and nudges Antigravity conversations up to the ceiling; keeps the queue full | `lrf-feed` |
| Planner queue (Claude side) | Claude scheduled task, cloud | every 2 h at :17, 10:17 am to 10:17 pm | Readings, merges, a red main, the `lane:claude` queue | `/lrf-queue` |
| Daily unification check | Claude scheduled task, cloud | 7:05 am | This page | `lrf-unify` |

Only the feeder opens Antigravity chats through Chrome. A new schedule is added to this table in the same change that creates it.

## The checks, in this order

1. **Decisions written down.** Read the comments by `loftyendeavors` on issues and pull requests updated in the last 26 hours, and, when the claude.ai project "TLRF Crop Planner" can be read, its docs dated yesterday or today (names ending `-YYYY-MM-DD.md`). Every decision of the owner's must stand in `docs/PRODUCT.md` ("Decisions in force" or its section), or in `docs/IDEAS.md` if it is not scheduled. A missing one is added in the fix below, in his words, with its date and where it was given.
2. **Rules agree with the product page.** `AGENTS.md`, `CLAUDE.md`, `.agents/rules/`, the skills here, `DESIGN.md` and `docs/ROADMAP.md` against `docs/PRODUCT.md`. Where a mechanic contradicts it, the newest word of the owner's wins and the fix mends the older text.
3. **Schedules agree.** When the scheduled-task tools are present, list the Claude scheduled tasks: each should match the table above and hold no rule that contradicts this repository. Report a mismatch; never edit a scheduled task or the Antigravity automation.
4. **Work in progress.** `main` green at its head; open pull requests with no push for 2 days; claims over 2 hours old with no state written; two open pull requests or claimed issues on the same app file; preview pull requests waiting on the owner; the count of `blocked:owner`.

## The fix

One notes-only pull request, titled "Daily unification, <date>", for what checks 1 and 2 found: a decision copied into the product page, an older rule brought in line with a newer word. T1, merged on its gates. Recording a decision the owner already made is not a new decision.

Anything else goes to the owner, never into the fix: two of his words that contradict each other, a rule whose meaning for the product is unclear, closing or parking anything from the unification inventory, a new feature.

## The record

One comment on the "Daily unification" issue (#706), dated: each check, "agrees" or what was found and what was done (pull request number), and the owner's items, each as one decision with a recommendation.

## Closing message

At most 5 lines. "Unified, nothing for you" when nothing needs the owner; otherwise each item needing him, with a recommendation, and the fix's pull request number.

## Never

Make or guess a decision; close or park an issue or inventory item; edit a scheduled task, an Antigravity automation, the live plan, a greenhouse controller, Hydrawise or Cloudflare; put a secret anywhere.
