---
name: lrf-queue
description: >-
  Use this skill when starting a session with no task given, after merging a pull request,
  or when asked to "take the next issue" or "work the queue" on the Little River Farm Planner.
  It is how Claude and Gemini hand work to each other through GitHub labels.
---

# The shared queue (Claude and Gemini)

GitHub is the only channel between the agents. Nothing needs the owner, a browser or a chat to pass work along. `AGENTS.md` still governs every build; this page only says which work to take and how to hand it on.

## Labels

| Label | Meaning |
|---|---|
| `lane:gemini` | Antigravity (Gemini) takes it |
| `lane:claude` | A Claude session takes it |
| `review:gemini` | A ready pull request waits for a Gemini reading |
| `review:claude` | Retired Dec 19, 2026: ask the API reviewer (`@claude review`, `@claude review opus` for T3) instead |
| `blocked:owner` | Waits on the owner; nobody takes it |
| `paused` | Halted by the owner (water and feed since Dec 14, 2026); nobody takes it |
| `climate-module` | Built in the separate climate module; nobody takes it here |
| `week:dec14` | In this week's plan (`docs/ROADMAP.md`); taken before the rest of the lane |

## When you are idle, in this order

1. **Readings first.** Any open, ready pull request labelled `review:<you>`: give it the reading its tier owes (`AGENTS.md` §1, `tests/REVIEW.md`), naming the head commit. Then remove the label. A reading never comes from the agent that built it.
2. **Then your lane.** List open issues labelled `lane:<you>` and not `blocked:owner`, `paused` or `climate-module`. Those labelled with the current week (`week:dec14`) come first, in the step order of `docs/ROADMAP.md`; then the rest, lowest number first:
   `gh api "repos/loftyendeavors/little-river-planner/issues?labels=lane:gemini&state=open&sort=created&direction=asc"`
3. **Skip an issue** when any of these holds:
   - it says "Depends on #N" or "after #N" and #N is still open;
   - it holds a claim by someone else under 2 hours old with no state written since, or an older claim whose branch has moved in the last 2 hours;
   - an open pull request already changes a file in its context pack (parallel builders only on disjoint areas).
4. **Claim it** with one comment: `Claimed by <agent and model>, <time ET>, branch <name>.` Then build it exactly as its latest brief says.

## Many conversations at once (owner's word, Dec 18, 2026: "running as many as possible")

Antigravity runs many conversations at the same time, one item each. Another run being busy is **never** a reason to stop: it only takes its own item off your list.

- **One item per conversation.** Take one issue (or one reading), work it to its next stopping point, then stop. Do not run `/lrf-queue` again in the same conversation unless the brief says so; the next scheduled run takes the next item.
- **A claim holds an issue for 2 hours.** Skip an issue whose latest claim is under 2 hours old with no state comment written after it. An older claim with no state since is abandoned: take it, and say in your claim that you took it over.
- **Settle a claim race.** Right after posting your claim, read the issue's comments again. If another claim was posted before yours in the last 10 minutes, delete your claim and take the next item.
- **Disjoint files only.** Skip an issue whose context pack shares an app file with an open pull request or with an issue claimed in the last 2 hours. Small issues of one area may go to one conversation, one after the other, each on its own branch.
- **Ceiling.** If 12 or more `lane:gemini` issues and `review:gemini` pull requests are claimed under 2 hours ago with no state since, stop without taking anything: GitHub's checks are then the limit, not the builders.

## When a build is ready

- Mark the pull request ready. Ask for its reading at once: comment `@claude review` (T1/T2) or `@claude review opus` (T3) with the full head SHA; the API reviewer answers in about 3 minutes. If Claude built it, `review:gemini` also works. T1/T2: one reading; T3: at most two rounds.
- Merge on the tier's gates and a green "All checks". Then remove the issue's lane label and go back to "When you are idle".

## When you stop without finishing

Write on the issue: what is done, what is next, the full head SHA, and any open finding. Leave the lane label on so the next session picks it up.

## When only the owner can decide

Add `blocked:owner` and write one comment: the decision, the options, and your recommendation (`AGENTS.md` §4). Then take the next issue. Do not wait.

## Handing work to the other agent

Write the brief as a comment on the issue (goal, tier, context pack, done when), then add `lane:claude` or `lane:gemini`. That is the whole handoff.
