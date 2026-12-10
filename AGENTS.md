I've opened the `AGENTS.md` editor on GitHub in your laptop's Chrome, in the tab group I've been using. The edit happens entirely on your side:

1. Click inside the editor, press **Ctrl+A**, then **Delete**.
2. Paste the text below. The code block's copy button copies all of it.
3. Click **Commit changes…** (top right), keep "Commit directly to the main branch", and commit.

It's notes-only, so it skips the app's checks and takes effect for every agent right away.

```markdown
# For agents that work on this repository

This page and `CLAUDE.md` are loaded on every turn, so they hold rules only. Detail lives in `tests/README.md` (builds and checks), `tests/REVIEW.md` (reviewing), `DESIGN.md` (screens) and the issue. On who reads a build and what it owes before merge, this page stands over any other note. Edit it rarely and in one batch.

## 1. Tier every issue when it is written

The issue template (`.github/ISSUE_TEMPLATE/build.md`) asks for the tier and a context pack. A change that fits two tiers takes the stricter.

| Tier | What | Built by | Tests | Review | Push to merge |
|---|---|---|---|---|---|
| **T1 Polish** | Wording, spacing, colour, labels | One agent, Haiku or Sonnet | None new; checked in the app | None | Under 30 min |
| **T2 Contained** | A control, panel or fix inside one area | One agent, Sonnet | Only where a break would block work | One reading by the API reviewer (`@claude review`), or by Gemini or a Claude agent that did not build it. One round: findings mended or answered on their thread, then merge. | Same session, under 2 h |
| **T3 Critical** | Saved data, sync, planning figures, the plan's shape | One agent, Opus | Targeted automated tests; deliberate faults (`tests/README.md`) | A reading of the exact head by an agent (Claude or Gemini) or the API reviewer, naming that commit; at most two rounds; every finding mended or answered before merge. | Under a day |

- **T3 files.** `js/engine.js`, `sowing.js`, `forecast.js`, `farmdates.js`, `week.js`, `succession.js`, `trays.js`, `waterfeed.js` (planning figures); `js/store.js`, `sync.js`, `merge.js`, `snapshots.js`, `planshape.js`, `worker/` (saved records). A screen that only shows figures is not T3.
- **T3 owes, on the issue first,** the goal in the grower's words and one expected example in farming units; **on the pull request,** a before/after table of what it does to the owner's plan (dates moved, seed drawn, yield, projected revenue, beds booked twice), counts only. "Nothing changed" is a result.
- **Fable** only when Opus has stalled on a decision. Batch planning (choosing, tiering and packing a week's issues) is an Opus session.

## 2. Build lean

- **Read the context pack, not the repository.** Open the files the issue names and the module map (section 7); search wider only if they prove wrong, and say so on the issue. Outside facts (crop figures, API limits, versions) come in the issue.
- **Turn cap.** A T1 not converged after three attempts, or a T2 after one session, stops and writes its state on the issue.
- **Tidy only what you touch** (about a fifth of the diff at most). When a feature replaces another, delete the old code, styles and checks in the same change: no parallel UI behind a toggle.
- **Tests by what could break,** in farming behaviour: no snapshot of markup, no check of exact wording, no second test of what one already asserts.
- **Readable lines:** one statement to a line in new code.

## 3. Pull requests and merging

- **Visual changes are agreed before they are built.** A new screen, layout or look is shown to the owner as a drawing or a preview on his own farm map; the pull request opens after he says keep it. One screen, one open pull request. Small visual tweaks do not wait.
- **Batch by area** (map, nursery, seeds, successions, water); T1 polish of an area goes in one pull request. T3 goes alone. Parallel builders only on disjoint areas.
- **Draft while building, ready when done;** each push to a ready pull request runs its checks again. A pull request not ready by the end of its session is closed or split.
- **The title is the grower's line in "What changed".** One line on what is different on the page, written for a grower who has not read the code, nothing of any grower's plan. `js/built.js` and `sw.js` are written when the site is built and never committed: do not add them.
- **Merge with a squash** once the tier's gates are met and "All checks" is green. The owner's word to merge is given ahead. If the session refuses the merge, ask him once and do not look for a way round. `main` is reached only through a pull request.
- **Checks:** a pull request runs the app's checks and a smoke set of the built site; one touching a T3 file, the site's build scripts, `tests/` or `checks.yml` runs the whole site, as main does after every merge. The site is published only from a commit of main whose checks passed (`pages.yml`).
- **Notes-only pushes** (`README.md`, `AGENTS.md`, `CLAUDE.md`, a `.md` under `tests/`, `tools/`, `worker/` or `.github/`; not `DESIGN.md`) skip a pull request's checks. Keep them apart from code. `CHANGELOG.md` is never edited in a pull request.
- **A bug found while building** goes on the sweep list (#189), not into the batch in hand.

## 4. Who does what

- **Claude and Gemini are equal partners** (owner's word, Dec 9, 2026): either builds, reviews and walks at any tier, and merges on the tier's gates. Gemini runs in Google Antigravity (Gemini 4 Neon at High, never Flash, or Opus 5.5 there). Its readings begin "Review by Gemini" and name the model and commit. Perplexity builds under the same rules.
- **No change reviews itself:** the reading comes from an agent or the API reviewer that did not build it.
- **The API reviewer** (`.github/claude/review.mjs`) is asked for by commenting `@claude review` on a ready pull request after its last push (its automatic start on opening fails on GitHub). Sonnet; Opus when a T3 file changes. It reports blocking defects only, and reads once for T1/T2 and at most twice for T3; beyond the cap it says so and reads nothing.
- **The API builder** (`@claude build` on an issue with a tier and a context pack) builds T1 and T2 on the CI credit and opens a ready pull request; it never merges or touches `.github/`.
- **The owner is brought only material product choices,** each as one decision with a recommendation.

## 5. Zoom Out

A read-only walk of a whole grower job on a running build, never by the builder: before merge when a job's steps change across more than one screen. Batch Zoom Outs are deferred until the owner lifts that (Dec 6, 2026). Method and verdicts: `tests/REVIEW.md`.

## 6. The owner's farm and privacy

| Use | Farm |
|---|---|
| Previews, drawings, Zoom Outs, checking a figure, realistic testing | The owner's live plan (his word, Dec 8, 2026) |
| Automated checks under `tests/` | The made-up farm (`tests/farm`): fixed inputs, and the repository is public |
| A new grower's first steps | An empty farm |

- Before a session changes the live plan, take a backup or a named snapshot and say in the chat what changed; undo a change made only to test before the session ends.
- **Nothing of the owner's farm enters the repository** or any public comment, issue or pull request: no copy, photo, screenshot, garden or variety name. Delete local copies when done.

## 7. Module map

All app code is in `js/`, one file per area. Rules sit apart from their screens; keep them that way.

| Area | Rules | Screen |
|---|---|---|
| Planning engine, dates, guard rails | `engine.js`, `farmdates.js`, `rails.js`, `library.js`, `guide.js` | `assume.js`, `audit.js` |
| Saving, sync, backups | `store.js`, `sync.js`, `merge.js`, `kept.js`, `snapshots.js`, `planshape.js`, `planio.js`, `folder.js`, `zip.js` (`store.js` and `sync.js` also use browser storage and the network) | `backupui.js` |
| Map | `mapgeo.js` | `map.js`, `mapedit.js`, `maplens.js`, `drag.js` |
| Timeline, successions, openings | `succession.js` | `series.js`, `timeline.js`, `successions.js`, `openings.js`, `ahead.js`, `season.js` |
| Nursery, sowing, trays | `sowing.js`, `trays.js`, `nursery.js` | `traysview.js`, `bench.js`, `startcard.js` |
| Tasks | `week.js` | `sowview.js` |
| Seeds and varieties | `seedlib.js`, `reader.js` | `seeds.js`, `seedcard.js`, `swap.js`, `thumbs.js` |
| Forecast, yield and price | `forecast.js` | `harvestview.js`, `yieldcard.js`, `things.js` |
| Water and feed | `waterfeed.js`, `equipment.js` | `waterview.js` |
| Shell | `app.js` (state, edits, undo, start-up), `main.js` (wiring), `ui.js` (helpers) | `panels.js`, `card.js`, `find.js`, `changes.js` |

`built.js`, `pwa.js` and `sw.js` are written by `tools/shared.cjs` and `tools/build_site.cjs`; never edit them. `worker/` holds the two Cloudflare Workers (plan sync, variety fetch). Files over ~1,200 lines (`app.js`, `engine.js`, `waterview.js`, `seeds.js`, `card.js`, `sowview.js`, `mapedit.js`) are split only by a refactor issue of their own.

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
```

Once you've committed, tell me and I'll check that it landed and close #296.
