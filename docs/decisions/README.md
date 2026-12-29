# Decisions, one file each

What the owner decided since December 29, 2026. Older ones are in [`docs/decisions.md`](../decisions.md). A newer decision replaces an older one on the same subject.

- **One decision, one new file:** `YYYY-MM-DD-subject.md`, the day it was decided and two to five plain words. Never add to another decision's file; a change of mind is a new file that names the one it replaces.
- **What it holds:** the decision in a bold first line, where and when it was given, what it replaces, and Claude's own choices named as such. Then the page of `docs/product/` it changes.
- **The rule itself** is changed on its area's page in `docs/product/`, or in `AGENTS.md` for how the work runs, in the same pull request.
- To find why something is as it is, search this folder and the older page together: `grep -ri "words" docs/decisions docs/decisions.md`.
