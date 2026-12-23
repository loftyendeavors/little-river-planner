---
name: lrf-design-round
description: >-
  Use this skill when running a visual design round or building drawings and
  previews for the owner on the Little River Farm Planner.
---

# Design round procedure

Drawings and previews are files sent in the chat, not artifacts: Claude's artifact tool asks the owner to approve every build and change, even in Auto mode (owner's word, Dec 18, 2026; `AGENTS.md` §3).

## Steps for a design round

1. **Read the latest round first.** Before proposing anything, read `docs/PRODUCT.md` and the latest round's drawings and owner answers in `docs/design/` or the claude.ai project `"TLRF Crop Planner"`.
   Then read `docs/design/library/README.md`: his ratings come first, then at most three references for the job in hand, named in the round's README.
   Load the design skills that `docs/design/library/tools.md` marks "Use every round", where your tool has them, before drawing and again before sending.
2. **Build one self-contained HTML file per drawing or preview.** Build from the repository's own code where possible so an approved design is already code. Use the owner's live plan (`AGENTS.md` §7), never made-up numbers when showing him a visual round.
   Make it work: presses, drags and page changes move as they would in the app. A still picture goes beside it, never in its place.
3. **Send it in the chat as a file.** Do not publish or edit a Claude artifact mid-round.
4. **At most one artifact publish at the end of a round**, and only when the owner asks for the round to be kept or shared that way.
5. **Save the round's final file before the session ends:** commit it under `docs/design/` or save it to the claude.ai project (chat workspace files expire after about 30 days).
6. **Live data, saving, or sync:** anything needing live data, saving, or sync is shown on the built preview site, not in a standalone HTML file.
7. **After the owner says keep it:** record what the round settled in `docs/PRODUCT.md` (in its own notes-only PR), then open one PR per screen (`AGENTS.md` §3).
