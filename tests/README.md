# The checks, and how a build is made

Everything here runs on a made-up farm. No grower's plan is needed to check a build, and none is kept in this folder.

- [What is here](#what-is-here)
- [Running the checks](#running-the-checks)
- [On GitHub](#on-github)
- [Tests by feature](#tests-by-feature)
- [The made-up farm](#the-made-up-farm)
- [What a build changed](#what-a-build-changed)
- [Two builds side by side](#two-builds-side-by-side)
- [The plan's shape](#the-plans-shape)
- [Hooks](#hooks)
- [Deliberate faults](#deliberate-faults)
- [Making a build](#making-a-build)
- [Writing a check](#writing-a-check)

## What is here

| | |
|---|---|
| `setup.sh` | Makes the work folder the checks run in: the app folder (the planner's code with the made-up farm as its data), the farm as a backup file, the scripts of the build before, the typefaces |
| `run.sh` | Everything, in parts. `sh tests/run.sh` runs them all in order; `sh tests/run.sh node app1` runs two |
| `quick.sh` | The fast checks: no browser, a minute or two in all. It is the part called `node` |
| `b.sh` | Browser checks by name: `sh tests/b.sh sowing step2a`, `WIDTH=1480 sh tests/b.sh r1` |
| `verdict.py`, `counts.json`, `counts.py`, `known-faults.json` | Reads what `run.sh` printed and says whether every line passed, whether each check ran the number of lines written down for it, and which failing lines are faults already written down. `counts.py` puts the counts of a run together |
| `faults.sh` | The deliberate faults: `sh tests/faults.sh list` |
| `env.sh` | Where everything is. Read by the others; nothing in it is tied to one computer |
| `builds/`, `what_changed.cjs` | What each build changes in what a browser is served, one file a build, and the check that holds the build in hand to its own |
| `screens_check.py` | A picture of each main screen at a laptop's width, a wide desktop's and a phone's, compared with the build before |
| `*_test.cjs` | Checks of the planner's arithmetic, without a browser |
| `*_check.py` | Checks of the page in a real browser |
| `mutate*.py` | The faults themselves |
| `shared_test.cjs` | The files the merge writes (`tools/shared.cjs`) and the taking of main into a branch (`tools/take_main.cjs`), on a copy of the repository with a main of its own ("Two builds side by side") |
| `take_main_job_test.cjs` | The job that takes main in, and the checks it starts, read as text: no code of a branch runs where a key can write, and a run of the checks started by dispatch says **All checks** as a status the merge counts ("On GitHub") |
| `take_main_select_test.cjs` | Who takes main in next: the job "list" run for real by bash with a stand-in `gh`, over made-up pull requests (one at a time; the line held after a take; a failed, cancelled or stalled one passed by; a refused one passed over until main moves) |
| `join_check.py`, `snaps_test.cjs`, `mutate_join.py` | Two devices that both changed the plan, joined record by record, in two real browsers against the sync service's own code (the switch, taking in, undo after it, "Use mine"); which snapshots stay; and their faults. The join rules themselves are `merge_test.cjs`, and the order of taking in is in `tools/sync_client_test.mjs` |
| `hooks_test.cjs` | Every hook a check reads is written by the planner, and nothing styles one ("Hooks") |
| `plan_shape.cjs`, `shape_test.cjs`, `shape_check.py` | The plan's shape written down, and the two checks that hold the farm, the planner and the merge to it ("The plan's shape") |
| `plan_guard_test.cjs`, `mutate_plan_guard.py` | The plan guard (`js/planshape.js`): what holds a plan and what is only noted, at the join; start-up's lines are in `maint_check.py` |
| `farm/` | The made-up farm: how it is made, and the result |

`tools/scale.mjs` holds every size, corner and speed of the style sheet to the one scale (`DESIGN.md`); it is the check
called `scale` among the fast ones, and it is also the tool that moves a value to its step. The map's own checks (`map_check.py`, `map_views_check.py`, `mapgeo_test.cjs`, `mutate_map.py`), the checks of the sync and
fetch services and `site_check.py` are in `tools/`, beside the code they belong to. `run.sh` runs them with the rest.

## Running the checks

Needs: Node 22, npm, git, Python 3 with `playwright` and `pillow` (`pip install playwright pillow`; no browser download:
the checks use the Chrome at `/usr/bin/google-chrome`).

```
sh tests/setup.sh                  # once, and again after anything in the repository changes
sh tests/run.sh node               # the fast checks
sh tests/run.sh app1 | tee /tmp/part.log     # one part of the browser checks; the log is kept outside the repository's folder
python3 -I tests/verdict.py /tmp/part.log app1    # exit 0: every line passed, and the part ran as many lines as counts.json says
```

- The work folder is `/tmp/lrf-work` unless `LRF_WORK` says otherwise. It can be thrown away.
- A check prints its lines and ends with `{"passed": N, "of": M, "failed": [...]}`. To read one check's lines with their
  details, run its command from `b.sh` by hand, without the part after the `|`.
- A name ending in `-site` runs the check on the built site, which is the repository itself. It has no plan of its own, so
  the check loads the farm's backup file first. A name ending in `-off` runs on the single offline file, which the name
  `offline` builds. `screens` is the pictures (below, "What a build changed").
- Nothing may change the repository or the work folder while a part runs: the page is served from them.
- The parts: `node`, `build` (writes the site and `js/built.js` into the repository with `tools/shared.cjs`, and fails if
  that changes a file: what is kept here must be what the code and the build's own file write), `app1` to `app7` and `new` (the app folder), `off` (the offline file), `site1` to `site12` (the
  built site, the other window widths), `screens` (the pictures).
- On a small computer the whole run takes an hour or more, and a check that measures timing can stumble while something else
  is running. Run it again alone before believing it. On GitHub the parts run side by side.
- **`counts.json` holds the number of lines each check runs**, part by part. A check that runs another number fails, and so
  does one that did not run, or ran twice, or that nothing wrote down. That is how a check that stopped early, or a block of
  lines skipped because the plan had no subject for it, is seen, by name. A build that adds or removes lines writes the new
  numbers for the checks it changed and no others: `python3 -I tests/verdict.py <log> <part> /tmp/ran/ran-<part>.json`, then
  `python3 -I tests/counts.py /tmp/ran write`. **The file is written by that script and never typed in**: after a push, once the run
  has finished, `python3 -I tests/counts.py run latest write` (or `run <run id> write`; needs `gh`, signed in) downloads what each
  part of the run ran and writes the file; a part the run did not run keeps its numbers. On GitHub the last job also prints the
  whole file as the run would have it, and keeps it as "counts". The guard is the same either way: `verdict.py` fails a check that
  ran a number of lines other than the one written, so a wrong or forgotten number fails the next run, by name.
- A check's name there is the one it is run by: for a browser check the name given to `b.sh`, with ` @1480` for another width;
  for a fast check, and for the two of the `build` part, the name it is given with
  `named` in `quick.sh` and `run.sh`.
- **`known-faults.json` holds faults of the planner that a check has found and that are not yet mended**, each with the one
  line that fails for it, by its exact name. Such a line does not fail the run. The day it passes, the run fails until the
  entry is taken out.

## On GitHub

**Lean runs off main.** Every run except a push to `main` sets `LEAN=1`: the browser checks run at 1280 and 3440 wide only, and the in-between widths (1480, 1707) are left for the full run on `main`, which runs everything. `tests/verdict.py` lets those be absent under `LEAN=1` and nowhere else. A failure that only the full run on `main` finds is mended forward in a new pull request. Locally, `LEAN=1 sh tests/run.sh <part>` gives the same lean run.

`.github/workflows/checks.yml` runs the checks in two tiers (the job `plan` chooses, from the event):

| Event | What runs |
|---|---|
| Push to a branch with no open pull request | **Fast tier**: lint and the part `node` (no browser; a few minutes). Its last job is named **Fast checks** |
| Push to a branch whose open pull request **conflicts with main** | The fast tier too, with a warning that the full checks wait until the conflict is settled: GitHub starts no pull request run while there is a conflict, so this push run is the only one |
| Push to a branch that has an open pull request (no conflict) | Nothing but `plan` and a last job that says so: the pull request's own run does everything |
| Pull request (opened, reopened, new commit), and its `workflow_dispatch` runs | **Full tier**, with the built site as a **smoke set**: the parts `smoke1` and `smoke2` in place of `site1` to `site12`, and every other part as on main, with lint. A pull request that changes a T3 file, the scripts that build the site, or any file under `tests/` but its notes (`*.md`) and `tests/builds/` (so every check, its running, and the made-up farm in `tests/farm/`), or `checks.yml`, runs `site1` to `site12`, with the smoke set beside them so that the set is proved too. Its last job is **All checks** |
| Push to `main` | **Full tier**: every part side by side, the twelve site parts included, and lint. Its last job is **All checks** |

**The smoke set** (#264) runs each of a dozen checks of the built site once (`smoke1`: carry, site, tour, sync, join, the card;
`smoke2`: the map, the Forecast, cleanup, things, the season, the look, and the look again at 3440, the widest screen served). Every one of the site checks has a twin that runs on the
app's own folder in the app parts, which a pull request runs in full; what the site parts add is the built site at more widths,
which main runs. A check's count at a width is the same in either set, so `tests/counts.py` writes what one set ran into the
other, by name and width exactly: a pull request that adds lines writes them from its own run as before, and main's run holds the site parts to them.

In a fast or full run, a commit that changes only notes about the planner (`README.md`, `AGENTS.md`, `CLAUDE.md`, or a `.md`
file under `tests/`, `tools/`, `worker/` or `.github/`; not `DESIGN.md`, which the scale check reads) skips the parts and lint,
and the last job passes saying so (the job `scope`).

No job runs twice for one commit of a pull request: the push run stands aside for a branch that has a pull request, and the
pull request run is the one that counts. The one exception is the first commit of a branch, pushed before its pull request
is opened: that push runs the fast tier once, and the pull request's run, which starts when it is opened, runs it again with the
rest. A pull request is checked at its own commit, not at GitHub's merge of it with main: `main` is protected with "up to date
before merging", so the head's tree is the tree that lands, and "Take main in" already runs the full checks on the two together.
A branch's pull request run and its dispatched run share one concurrency group, so that taking main in cancels the full run of
the commit it replaced; a push run has a group of its own, so that it can never cancel the pull request's run.

**Do not approve the `action_required` run.** A push made by "Take main in" (with the workflow's own token) starts no push run,
but GitHub makes a `pull_request` run for it by `github-actions[bot]`, which ends at once as `action_required` with no jobs. That
is expected. The run that counts is the dispatched one, which says **All checks** as a commit status. Pressing "Approve and
run" would run the whole matrix a second time for the same commit. No run that is not a full one
can say **All checks** (not even by being skipped), because a skipped required check would read as a pass.

Lint reads the scripts without running them (a name used and never made, a key written twice, a branch that
cannot be reached): its rules, and how to run it by hand, are in `tools/eslint.config.mjs`. The result named
**All checks** is the one a merge waits for, and it waits for the parts and for lint.

A run started with workflow_dispatch (by the job that takes main in, below, or by hand from the Actions page) is not
counted by the protection of `main`, though **All checks** passes on the very commit: GitHub weighs the checks of a workflow's
jobs for a pull request only from a run started by a push, a pull request or a few other events, never by workflow_dispatch
(GitHub's documentation, "Troubleshooting required status checks", "Checks from some workflow jobs are not evaluated"). A merge
then answered `Required status check "All checks" is expected`. So such a run also says **All checks** on the commit it
checked as a commit status, with the outcome of **All checks**, and that is counted. A job of its own does it
(`counted` in `checks.yml`): it may write statuses and nothing else, checks nothing out and runs nothing of the branch. A run
started by a push says nothing more. A dispatched run that fails says so on its commit, and a later run on the same commit
that passes says so again; a run that is cancelled says nothing. `take_main_job_test.cjs` holds this. The pictures a failed part took are kept with the run for a week. Two things are
kept with every run: **counts**, the file `tests/counts.json` as that run would have it, and **screens**, the pictures of
every main screen that looks different from the build before (before, now, and the two side by side). The driver of the
browser and the drawing library are installed at versions said outright in the workflow; the browser is the runner's own.

`.github/workflows/pages.yml` puts the site up each time a "Checks" run of a push to `main` ends: the newest commit of main
whose run passed, unless a newer commit's run is still going (its end decides), and never one older than what is live. A commit
whose run failed or was cancelled is passed over, so a build that passed is still put up when the one after it fails. The site
carries `deployed-commit.txt`, the commit it was put up from, which is how the next run knows what is live. It works only once Settings, Pages, Source is "GitHub Actions"; while
Pages deploys from the branch it says so and does nothing, and the branch is served the moment it changes, as before (#266).

`.github/workflows/faults.yml` runs the deliberate faults, in some eighty pieces side by side. It is not run on every push:
it is started by hand from the Actions page ("Faults", "Run workflow", and the branch to run it on). It is for the build that
changes a check or the part of the planner a check covers.

## Tests by feature

Which checks cover which part of the planner today, so that a change to a feature finds its checks, and a new check finds its
home. Names are the ones in `counts.json` and `b.sh` (a fast check is in the part `node`; the others are browser checks, which
run on the app folder and again on the built site, as `<name>-site`). "Faults" are the sets of deliberate faults
(`sh tests/faults.sh list`). The list is by feature, not by the file that happens to hold a check: many files are still named for
the build that wrote them (`step3b`, `f053`), and that does not say what they cover.

| Feature | Fast checks (no browser) | Browser checks | Faults |
|---|---|---|---|
| **Map** (`map.js`, `mapedit.js`, `mapgeo.js`, `maplens.js`) | `map geometry` (`tools/mapgeo_test.cjs`), `look-a` (the map's colours) | `map` (1280 to 3440 wide, also on the offline file), `map-views` (the map and every other view), `map-lenses`, `look`, `hand` (a crop carried onto the map), `ask` (the question asked only of a crop brought from the library), `photo` (the farm photo, two browsers), `tlpick` (the Timeline shows the bed picked on the map), `bed-add`, `bedpanel`, `screens` (a picture of each main screen against the build before) | `map`, `lenses`, `look`, `hand`, `ask`, `bed-add`, `bedpanel`, `tlpick`, `screens` |
| **Nursery** (`nursery.js`, `trays.js`, `traysview.js`) | `starting and nursery` (N1), `rockwool`, `bought in`, `bought in kept`, `step5b` (benches, hardening off, live trays) | `trays`, `n1` (Assumptions, Starting and nursery), `step5b`, `sup` (supplies: plugs, cases, mix, bags), `bought` | `n1`, `step5b`, `sup`, `bought` |
| **Seeds** (`seeds.js`, `seedlib.js`, `seedcard.js`) | `step3b` (the seed order sheet), `bought in` (the order sheet in whole lots), `year edge` (stock across January 1) | `seedcard`, `bought`, `year-edge`, `importer` (a variety read from a seed company's page) | `seedcard`, `bought`, `yearedge`, `step3b`, `sup` (the importer's faults are in it) |
| **Successions** (`succession.js`, `successions.js`, `series.js`) | `succession` (openings and what fits), `runs` (a run of successions, to beds or to an amount a week) | `successions`, `succession-spaces` (towers, containers, benches), `weekly-overplanting`, `runs` (added and taken out as one step), `openings`, `room` (room for a crop on the Timeline) | `runs`, `weekly-overplanting`, `openings`, `room` |
| **Engine** (`engine.js`, `sowing.js`, `farmdates.js`, `forecast.js`, `week.js`) | `step1`, `step3a`, `step3b`, `step5a`, `step5b`, `stepF` (each also proves the build moves no figure by itself), `things`, `frost`, `early and young`, `rows in the figure`, `swap`, `failed`, `year edge`, `waiting` (plantings with no bed), `rails`, `assume`, `start a plan`, `what the build changed` | `step1`, `step3a`, `step5a`, `forecast`, `tick`, `rapid-tick`, `today-first`, `tasks2`, `year-edge`, `early-young`, `e2d`, `swap`, `harvest`, `card`, `typed-dates`, `start-plan`, `season`, `season-work`, `core` | `step1`, `step3a`, `step3b`, `step5a`, `stepF`, `frost`, `frostrule`, `early`, `e2d`, `swap`, `tasks2`, `tick`, `today`, `yearedge`, `forecast`, `harvest`, `start` |
| **Sync and merge** (`store.js`, `sync.js`, `merge.js`, `snapshots.js`, `planshape.js`, `worker/lrf-plan-sync.js`) | `merge` (the rules, 500 pairs of runs of edits), `shape` (the plan's shape held to the merge), `plan guard` (what is held or only noted where a plan comes in: start-up and the join), `store` (two windows of one browser), `snapshots kept`, `sync service` (the Worker's own code), `sync client`, `harvest and buyer records` | `sync` (cloud sync and snapshots), `join` (two devices joined, in two browsers), `windows` (two windows of one browser), `backup-save`, `folder`, `shape`, `photo` | `merge`, `join`, `windows`, `sync`, `shape`, `guard`, `maint` (the guard skipped at start-up), `backup-save` |
| **Water** (`waterfeed.js`, `waterview.js`, `equipment.js`) | `water and feed`, `drip tape and lines`, `equipment adapters` | `water-feed` (first set-up, the phone refill card, the irrigation dashboard), `tape` (lines of tape on the panel, the card and the bed), `equipment` (soil snapshots, archived days, run volumes) | `water`, `tape` |

What the table does not say, said plainly:

- A feature's fast checks and its faults are where a figure is held. Its browser checks hold what a grower sees and does; most
  of them have no faults, and a screen's failure that could block work has one focused check of it.
- Checks that cover every feature rather than one are `what the build changed`, `hooks`, `scale`, `plain` (plain words),
  `polish`, `r1` (where things live), `wide` and `screens`; the plumbing ones (`the files the merge writes`, `the job that takes
  main in`, `the made-up farm`, `the built site`) check the repository's own tools.
- The sync service and the fetch service (`worker/`) are checked from `tools/`, beside their code (`sync service`, `fetch
  service`, `page reader`).

**New checks go into the suite of their feature, not into one file per build.** A build that changes a feature adds its lines
to the check the table names for it (the nearest `*_test.cjs` for a figure, the nearest `*_check.py` for a screen), and its
faults to that feature's `mutate*.py`; a new file is for a feature with no suite yet, and is named for the feature, not for the
build or its number (`water_feed_check.py`, not `step6_check.py`). Then `counts.json` changes by the lines added to that one
check, and the table above gets a name if the feature gained a suite.

## The made-up farm

`farm/make_farm.cjs` writes "Example Farm" from a fixed seed: the same farm, byte for byte, every time. `farm/make_pictures.py`
draws its picture from above and a small picture for each variety. `farm/make_backup.py` packs it as a backup file. The
results are kept in `farm/data/`. `setup.sh` packs the backup afresh from them, and `quick.sh` writes the farm again to show
that nothing but the generator made it.

It has one of every kind of thing the planner knows: field beds and raised beds, a tunnel, greenhouse beds, two lines of
towers, crates and pots, live trays on heated benches, cane berries, bulbs, beds shared lengthwise and by rows, plantings
that carry figures of their own, ground booked twice, plantings longer than their bed, empty ground, seed on hand and on
order. Each part of it draws from a run of chance of its own, so adding to one part leaves the rest as it was.

**A check that needs something the farm lacks adds it to the farm**, in `make_farm.cjs`, with a comment saying which check
needs it:

```
node tests/farm/make_farm.cjs js tests/farm/data            # writes layout.json; stops there if there is no picture yet
python3 -I tests/farm/make_pictures.py tests/farm/data      # only when the ground or the varieties changed (needs Pillow)
node tests/farm/make_farm.cjs js tests/farm/data            # writes the plan, the backup's plan, the seed, the pack sizes
sh tests/setup.sh && sh tests/run.sh node                   # then everything: a change to the farm reaches every check
```

A change to the farm changes what every check sees. Run them all after it.

## What a build changed

"This build moves no date, yield, price, seed count or bench figure by itself" is proven in two ways, and a third says whether it changed how a screen looks.

1. **The figures.** `step3a_test`, `step3b_test`, `step5a_test`, `step5b_test` and `stepF_test` work out every planting of the
   farm with this build's scripts and with the scripts of the build before, and compare: every date, the ground it holds,
   its yield, the forecast day for day. `setup.sh` takes the build before from git: where the branch left `main`, or on
   `main` itself the commit before.
2. **The files.** A build adds one file of its own under `tests/builds/` (`tests/builds/the-bed-panel.json`), which names
   what it changes in what a browser is served: under `words` the scripts in which only the text inside strings, or a
   comment, differs, under `code` those whose program differs, `added` and `removed`, and under `page` any other served file
   (`index.html`, `css/app.css`, a typeface, an icon; not `sw.js` nor `js/built.js`, which `tools/shared.cjs` writes from the
   rest and the part `build` holds). It also holds the build's entry for "What changed", under `changes` ("Making a build").
   `what_changed.cjs` holds the build to it: a file named nowhere
   must be the build before's byte for byte, and a script under `words` must be the same program once its strings are set
   aside (both are parsed and compared; one line answers for all of them, so the check runs as many lines for every build). **Which file is this build's is written nowhere: it is the one the build before does
   not have.** So a file another build left cannot speak for this one, no build writes a file another build writes, and
   the files of earlier builds stay as a record (the check fails if one is changed). A reviewer reads one short file to see
   what a build touches. A script under `words` can still change any text, a date written as text among them: the figures
   in 1 are what answer for those.
3. **The pictures.** `screens_check.py` photographs each main screen (the map, the timeline, the forecast table, Tasks, the
   Nursery's four tabs, Seeds, the Assumptions list's two halves) on the built site and on the build before, with the same
   farm on the same pretended day, at 1707 and 3440 wide, and Tasks at a phone's 390. A screen that looks different fails,
   unless the build's file names it under `screens` (`"screens": ["map", "tasks"]`; the names are in the check): then it has
   to look different at one width at least. Each build is photographed twice: the few pixels that differ between two takes
   of one build (the edge of a rounded corner, the end of a curve) are set aside with the pixels round them. A screen that
   is not plainly the same is photographed twice more, and twice more again if the takes of a build stand two against two;
   the takes that agree with most of the others are compared, and a screen whose takes still do not agree fails as not
   holding still. It sees the first screenful of each screen as it opens: not a panel, a menu or a window, not what a click
   or a drag brings up, not a change of fewer than nine pixels or of a colour by less than 5 levels in 255, not a change
   that shows in fewer than half the takes, and not whether a change is for the better. A screen new in a build has no
   picture in the build before: give it its entry in the check in the build after. The check is new: if it fails where
   nothing changed, that is a fault of the check, to be mended there and not worked round.

A build that is meant to change a figure says which, shows it on the page before anything moves, and has a check of its
own that the figure changes there and nowhere else.

The same proof can be run on a real plan, on the computer that holds it: `node tests/step3b_test.cjs <app folder> <plan.json>
<js of the build before>`. A plan file never goes into this repository.

## Two builds side by side

Two builds made at once on two branches collide where they change the same thing. The files every build used to rewrite by
hand are written by a tool instead, so that they never need a hand:

- **`js/built.js`**: the label, and the list behind "What changed". `tools/shared.cjs` writes it from the build before's list
  and the build's own entry (`changes` in its file under `tests/builds`), giving the entry the next label after the build
  before's and the day. Nothing else names the label: the page reads it there, and so do the checks (`LRF_LABEL`, in `env.sh`).
- **the built site** (`index.html`, `sw.js`, `js/pwa.js`, the typefaces, the manifest): written by the same tool, from the code.
  `index.html` no longer carries the label, so it changes only where a build changes the page.
- **`tests/counts.json`**: joined check by check (`python3 -I tests/counts.py join`). A check's line comes from the side that
  changed it; where both changed the same check, each by its own lines, both are counted, and the run on the two together
  says whether that is right.

**Taking main in** is one command, which does all of that and leaves only a conflict in the code for a hand:

```
node tools/take_main.cjs . $LRF_WORK/scratch/node_modules/@fontsource-variable --commit
```

It fetches main, merges it, settles `js/built.js`, `sw.js` and `tests/counts.json`, runs `tools/shared.cjs` and commits. It
ends 0 when the branch holds main; 3 when a file of the code or of a note conflicts, which it names and leaves open: settle
those, then `node tools/shared.cjs . <fonts> origin/main`, `git add -A` and commit. Push, and the checks run on the two together.

**On GitHub it happens by itself.** When main moves, `.github/workflows/take-main.yml` takes it into every open pull request
from this repository that is ready for review (not a draft) and that it can take in without a hand (marking a draft ready starts the same taking in for every ready pull request), pushes, starts the checks for the branch and says so on the pull request.
Its push starts no workflow by itself, so it starts the checks with workflow_dispatch, and their run says **All checks** as a
status the merge counts ("On GitHub"): no empty commit is needed to merge after it. A taking in that brings a change to a
workflow file cannot be pushed with its key; it says so on the pull request, and the branch takes main in by hand.
Where the code conflicts it pushes nothing and names the files there. The merge runs a branch's own helpers, so it runs with no key,
one job a pull request on a machine of its own; the job that pushes runs nothing of any branch, and pushes only onto the commit the branch was read at
(`take_main_job_test.cjs` holds this). So a chat that is still building may find its branch
moved: **fetch it before each push**, and if the push is refused, `node tools/take_main.cjs . <fonts> --from origin/<branch>
--commit` takes the branch as GitHub holds it in, settled the same way.

What each build still writes of its own, and settles by hand when two builds meet in it:

- its file under `tests/builds/`, which no other build writes;
- its code. The lists every build adds a word to (the sets in `faults.sh`, a part's checks in `run.sh`) are one name a line, so
  two builds that each add one add two lines; where both add at the same place git asks, and both are kept;
- `README.md` and the other notes, which are kept by hand and name no label.

## The plan's shape

`plan_shape.cjs` is the list of what a plan may hold: every place the planner writes (`plantings[].tasks.delay.*.to`), its type,
and how `js/merge.js` joins it when two devices' plans meet: taken whole, the later stamp, a planting's place or time, a
recording, keys of one record joined as one value, a rule of its own, or (with no word) by shape. Its head says each word. It is not served: nothing in it changes what
the planner does.

- `shape_test.cjs` (fast) holds the list to itself; to the merge's own tables, read from `js/merge.js`'s code, both ways, so a
  rule changed on one side alone fails; and to the farm as the planner holds it and as a file holds it, and to the plans the
  planner's own functions make of it: every kind of job recorded and taken back, put off, skipped and noted; seed lots
  added, counted, received, moved and deleted; a variety saved by the variety editor's own functions and a crop added to the
  library (the screens that call them are not on the page's tour).
- `shape_check.py` (in a browser, part `app1`) takes a tour of the page's own functions that change a plan, one for every kind
  of step `withOps` in `js/app.js` applies (a new kind fails a line until the tour makes it), on a pretended day in the season,
  and holds every record each step wrote, the plan the page holds, the plan the browser stores and the plan as a file to the list.

**A build that writes a new field adds its entry**, with the word for how it is joined. An object whose parts only make sense
together (a from and a to) is `whole`, and goes into `WHOLE` in `js/merge.js` in the same build (a place under a key the data
chooses is written with `*`); keys of a record that are read together are `together`, and go into `TOGETHER`. Either is a change to saving.
The checks see the fields the farm and the tour reach; a field written on a path neither takes is the reviewer's to catch
(`AGENTS.md`). What a plan of one's own holds that the list does not name: `node tests/shape_test.cjs --plan <plan file> <app
folder>`, on the computer that holds it (it prints, and checks nothing). The records the planner does not edit, which a file
carries beside the plan, are passed over.

## Hooks

A check finds a thing on the page by its **hook**, a `data-hook` attribute that says what the thing is
(`data-hook="changes-build"`: one build in the list "What changed"), and not by its classes, its place among the others or its
look. The planner writes the hook on the thing (`dataset: { hook: 'changes-build' }`), and a build that changes the look moves
the hook with the thing, so that the checks of that thing do not change.

- A hook names a kind of thing, in words of the planner: `changes-build`, `changes-when`. Several things may carry one hook.
- **No style reads a hook, and no script of the planner finds a thing by one.** Hooks are for the checks, so that neither the
  look nor the code comes to lean on them.
- `hooks_test.cjs` (fast) holds the three ends together: every hook a check reads is written by the planner, nothing styles
  one, no script finds by one. A build that drops a hook a check reads fails there, by name, before any browser starts.
- **Most checks still read classes.** The "What changed" sheet is the first thing read by hooks (`fixes_053_check.py`). A
  build that changes the look of something, and so breaks a check that reads it by its classes, gives the thing its hooks and
  moves that check onto them, rather than onto the new classes: the cost is paid once.

## Deliberate faults

A check that cannot fail proves nothing. Each `mutate*.py` puts one fault at a time into a copy of the app (a rule dropped,
a word changed back, a figure off by one) and requires that the check then fails where it passed before. Twelve sets (`changed`,
`cleanup`, `guard`, `join`, `look`, `map`, `merge`, `scale`, `screens`, `shape`, `shared`, `windows`) name the line that has to fail; the others count any line that passed with no fault in it and fails with it.

```
sh tests/faults.sh list             # every set, its modes, how many faults
sh tests/faults.sh step5a node      # a fast set
FROM=0 TO=12 sh tests/faults.sh r1 page
```

Each run ends with one line: how many faults, how many caught, and by name any that were missed or could not be put in.
A fault that is missed is a weak check: mend the check. **Faults are owed only by a change to the files that compute
planning figures (`js/engine.js`, `js/sowing.js`, `js/forecast.js`, `js/farmdates.js`, `js/week.js`, `js/succession.js`,
`js/trays.js`, `js/waterfeed.js`) or keep saved records (`js/store.js`, `js/sync.js`, `js/merge.js`, `js/snapshots.js`, the
Worker in `worker/`)** (`AGENTS.md`, "Development workflow"): it adds the faults of the
checks it adds, and runs the faults of the checks that cover what it changed before it asks to be merged ("Tests by feature"
says which sets). Any other build owes none, a UI batch included: it still adds its targeted tests where it can affect a
planning figure, a saved record or sync, a wording tweak gets a quick check in the app, and a screen whose failure could block
work gets one focused check of that failure. `faults.yml` is started by hand and runs on no path, so it needs no trigger to match.

## Making a build

1. **Branch** from an up-to-date `main`. One build to a branch.
2. **The code** is edited where it is served from: `js/`, `css/app.css`. `index.html`, `sw.js`, `fonts/`, the manifest and
   `js/built.js` are written by `tools/shared.cjs` from the code, so after any change:
   ```
   export LRF_WORK=/tmp/lrf-work
   sh tests/setup.sh                                                          # the work folder, from the repository
   node tools/shared.cjs . $LRF_WORK/scratch/node_modules/@fontsource-variable  # the label, "What changed" and the site
   ```
   It gives the build the next label after the build before's when the build changes what a browser is served, and stops
   when such a build has no entry (step 3). The label is written nowhere by hand. A build that changes nothing a browser is
   served keeps the label and has no file under `tests/builds`. A new script is added to `index.html` in load order
   (`tools/app_folder.cjs` and `tools/README.md` say how the app folder's page and the site's relate). `README.md` is kept by
   hand.
3. **Say what the build changes** in a new file under `tests/builds/`, named for the build: the scripts, the other served
   files, and the screens that will look different ("What a build changed"), and, under `changes`, its entry in "What
   changed", written for a grower who has not read the code: `{ "did": "one line on what is different on the page", "steps":
   ["three things to try at most, each saying what should be seen"] }`, with nothing of any grower's plan in it. Leave the
   files already there alone.
4. **Checks.** Add the build's own; a new screen gets a line in `cleanup_check.py`, which reads every screen for words that
   do not belong on it, and an entry in `screens_check.py`. Push: GitHub runs everything. Write the new numbers of the
   checks the build changed into `counts.json` with `python3 -I tests/counts.py run latest write` (never by hand). Look at the run's "screens": a picture named
   before, now or side-by-side is a screen the build changed (a picture named take is a screen that did not hold still).
   Run the deliberate faults where the build owes them ("Deliberate faults").
5. **Nothing private.** No plan, photo, garden or variety name, address, email or service address goes into this
   repository. Search the lines the build adds before asking for a merge.
6. **Take `main` in** before the merge if it has moved: `node tools/take_main.cjs . <fonts> --commit` ("Two builds side by
   side"; on GitHub the job does it by itself), and let the checks run again on the two together.
7. **Merge** as one commit (squash) or as a merge commit, never by rebase: on `main` the build before is the commit before.
   Then confirm that the site was put up for the merge ("Pages", after "Checks" on main). A push to `main` is a release: the site
   is served from it once its checks pass.

## Writing a check

What has gone wrong before, so that it does not again.

- **A check finds a thing on the page by its hook** where it has one, and gives it one where a change of look broke the
  check ("Hooks").
- **A check finds its subject on the plan it is given** and names nothing from any plan: not a date, a bed, a crop's place
  in a list. Where it needs a week with a shared batch, it looks for one (see `WEEK0` in `sowing_view_check.py`).
- **A check that finds no subject fails a named line.** The older checks do not all do this yet: some skip a block of lines
  when the plan has no subject for it. `counts.json` is what shows it meanwhile, as a part that ran fewer lines.
- **A fault should fail a named line, not stop the check.** In a Node check, register the report on `process.on('exit')`
  first and set a flag on the last line. In a page check, test that a thing is there before acting on it.
- **A bound loose enough to pass the fault it is there for is no check.** After writing a check, put the fault in.
- **"At once" is checked inside the event**, not after it: a listener on `window` hears an event after the page's own
  handler and reads the state there. Reading it after the mouse call returns is a race.
- **A mouse event carries whole pixels**: move the pointer to whole pixels before comparing what lies under it.
- **A check that undoes what it did compares records**, and says so if their order may differ.
- **"Is it in view" can pass on the app folder and fail on the built site**: after a backup is loaded, a notice goes away a
  few seconds later and everything under it moves up. Hold what was scrolled into place.
- **A selector for "the nth tile" is scoped to its view.**
- **In the Forecast table the first cells of a row lie under the crop names**, which stay put: click a later one.
- **A check of clipping looks for spilling too.**
- **To give the page a pretended today**, add an init script that replaces `Date` with a subclass shifted by a fixed offset
  (`fake()` in `step5a_check.py`).
- `page.evaluate` with a string that evaluates to a function calls that function: wrap assignments in `(() => { … })()`.
  It waits for a promise: call a function that resolves only when a question is answered as `void …`.
- A script that ends with `os._exit` flushes its output first.
- Headless Chrome dies when it reads back, from its database, a folder handle of the private file system: hand the folder
  in with `LRFFolder.use(dir, { keep: false })`.
- The time zone is set in `env.sh`. A check that counts days must not depend on where it runs.
- Check new screens at 1280, 1480, 1707 and 3440 wide, with the real typefaces: served from the app folder with no network
  the page falls back to system fonts, so build the site to see them.
