# For agents that work on this repository

This page and `CLAUDE.md` are loaded on every turn, so they hold rules only. **What the planner is and where it is going is `docs/PRODUCT.md`: read it before designing or building anything.** Detail lives in `tests/README.md` (builds and checks), `tests/REVIEW.md` (reviewing), `DESIGN.md` (screens), `docs/ROADMAP.md` (the order of work), `docs/IDEAS.md` (ideas not yet scheduled) and the issue. On who reads a build and what it owes before merge, this page stands over any other note. Edit it rarely and in one batch.

## Commands

```sh
sh tests/setup.sh          # once per clone: work folder and made-up farm
sh tests/quick.sh          # fast checks, no browser
sh tests/b.sh <check>      # one browser check by name
sh tests/run.sh node app1  # named parts
sh tests/run.sh            # everything
```

## 1. Tier every issue when it is written

The issue template (`.github/ISSUE_TEMPLATE/build.md`) asks for the tier and a context pack. A change that fits two tiers takes the stricter.

| Tier | What | Built by (a Claude session uses) | Tests | Review | Push to merge |
|---|---|---|---|---|---|
| **T1 Polish** | Wording, spacing, colour, labels | One agent (Sonnet 5.6, `low`) | None new; checked in the app | None | Under 30 min |
| **T2 Contained** | A control, panel or fix inside one area | One agent (Sonnet 5.6, `medium`; Opus 5.6, `medium`, when it is judged by eye) | Only where a break would block work | One reading by the API reviewer (`@claude review`), or by an agent that did not build it. One round: findings mended or answered on their thread, then merge. | Same session, under 2 h |
| **T3 Critical** | Saved data, sync, planning figures, the plan's shape | One agent (Opus 5.6, `high`) | Targeted automated tests; deliberate faults (`tests/README.md`) | A reading of the exact head by an agent that did not build it or by the API reviewer, naming that commit; one round, and a second only to check mended findings; every finding mended or answered before merge. | Under a day |

- **Two Claude models** (owner's word, Dec 22, 2026: work mainly with the two new ones). **Opus 5.6** takes what needs judgement: T3, batch planning, specs, drawings and anything read by eye (the map, charts, a screen from a drawing), and faults whose cause is unknown. **Sonnet 5.6** takes scoped work with a written "Done when": T1, T2, sweeps through many files or records, and T1/T2 readings. A Sonnet build that stalls (§2, turn cap) goes to Opus with its state, not to a higher effort. Haiku is not used to build.
- **Effort (Claude sessions):** set it, never leave it to the default. `low` is for T1 only. `medium` is the start for everything else, planning and design included. `high` is for T3 and its readings. `xhigh` only for a long unattended run; not `max`. Effort is the control; wording like "think hard" or "be thorough" is not.
- **T3 files.** `js/engine.js`, `sowing.js`, `forecast.js`, `farmdates.js`, `week.js`, `succession.js`, `trays.js`, `nursery.js`, `seedlib.js`, `farmcore.js`, `farmweek.js`, `cropguide.js` (planning figures and controller advice); `js/store.js`, `sync.js`, `merge.js`, `snapshots.js`, `planshape.js`, `planio.js`, `sales.js`, `advicelog.js`, `walklog.js`, `worker/` (saved records). A screen that only shows figures is not T3.
- **Rules files and the reading gate:** `AGENTS.md`, `CLAUDE.md`, `tests/REVIEW.md`, `.agents/`, `.claude/` and `.github/` owe an exact-head reading alongside T3 files; CI holds **All checks** red on any pull request touching them until a reading comment names the head's full SHA, because CI and branch protection are the only layer all the builders share (#796).
- **T3 owes, on the issue first,** the goal in the grower's words and one expected example in farming units; **on the pull request,** a before/after table of what it does to the owner's plan (dates moved, seed drawn, yield, projected revenue, beds booked twice), counts only. "Nothing changed" is a result.
- **Fable** only when Opus has stalled on a decision, or the owner names it. Batch planning (choosing, tiering and packing a week's issues) is an Opus session.

## 2. Build lean

- **Read the context pack, not the repository.** Open the files the issue names; search wider only if they prove wrong, and say so on the issue. Outside facts (crop figures, API limits, versions) come in the issue.
- **Reproduce before fixing.** A fault filed from reading the code is shown failing (a test or a step in the app) before it is mended; one that cannot be shown is answered on the issue and dropped.
- **No more tests or reviews than the tier asks for** (owner's word, Dec 22, 2026: "I dont want excessive tests and reviews, we need to be efficient"). A green check on unchanged code is not run again.
- **Hand over the outcome, not the steps:** the goal, "Done when" and what is already decided. The builder says its plan in a sentence or two, then finishes the whole issue. A small unclear detail is settled the sensible way and named in the report; a product choice still goes to the owner (§4).
- **Build what was asked, no more.** An improvement noticed on the way is suggested on the issue, not built.
- **Work a farm figure out with code or a tool,** never in a sentence.
- **A reply stopped by a safety filter** is not reworded to get past it. Write on the issue what was stopped; that part goes to another builder or reader. A reading that was stopped is not a reading.
- **Turn cap.** A T1 not converged after three attempts, or a T2 after one session, stops and writes its state on the issue.
- **Tidy only what you touch** (about a fifth of the diff at most, so a reading sees the change, not a tidy-up). When a feature replaces another, delete the old code, styles and checks in the same change: no parallel UI behind a toggle.
- **Tests by what could break,** in farming behaviour: no snapshot of markup, no check of exact wording, no second test of what one already asserts.
- **Generated and large files:** `js/built.js`, `js/pwa.js` and `sw.js` are written by the build and never edited or committed. Files over about 1,200 lines are split only by a refactor issue of their own.

## 3. Pull requests and merging

- **Visual changes are agreed before they are built.** A new screen, layout or look is shown to the owner as a drawing or a preview on his own farm map; the pull request opens after he says keep it. One screen, one open pull request (so a design round's feedback lands in one place). Small visual tweaks do not wait.
- **Drawings and previews are files sent in the chat, not artifacts:** Claude's artifact tool asks the owner to approve every change (owner's word, Dec 18, 2026). Procedure: `lrf-design-round`.
- **Batch by area** (map, nursery, seeds, successions, tasks, forecast, saving, shell); T1 polish of an area goes in one pull request. T3 goes alone (so a reading of the exact head covers one change). Parallel builders only on disjoint areas.
- **Draft while building, ready when done;** each push to a ready pull request runs its checks again. A pull request not ready by the end of its session is closed or split.
- **The title is the grower's line in "What changed".** One line on what is different on the page, written for a grower who has not read the code, nothing of any grower's plan.
- **Merge with a squash** once the tier's gates are met and "All checks" is green. Right before merging, read every comment posted since the head was pushed. An unanswered finding that says it holds the merge does hold it, whoever wrote it and whatever a later "No findings" says (owner's word, Dec 22, 2026). The owner's word to merge is given ahead. If the session refuses the merge, ask him once and do not look for a way round. `main` is reached only through a pull request.
- **Reports carry their check output.** A builder's report and a reader's verdict name the checks that ran on the head commit and their result; a report without them is sent back (a claim of passing with no output cannot be checked). Reports also name anything assumed, failed or not tested.
- **Checks:** `checks.yml` decides what a change runs; merge only when "All checks" is green on the head. On pull requests touching T3 or rules files, `Reading gate` keeps "All checks" red until a reading comment (`Review by …` or the API reviewer's reading) names that head's full SHA, then `reading-gate.yml` / `claude-review.yml` flips it green without re-running parts (a new push makes an older reading stale; anyone with access can comment, so this catches a forgotten reading, not a faked one).
- **The sync service deploys from `main`** once the owner has connected it in Cloudflare (#488): a merge that touches `worker/lrf-plan-sync.js` or `worker/lrf-plan-sync.wrangler.jsonc` goes live at once on the service that holds the plan. It needs the T3 reading of the exact head first, whoever builds it, and the merging session checks the live service after. Its bindings are changed in that file, never only in the dashboard. The other Workers are still put up by hand.
- **Notes-only pushes** (`README.md`, `AGENTS.md`, `CLAUDE.md`, or a `.md` under `tests/`, `tools/`, `worker/`, `.github/`, `.agents/` or `.claude/`; not `DESIGN.md`, `docs/` or `.github/claude/*.mjs`) skip a pull request's app parts and lint; `.md` rules files still wait for the reading gate. Keep them apart from code. `CHANGELOG.md` is never edited in a pull request.
- **A bug found while building** goes on the sweep list (#189), not into the batch in hand.

## 4. Who does what

The builders are **Claude** and **Antigravity**. ChatGPT (Astra, Codex) is no longer part of development (owner's word, Dec 21, 2026: its account is gone). Nothing is assigned to it, asked of it or waits for it.

- **Claude leads the concept, the logic and flow, and the visual design** (owner's word, Dec 18, 2026, extending Dec 15): it writes the spec of every new screen, layout or flow, with its drawing (§3), and keeps `docs/PRODUCT.md`. A design question met while building goes on the issue with `lane:claude`; Claude weighs the builders' views seriously.
- **Build on the kept designs** (owner's direction, Dec 20, 2026): Water and Feed, the crop health walk, Climate and its history, and the chef link and orders are settled foundations, listed in `docs/PRODUCT.md` ("How the work runs"). A new screen, flow or rule in them goes to an issue with `lane:claude`, a drawing and a recommendation. A decided rule is never changed silently: ask the owner on the issue.
- **What ChatGPT left is ours to finish.** `docs/chatgpt-work.md` lists it. Its comments are history: check a claim in one against the code before relying on it. Its claims on issues are void. Unmerged T3 work it built is read by Opus on the exact head.
- **Antigravity (Gemini) builds code at every tier** (owner's word, Dec 14, 2026), from the spec. It runs the newest Gemini model at its highest effort (`.agents/rules/queue.md`), or the newest Opus it offers; its readings begin "Review by Gemini" (or "Review by Opus in Antigravity") and name the model and commit. It works the labels through `.agents/rules/queue.md`.
- **Claude sessions** take an issue when it carries `lane:claude` or the owner names it: design and specs, batch planning, the builds he starts in a Claude chat, and work that needs the owner's Chrome when no other agent can reach it.
- **Parallel lines are welcome when their areas are disjoint** (§3): each line owns its area, and all start from `docs/PRODUCT.md`.
- **No change reviews itself:** the reading comes from an agent or the API reviewer that did not build it. For T1 and T2 the API reviewer is the default reader, and Antigravity may read a Claude build (`review:gemini`). For T3 the reader is Opus: the API reviewer (`@claude review opus`), a fresh session on Opus inside Antigravity, or `t3-reader` in a Claude session.
- **A Claude session's T3 reading** runs in `t3-reader` (`.claude/agents/t3-reader.md`), which is read-only, starts with a fresh context and is set to Opus at `high` whatever model the session is on.
- **The API reviewer** (`.github/claude/review.md`): comment `@claude review` (or `@claude review opus` for T3) on a ready pull request after its last push, because its automatic start on opening fails on GitHub.
- **The API builder** (`@claude build` on an issue with a tier and a context pack) builds T1 and T2 on the CI credit and opens a ready pull request; it never merges or touches `.github/`.
- **The owner is brought only material product choices,** each as one decision with a recommendation.

## 5. Water, feed and climate: one farm model

- One rules file (`js/farmcore.js`) reads the plan through `js/engine.js` and `js/climate.js`; screens read only what it gives them. `js/climate.js` may be extended for the farm model.
- Houses' Worker lives in the private repository `loftyendeavors/houses-headgrower`, where a merge to `main` deploys; its code meets the T3 rule (tests, a reading of the exact head by an agent that did not build it) before it sends unattended.
- Test accounts never send to equipment. Features (`js/features.js`) keeps water and climate off on a new farm.
- Product decisions (what sends and what asks, Hydrawise and its schedule, backup heat and the glass house's fixed 50 °F minimum, Dosatrons by hand, one steering move a house a week) live in `docs/PRODUCT.md` ("The farm walk", "Houses" and "Water and feed").

## 6. Zoom Out

A read-only walk of a whole grower job on a running build, never by the builder: before merge when a job's steps change across more than one screen. Batch Zoom Outs are deferred until the owner lifts that (Dec 6, 2026). Method and verdicts: `tests/REVIEW.md`.

## 7. The owner's farm and privacy

| Use | Farm |
|---|---|
| Previews, drawings, Zoom Outs, checking a figure, realistic testing | The owner's live plan (his word, Dec 8, 2026) |
| Automated checks under `tests/` | The made-up farm (`tests/farm`): fixed inputs that do not move when his plan does |
| A new grower's first steps | An empty farm |

- Before a session changes the live plan, take a backup or a named snapshot and say in the chat what changed; undo a change made only to test before the session ends.
- **His farm may be named** in the repository, issues, pull requests and comments: gardens, varieties, figures, screenshots (his word, Dec 14, 2026: privacy is not a concern on this project). The repository is public, so anyone can read them.
- **Never in the repository or any comment:** a password, token, API key, the sync passphrase, the HeadGrower login, an invite link, or anything else that opens an account.

## 8. Context between tasks

- **One task, one fresh context:** each issue, build or review starts in a new session given only the issue, the pull request and its context pack.
- **The issue and pull request hold the state:** at each stopping point write what is done, what is next, the head commit and any open finding. Push before handing over, and give the full SHA.
- **No compacting on T3:** write the state and hand to a fresh agent.

## 9. Measure each batch

| Measure | Target |
|---|---|
| Push to merge, median | T1 under 30 min, T2 under 2 h |
| Full "All checks" run time | Under 10 min |
| T2 changes reverted or fixed after merge | Fewer than 1 in 5 |
| Share of commits to main that change the app | At least 70% |
