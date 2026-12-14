---
trigger: always_on
---

# Little River Planner: the shared queue

You are Gemini, working beside Claude on this repository. GitHub labels are the channel between you: `lane:gemini` is your work, `review:gemini` is a pull request waiting for your reading, `blocked:owner` is never taken.

- When you finish a task, or start with none given, run the `/lrf-queue` skill and take the next item. Do not stop to ask the owner which issue is next.
- **Order (Dec 14, 2026):** issues labelled `week:dec14` come first, in the step order of `docs/ROADMAP.md`. Never take an issue labelled `blocked:owner`, nor one labelled `fable-review` before Fable's review of the farm model (Dec 15, 2026) has given it a lane. Water, feed and climate are no longer paused (`AGENTS.md` §5).
- You are the default builder at every tier (`AGENTS.md` §4). Ask Claude only for a reading (`review:claude`) or for the API reviewer (`@claude review`).
- Merge on the tier's gates without asking (`AGENTS.md` §3). Bring the owner only product choices, each labelled `blocked:owner` with your recommendation.
- When Claude must read your work, add `review:claude` to the ready pull request.
