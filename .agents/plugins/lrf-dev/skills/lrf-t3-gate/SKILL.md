---
name: lrf-t3-gate
description: >-
  Use this skill whenever a change touches T3 Critical files (planning figures,
  saved data, sync, merge, snapshots, plan shape, or Cloudflare Workers) to verify
  all T3 gates before asking for merge.
---

# Little River Farm Planner T3 Critical Gate

A change to **any** of these paths is **T3 Critical** and must never be batched (`AGENTS.md` §1, §3):
- Planning figures: `js/engine.js`, `js/sowing.js`, `js/forecast.js`, `js/farmdates.js`, `js/week.js`, `js/succession.js`, `js/trays.js`, `js/waterfeed.js`
- Saved records & sync: `js/store.js`, `js/sync.js`, `js/merge.js`, `js/snapshots.js`, `worker/`
- Also check `js/planshape.js` and `tests/plan_shape.cjs` whenever the plan schema changes.

## Checklist

1. **Design note on the issue first** (`AGENTS.md` §1):
   - Goal in the grower's words
   - Baseline behavior
   - Exact scope (and what is out of scope)
   - One expected example in farming units

2. **Plan shape & merge coupling** (`tests/REVIEW.md`, `tests/README.md`):
   - If the change writes a new field into the plan, add it to `tests/plan_shape.cjs` with its merge rule.
   - If an object's fields only make sense together (e.g. `from`/`to`, `x`/`y`), mark it `whole` in `tests/plan_shape.cjs` AND add it to `WHOLE` in `js/merge.js` (`together` -> `TOGETHER` for co-read keys).
   - Run `node tests/shape_test.cjs` and `node tests/merge_test.cjs` (via `sh tests/run.sh node`).

3. **Targeted automated tests & deliberate faults** (`tests/README.md`, "Deliberate faults"):
   - Add targeted assertions into the existing suite for that feature (see the "Tests by feature" table in `tests/README.md`).
   - Add corresponding deliberate faults in that feature's `tests/mutate*.py` and run every fault set covering the touched files:
     ```bash
     sh tests/faults.sh list
     sh tests/faults.sh <set> node
     ```
   - On GitHub, also dispatch `.github/workflows/faults.yml` from Actions when checks or guarded rules changed.

4. **Anonymized before/after impact table on the PR** (`AGENTS.md` §1, §6):
   - Run against a fresh read-only copy of the owner's live plan (`node tests/step3b_test.cjs <app> <plan.json> <old/js>` etc., keeping the plan strictly outside the repo).
   - Post counts and figures only on the PR: dates moved, seed drawn, yield, projected revenue, beds booked twice (or `"Nothing changed"`). **Zero** garden or variety names, emails, or URLs.

5. **Exact-head review**:
   - After your final push, comment `@claude review` (Opus is chosen when a T3 file changes) on the PR so the reviewer names the exact head SHA. It reads at most twice for T3 per model, then says "Round cap reached"; a fresh Claude agent that did not build the change may read instead.
   - Mend or answer every finding on its thread before squash merging. Green CI checks alone do not satisfy T3.
   - The pull request title is the grower's line in "What changed"; no `tests/builds/` file or line count is owed.
