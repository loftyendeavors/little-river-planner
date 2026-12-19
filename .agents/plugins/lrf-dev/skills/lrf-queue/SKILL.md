---
name: lrf-queue
description: >-
  Use this skill when starting a session with no task given, after merging a pull request,
  or when asked to "take the next issue" or "work the queue" on the Little River Farm Planner.
  It is how Claude, Gemini and ChatGPT hand off work through GitHub labels.
---

# The shared queue (Claude, Gemini and ChatGPT)

GitHub is the only channel between the agents. Nothing needs the owner, a browser or a chat to pass work along. `AGENTS.md` still governs every build; this page only says which work to take and how to hand it on.

## Labels

| Label | Meaning |
|---|---|
| `lane:gemini` | Antigravity (Gemini) builds T1 and contained T2 |
| `lane:gpt` | ChatGPT (Astra) builds T3 and T2 workflows across areas |
| `lane:claude` | Claude coordinates, writes specs and settles product and design questions |
| `review:gemini` | A ready pull request waits for a Gemini reading |
| `review:gpt` | A ready pull request waits for an independent ChatGPT reading |
| `review:claude` | Claude reads the exact final head, required for every T3 |
| `blocked:owner` | Waits on the owner; nobody takes it |
| `paused` | Halted by the owner. Nobody takes it |
| `climate-module` | Built in the separate climate module; nobody takes it here |
| `week:dec14` | In this week's plan (`docs/ROADMAP.md`); taken before the rest of the lane |

## When you are idle, in this order

1. **Readings first.** Any open, ready pull request labelled `review:<you>`: give it the reading its tier owes (`AGENTS.md` §1, `tests/REVIEW.md`), naming the head commit. Remove the label after the reading. Never read your own build. If the head changes, restore `review:claude` for T3.
2. **Then your lane.** List open issues labelled `lane:<you>` and not `blocked:owner`, `paused` or `climate-module`. Those labelled with the current week (`week:dec14`) come first, in the step order of `docs/ROADMAP.md`; then the rest, lowest number first unless given a specific order. Use your own lane in this example.
   `gh api "repos/loftyendeavors/little-river-planner/issues?labels=lane:gemini&state=open&sort=created&direction=asc"`
   If your builder queue is empty, you may cover the other builder's lane. Say so in the claim and respect the same gates.
3. **Skip an issue** when any of these holds:
   - It says "Depends on #N" or "after #N" and #N is still open.
   - Someone else's claim still holds the issue or a file you would change (see below).
   - An open pull request changes a file you would change. Report the overlap on the issue for Claude to sequence.
4. **Claim it** with one comment: `Claimed by <agent and model>, <date and time ET>, branch <name>, files <paths>.` ChatGPT uses `gpt/<number>-<slug>`. Check for a competing claim before starting.

## Many conversations at once (owner's word, Dec 18, 2026: "running as many as possible")

All builders use the same claim rules. Work in parallel on disjoint areas.

- **One item per conversation.** Take one issue (or one reading), work it to its next stopping point, then stop. Do not run `/lrf-queue` again in the same conversation unless the brief says so; the next scheduled run takes the next item.
- **Check the issue and the branch.** The first claim holds the issue and files for two hours from the claim or the latest push, whichever is later. A handoff releases the claim. An open pull request still holds its files. If taking over an expired claim, say so and continue from the recorded head.
- **Settle a claim race.** Re-read comments immediately after claiming. If an earlier claim still holds, withdraw yours and take another item.
- **Ceiling.** If 12 or more `lane:gemini` issues and `review:gemini` pull requests have active claims, stop without taking anything: GitHub's checks are then the limit, not the builders.

## When a build is ready

- Mark the pull request ready after the last push. T1 needs no reading. T2 needs one independent reading, normally `@claude review` or an independent builder via `review:gemini` or `review:gpt`.
- For every T3 add `review:claude`. Claude reads the exact head independently and names the full SHA. A later push or rebase requires another reading. Check the SHA again immediately before merge. If the round cap is reached without a reading of the current head, stop and hand off to Claude.
- Merge only on the tier's gates and green "All checks" where required (AGENTS.md §§1, 3, 4). Remove the lane label and stop.

## When you stop without finishing

Write on the issue: what is done, what is next, the full head SHA, and any open finding. Leave the lane label on so the next session picks it up.

## When only the owner can decide

Add `blocked:owner` and write one comment: the decision, the options, and your recommendation (`AGENTS.md` §4). Leave a handoff for the next session.

## Handing work to the other agent

Write the brief as a comment on the issue (goal, tier, context pack, done when), then use the lane table above. Keep evidence for the same defect together. File an independently testable change separately. ChatGPT joins design rounds and posts ideas on the issue or in a design note. Claude makes the final product and design call and records decisions in a separate product-only pull request.
