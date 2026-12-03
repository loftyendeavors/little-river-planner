# For agents that work on this repository

Follow `tests/README.md` for builds and checks and `DESIGN.md` for screen changes. On who reads a build, what a build owes before its merge and when a Zoom Out runs, this page stands over any other note.

## Claude and Codex development workflow

The smallest process that fits the change (the owner's word of Dec 3, 2026). One agent builds each change. A second reviewer, a second round or another agent needs a concrete reason, said on the pull request. A change that fits two lines below takes the stricter.

- **Wording and polish.** One agent changes it and checks it in the app. It merges when **All checks** is green and does not wait for a review. It owes no new check and no deliberate faults.
- **A contained feature or fix.** One agent builds and tests it, and an agent of the other vendor reviews the pull request: Codex for a build by Claude, Claude for a build by Codex. One reviewer, one round: the reading of the pull request as it was opened, with each finding mended or answered on its thread with evidence. The merge waits for that reading and those answers. A mend is not read again unless it changes a planning figure, saved data or sync. It owes a check of the job it adds or mends, done once from start to finish, and no deliberate faults.
- **Saved data, sync or planning figures.** A short design note on the issue first: the goal in the grower's words, the baseline, the scope and one expected example in farming units. Tests are required, with the deliberate faults for the checks that cover what it changed (`tests/README.md`, "Deliberate faults"). The other vendor's review as above, and here the reading is of the exact head being merged: its summary comment says "Completed" for that commit, and every finding is mended or answered on its thread before the merge. A reading still running is waited for. Green checks alone are not this gate: Codex's reading is not a status check. (On #138 the merge came 150 seconds before Codex's reading posted, and its two findings were found only afterwards; they are carried on #142.)
- **Anything visual.** The owner sees a rough private preview on his own farm map before it is polished or reviewed. What he turns down is not polished, checked or read. Nothing of his farm goes into this repository for it ("Privacy" below).
- **One owner per change.** For overlapping work, agree the merge order; the later change owns the check of the two together. Settle a disagreement about facts against the running app, the code or a reproducible test.
- **The owner is brought only material product choices**, each as one decision with a recommendation.

## Zoom Out

A read-only walk of a whole grower job on a running build. It runs **once for a batch of merged builds, before the owner's review of them, or when the owner asks for a "Zoom out"** of a proposal, a build or a set of changes. It holds no single merge. **It is never run by the agent family that built the change**: Codex walks what Claude built, Claude walks what Codex built, and a batch built by both is split that way.

Codex runs it as a cloud task in this repository's environment, which builds the site and runs the planner on the made-up farm. Claude runs it in a browser on the made-up farm. A reader that can only read the code says so as a verification gap. Record the model used. Keep it distinct from code review.

It walks the affected job end to end across screens, calculations, saving, reopening, Undo and the relevant devices; derives the figures independently; keeps planned, estimated, measured and recorded quantities distinct; and checks that terminology and figures agree across views, that the next action is clear under field conditions, and that mistakes are visible and reversible. It looks for duplicate controls, extra steps, missing handoffs and interactions between the builds of the batch. Only the data, sync and devices the batch touches are checked.

**Post the verdict as a comment on the issue or pull request** (for a batch, an issue that names its builds). Choose **Ready**, **Revise** or **Needs an owner decision**. Give the example walked, the most important findings and what should happen next. Carry forward open issues with an owner or a linked follow-up. Keep private farm data and previews out of public handoffs. The owner decides product tradeoffs and approvals under the existing release process.

## Code Review Rules

### The plan's figures
- Flag any change that can move a date, a yield, a price, a seed count
  or a bench's room in an existing plan without the user setting it.
  Why: a build never changes a grower's figures by itself.
  Safe path: new behaviour applies only where the user turns it on,
  and shows what it will change first.

### Saving and sync (js/store.js, js/sync.js, js/merge.js, the Worker)
- Flag any path where a stored plan can be overwritten by an older one.
- Flag any merge rule that can drop, duplicate or double-count a record.
  A sowing recorded on two devices must draw seed once.
- Flag a save or a send whose failure is swallowed.
- For each finding here, give two input plans and the wrong result.

### The plan's shape (tests/plan_shape.cjs)
- Flag a field a change writes into a plan (on a planting, a bed, a garden,
  a crop, a variety, a seed lot, the list of assumptions, the settings, the
  nursery, or the planner's own record under lrfNext) that
  tests/plan_shape.cjs does not name.
  Why: the checks see only the fields the made-up farm and their tour reach.
  A field named nowhere is joined by shape when two devices' plans meet,
  which can keep half of a thing from each device.
- Flag an object whose parts only make sense together (a from and a to,
  an x and a y) entered without "whole".
  Safe path: its entry in tests/plan_shape.cjs, and, for "whole", the same
  place in js/merge.js WHOLE (keys of one record read together: "together",
  and js/merge.js TOGETHER). A change to js/merge.js is a change to saving
  and sync, with the rules above.

### Privacy
- Flag any added line holding a real name, address, email, passphrase,
  service address, or a garden or variety name from a real farm.
  Tests use the made-up farm under tests/farm.

### Checks
- Flag a change to a planning figure, a record, saving or sync, or to the
  main path of a job, with no line under tests/ that would fail without
  it, and a check that passes whether or not its subject exists.
  Do not flag wording, layout or look for having no check.
- Flag a check that finds a thing by its classes or its place where the
  thing has a hook (data-hook), and a style rule or a planner script that
  reads a hook. Why: hooks are what let a change of look leave the checks
  alone (tests/README.md, "Hooks").
- Flag a hand edit to js/built.js or sw.js, or a label written anywhere
  but by tools/shared.cjs. A build's entry for "What changed" is "changes"
  in its own file under tests/builds.

### Not to flag
- Style, naming and formatting: the linter owns these.
- A missing second review, design review, Zoom Out or fault run that the
  workflow above does not ask of that change.
- The absence of a framework or a dark view: both are deliberate.
