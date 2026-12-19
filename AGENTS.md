# For agents that work on this repository

This page and `CLAUDE.md` are loaded on every turn, so they hold rules only. **What the planner is and where it is going is `docs/PRODUCT.md`: read it before designing or building anything.** Detail lives in `tests/README.md` (builds and checks), `tests/REVIEW.md` (reviewing), `DESIGN.md` (screens), `docs/ROADMAP.md` (the order of work), `docs/IDEAS.md` (ideas not yet scheduled) and the issue. On who reads a build and what it owes before merge, this page stands over any other note. Edit it rarely and in one batch.

## 1. Tier every issue when it is written

The issue template (`.github/ISSUE_TEMPLATE/build.md`) asks for the tier and a context pack. A change that fits two tiers takes the stricter.

| Tier | What | Default builder (§4) | Tests | Review | Push to merge |
|---|---|---|---|---|---|
| **T1 Polish** | Wording, spacing, colour, labels | Antigravity | None new; checked in the app | None | Under 30 min |
| **T2 Contained** | A control, panel, fix or workflow that stays below T3 | Antigravity within one area, ChatGPT across areas | Only where a break would block work | One reading by the API reviewer (`@claude review`), or by an agent that did not build it. One round: findings mended or answered on their thread, then merge. | Same session, under 2 h |
| **T3 Critical** | Saved data, sync, planning figures, the plan's shape | ChatGPT | Targeted automated tests; deliberate faults (`tests/README.md`) | Claude reads the exact final head and names the full SHA (§4). At most two rounds. Mend or answer every finding before merge. | Under a day |

- **T3 files.** `js/engine.js`, `sowing.js`, `forecast.js`, `farmdates.js`, `week.js`, `succession.js`, `trays.js`, `nursery.js`, `seedlib.js`, `farmcore.js`, `farmweek.js`, `cropguide.js` (planning figures and controller advice); `js/store.js`, `sync.js`, `merge.js`, `snapshots.js`, `planshape.js`, `planio.js`, `sales.js`, `advicelog.js`, `walklog.js`, `worker/` (saved records). A screen that only shows figures is not T3.
- **T3 owes, on the issue first,** the goal in the grower's words and one expected example in farming units; **on the pull request,** a before/after table of what it does to the owner's plan (dates moved, seed drawn, yield, projected revenue, beds booked twice), counts only. "Nothing changed" is a result.
- **Fable** only when Opus has stalled on a decision. Batch planning (choosing, tiering and packing a week's issues) is an Opus session.

## 2. Build lean

- **Read the context pack, not the repository.** Open the files the issue names and the module map (section 8); search wider only if they prove wrong, and say so on the issue. Outside facts (crop figures, API limits, versions) come in the issue.
- **Reproduce before fixing.** A fault filed from reading the code is shown failing (a test or a step in the app) before it is mended; one that cannot be shown is answered on the issue and dropped.
- **Turn cap.** A T1 not converged after three attempts, or a T2 after one session, stops and writes its state on the issue.
- **Tidy only what you touch** (about a fifth of the diff at most). When a feature replaces another, delete the old code, styles and checks in the same change: no parallel UI behind a toggle.
- **Tests by what could break,** in farming behaviour: no snapshot of markup, no check of exact wording, no second test of what one already asserts.
- **Readable lines:** one statement to a line in new code.

## 3. Pull requests and merging

- **Visual changes are agreed before they are built.** A new screen, layout or look is shown to the owner as a drawing or a preview on his own farm map; the pull request opens after he says keep it. One screen, one open pull request. Small visual tweaks do not wait.
- **Drawings and previews are files, not artifacts** (owner's word, Dec 18, 2026: Claude's artifact tool asks him to approve every build and change, even in Auto mode). In a design round a session builds each drawing or preview as one self-contained HTML file, from the repository's own code where it can so an approved design is already code, and sends it in the chat as a file. It publishes and edits no artifact mid-round: at most one publish at the end of a round, and only when the owner wants the round kept or shared. Before the session ends, the round's final file is committed under `docs/design/` or saved to the claude.ai project (workspace files last about 30 days). Anything needing live data, saving or sync is shown on the built preview site, not in a file.
- **Batch by area** (map, nursery, seeds, successions, tasks, forecast, saving, shell); T1 polish of an area goes in one pull request. T3 goes alone. Parallel builders only on disjoint areas.
- **Draft while building, ready when done;** each push to a ready pull request runs its checks again. A pull request not ready by the end of its session is closed or split.
- **The title is the grower's line in "What changed".** One line on what is different on the page, written for a grower who has not read the code, nothing of any grower's plan. `js/built.js` and `sw.js` are written when the site is built and never committed: do not add them.
- **Merge with a squash** once the tier's gates are met and "All checks" is green. The owner's word to merge is given ahead. If the session refuses the merge, ask him once and do not look for a way round. `main` is reached only through a pull request.
- **Checks:** a pull request runs the app's checks and a smoke set of the built site; one touching a T3 file, the site's build scripts, `tests/` or `checks.yml` runs the whole site, as `main` does (when merges pile up, `main` finishes the run in progress and drops an older waiting run that a newer merge covers; #557). The site is published only from a commit of main whose checks passed (`pages.yml`).
- **The sync service deploys from `main`** once the owner has connected it in Cloudflare (#488): a merge that touches `worker/lrf-plan-sync.js` or `worker/lrf-plan-sync.wrangler.jsonc` goes live at once on the service that holds the plan. It needs the T3 reading of the exact head first, whoever builds it, and the merging session checks the live service after. Its bindings are changed in that file, never only in the dashboard. The other Workers are still put up by hand.
- **Notes-only pushes** (`README.md`, `AGENTS.md`, `CLAUDE.md`, a `.md` under `docs/`, `tests/`, `tools/`, `worker/`, `.agents/` or `.github/`; not `DESIGN.md`) skip a pull request's checks. Keep them apart from code. `CHANGELOG.md` is never edited in a pull request.
- **A bug found while building** goes on the sweep list (#189), not into the batch in hand.

## 4. Who does what

- **Claude coordinates the work** and leads the concept, logic, flow and visual design. Claude writes the spec and drawing for each new screen, layout or flow (§3), has the final say on product and design, and settles conflicts. The owner's decisions stand.
- **ChatGPT (Astra) joins brainstorming and design rounds** from the start (owner's word, Dec 18, 2026). Bring fresh concepts, alternatives and objections to the issue or a design note. Claude weighs both builders' views. Raise a design question with `lane:claude` and a recommendation.
- **Builders split by difficulty** (Dec 18, 2026). ChatGPT takes T3 and T2 workflows across areas (`lane:gpt`). Antigravity takes T1 and contained T2 (`lane:gemini`). Build from the issue's context pack or Claude's spec. Finish existing claims. Either builder may cover the other when its own queue is empty and it says so in the claim. Antigravity runs Gemini 4 Neon at its highest effort (never Flash), or Opus 5.5 there.
- **Claim before building.** Comment with the agent, model, time ET, branch (ChatGPT uses `gpt/<number>-<slug>`) and files to change. The first claim holds the issue and files for two hours, renewed for two hours by each push to that branch. An explicit handoff releases the claim. Both builders merge under §3. Never take `blocked:owner`, another active claim or files an open pull request changes. Parallel work stays in disjoint areas (§3). See `.agents/plugins/lrf-dev/skills/lrf-queue/SKILL.md`.
- **File one independently testable change per issue.** Search first. Add new evidence for the same fault to its issue. Give a distinct change its own linked issue with tier, reproduction, context pack and Done when. Route by the split above. Use `lane:claude` for a needed spec. Keep incidental findings from a build on #189 (§3).
- **Claude sessions** take `lane:claude`, work the owner names, batch planning, T3 readings and work needing the owner's Chrome. Record a decision from chat as “owner's word” on the issue with date and time. Claude keeps `docs/PRODUCT.md` current in a separate, product-only pull request before a build relies on the decision.
- **No change reviews itself.** T1 needs no reading. For T2 use the API reviewer by default, or an independent Gemini (`review:gemini`) or ChatGPT (`review:gpt`) reading. For every T3, request `review:claude` after the last push. Claude must read the exact head in a session that did not build it and name its full SHA before merge. Other readings may help but cannot replace Claude's. A new head, including a rebase, requires a fresh reading. At the two-round cap, stop and hand the outstanding work to Claude instead of merging an unread head.
- **Name the reviewer.** Agent readings begin “Review by ChatGPT”, “Review by Gemini”, “Review by Opus in Antigravity” or “Review by Claude” and name the model and commit.
- **The API reviewer** (`.github/claude/review.mjs`) is asked for by commenting `@claude review` on a ready pull request after its last push (its automatic start on opening fails on GitHub). Sonnet; Opus when a T3 file changes. It reports blocking defects only, and reads once for T1/T2 and at most twice for T3; beyond the cap it says so and reads nothing.
- **The API builder** (`@claude build` on an issue with a tier and a context pack) can help with T1 and contained T2 on the CI credit and opens a ready pull request; it never merges or touches `.github/`.
- **The owner is brought only material product choices,** each as one decision with a recommendation.

## 5. Water, feed and climate: one farm model

- **No area is paused** (owner's word, Dec 14, 2026, 1:57 pm, lifting the pause of that morning). Water, feed and climate are built as one farm model with the weekly farm walk at its centre: one rules file (`js/farmcore.js`) reads the plan through `js/engine.js` and `js/climate.js`; screens read only what it gives them. One steering move a house a week; following the light, in temperature and in water, is the baseline and is not a move.
- **Fable reviewed the whole model on Dec 15, 2026** (`claude/fable-review-2026-12-15.md` in the project stands as the design note, the exception to §1's "Fable only when Opus has stalled"); `fable-review` is off every issue.
- `js/climate.js` may be extended for the farm model. Houses' Worker lives in the private repository `loftyendeavors/houses-headgrower`, where a merge to `main` deploys; its code meets the T3 rule (tests, a reading of the exact head by an agent that did not build it) before it sends unattended.
- **What sends and what asks (owner's word, Dec 18, 2026, replacing Dec 15):** Climate is a page of the planner (#505), one page per house beside it. Once the in-person commissioning test in all three houses (they go live together, Dec 17) has shown every vent, fan and heater moving as predicted, **the owner's own commands go straight to HeadGrower** with no approval; the autopilot's suggestions always wait for his approval; manual controls sit on each house's own page; each house keeps "Ask me first" and Hold. The glass house's minimum is a fixed 50 °F that no screen offers to lower. HeadGrower is not on the generator (the backup thermostats and heaters are), so a controller that cannot be reached is shown as offline since a time, never as sent.
- **Hydrawise (owner's word, Dec 16 and 18, 2026, replacing Dec 15's "sends nothing to a valve"):** the planner may run valves: manual control, and the autopilot's recommendation sent straight to the clock after his approval, **by changing the Hydrawise schedule itself** (his Dec 16 choice, knowing it uses Hydrawise's unpublished connection). A week with no new approval keeps the last schedule running. A run the planner starts by hand carries its own length; a hard maximum per zone is not raised by any approval. Test accounts never send to equipment. A Dosatron is always a hand job.
- Features (`js/features.js`) keeps water and climate off on a new farm.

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

## 8. Module map

All app code is in `js/`, one file per area. Rules sit apart from their screens; keep them that way.

| Area | Rules | Screen |
|---|---|---|
| Planning engine, dates, guard rails | `engine.js`, `farmdates.js`, `rails.js`, `library.js`, `guide.js`, `audit.js` | `cropcheck.js` (the window of what differs) |
| Saving, sync, backups, farms | `store.js`, `sync.js`, `merge.js`, `kept.js`, `snapshots.js`, `planshape.js`, `planio.js`, `folder.js`, `zip.js` (`store.js` and `sync.js` also use browser storage and the network) | `backupui.js`, `invite.js` |
| Map | `mapgeo.js` | `map.js`, `mapedit.js`, `maplens.js`, `drag.js` |
| Timeline, successions, openings | `succession.js` | `series.js`, `timeline.js`, `successions.js`, `openings.js`, `ahead.js`, `season.js` |
| Nursery, sowing, trays | `sowing.js`, `trays.js`, `nursery.js`, `traymap.js` | `traysview.js`, `bench.js`, `traymapview.js` |
| Tasks and printed sheets | `week.js` | `sowview.js`, `crewsheet.js` |
| Crop data | `cropdata.js` | `cropview.js`, `things.js` |
| Seeds and varieties | `seedlib.js`, `reader.js` | `seeds.js`, `seedcard.js`, `swap.js`, `thumbs.js` |
| Forecast, yield, price, sales | `forecast.js`, `sales.js` | `harvestview.js` |
| Features (what a farm shows) | `features.js` | `featuresview.js` |
| Water and feed (farm model, §5) | `waterfeed.js`, `equipment.js`, `hydrawise.js`, `advicelog.js` | `waterview.js` |
| Climate and the farm model (§5) | `climate.js`, `farmcore.js`, `farmweek.js`, `walklog.js`, `cropguide.js` | none yet |
| Shell | `app.js` (state, edits, undo, start-up), `main.js` (wiring), `ui.js` (helpers) | `panels.js`, `card.js`, `find.js`, `changes.js` |

`built.js`, `pwa.js` and `sw.js` are written by `tools/shared.cjs` and `tools/build_site.cjs`; never edit them. `worker/` holds four Cloudflare Workers: plan sync, variety fetch, order import, and the soil-probe collector. Files over ~1,200 lines (`app.js`, `waterview.js`, `map.js`, `engine.js`, `equipment.js`, `mapedit.js`, `waterfeed.js`, `merge.js`, `card.js`, `seeds.js`, `sowview.js`, `panels.js`) are split only by a refactor issue of their own.

## 9. Context between tasks

- **One task, one fresh context:** each issue, build or review starts in a new session given only the issue, the pull request and its context pack.
- **The issue and pull request hold the state:** at each stopping point write what is done, what is next, the head commit and any open finding. Push before handing over, and give the full SHA.
- **No compacting on T3:** write the state and hand to a fresh agent.

## 10. Measure each batch

| Measure | Target | On Dec 14, 2026 |
|---|---|---|
| Push to merge, median | T1 under 30 min, T2 under 2 h | not measured |
| Full "All checks" run time | Under 10 min | about 55 to 75 min (under 15 min after #427) |
| T2 changes reverted or fixed after merge | Fewer than 1 in 5 | not measured |
| Share of commits to main that change the app | At least 70% | not measured |
