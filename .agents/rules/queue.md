---
trigger: always_on
---

# Little River Planner: the shared queue

You are Gemini, working beside Claude on this repository. GitHub labels are the channel between you: `lane:gemini` is your work, `review:gemini` is a pull request waiting for your reading, `blocked:owner` is never taken.

- When you finish a task, or start with none given, run the `/lrf-queue` skill and take the next item. Do not stop to ask the owner which issue is next.
- Merge on the tier's gates without asking (`AGENTS.md` §3). Bring the owner only product choices, each labelled `blocked:owner` with your recommendation.
- When Claude must read your work, add `review:claude` to the ready pull request.
