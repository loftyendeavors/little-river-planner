# For agents that work on this repository

This page and `CLAUDE.md` are loaded on every turn, so they hold rules only. Reasons, history and detail live in `tests/README.md` (builds and checks), `tests/REVIEW.md` (reviewing), `DESIGN.md` (screens) and the issue. On who reads a build, what it owes before merge and when a Zoom Out runs, this page stands over any other note. Edit it rarely and in one batch: a stable page is cheaper for every agent to load.

## 1. Tier every issue when it is written

The issue template (`.github/ISSUE_TEMPLATE/build.md`) asks for the tier and a context pack. A change that fits two tiers takes the stricter.

| Tier | What | Built by | Tests | Review | Push to merge |
|---|---|---|---|---|---|
| **T1 Polish** | Wording, spacing, colour, labels | One agent, Haiku or Sonnet | None new; checked in the app | None | Under 30 min |
| **T2 Contained** | A control, panel or fix inside one area | One agent, Sonnet | Only where a break would block work (e.g. a confirm button hidden on a phone) | One reading by an agent that did not build it: Gemini first, else the Claude review Action. One round; findings mended or answered on their thread. A mend is not read again unless it touches logic. | Same session, under 2 h |
| **T3 Critical** | Saved data, sync, planning figures, the plan's shape | One agent, Opus | Targeted automated tests; deliberate faults (below) | A Claude agent's reading of the exact head, its comment naming that commit; every finding mended or answered before merge. Green checks alone are not this gate. | Under a day |

- **T3 files.** Planning figures: `js/engine.js`, `js/sowing.js`, `js/forecast.js`, `js/farmdates.js`, `js/week.js`, `js/succession.js`, `js/trays.js`, `js/waterfeed.js`. Saved records: `js/store.js`, `js/sync.js`, `js/merge.js`, `js/snapshots.js`, `worker/`. A change to any of these is T3 and owes the deliberate faults for the checks that cover it (`tests/README.md`, "Deliberate faults"; `.github/workflows/faults.yml` is started by hand). A screen that only shows figures is not T3.
- **T3 design note on the issue first:** the goal in the grower's words, the baseline, the scope, one expected example in farming units.
- **T3 before/after table** on the pull request of what the change does to the owner's plan: dates moved, seed drawn, yield, projected revenue, beds booked twice. "Nothing changed" is a result. Counts only, no garden or variety names.
- **A whole grower workflow** (a job's steps change across more than one screen) also gets a Zoom Out on that build before merge (section 5).
- **Fable** only when Opus has stalled on a decision. **Batch planning** (choosing a week's issues, tiering them, writing their context packs) is an Opus session.

## 2. Build lean

- **Read the context pack, not the repository.** The issue names the files to touch and the acceptance check. Open those and the module map (section 7); search wider only if they prove wrong, and say so on the issue.
- **Outside facts come in the issue.** Crop figures, API limits and library versions are researched before the task (Perplexity) and pasted into the issue. Do not re-research them.
- **Turn cap.** A T1 that has not converged after three attempts, or a T2 after one session, stops and writes its state on the issue rather than looping.
- **Tidy only what you touch**, and no more than about a fifth of the diff. A larger clean-up is its own issue.
- **Fix forward.** On T1 and T2, a small follow-up or revert is cheaper than a second review round.
- **Tests by what could break.** No snapshot tests of markup, no second test of what one already asserts.

## 3. Batches and merging

- **Batch by area** (map, nursery, seeds, successions, water): one branch, one pull request, one review. All T1 polish for a batch goes in one pull request. T3 is never batched: it goes alone and merges as soon as its gates pass.
- **Parallel builders only on disjoint areas**, each in its own worktree. Work in the same area runs one after another.
- **Open a pull request as a draft while building; mark it ready only when the build is done.** Every push to a ready pull request runs its checks again, so mend in as few pushes as you can.
- **Checks are lean, and main is taken in one pull request at a time** (owner's word, Dec 9, 2026). A pull request checks the built site with a smoke set (#264); one that touches a T3 file, the site's build scripts, `tests/` or `checks.yml` runs every part, as main does after every merge. Main goes only to the oldest ready pull request whose own "All checks" passed (`.github/workflows/take-main.yml`). Do not take main in by hand unless yours is next. A "Checks" run that says *action required* after the bot's push is expected: never approve it.
- **A pull request not ready by the end of its session is closed or split**, not parked.
- **Merge with a squash as soon as the tier's gates are met and "All checks" is green.** The owner's word to merge is given ahead; he is not asked to press anything on GitHub. If the session refuses the merge, ask him once in the chat and do not look for a way round.
- **Notes-only pushes** (`README.md`, `AGENTS.md`, `CLAUDE.md`, or a `.md` under `tests/`, `tools/`, `worker/` or `.github/`; not `DESIGN.md`) skip the app's checks. Keep them apart from code.
- **`CHANGELOG.md` is never edited in a pull request.** Closing a batch runs `node tools/changelog.cjs` on main and commits the result there.
- **A bug found while building** goes on one list, not into the batch in hand; the list is swept as a batch of its own.
- **Overlapping work:** agree the merge order; the later change owns the check of the two together. Settle a disagreement about facts against the running app, the code or a reproducible test.

## 4. Who does what

- **Every builder follows section 3:** Claude, Gemini in Antigravity, and Perplexity when it builds (owner's word, Dec 9, 2026).
- **Claude and Gemini are equal partners** (owner's word, Dec 9, 2026). Gemini (Google Antigravity: Gemini 4 Neon at High, never Flash; or Opus 5.5 in Antigravity) is trusted as a Claude agent is. It builds, reviews and walks at any tier, T3 included. It commits, pushes, opens and merges pull requests on the tier's gates. It has Cloudflare access (Workers, Pages, KV, D1, R2, secrets) for the work an issue gives it.
- **The one rule for both:** no change reviews itself. The reading a tier owes comes from an agent (Claude or Gemini) or the API reviewer that did not build it. `main` is reached only through a pull request on its gates, never by a direct push. Gemini's readings begin "Review by Gemini" and name the model and the commit read.
- **The API reviewer** (`.github/workflows/claude-review.yml` running `.github/claude/review.mjs`) is one Messages API call on the planner-CI promotional credit, not on chat usage. It reads every pull request when it is opened or marked ready (Sonnet; Opus when a T3 file changes) and posts one comment naming the model and head SHA; notes-only changes get "no reading owed". It is the T2 reading. For T3, comment `@claude review` after the last push so the reading names the exact head. Prefer it to a chat agent: it costs no chat usage.
- **The API builder** (`.github/workflows/claude-build.yml` running `.github/claude/build.mjs`): comment `@claude build` on an issue that has a tier and a context pack. It builds on the planner-CI promotional credit (Haiku for T1, Sonnet for T2 or no tier, Opus for T3), runs the quick checks, opens a ready pull request, starts "All checks" and has the API reviewer read it. It never touches `.github/` and never merges: a chat session (or the owner) merges on the tier's gates. Prefer it to a chat builder for T1 and T2 whose context pack is complete; build T3 and anything needing the owner's live plan from the chat.
- **ChatGPT and Codex are not part of this project** (since Dec 4, 2026); an older comment naming Codex records who found something then.
- **The owner is brought only material product choices,** each as one decision with a recommendation.

## 5. Previews and Zoom Out

- **Visual work:** the owner sees one batched private preview per batch, on his own farm map, for new screens and layouts only; small visual tweaks do not wait for him. What he turns down is not polished or reviewed.
- **Zoom Out:** a read-only walk of a whole grower job on a running build, never by the builder. Once per batch, by Gemini or a Claude agent, or before merge for a whole-workflow change. **Batch Zoom Outs are deferred until the owner lifts that (Dec 6, 2026).** Its method and verdict format (Ready / Revise / Needs an owner decision) are in `tests/REVIEW.md`.

## 6. The owner's farm and privacy

| Use | Farm |
|---|---|
| Previews, drawings, Zoom Outs, checking a figure, testing a build realistically | The owner's live plan (his word, Dec 8 2026: it is backed up and he prefers realistic testing) |
| Automated checks under `tests/` | The made-up farm (`tests/farm`): they need fixed inputs, and the repository is public |
| A new grower's first steps | An empty farm |

- **Agents may open, test on and change the live plan.** Before a session changes it, take a backup or a named snapshot, and say in the chat what was changed. A change made only to test is undone (or the snapshot restored) before the session ends.
- **Nothing of the owner's farm enters the repository** or any public comment, issue or pull request: no copy, photo or screenshot, and before/after tables give counts only, no garden or variety names. Delete local copies when the work is done.

## 7. Module map

All app code is in `js/`, one file per area. Pure rules (no screen) sit apart from their views; keep them that way.

| Area | Rules (no DOM) | Screen |
|---|---|---|
| Planning engine, dates, guard rails | `engine.js`, `farmdates.js`, `rails.js`, `library.js`, `guide.js` | `assume.js`, `audit.js` |
| Saving, sync, backups | `store.js`, `sync.js`, `merge.js`, `kept.js`, `snapshots.js`, `planio.js`, `folder.js`, `zip.js` | `backupui.js` |
| Map | `mapgeo.js` | `map.js`, `mapedit.js`, `maplens.js`, `mapcallouts.js`, `drag.js` |
| Timeline, successions, openings | `succession.js`, `series.js` | `timeline.js`, `successions.js`, `openings.js`, `ahead.js`, `season.js` |
| Nursery, sowing, trays | `sowing.js`, `trays.js`, `nursery.js` | `traysview.js`, `bench.js`, `startcard.js` |
| Tasks | `week.js` | `sowview.js` |
| Seeds and varieties | `seedlib.js`, `reader.js` | `seeds.js`, `seedcard.js`, `swap.js`, `thumbs.js` |
| Forecast, yield and price | `forecast.js` | `harvestview.js`, `yieldcard.js`, `things.js` |
| Water and feed | `waterfeed.js`, `equipment.js` | `waterview.js` |
| Shell | `app.js` (state, edits, undo, start-up), `main.js` (wiring), `ui.js` (helpers) | `panels.js`, `card.js`, `find.js`, `changes.js` |

`built.js` is written by `tools/shared.cjs`; do not edit it. `worker/` holds the two Cloudflare Workers (plan sync, variety fetch). Large files (over ~1,200 lines: `app.js`, `engine.js`, `waterview.js`, `seeds.js`, `card.js`, `sowview.js`, `mapedit.js`) are split only by a refactor issue of their own, never inside a feature.

## 8. Context between tasks

- **One task, one fresh context.** Each issue, build or review starts in a new session or agent given only the issue, the pull request and its context pack. A reviewer or Zoom Out walker is always started this way.
- **The issue and pull request hold the state.** At each stopping point write what is done, what is next, the head commit and any open finding.
- **No compacting on T3.** An agent running long on saved data, sync or figures writes its state and hands to a fresh agent. On T1 and T2 a summary naming what it must keep is acceptable.
- **Handoffs:** push the commit to its branch before handing over, and give the branch or pull request link and the full SHA.

## 9. Measure each batch

The batch-planning session records these on the batch issue when the batch closes:

| Measure | Target |
|---|---|
| Push to merge, median | T1 under 30 min, T2 under 2 h |
| Full "All checks" run time | Under 5 min (baseline Dec 7, 2026: about 20 min) |
| T2 changes reverted or fixed after merge | Fewer than 1 in 5; above that, that area's T2s go back to a Claude reading |
| Share of the batch's work that is visible features | At least 70% |
