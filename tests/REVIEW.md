# Review rules

What a reviewing agent flags on a pull request, and what it does not. `AGENTS.md` says who reviews and when; this page says what to look for. A builder whose change touches one of the areas below reads it too.

## The plan's figures
- Flag any change that can move a date, a yield, a price, a seed count
  or a bench's room in an existing plan without the user setting it.
  Why: a build never changes a grower's figures by itself.
  Safe path: new behaviour applies only where the user turns it on,
  and shows what it will change first.

## Saving and sync (js/store.js, js/sync.js, js/merge.js, the Worker)
- Flag any path where a stored plan can be overwritten by an older one.
- Flag any merge rule that can drop, duplicate or double-count a record.
  A sowing recorded on two devices must draw seed once.
- Flag a save or a send whose failure is swallowed.
- For each finding here, give two input plans and the wrong result.

## The plan's shape (tests/plan_shape.cjs)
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

## Privacy
- Flag any added line holding a real name, address, email, passphrase,
  service address, or a garden or variety name from a real farm.
  Tests use the made-up farm under tests/farm. Work on the owner's
  plan stays out of the repository and out of public comments.

## Checks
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
- Flag js/built.js or sw.js added to the pull request: they are written
  when the site is built (tools/shared.cjs) and never committed. A build's
  line in "What changed" is its pull request title.

## Not to flag
- Style, naming and formatting: the linter owns these.
- A missing second review, design review, Zoom Out or fault run that the
  workflow in `AGENTS.md` does not ask of that change.
- The absence of a framework or a dark view: both are deliberate.

## Zoom Out: how it is walked

A read-only walk of a whole grower job on a running build, never by the agent that built it, started without the builder's notes. Record the model used and keep it distinct from code review. A reader that can only read the code, or a walk on the made-up farm, says so as a verification gap.

Walk the affected job end to end across screens, calculations, saving, reopening, Undo and the relevant devices. Derive the figures independently; keep planned, estimated, measured and recorded quantities distinct. Check that terminology and figures agree across views, that the next action is clear under field conditions, and that mistakes are visible and reversible. Look for duplicate controls, extra steps, missing handoffs and interactions with nearby builds. Check only the data, sync and devices the change or batch touches.

Post the verdict as a comment on the issue or pull request (for a batch, an issue that names its builds): **Ready**, **Revise** or **Needs an owner decision**, with the example walked, the most important findings and what should happen next. Carry forward open issues with an owner or a linked follow-up. No private farm data in it.
