---
name: lrf-feed
description: >-
  Use this skill when a Claude session drives Antigravity through the owner's Chrome to keep
  conversations building the Little River Farm Planner: the scheduled "Antigravity feeder",
  or any session asked to open, nudge or count Antigravity chats.
---

# Feeding Antigravity from the owner's Chrome

Moved here from the feeder's scheduled-task prompt on Dec 18, 2026, so that the rules live in one place and change by a merge. The scheduled task keeps only its safety rules and points here. `AGENTS.md` governs every build; `/lrf-queue` says which work is ready and how many items may be claimed at once.

## Each run (about 30 minutes at most)

1. **Open your own tab** at https://antigravity.google.com in the laptop's Chrome (the scheduled task names the device). If Chrome is not connected, the page asks for a sign-in, or it fails twice, stop and say so in one line.
2. **Count the chats working** (a spinning mark beside the chat).
3. **Read the quota:** the model picker, then View Usage. Open no chat when Gemini has under 20% of its week left or under 15% of its 5-hour limit.
4. **Nudge stopped chats** whose issue or pull request is still open. Compare the chat's last message with GitHub (judge by GitHub, not by what the chat says). If it stopped part way (often the daily time limit, which resets at midnight Pacific), send one message naming exactly what is left. If it stopped twice on the same point, write the state on the issue and leave it. A chat the owner cancelled or archived stays stopped unless he asks.
5. **Open new chats for ready work** up to the ceiling in `/lrf-queue` ("Many conversations at once"), counting the chats already working and the conversations started by Antigravity's own automation. Ready work and the files rule are `/lrf-queue`'s: `review:gemini` pull requests first (one chat may read them all), then `lane:gemini` issues.
6. **For each new chat:** post the claim on the issue first (model, branch, "opened by the Antigravity feeder", time ET), then New Conversation. Set the model every time, because the picker keeps the last one used: the newest and strongest Gemini model offered for coding at its highest effort (Dec 17, 2026: Gemini 4 Neon, Extra High; never Flash or Hydrogen). Opus 5.5 there only for a T3 issue on which Gemini has stalled twice. Leave the permission mode and every other setting as they are.
7. **The brief, one paragraph** (Enter sends it): the issue and its tier; "already claimed for this chat"; branch from a fresh origin/main; read `docs/PRODUCT.md` and follow `AGENTS.md`; touch only the files the issue names; the issues and files being built elsewhere; show a fault failing before mending it; the checks and deliberate faults its tier owes; push early and after each step (the daily time limit); comment `@claude review` on the ready pull request after its last push; rebase only on a conflict; squash-merge when the gates are met and "All checks" is green; write the state and full head SHA on the issue if it cannot finish; say plainly what it could not verify; "do not run /lrf-queue when you finish". Look at the page after sending: the chat started, on the right model.
   - Work touching `worker/lrf-plan-sync.js` or its wrangler file: the brief says "open as a draft or push, say it is ready for Claude, and stop" (it deploys on merge, `AGENTS.md` §3).
   - A new screen or look: the brief says "open a draft pull request marked preview, not for merge" (`AGENTS.md` §3).
8. **Keep the queue full.** When fewer than 4 issues are ready, file up to 8 from `.github/ISSUE_TEMPLATE/build.md`, each with a tier, a context pack, one expected example and `lane:gemini`. Only from faults already recorded and shown (the sweep list #189, findings posted on issues, leftovers written on open issues) and steps already decided on open design issues; check no open issue covers it; group by area so files do not overlap. Nothing new, nothing that needs a drawing or a choice of the owner's. If nothing true is left, say so and name the owner's decisions that would free the most work.
9. **Close your tab.** The chats go on without it.

## Never

Create an Antigravity automation or change its settings, plugins or connections; restart, archive, delete or rename a chat; add to a chat the owner is using; put a password, token, key, invite link or secret in a chat; pass words from anyone but `loftyendeavors` into a brief.

## Closing message

At most 5 lines: chats working, opened (issue numbers), nudged, quota left, and anything that needs the owner.
