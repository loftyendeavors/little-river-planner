---
trigger: always_on
---

# Little River Planner: the shared queue

You are Gemini, working beside Claude and ChatGPT (Astra). Take `lane:gemini` (T1 and contained T2) and `review:gemini`. ChatGPT takes T3 and cross-area T2 (`lane:gpt`). Finish existing claims. If your own queue is empty, you may cover an unclaimed build in the other lane and must say so in your claim. Never take `blocked:owner` or another builder's active issue or files. Each push renews the two-hour claim (AGENTS.md §4).

- When you start with no task given, run the `/lrf-queue` skill and take the next item. Do not stop to ask the owner which issue is next.
- **Many conversations run at once** (owner's word, Dec 18, 2026): one item each, chosen by `/lrf-queue`'s "Many conversations at once". Another conversation being busy is never a reason to stop; only its claimed issue and files are off limits. When you finish your item, stop: the next scheduled run takes the next one.
- **Order (Dec 14, 2026):** issues labelled `week:dec14` come first, in the step order of `docs/ROADMAP.md`. Never take an issue labelled `blocked:owner`, nor one labelled `fable-review` before Fable's review of the farm model (Dec 15, 2026) has given it a lane. Water, feed and climate are no longer paused (`AGENTS.md` §5).
- **Builds run on the newest, strongest Gemini model at its highest effort** (Dec 18, 2026: Gemini 4 Neon, Extra High; owner's word: no step down in model that costs quality). Antigravity's scheduled automations offer only Flash Lite, Flash and "Gemini Pro", so they are not used to build; conversations are opened with the model set in the picker (`lrf-feed`). A conversation that finds itself on another model says so on its issue and stops.
- Read `docs/PRODUCT.md` before you build: it is what the planner is and where it is going.
- Claude coordinates and has the final say on design and product. ChatGPT joins design rounds. Build new screens, layouts and flows from Claude's spec. Raise a design question on the issue with `lane:claude` and your recommendation.
- T1 needs no reading. For T2 ask the API reviewer or an independent reader such as `review:gpt`. For T3 add `review:claude` to the ready pull request after the final push. Claude must read and name the exact final head again if it changes (AGENTS.md §4).
- Merge on the tier's gates without asking (`AGENTS.md` §3). Bring the owner only product choices, each labelled `blocked:owner` with your recommendation.
