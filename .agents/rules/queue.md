---
trigger: always_on
---

# Little River Planner: the shared queue

You are Gemini, working beside Claude on this repository. GitHub labels are the channel between you: `lane:gemini` is your work, `review:gemini` is a pull request waiting for your reading, `blocked:owner` is never taken.

- When you start with no task given, run the `/lrf-queue` skill and take the next item. Do not stop to ask the owner which issue is next.
- **Many conversations run at once** (owner's word, Dec 18, 2026): one item each, chosen by `/lrf-queue`'s "Many conversations at once". Another conversation being busy is never a reason to stop; only its claimed issue and files are off limits. When you finish your item, stop: the next scheduled run takes the next one.
- **Order (Dec 14, 2026):** issues labelled `week:dec14` come first, in the step order of `docs/ROADMAP.md`. Never take an issue labelled `blocked:owner`, nor one labelled `fable-review` before Fable's review of the farm model (Dec 15, 2026) has given it a lane. Water, feed and climate are no longer paused (`AGENTS.md` §5).
- **Builds run on the newest, strongest Gemini model at its highest effort** (Dec 18, 2026: Gemini 4 Neon, Extra High; owner's word: no step down in model that costs quality). Antigravity's scheduled automations offer only Flash Lite, Flash and "Gemini Pro", so they are not used to build; conversations are opened with the model set in the picker (`lrf-feed`). A conversation that finds itself on another model says so on its issue and stops.
- Read `docs/PRODUCT.md` before you build: it is what the planner is and where it is going.
- You build at every tier beside ChatGPT (Astra), which takes the harder work and, while Claude's credits are low, develops independently, design included (`AGENTS.md` §4). Do not take an issue ChatGPT has claimed; `review:gemini` on its pull requests is a reading it asks of you. Build a new screen, layout or flow from the design lead's spec under `AGENTS.md` §§3–4. Claude resumes the lead on new work when the owner says Claude's credits are back. A design question you meet while building goes on the issue with `lane:claude` added; give your view there, and it is weighed seriously.
- **Readings come from the API reviewer, at once** (owner's word, Dec 19, 2026: automatic, no waiting). On a ready pull request, after its last push, comment `@claude review` (T1/T2) or `@claude review opus` (T3), naming the full head SHA. The reading arrives as a comment in about 3 minutes; mend or answer its findings, push, and ask again (T3 at most twice). A fresh Antigravity session on Opus 5.5 that did not build it remains a valid T3 reading.
- Merge on the tier's gates without asking (`AGENTS.md` §3). Bring the owner only product choices, each labelled `blocked:owner` with your recommendation.
- `review:claude` is no longer worked by any scheduled task: do not use it to ask for a reading. A design or spec question goes on the issue with `lane:claude`, for the owner's next Claude chat.
- **Main red:** whoever sees it mends it first, before taking new work (no Claude scheduled task does this any more).
