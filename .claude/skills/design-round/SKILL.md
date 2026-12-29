---
name: design-round
description: Use when drawing a new or changed screen of the planner for the owner's approval, before any of it is built.
---

# Design round

A new screen, layout or look is drawn and approved before it is built (`AGENTS.md` §3).

1. **Read what is settled.** `docs/PRODUCT.md`, the area's page in `docs/product/`, `DESIGN.md`, and the latest round of that screen in `docs/design/` with the owner's answers. Then `docs/design/library/README.md`: the owner's ratings come first, then at most three references for the job in hand, named in the round's README. Where the session can read the farm's private notes, its taste library (`inspiration/`) comes before `references.md`: finds that run, with the owner's reactions. Nothing is copied from it into this repository.
2. **Load the design skills** that `docs/design/library/tools.md` marks "Use every round", before drawing and again before showing.
3. **For a new page, start with three rough forms.** The same content as three different kinds of thing (a list, a picture, tiles), quick and plain, side by side on one page of the review book. The owner picks one, and only that one is drawn in full. A change to a page that is already kept skips this step.
4. **Draw one self-contained HTML file per screen,** from the planner's own code where that is possible, so an approved drawing is already most of the build. Use the owner's live plan, read only, and never made-up numbers.
5. **Make it work.** Presses, drags and page changes move as they would in the app. A still picture goes beside it, never in its place. `.claude/skills/emil-design-eng` says whether a thing should move at all, and `.claude/skills/mobile-native` what makes a page feel wrong on a phone.
6. **Look at it** at phone and laptop widths before anyone else does.
7. **Show it in the review book** inside the owner's dashboard, with one recommendation. Anything that needs live data, saving or sync is shown on the built preview site instead.
8. **Commit the round** under `docs/design/` before the session ends. Files in a chat are not kept.
9. **Wait for "keep it" or Approve.** Nothing else approves a design. Then write what was settled on its area's page in `docs/product/` and in a new file in `docs/decisions/`, in a pull request of its own, and open one pull request per screen.
