# For agents that work on this repository

Follow `tests/README.md` for builds and checks and `DESIGN.md` for screen changes. On who reads a build, what a build owes before its merge and when a Zoom Out runs, this page stands over any other note.

## Development workflow

Claude builds. Reviews and Zoom Outs come from a second Claude agent or from Gemini (Google Antigravity, Gemini 4 Neon at High, never Flash), the owner's word of Dec 6, 2026. Gemini reads, runs and comments; it never commits, pushes, merges or approves, and it is given no Cloudflare access. Its comments begin "Review by Gemini" and name the model and the commit read.

**Development in Antigravity (the owner's word of Dec 6, 2026).** The owner also builds in Google Antigravity on a separate branch of its own. There, the Antigravity agent may build fully: edit, commit and push to that branch, and open pull requests from it. The no-commit rule above covers Gemini only when it reviews someone else's work. Work from that branch is held to everything else on this page: it reaches main only through a pull request with the gates above (a review by an agent that did not build it; for saved data, sync or planning figures, a Claude reading of the exact head), never by a direct push to main, and nothing of a real farm goes into the repository ("Privacy" below). It is tested on a real plan only through the preview's private copy or a backup file loaded in a private session. Where that branch and Claude's work touch the same files, the later of the two to merge owns the check of the two together ("One owner per change" below).

ChatGPT and Codex are no longer part of this project (Dec 4, 2026); where an older comment names Codex, it records who found something at the time.

The smallest process that fits the change (the owner's word of Dec 3, 2026). One agent builds each change. A second reviewer, a second round or another agent needs a concrete reason, said on the pull request. A change that fits two lines below takes the stricter.

- **Wording and polish.** One agent changes it and checks it in the app. It merges when **All checks** is green and does not wait for a review.
- **A contained feature or fix.** One agent builds and tests it, and a second agent that did not build it (Gemini first, to spare Claude's usage, or a Claude agent), started without the builder's notes, reviews the pull request. One reviewer, one round: the reading of the pull request as it was opened, with each finding mended or answered on its thread with evidence. The merge waits for that reading and those answers. A mend is not read again unless it changes a planning figure, saved data or sync.
- **Saved data, sync or planning figures.** A short design note on the issue first: the goal in the grower's words, the baseline, the scope and one expected example in farming units. Targeted automated tests are required. The deliberate faults for the checks that cover what it changed (`tests/README.md`, "Deliberate faults") are owed only when the change is to `js/engine.js`, `js/sowing.js`, `js/forecast.js`, `js/farmdates.js`, `js/week.js`, `js/succession.js`, `js/trays.js`, `js/waterfeed.js` (the files that compute planning figures), `js/store.js`, `js/sync.js`, `js/merge.js`, `js/snapshots.js` or the Worker (`worker/`) (the files that keep saved records); a change to a screen that only shows or sends figures owes none. The second agent's review as above (until Gemini has been checked against a known saved-data review, this reading is a Claude agent's; Gemini may read as well), and here the reading is of the exact head being merged: its comment names that commit, and every finding is mended or answered on its thread before the merge. A reading still running is waited for. Green checks alone are not this gate: the reading is not a status check. (On #138 the merge came before the reading posted, and its two findings were found only afterwards; they are carried on #142.)
- **A change to a whole grower workflow** (the steps of a job change across more than one screen, not a change inside one screen). Beside its review above, a separate, independent end-to-end review before the merge: a reviewer that did not build it walks that job across the affected screens on a running build and posts its verdict ("Zoom Out" below). The merge waits for a verdict of Ready, or for its findings to be mended or answered.
- **Anything visual.** The owner sees a rough private preview on his own farm map before it is polished or reviewed. What he turns down is not polished, checked or read. Nothing of his farm goes into this repository for it ("Privacy" below).
- **Test by what could break.** A wording tweak gets a quick check in the app and no new test. A focused regression check is added when a failure on the screen could block work, such as a confirmation button hidden on a small phone. Targeted automated tests are kept for every change that can affect a planning figure, a saved record or sync. Deliberate faults are owed only by a change to `js/engine.js`, `js/sowing.js`, `js/forecast.js`, `js/farmdates.js`, `js/week.js`, `js/succession.js`, `js/trays.js`, `js/waterfeed.js` (the files that compute planning figures), `js/store.js`, `js/sync.js`, `js/merge.js`, `js/snapshots.js` or the Worker (`worker/`) (the files that keep saved records): a UI batch owes none, and `.github/workflows/faults.yml` is started by hand, for those changes, on no path.
- **The second reading may be the API reviewer.** For a contained feature or fix, the "Claude review" Action (`.github/workflows/claude-review.yml`, brief in `.github/claude/review.md`) is that reading: it runs when a pull request is opened ready or marked ready (never for a fork), or on a comment `@claude review`. For saved data, sync or planning figures, comment `@claude review` after the last push so its reading names the exact head.
- **One owner per change.** For overlapping work, agree the merge order; the later change owns the check of the two together. Settle a disagreement about facts against the running app, the code or a reproducible test.
- **The owner is brought only material product choices**, each as one decision with a recommendation.

## Batches

Work goes in batches by area (the map, the nursery, seeds, successions, water): one branch, one pull request and one review for
a batch, not one for each small change. Anything that can lose or misstate a saved record or sync (js/store.js, js/sync.js,
js/merge.js, the Worker, a figure the plan keeps) is never batched: it goes alone and merges on its own as soon as its gates pass.
A bug found while building goes on one list, not into the batch in hand; the list is swept in a batch of its own. `CHANGELOG.md` is never edited in a pull request (two would
conflict, and taking main in cannot settle it): closing a batch includes running `node tools/changelog.cjs` on main, which writes it
from the merged pull requests, and committing the result there.

## Which farm a build is run on

The owner's word of Dec 4, 2026: development runs on his live plan, not the made-up farm, wherever a person or a reviewer looks at the result. Backups do not cover this risk: a build that quietly changes figures is saved and backed up just like a good one. So the live plan is read and never written by anything but his own live page.

| Use | Farm |
|---|---|
| Previews for the owner, drawings, mock-ups, a Zoom Out, checking a figure | A fresh read-only copy of his live plan |
| A change to saved data, sync or planning figures | The same copy, and a before/after table on the pull request of what the change does to his plan: dates moved, seed drawn, yield, projected revenue, beds booked twice. "Nothing changed" is a result too. Counts and figures only, no garden or variety names |
| Automated checks under tests/ | The made-up farm (tests/farm). They need a fixed input, and the repository is public |
| A new grower's first steps (the tester stage) | An empty farm |

- **Read-only.** The copy is a backup file or a cloud copy of the day, opened in a browser profile that is not signed in to Cloud sync. A development build, a preview or an agent never signs in to his sync, and never sends a plan, a snapshot or a photo to it. The passphrase is never given to an agent.
- **Nothing of it leaves the session.** The copy, its photos and screenshots of it are never committed, never put in a public comment, issue or pull request, and are deleted when the work is done ("Privacy" below).

## Context between tasks

The owner's word of Dec 6, 2026: keep each agent's context clean without his asking.

- **One task, one fresh context.** Each issue, build or review starts in a new session or a new agent given only the issue, the pull request and the files it needs, never a long-running chat carried over from another task. A reviewer or a Zoom Out walker is always started this way.
- **The issue and the pull request hold the state.** At each stopping point (a design settled, a branch pushed, a finding answered) the agent writes the current state on the issue or pull request: what is done, what is next, the head commit, any open finding. A later agent picks up from there, not from a summary of an earlier chat.
- **No summarising in place of that record.** For saved data, sync or planning figures, an agent whose context is running long writes the state as above and hands to a fresh agent rather than compacting: a summary can drop the baseline, the expected example or a scope limit without anyone seeing. For wording and contained fixes, a summary that names what it must keep (the failing checks, the files touched) is acceptable.
- **Lean standing instructions.** This page and `CLAUDE.md` are read on every turn. Rules belong here; reasons, history and design detail belong in `DESIGN.md`, `tests/README.md` or the issue, linked from here. `CLAUDE.md` only imports this page; it holds no rules of its own.

## Handoffs between chats

Start implementation in a checkout with authenticated Git push access. Verify the path to the feature branch before editing. If the current workspace depends on a desktop connection that is unavailable, work in a cloud checkout of the repository.

Push the scoped commit to its feature branch as soon as it is ready to share and before handing it to another chat or agent. Confirm the commit is reachable on GitHub and include the branch or pull request link and full SHA in the handoff. Keep private farm previews and data outside the repository.

## Zoom Out

A read-only walk of a whole grower job on a running build. **Before its merge, for a change to a whole grower workflow** (above): that job, on that build. **For every other change, once for a batch of merged builds before the owner's review of them, or when the owner asks for a "Zoom out"** of a proposal, a build or a set of changes; a batch walk holds no single merge. **It is never run by the agent that built the change**: a separate Claude agent or Gemini walks it, started without the builder's notes. Gemini runs in Google's cloud, so it walks the made-up farm, never a copy of the owner's plan, unless the owner allows that; a walk on the made-up farm says so as a verification gap.

It is run in a browser on a read-only copy of the owner's plan ("Which farm a build is run on" above). A reader that can only read the code says so as a verification gap. Record the model used. Keep it distinct from code review.

It walks the affected job end to end across screens, calculations, saving, reopening, Undo and the relevant devices; derives the figures independently; keeps planned, estimated, measured and recorded quantities distinct; and checks that terminology and figures agree across views, that the next action is clear under field conditions, and that mistakes are visible and reversible. It looks for duplicate controls, extra steps, missing handoffs and interactions with nearby builds. Only the data, sync and devices the change or the batch touches are checked.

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
  Tests use the made-up farm under tests/farm. Work on the owner's
  plan stays out of the repository and out of public comments.

### Checks
- Test by what could break. Flag a change that can affect a planning
  figure, a saved record or sync with no line under tests/ that would
  fail without it. Flag a change to a screen whose failure could block
  work (a control hidden or unreachable at a width the planner serves)
  with no focused check of it. Flag a check that passes whether or not
  its subject exists. Do not flag wording, layout or look for having no
  check otherwise.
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
