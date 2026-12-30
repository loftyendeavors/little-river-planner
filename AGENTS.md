# For agents that work on this repository

This page and `CLAUDE.md` are loaded on every turn, so they hold rules only: what applies now, without its history. **What the planner is and where it is going is `docs/PRODUCT.md`: before designing or building, read its first two sections and your area's page in `docs/product/`.** Why a rule is what it is stands in `docs/decisions/`, a file for each decision, and in `docs/decisions.md` up to December 29, 2026: search them, don't read them through. Detail lives in `tests/README.md` (builds and checks), `tests/REVIEW.md` (reviewing), `DESIGN.md` (screens), `docs/ROADMAP.md` (the order of work), `docs/IDEAS.md` (ideas not yet scheduled) and the issue. On who reads a build and what it owes before merge, this page stands over any other note. Edit it rarely and in one batch.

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

| Tier | What | Model and effort | Tests | Review | Push to merge |
|---|---|---|---|---|---|
| **T1 Polish** | Wording, spacing, color, labels, comments | Sonnet `high` | None new; checked in the app | None | Under 30 min |
| **T2 Contained** | A control, panel or fix inside one area | Sonnet `high`; a page from a kept drawing, Opus `medium` | Only where a break would block work | One reading by the API reviewer (`@claude review`), or by an agent that did not build it. Findings are mended or answered on their thread, then merge. | Same session, under 2 h |
| **T3 Critical** | Saved data, sync, planning figures, the plan's shape | Opus `high` | Targeted automated tests; deliberate faults (`tests/README.md`) | A reading of the exact head, naming that commit, by the API reviewer or an agent that did not build it. A second only to check mended findings. Every finding is mended or answered before merge. | Under a day |

- **Models.** Opus 5.6 at `high`: design (screens, drawings, specs and plans), every change to the saved plan, crop figures, watering or greenhouse controls, and the readings of that work. Opus 5.6 at `medium`: building a page from a kept drawing. Sonnet 5.6 at `high`, the rest: small fixes and work wanted fast, T1, T2 and rules-file readings, second opinions, research and lookups, watching checks and merging, keeping the dashboard, clearing old notes from comments (a T3 file so cleared is still read by Opus), and the README, guide and decision pages. Fable only when Opus has stalled on a decision, or the owner names it.
- **Effort** is set, never left to the default, at the level above. `xhigh` or `max` only when the owner names it. Wording like "think hard" is not a control.
- **T3 files.** `js/engine.js`, `sowing.js`, `forecast.js`, `farmdates.js`, `week.js`, `succession.js`, `trays.js`, `nursery.js`, `seedlib.js`, `farmcore.js`, `farmweek.js`, `climate.js`, `cropguide.js`, `waterfeed.js`, `pestproducts.js`, `bedchoices.js`, `gaps.js`, `ownyields.js` (planning figures and controller advice); `js/store.js`, `sync.js`, `merge.js`, `snapshots.js`, `planshape.js`, `planio.js`, `sales.js`, `advicelog.js`, `walklog.js`, `pestlog.js`, `forecastlog.js`, `asklog.js`, `tellkitchens.js`, `recording.js`, `worker/` (saved records). A screen that only shows figures is not T3.
- **Rules files** (`AGENTS.md`, `CLAUDE.md`, `tests/REVIEW.md`, `tests/pick.mjs`, `tests/functions.mjs`, `.agents/`, `.claude/`, `.github/`) owe an exact-head reading too, because every build is judged by them.
- **T3 owes, on the issue first,** the goal in the grower's words and one expected example in farming units; **on the pull request,** a before/after table of what it does to the owner's plan (dates moved, seed drawn, yield, projected revenue, beds booked twice), counts only. "Nothing changed" is a result.

## 2. Build lean

- **Read the context pack, not the repository.** Open the files the issue names; search wider only if they prove wrong, and say so on the issue. Outside facts (crop figures, API limits, versions) come in the issue, with their source.
- **Reproduce before fixing.** A fault filed from reading the code is shown failing (a test or a step in the app) before it is mended; one that cannot be shown is answered on the issue and dropped.
- **No more tests or reviews than the tier asks for.** A green check on unchanged code is not run again.
- **Hand over the outcome, not the steps:** the goal, "Done when" and what is already decided. The builder says its plan in a sentence or two, then finishes the whole issue. A small unclear detail is settled the sensible way and named in the report; a product choice goes to the owner (§4).
- **Build what was asked, no more.** An improvement noticed on the way is suggested on the issue, not built.
- **Work a farm figure out with code or a tool,** never in a sentence.
- **Comments say why, in the present tense.** A comment gives the farming or technical reason for what the code does. The copyright line at the head of a file stays. Otherwise a comment names no person, date, quote, drawing round or agent, and calls whoever uses the page "the grower". "The owner's farm" is kept for access, as opposed to an invited farm. An issue number stands only where the reason can't be said in a line. Who decided what, and when, is in `docs/decisions/`.
- **A reply stopped by a safety filter** is not reworded to get past it. Write on the issue what was stopped; that part goes to another builder or reader. A reading that was stopped is not a reading.
- **Turn cap.** A T1 not converged after three attempts, or a T2 after one session, stops and writes its state on the issue.
- **Tidy only what you touch** (about a fifth of the diff at most, so a reading sees the change). When a feature replaces another, delete the old code, styles and checks in the same change: no parallel UI behind a toggle.
- **Tests by what could break,** in farming behavior: no snapshot of markup, no check of exact wording, no second test of what one already asserts.
- **Generated and large files:** `js/built.js`, `js/pwa.js` and `sw.js` are written by the build and never edited or committed. Files over about 1,200 lines are split only by a refactor issue of their own.

## 3. Pull requests and merging

- **Visual changes are agreed before they are built.** A new screen, layout or look is drawn first and shown in the review book inside the owner's dashboard. A new page starts as three rough forms, and only the one the owner picks is polished. Only "keep it" from the owner, or Approve in the book, approves a design; the pull request opens after that. Small visual tweaks do not wait. Procedure: `.claude/skills/design-round/SKILL.md`.
- **One screen, one open pull request. Batch by area** (map, nursery, seeds, successions, tasks, forecast, saving, shell); T1 polish of an area goes in one pull request. T3 goes alone, so a reading of the exact head covers one change.
- **Draft while building, ready when done, and few pushes after that.** Every push to a ready pull request starts all its checks again: about three machine hours, in a queue every other build shares. So a `t3-reader` or another agent reads the draft, its findings go up in one push, and then it is marked ready. Wait for the checks to end before pushing again, unless they can no longer pass. A pull request not ready by the end of its session is closed or split.
- **The title is the grower's line in "What changed".** One line on what is different on the page, written for a grower who has not read the code, with nothing of any grower's plan.
- **On the farm's own server** (the repository variable `LRF_RUNNER` set; `tools/runner/README.md`), a push to a ready pull request runs the fast checks only: for the full run put `[full checks]` in the head commit's message. `main` is checked five times a day.
- **A pull request runs only the browser checks its change can affect** (`tests/pick.mjs`); `main` runs them all. The session that merged reads `main`'s run, and a fault it finds is mended before anything else.
- **The live planner is updated once a day,** from about 11:15 pm Eastern (12:15 am in summer; GitHub can start it some hours late), after the evening walk (§6): the newest commit of `main` that passed its checks and was there when the walk began. An open issue labelled `hold-publish` stops it, and one the walk opened stops that evening's build even when it is closed as mended the same night. Only a fix for a fault that is live and loses or changes saved data, shows a wrong figure or date, or stops a day's job goes up as soon as its checks on `main` pass: give its merge commit's message a line that says only `[publish now]`. All that was merged before it goes up with it.
- **Take `main` in once,** when the build is done or GitHub reports a conflict, not after every merge: a branch behind `main` may merge. No checks run on a pull request that conflicts.
- **`README.md` says where the planner stands.** A pull request that finishes something its "Where it stands" table lists under "Being built" moves that line itself.
- **Merge with a squash** once the tier's gates are met and "All checks" is green on the head. Right before merging, read every comment posted since the head was pushed: an unanswered finding that says it holds the merge does hold it, whoever wrote it and whatever a later "No findings" says. The owner's yes to merging is given ahead. If the session refuses the merge, ask the owner once and do not look for a way round. `main` is reached only through a pull request.
- **Reports carry their check output.** A builder's report and a reader's verdict name the checks that ran on the head commit and their result, and anything assumed, failed or not tested. A report without them is sent back.
- **The reading gate.** `checks.yml` decides what a change runs. On T3 and rules files "All checks" stays red until a reading comment (`Review by …` or the API reviewer's) names the head's full SHA; it then turns green without running the parts again. A new push makes an older reading stale.
- **The sync service deploys from `main`:** a merge that touches `worker/lrf-plan-sync.js` or `worker/lrf-plan-sync.wrangler.jsonc` goes live at once on the service that holds the plan. The page may be a day older, so the service must still serve the page that is live. The merging session checks the live service after. Its bindings are changed in that file, never only in the dashboard. The other Workers are put up by hand.
- **Notes-only pushes** (`README.md`, `AGENTS.md`, `CLAUDE.md`, or a `.md` under `tests/`, `tools/`, `worker/`, `.github/`, `.agents/` or `.claude/`; not `DESIGN.md` or `docs/`) skip the app parts and lint. Keep them apart from code. `CHANGELOG.md` is written on `main` by `tools/changelog.cjs`, never in a pull request.
- **A bug found while building** goes on the sweep list (#189), not into the batch in hand.

## 4. Who does what

- **Claude designs, builds, reviews and merges,** in the cloud; nothing runs on the owner's computers. It writes the spec and drawing of every new screen, layout or flow, and keeps `docs/PRODUCT.md` and `docs/product/`.
- **Antigravity may test, and does not build or review.** It is given a pull request or a running build to try, and writes what it did and what it saw there (`.agents/rules/testing.md`).
- **The order of work** is `docs/ROADMAP.md`, or the issue the owner names. Nobody takes an issue labelled `blocked:owner` or `paused`. A session claims an issue with one comment naming its branch. Labels that name another builder or a past week give nobody the work.
- **At most three building threads at a time.** A new one waits for a free place; drawing, reading and research don't count.
- **Parallel builds need disjoint areas** (§3): each owns its files, and all start from `docs/PRODUCT.md`.
- **A check that fails by its timing** is mended where it waits, by waiting for the thing itself and never for a number of milliseconds. A failed part is started again once, and only when the change can't have caused it.
- **A decided rule is never changed silently.** A change to a kept design goes on its issue with a drawing and a recommendation, and to the owner.
- **No change reviews itself.** T1 and T2: the API reviewer. Rules files: Sonnet, as an agent that did not build it. T3: Opus, as the API reviewer (`@claude review opus`) or as `t3-reader` (`.claude/agents/t3-reader.md`), which is read-only and starts with a fresh context.
- **The API reviewer** (`.github/claude/review.md`) is asked by the comment `@claude review`, on a draft or a ready pull request, after its last push.
- **The owner is brought only material product choices,** one at a time, each with a recommendation.

## 5. Water, feed and climate: one farm model

- One rules file (`js/farmcore.js`) reads the plan through `js/engine.js` and `js/climate.js`; screens read only what it gives them.
- The greenhouse service lives in the private repository `loftyendeavors/houses-headgrower`, where a merge to `main` deploys. Its code meets the T3 rule before it sends unattended.
- Test accounts never send to equipment. Features (`js/features.js`) keeps water and climate off on a new farm.
- What sends and what asks is a product decision, kept in `docs/product/` (`field.md`, `houses.md` and `water.md`).

## 6. Zoom Out

A read-only walk of a whole grower job on a running build, never by the builder: before merge when a job's steps change across more than one screen. One agent also walks each day's build from 9:13 pm Eastern, on a phone and a laptop. A new fault that loses or changes saved data, shows a wrong figure or date, or stops a day's job gets an issue labelled `hold-publish`, closed once the fix is in `main` and walked. Method and verdicts: `tests/REVIEW.md`.

## 7. The owner's farm and privacy

| Use | Farm |
|---|---|
| Previews, drawings, Zoom Outs, checking a figure, realistic testing | The owner's live plan, read only |
| Automated checks under `tests/` | The made-up farm (`tests/farm`): fixed inputs that do not move when the live plan does |
| A new grower's first steps | An empty farm |

- Before a session changes the live plan, take a backup or a named snapshot and say in the chat what changed; undo a change made only to test before the session ends.
- **The farm may be named** here, in issues, pull requests and comments: gardens, varieties, figures, screenshots. The repository is public, so anyone can read them.
- **Never in the repository or any comment:** a password, token, API key, the sync passphrase, the HeadGrower login, an invite link, or anything else that opens an account; and nothing copied from a private repository.

## 8. Context between tasks

- **One task, one fresh context:** each issue, build or review starts in a new session given only the issue, the pull request and its context pack.
- **The issue and pull request hold the state:** at each stopping point write what is done, what is next, the head commit and any open finding. Push before handing over, and give the full SHA.
- **A T3 build is not carried across a shortened context:** write the state and hand to a fresh agent.
