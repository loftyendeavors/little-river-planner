---
name: lrf-zoom-out
description: >-
  Use this skill when running a read-only end-to-end Zoom Out walk of a whole
  grower workflow on Little River Farm Planner per tests/REVIEW.md.
---

# Little River Farm Planner Zoom Out Protocol

Follow `AGENTS.md` §5 and `tests/REVIEW.md` ("Zoom Out: how it is walked").

## Rules

1. **Independence**:
   - Never run by the agent that built the change.
   - Start fresh without the builder's notes.
   - Record the model used and keep the Zoom Out distinct from code review.
   - Do not modify files, commit, push, or merge.

2. **Farm & Verification Gaps**:
   - Run in a browser on a read-only copy of the owner's plan when authorized and running locally, or on the made-up farm (`tests/farm`) when running in Google's cloud.
   - If forced to use `tests/farm` or read code without a browser, explicitly call that out as a **verification gap** in the verdict.

3. **Walk the Job End-to-End**:
   - Walk the affected grower workflow across all involved screens (Map, Timeline, Successions, Forecast, Tasks, Nursery, Water, Seeds, Assumptions).
   - Check saving, reloading/reopening, Undo, and responsive widths (`390`, `1280`, `1480`, `1707`, `3440`).
   - Independently derive key planning figures and verify planned, estimated, measured, and recorded quantities stay distinct.
   - Verify `DESIGN.md` consistency: identical terminology across labels/toasts/sheets, clear next field action, visible and reversible mistakes, and no duplicate controls, extra steps, or dropped handoffs.

4. **Post Verdict** on the issue or pull request:
   - Verdict: **Ready**, **Revise**, or **Needs an owner decision**
   - Example walked (anonymized if from a live plan; zero private farm data)
   - Most important findings
   - What should happen next (each open item with an owner or linked follow-up)
