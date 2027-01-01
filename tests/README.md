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
| `quick.sh` | The fast checks: no browser, about four minutes in all, one check on each of the computer's cores. It is the part called `node` |
| `b.sh` | Browser checks by name: `sh tests/b.sh sowing step2a`, `WIDTH=1480 sh tests/b.sh r1` |
| `verdict.py`, `known-faults.json` | Reads what `run.sh` printed and says whether every line passed; a known fault, written down with its failing line, does not fail the run until it passes |
| `faults.sh` | The deliberate faults: `sh tests/faults.sh list` |
| `env.sh` | Where everything is. Read by the others; nothing in it is tied to one computer |
| `screens_check.py` | A picture of each main screen at a laptop's width, a wide desktop's and a phone's, compared with the build before |
| `a11y_check.py`, `vendor/axe.min.js` | Accessibility sweep (pinned, vendored axe-core, WCAG 2.1 A and AA) over every visible page at 1280 and 390 wide, plus the bed card and the farm's page, compared against the Dec 9 baseline; informational only |
| `*_test.cjs` | Checks of the planner's arithmetic, without a browser |
| `*_check.py` | Checks of the page in a real browser |
| `scout/`, `scout_check.py` | Scout's 71 test questions with right answers from the made-up farm, and how they are scored; run again whenever its instructions or model change |
| `scoutreads_check.py`, `mutate_scoutreads.py` | What the planner reads for Scout's AI from the houses, the weather, the picks and a zone's week: each figure against its own page, the gaps, and nothing outside the sync service's list; what goes with a follow-up question, and what never does; and its faults |
| `mutate*.py` | The faults themselves |
| `join_check.py`, `itself_check.py`, `snaps_test.cjs`, `mutate_join.py` | Two devices that both changed the plan, joined record by record, in two real browsers against the sync service's own code (the switch, taking in, undo after it, "Use mine"); the same on a farm that saves itself, with no signal on one of them and nobody asked, a plan its small store has no room for, and the lines its bar says; which snapshots stay; and their faults. The join rules themselves are `merge_test.cjs`, and the order of taking in is in `tools/sync_client_test.mjs` |
| `hooks_test.cjs` | Every hook a check reads is written by the planner, and nothing styles one ("Hooks") |
| `glossary_test.cjs` | No user-facing string holds a word that `docs/glossary.md` retires; comments and tests are not read |
| `agents_plugin_test.cjs` | The Antigravity plugin's guard (`.agents/plugins/lrf-dev/`): payloads fed to the real script in a throwaway repository; a push to main in any spelling, a commit of a file that must not be committed, and the paths it must allow |
| `plan_shape.cjs`, `shape_test.cjs`, `shape_check.py` | The plan's shape written down, and the two checks that hold the farm, the planner and the merge to it ("The plan's shape") |
| `plan_guard_test.cjs`, `mutate_plan_guard.py` | The plan guard (`js/planshape.js`): what holds a plan and what is only noted, at the join, and the one gate every other way in calls; start-up's lines, and every other way in (a file, the folder, a snapshot, the cloud, a new plan, the plan the page ships), are in `maint_check.py` |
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
python3 -I tests/verdict.py /tmp/part.log app1    # exit 0: every line passed, and no check stopped or ran nothing
```

- The work folder is `/tmp/lrf-work` unless `LRF_WORK` says otherwise. It can be thrown away.
- A check prints its lines and ends with `{"passed": N, "of": M, "failed": [...]}`. To read one check's lines with their
  details, run its command from `b.sh` by hand, without the part after the `|`.
- A name ending in `-site` runs the check on the built site, which is the repository itself. It has no plan of its own, so
  the check loads the farm's backup file first. A name ending in `-off` runs on the single offline file, which the name
  `offline` builds. `screens` is the pictures (below, "What a build changed").
- Nothing may change the repository or the work folder while a part runs: the page is served from them.
- The parts: `node`, `build` (writes the site, `js/built.js` and `sw.js` with `tools/shared.cjs`), `app1` to `app9` and `new`
  (the app folder), `off` (the offline file), `site1` to `site6` (the built site, the owner's window
  widths), and by hand `screens` (the pictures).
- On a small computer the whole run takes an hour or more, and a check that measures timing can stumble while something else
  is running. Run it again alone before believing it. On GitHub all 20 jobs run side by side without queuing past the 20-runner limit.
- A browser check still running after `LIMIT` seconds (600 unless set) is stopped and tried once more, because a browser that
  sticks at its start used to hold its whole part for 30 minutes.
- A check's name in a run's results is the one it is run by: for a browser check the name given to `b.sh`, with ` @1480` for another width;
  for a fast check, and for the two of the `build` part, the name it is given with
  `named` in `quick.sh` and `run.sh`.
- **`known-faults.json` holds faults of the planner that a check has found and that are not yet mended**, each with the one
  line that fails for it, by its exact name. Such a line does not fail the run. The day it passes, the run fails until the
  entry is taken out.

## On GitHub

**Lean runs off main.** Every run except a push to `main` sets `LEAN=1`: the browser checks run at 1280 and 3440 wide only (`b.sh` strips 1480 and 1707 from `WIDTHS` too), and the in-between widths (1480, 1707) are left for the full run on `main`. A failure that only the full run on `main` finds is mended forward in a new pull request. Locally, `LEAN=1 sh tests/run.sh <part>` gives the same lean run.

**Widths** (#427): every check runs once at 1280 on the app folder; built-site checks cover the owner's wider screens (1707 where a layout check needs it, and 3440) plus phone/mid widths (390, 1080, 1480) without repeating 1280 checks already run on the app folder (`b.sh` keeps all `-site` targets for manual runs). **A check passes or fails on its own lines:** `tests/verdict.py` fails a part when a
check fails a line, stops, prints no result or runs no line. The number of lines a check runs is no longer held to a file.

`.github/workflows/checks.yml` runs the checks in two tiers (the job `plan` chooses, from the event):

| Event | What runs |
|---|---|
| Push to a branch with no open pull request | **Fast tier**: lint and the part `node` (no browser; a few minutes). Its last job is named **Fast checks** |
| Push to a branch whose open pull request **conflicts with main** | The fast tier too, with a warning that the full checks wait until the conflict is settled: GitHub starts no pull request run while there is a conflict, so this push run is the only one |
| Push to a branch that has an open pull request (no conflict) | Nothing but `plan` and a last job that says so: the pull request's own run does everything |
| Draft pull request (opened, reopened, new commit) | **Fast tier**: lint and the part `node`. No **All checks** is written, so a draft cannot merge. Marking it ready starts the full run |
| Ready pull request (opened, reopened, new commit, marked ready), and its `workflow_dispatch` runs | **Full tier**, with the built site as a **smoke set**: the parts `smoke1` and `smoke2` in place of `site1` to `site6`, and every other part as on main, with lint. A pull request that changes a T3 file, the scripts that build the site, the made-up farm (`tests/farm/`), what runs every check (`run.sh`, `b.sh`, `env.sh`, `setup.sh`, `verdict.py`, `pages.py`, `plan_store.py`, `known-faults.json`), `invite_check.py` (only `site2` runs it) or `checks.yml`, runs `site1` to `site6`, with `smoke2` beside them (`map-site` at 1280 runs only there). `smoke1`, whose five checks are all in the six site parts, runs beside them only when `checks.yml` or `tests/run.sh` changes, so that the set is proved too, or when the files changed cannot be read. Of the browser checks in those parts, only the ones the change can affect run (below). Its rollup job is **Parts and lint**, followed by **Reading gate**, which writes **All checks** as a commit status on the head commit |
| Push to `main` | **Full tier**: every part side by side, the six site parts included, and lint. Its last job is **All checks** |

**Only what a change can affect** (`tests/pick.mjs`). A ready pull request's run leaves out the browser checks that its change
cannot reach, and the parts that are then empty; `Parts and lint` says how many ran and why. `tests/touches.json` says which
check uses which function of `js/` and which rule of `css/`:

- a changed function or style rule brings the checks that use it, and a changed file the six that use the most of it;
- a list or a figure at the head of a script counts for the functions of that file that read it; one that the file hands on, and in a
  T3 file any change at all, brings every check that uses the file for more than opening the planner;
- a function that opening the planner runs, or that is new, tells no check from another: it brings the file's six;
- a check, or a helper of checks, that is edited brings itself or whatever stands on it, and a service's own code the checks that run it;
- the sync checks, `core`, `drills`, `offline`, `packed`, the built site opened as a grower gets it, and any check nobody has listened to
  always run, as do the fast checks and lint;
- a script or style sheet that comes or goes, `index.html`, the made-up farm, `env.sh`, `setup.sh`, `verdict.py`, the build scripts,
  `checks.yml`, the plan's service, what does the choosing, and anything not known run everything.

`main` always runs everything, and the live planner is published from `main` alone, so a check left out is put off, not skipped.
A fault that only `main` finds is mended forward, first thing, by the session that merged it. To run them all on a branch, start Checks
by hand on it. `LRF_CHECKS="map forecast" sh tests/run.sh app3` does by hand what a pull request's run does.

`touches.json` is written by listening to every check once (`tests/touches.mjs` says how; about two machine hours). Listen again
once a month, or when `Parts and lint` often counts many changed functions that no check was heard using.

**The smoke set** (#264) runs each of a dozen checks of the built site once (`smoke1`: carry, site, tour, sync, join;
`smoke2`: the map, the Forecast, cleanup, Crop data, the season, the look, and the look again at 3440, the widest screen served). Every one of the site checks has a twin that runs on the
app's own folder in the app parts; what the site parts add is the built site at more widths,
which main runs.

In a fast or full run, the job `scope` gives one of three answers from what changed since `main` (never on `main` itself,
which always runs everything). When every changed file is a note about the planner (`README.md`, `AGENTS.md`, `CLAUDE.md`, or
a `.md` file under `tests/`, `tools/`, `worker/`, `.github/`, `.agents/` or `.claude/`), the parts and lint are skipped and
`Parts and lint` passes saying so (`notes`). When every changed file is one of those notes, `DESIGN.md`, anything under `docs/`
or `.agents/`, `.github/claude/*.mjs`, the workflows `claude-build`, `claude-review` and `reading-gate`, or their tests
(`api_review_test.mjs`, `reading_gate_test.mjs`, `t3_list_test.mjs`, `agents_plugin_test.cjs`), only the `node` part and lint run — skipping the browser, build and site parts — and `Parts and lint` passes only when both
succeed (`no_browser`). Anything else, a rename out of or into that list, an empty change or a missing base runs everything
(`full`). Rules files among those paths (including `.github/claude/*.mjs` and the rules `.md` files) still wait on
`Reading gate` until a reading names the head SHA.

No job runs twice for one commit of a pull request: the push run stands aside for a branch that has a pull request, and the
pull request run is the one that counts. The one exception is the first commit of a branch, pushed before its pull request
is opened: that push runs the fast tier once, and the pull request's run, which starts when it is opened, runs it again with the
rest. A pull request is checked at its own commit. A branch's pull request run and its dispatched run share one concurrency group,
so a new push cancels the run of the commit it replaced. **On `main` no started run is cancelled and nothing is let off as notes
only** (#296, #557): pushes to `main` share one concurrency group (`cancel-in-progress: false`), so the run in progress finishes,
at most one newer push waits behind it, and a still newer push drops that waiting run before it starts — because `main` always
runs in full, the newer commit covers every earlier merge it holds. A run started by hand on `main` (`workflow_dispatch`) keeps
its own group, so it neither drops nor is dropped by a push. No run that is not a full one can say **All checks** (not even by
being skipped), because a skipped required check would read as a pass.

Lint reads the scripts without running them (a name used and never made, a key written twice, a branch that
cannot be reached): its rules, and how to run it by hand, are in `tools/eslint.config.mjs`. The result named
**All checks** is the one a merge waits for, and it waits for the parts, lint and — when a pull request touches a T3 file or a
rules file (`AGENTS.md`, `CLAUDE.md`, `tests/REVIEW.md`, `.agents/`, `.claude/`, `.github/`) — a reading comment naming that
head's full SHA (#796).

On pull requests (and `workflow_dispatch` runs on pull-request branches), **Reading gate** (`gate` in `checks.yml`, running
`.github/claude/reading-gate.mjs` from `main`) posts **All checks** as a commit status on the head commit after **Parts and lint**
finishes: green right away when no T3 or rules file changed (or when a reading of that exact head is already posted), red with
what is owed otherwise. When a reading comment or pull request review is posted later, `.github/workflows/reading-gate.yml`
(or `.github/workflows/claude-review.yml` directly after an API reading) re-evaluates the gate and flips **All checks** green
without running the parts again; pushing a new commit makes the old reading stale. On `main` itself, a run started with
`workflow_dispatch` writes **All checks** as a commit status through `counted` in `checks.yml`, since GitHub's branch protection
ignores job check runs from `workflow_dispatch`. A cancelled run writes nothing. The pictures a failed part took are kept with
the run for a week, and `Parts and lint` / `All checks` lists its ten slowest checks. Each part writes the seconds each of its
checks took to `times-<part>.json` (`tests/verdict.py`); those files are read for that list and decide no pass or fail. A full
run takes about 22 to 28 minutes on GitHub (the figures of the runs of 9 Dec 2026), not the eight minutes once said; the parts
run side by side, so the longest part sets the time. The driver of the browser and the drawing library are installed at versions
said outright in the workflow; the browser is the runner's own.

`.github/workflows/pages.yml` puts the site up once a day, from about 11:15 pm Eastern: the newest commit
of main that was made before the evening walk began (9:13 pm) and whose run of Checks passed, and never one older than what is
live. GitHub starts a timer when it has room, so there are five, and from two hours after the walk began the end of a passed run
of Checks on main does the same; the first of them puts the build up. A commit whose run failed, was cancelled, is still going or waiting, or has no run listed is passed over (#576). A run
of Checks on main puts the site up at once only when it holds a merge not yet live whose message has a line `[publish now]`.
An open issue labelled `hold-publish` stops every one of these; one closed as mended still stops a build
that lacks the fix, read from the merged pull requests that name the issue (`tests/evening_update_test.mjs`). Started by hand, the workflow takes the newest commit that
passed. The list is main's last 100 commits against the last 100 runs of Checks. The site carries `deployed-commit.txt`, the
commit it was put up from, which is how the next run knows what is live. Before it uploads, it writes `js/built.js` and
`sw.js` with `tools/shared.cjs` ("Two builds side by side"), and packs the scripts and style sheets into some fifty files
(`tools/pack.cjs`; the check `packed` opens the same). Pages has been set to "GitHub Actions" since Dec 10, 2026:
nothing reaches the site without passing its checks.

`.github/workflows/faults.yml` runs the deliberate faults, in some eighty pieces side by side. It is not run on every push:
it is started by hand from the Actions page ("Faults", "Run workflow", and the branch to run it on). It is for the build that
changes a check or the part of the planner a check covers.

`.github/workflows/weekly-look.yml` runs once a week and by hand ("Weekly look", "Run workflow"), never on a pull request and
never gating a merge (#265). It runs the accessibility sweep (`tests/a11y_check.py`, using vendored `tests/vendor/axe.min.js`)
and a Safari-engine walk (`tests/weekly_webkit.py`, Playwright's WebKit: every page at 1024 wide, every place of the phone's bar
and its other pages at 390, then `today-first`, `map` and `forecast` at 1024) on the made-up farm, and writes the results to the
run's summary. It goes from page to page with `tests/pages.py`. A run fails when a page is not reached, is empty, is wider than
the screen or throws, or a check fails; accessibility findings alone don't fail it. A failed run opens the issue "The weekly look
failed", or comments on the one still open. `ENGINE=chromium python3 -I tests/weekly_webkit.py <app folder>` walks the same way in
Chrome.

## Tests by feature

Which checks cover which part of the planner today, so that a change to a feature finds its checks, and a new check finds its
home. Names are the ones in `b.sh` and `quick.sh` (a fast check is in the part `node`; the others are browser checks, which
run on the app folder and again on the built site, as `<name>-site`). "Faults" are the sets of deliberate faults
(`sh tests/faults.sh list`). The list is by feature, not by the file that happens to hold a check: many files are still named for
the build that wrote them (`step3b`, `f053`), and that does not say what they cover.

| Feature | Fast checks (no browser) | Browser checks | Faults |
|---|---|---|---|
| **Map** (`mappage.js`, `mapacts.js`, `mapanswer.js`, `mapplant.js`, `mapmove.js`, `maparrange.js`, `mapplace.js`, `mapfold.js`, `mapsay.js`, `maplay.js`, `mapview.js`, `mapdraw.js`, `mapcrates.js`, `mappaint.js`, `mappoint.js`, `mapopen.js`, `mapcast.js`, `mapgarden.js`, `mapcard.js`, `mapbed.js`, `mapcare.js`, `mapyear.js`, `mapyeardraw.js`, `winterlight.js`, `gardencard.js`, `gardenset.js`, `mapfarm.js`, `mapprint.js`, `maplens.js`, `spring.js`; Edit layout: `mapedit.js`, `layoutpanel.js`, `layoutdraft.js` on the ground of `map.js`, `mapgeo.js`, `land.js`; making a garden: `gardenmaker.js`, `gardenblock.js`) | `map geometry` (`tools/mapgeo_test.cjs`), `gardens on the Map` (where a garden stands, #1387), `a big field and a new farm on the Map` (its rows, and a farm nobody has arranged, #1414), `heights of the land` (read once from the survey), `a garden's settings` (what is written, and what a change moves, #1415), `making a garden` (the words, the block's figures, changes gathered into one step, beds taken out with crops in them, a plan changed underneath, #1413), `look-a` (the crops' colours) | `newmap` (the whole Map: the day, the questions, a garden opened, a bed's card, planting, moving, arranging, Find, paper), `phone-map` (on a phone: the farm folded to the screen, every garden opened and every bed pressed, a crop planted, a planting moved, both undone), `new-farm` (a field of 120 beds, on a laptop and a phone: every ten opened, planted from, carried between rows, arranged, #1414), `map-place` (a change from another device leaves the open garden and the picked bed), `map` (Edit layout, 1280 to 3440 wide, also on the offline file), `gardenset` (a garden's settings: nothing written before Save, one Undo, a change from another device, #1415), `gardenmaker` (a garden made by words and, on a phone, by numbers and a press; changes that wait for one Save; beds taken out; leaving; two devices, #1413), `map-views` (Edit layout's changes in every other view), `wide`, `ground` (a garden's own ground), `photo` (the farm photo, two browsers), `tlpick` (the Timeline shows the bed picked on the Map), `bed-add`, `ask`, `screens` (a picture of each main screen against the build before) | `map`, `map-place`, `gardenset`, `gardenmaker`, `ask`, `bed-add`, `tlpick`, `screens` |
| **Nursery** (`nursery.js`, `trays.js`, `traysview.js`, `towers.js`, `net.js`) | `starting and nursery` (N1), `rockwool`, `towers and crates` (a tower's ports, varieties over towers, a crate's plants under its net, #1322), `bought in`, `bought in kept`, `step5b` (benches, hardening off, live trays) | `trays`, `traymap` (the week's trays: the last row sowed pressed, on a laptop and a phone), `step5b`, `sup` (supplies: plugs, cases, mix, bags), `bought` | `n1`, `step5b`, `sup`, `bought`, `towers`, `sowpart` |
| **Seed** (`seeds.js`, `seedpage.js`, `seedlib.js`, `seedcard.js`, `seedorders.js`, `seedphone.js`, `seedcount.js`, `seedwall.js`, `seedshots.js`, `seedeye.js`, `seedtalk.js`, `packetread.js`) | `step3b` (the seed order sheet), `seed orders` (what an order and a delivery write, a part delivery, two devices joined), `packets poured into one` (what the packet goes by, seed taken back after, two devices joined, #1384), `seed count` (what a picture and a typed amount save, what is remembered, two devices joined, #1261), `seed counted in a photo` (loose seed on paper, what is never offered, when the camera takes its picture, #1384), `seed counted out loud` (what is taken for a yes, a number or a bin, #1384), `new packets by their labels` (which lot a packet's code is, what is saved, that a second look adds nothing, #1384), `bought in` (the order sheet in whole lots), `year edge` (stock across January 1) | `seedcard` (the list and a variety's card), `seedorders` (what is short by supplier, marked as ordered, and what came), `seedphone` (the same on a phone, by thumb), `seedlotrow` (a packet entered on the card, at every width), `shelf` (another variety's spare seed offered), `seedcount` (a whole count by thumb, and by the keyboard), `seedwall` (a bin counted from photos, its new packets by the codes on their labels, #1384), `bought`, `year-edge`, `importer` (a variety read from a seed company's page) | `seedcard`, `seedorders`, `seedcount`, `packetread`, `bought`, `yearedge`, `step3b`, `sup` (the importer's faults are in it) |
| **Successions** (`succession.js`, `successions.js`, `series.js`, `bedyear.js`, `bedchoices.js`, `cropsowings.js`, `sowingspage.js`, `benchtrays.js`; on the Map: `mapsuccession.js`, `suweeks.js`, `sulines.js`, `sukept.js`) | `succession` (openings and what fits), `runs` (a run of successions, to beds or to an amount a week), `bed year` (what stands in a bed on a day, what comes after, whether its ground is open, #1388), `after a failure` (what can still go in a bed whose planting failed, and what is left out, #1721), `sowings of a crop` (the weeks it runs out, what fills them in beds, towers and crates, a sowing already planned moved or taken out, a crop not in the plan yet, and part of a bed, #1305), `weeks with none` (which open bed fills them, the last day to sow and what it gives, #1374), `moves that spread a crop` (which sowings move a week or two, and what the weeks are then), `extra bench trays` (which weeks have one, what they are not sold as, what stays once sown, two devices and an older planner) | `bench-trays` (extras offered, refused, added, counted and undone, the hill by keyboard, at 1280 and 390), `sowings` (the page that starts from a crop: weeks with none filled and undone, a sowing planned already moved and taken out, at 1440 and 390), `successions`, `succession-spaces` (towers, containers, benches), `weekly-overplanting`, `runs` (added and taken out as one step), `openings`, `room` (room for a crop on the Timeline) | `runs`, `weekly-overplanting`, `openings`, `room`, `bedyear`, `bedchoices`, `cropsowings`, `extratrays`, `gap` |
| **Engine** (`engine.js`, `sowing.js`, `farmdates.js`, `forecast.js`, `week.js`) | `step1`, `step3a`, `step3b`, `step5a`, `step5b`, `stepF` (each also proves the build moves no figure by itself), `things`, `frost`, `early and young`, `rows in the figure`, `swap`, `failed`, `year edge`, `waiting` (plantings with no bed), `rails`, `assume`, `start a plan`, `day out` (each planting's day out and what follows it, #442), `picked was sown` (a planting picked with nothing ticked: its earlier jobs and its seed are closed, and undoing the pick opens them), `plants that went in` (a count kept with the planting out, what follows it and what stays), `sown in part` (a sowing stopped part-way: its seed, its rows, taking it back, two devices), `what the build changed` | `step1`, `step3a`, `step5a`, `forecast`, `tick`, `rapid-tick`, `today-first`, `tasks2`, `year-edge`, `swap`, `typed-dates`, `start-plan`, `season`, `season-work`, `core`, `setout` (`js/bedrow.js`: a bed slid along on the job or put right on the card, what Scout takes for a number, and each recorded sowing's own Undo) | `step1`, `step3a`, `step3b`, `step5a`, `stepF`, `frost`, `frostrule`, `early`, `e2d`, `swap`, `tasks2`, `tick`, `today`, `yearedge`, `forecast`, `start`, `removal`, `setout` |
| **Crops** (`cropdata.js`, `cropview.js`, `cropcheck.js`, `things.js`, `commoncrops.js`, `whichkinds.js`, `kindspage.js`, `cropadd.js`) | `things`, `rows in the figure`, `early and young`, `switch` (a crop turned between Gradually and On demand gives in each place what it gave, #587), `step3a` and `step3b` (what differs), `common crops` (published growing figures for crops the library has not got: each with its source, each gap named, each planted by the engine as it stands, #1383), `a crop added` (a common crop comes with its published figures, once, and nothing planted moves, #1383), `varieties by name` (names typed or pasted read, what is saved of them, and that the plan counts the days shown, #1383) | `crop-data` (looking moves nothing; every figure waits for Save, answers once and is taken back; what days are counted from), `crop-save` (several figures saved as one step, Cancel, the ask on leaving, a change from elsewhere while something waits), `crop-add` (a common crop added with its figures, one asked for its days, a new name), `kinds` (a crop's varieties named, added in one step and undone, in a tower too), `step3a` and `step3b` (the window of what differs), `loose`, `pull-out`, `weekly-overplanting` | `crop-data`, `things`, `e2d`, `early` |
| **Jobs on the grower’s iPhone** (`farmday.js`, `phonejobs.js`, `/farmday` in `worker/lrf-plan-sync.js`) | `phone jobs` (what of a job may stand on the page), `sync service` (its key opens that page and nothing else, and no other key opens it), `sync client` (when the page goes, and that it holds up no saving) | `phone-jobs` (each of the seven days as Today and the harvest sheet have it, with a price, a chef’s name and a note in the plan that must not be on it), `phone-switch` (the switch on the farm’s page: the key shown once, a job done and saved, trouble said, a new key, off) | `phonejobs` |
| **Sync and merge** (`store.js`, `sync.js`, `merge.js`, `snapshots.js`, `planshape.js`, `crewtake.js`, `recording.js`, `crewcopy.js`, `crew.js`, `worker/lrf-plan-sync.js`) | `merge` (the rules, 500 pairs of runs of edits), `shape` (the plan's shape held to the merge), `plan guard` (what is held or only noted where a plan comes in: start-up, the join and every other way in), `store` (two windows of one browser), `snapshots kept`, `sync service` (the Worker's own code), `sync client`, `crew records` (what a helper recorded, taken in once and by the grower's own rules), `crew copy` (what of the plan a helper's phone is sent, and that the engine reads the same jobs from it), `harvest and buyer records` | `sync` (cloud sync and snapshots), `join` (two devices joined, in two browsers), `drills` (ten loss drills: mid-save kills, full store, offline week, three weeks behind, wrong clock and time zone, old and new builds, bad service, cleared data, snapshot restore, second copy), `windows` (two windows of one browser), `backup-save`, `snapshot-first` (nothing replaced unless the plan was kept first), `storage-room` (warned once as the browser fills; a full browser named), `stock-load` (seed stock not yet read, or unreadable, is never written over), `folder`, `shape`, `photo` | `merge`, `join`, `drills`, `windows`, `sync`, `shape`, `guard`, `maint` (the guard skipped at start-up or at another way in), `backup-save`, `snapfirst`, `fullroom`, `stockload`, `crewtake`, `crewcopy` |
| **The crew's phones** (`crewapp.js`, `crewtoday.js`, `crewphone.js`, `crewwalk.js`, and on the grower's side `crewfarm.js`, `crewnews.js`; the phones' pages are Today's, the Map's and Harvest's own) | `crew phone` (the link, what is kept and sent with no signal, two who do one job, what is left when the link ends), `crew walk` (a helper's readings taken into the plan by the walk's own rules, and the house that waits for its move), `crew records` and `crew copy` above | `crew` (two helpers' phones and the grower's laptop over one service: what they see and never see, a job done and taken back, a pick, no signal, a link replaced and ended, and the grower letting someone in, answering a job that couldn't be done and taking someone off), `crewwalk` (a helper walks a house with no signal and a photo, and the grower picks its move) | `crewphone`, `crewwalk` |
| **Signing in** (`signin.js`, `signinfilm.js`, `peoplepage.js`, `qr.js`, the sign-in in `sync.js` and `worker/lrf-plan-sync.js`) | `sync service` (codes, devices, Google, passkeys, invitations, farms) | `signin` (every way in, from the first press to the farm, on two phones and a laptop; an invitation for the farm and for the day's jobs; a device signed out from another; a new grower's farm) | `sync`, `signin` |
| **Guests** (`guestlog.js`, `guestspage.js`, `/guest` in `worker/lrf-plan-sync.js`) | `sync service` (whose farm is recorded, what is taken and how much of it, who reads it) | `guests` (the step, the time, the pages, errors and a question as they arrive with the owner; the strip's own room on a laptop and a phone; nothing of the plan sent), `guestspage` (an invitation made, sent, refused and shut off; who is stuck and said first; a question shown as written; only the owner has the page; on a laptop and a phone) | `guests` |
| **Where the farm is** (`farmplace.js`, `farmfind.js`, `farmphoto.js`, `landlines.js`) | `sync service` (an address looked up for a signed-in planner alone, nothing of it kept) | `farmplace` (a town found, the pin over its ground, the place kept in one step; every outside service is stood in for) | |
| **Scout's tour** (`tour.js`) | | `tour` (every stop points at a thing in sight and is pressed, or gone past with Next; left at a garden and taken up there; the plan and the browser's storage the same after; a page left out is not offered; a first plan is asked once; at 1280 and 390) | |
| **A Season with Scout** (`yearstops.js`, `yearpaint.js`, `yearwalk.js`) | `the walk through the year` (its dollars are the Forecast's, the stops in order with room between them, a sowing moved, wildlife only on its own shore, a farm with nothing planted) | `year-walk` (every stop reached by key and read, a week held to the Forecast and followed along the hill, Back closes the week first, the walk by itself, to Tasks and the plan the same; at 1280 and 390, and with nothing to paint with) | |
| **The farm walk by voice** (`walktalk.js`, `walkvoice.js`; its bar and her voice are `scoutguide.js` and `scoutvoice.js`) | `the walk by voice` (each page's question, and what is taken for an answer to it) | `walkvoice` (two houses by voice and by thumb leave one record; what isn't clear, putting right, the save, no signal, a small phone, and every page has its question) | |
| **The seed count by voice** (`counttalk.js`, `countvoice.js`; the list and the saving are `seedcount.js`) | `the seed count by voice` (what a sentence over a packet is taken for, what is asked again, what is left by it) | `countvoice` (packets said and pressed leave one record; what isn't clear, putting right, the number pad, a whole count, no signal, five screen sizes) | `countvoice` (node, page) |
| **A picking said to Scout** (`picktalk.js`, `scoutpick.js`; the asking is `scoutguide.js`, what is to pick and the saving are `harvestpage.js`) | `a picking by voice` (what an answer to how much was picked is taken for, what is asked again) | `river`, its part `picks` (nothing is saved before the amount is said back, its day, undo, an amount changed meanwhile, what she never says, on a laptop and a phone) | `scoutpick` (node, page) |
| **The browser's Back and Forward** (`back.js`) | | `back` (the page before, on a laptop and a phone; a garden, a bed's card and a tab as steps of their own; a window closed first; figures that wait for Save asked about) | |
| **What lies behind the Map** (`mapback.js`, `mapland.js`, `mapterrace.js`, `mapscene.js`) | | `mapback` (fields and no greens without heights; every choice and the photo kept on the device; words 4 to 1 on both greens, on the terraces, on the drawn pictures at their fullest and on the gardens' own ground; the card beside the zoom; a phone's own choice) | |
| **Features** (`features.js`, `farmparts.js`, `farmpage.js`; what each screen draws with Greenhouses, Towers, Crates and pots, Nursery, Restaurants or Pests and diseases off) | `features` (which parts read on, a new plan's switches, a switch joined from two devices, what a screen may draw, the plan as drawn), `a part left out` (what goes with a part of the farm from a day on, what stays, and its day kept in the plan) | `features-hide` (Towers and Crates off: no tower or crate word on any screen, an edit in Edit layout leaves them where they were, on again every record the very one; the dollars on each switch, what waits, its one save and Undo; Greenhouses off: no house named on any page, and Crops, Forecast and Today give the revenue the switch said; Nursery off: its page closed, no word of it or its benches, every sowing still on Today and the revenue unmoved), `water-feed` (Water and feed off), `practice` (Greenhouses off over a July week: no tank, clock, zone or meter of a house on any water page) | `features`, `leftout`, `water` |
| **Sales** (`sales.js`: invoice lines kept as sale records beside the plan, #347) | `sales` (read twice, one set; a voided invoice gone; an edited line corrected; an unplaced line held once; SKU before spelling; a line placed by its description under a general item, by the item it is under and the days a unit was sold; two devices joined, the later read of an invoice standing and a void beating an older edit; no date, yield, price, forecast, bench or Tasks line of the farm moved) | none yet: no screen | `sales` |
| **Kitchens** (`kitchenasks.js`, `kitchenspage.js`, `kitchenpage.js`) | `kitchens’ asks` (a list and a plan a kitchen sent read week by week against the harvest, the answers saved, taken back and sent, two devices joined; why a crop is left off a kitchen's page) | `kitchens` (a card and a whole kitchen answered, the note read, refused, sent once, and known when it did arrive; a kitchen's own page made, changed, and turned off; Restaurants left out and back, at 1707 and 390) | `kitchenasks` |
| **When a planting fails** (`failpage.js`, `tellkitchens.js`; what can still finish is `bedchoices.js`, under Successions) | `who to tell` (the kitchens with an order or a yes in a week that is lost, how much is left, the words for each case, who is still to be told) | `when-fails` (marked on the planting's own card, the bed given a crop, a kitchen told, another left for Today and told there, one Undo for all of it, left halfway; at 1440 and 390) | `tellkitchens` |
| **Harvest sheet** (`harvestday.js`, `harvestpage.js`, `harvestbed.js`, `bedplants.js`, `harvestform.js`) | `harvest day` (the walk, an order shared over gardens, personal use, what an amount is taken from), `harvest and buyer records` | `harvest` (part of a bed by its rows, Leave and Take back, the order walked, another day, printing, at 1440 and 390), `orders` (picked for a restaurant), `season-work` | |
| **Outdoors** (`outdoors.js`; what it picks and records is the harvest sheet's, `harvestpage.js`, and its jobs are Today's) | | `outdoors` (a press recorded once however often it is made, an amount typed, an order left short or gone on with, a bed a spray holds, a refused save, no signal and a reload, Undo, the jobs, Close and Back, the screen let go, no letter under 20 px and no key under 56; at 390 and 320) | |
| **Scout’s figure for an empty field, and one that looks wrong** (`gaps.js`; the fields and Scout’s line on Crops, the drip lines on a bed’s card, `mapbed.js`) | `Scout’s figure for an empty field` (relatives that agree, the page of the variety planted, two sources that differ, a figure refused, kept and changed, what it moves, two devices joined answer by answer; a starting figure asked about, left, typed and taken; the lines of the crop’s other beds) | `crop-gaps` (nothing counts before the press and Save; what a figure is said to move is what it moves; several in one press and never one that moves a date; refused, typed over, emptied, a kind stopped, the seller's page, a crop taken away while its figure waits; at 1440 and 390) | `gaps` |
| **Fresh days** (`keeping.js`; the row on Crop data) | `how long a picking keeps` (the oldest picking leaves first; the grower's days, storage weeks and suggestions) | `crop-data` | `keeping` |
| **Towers** (`towerjob.js`, `towerspage.js`, `towersheets.js`, `towerpic.js`) | `tower job` (a day's varieties laid over the towers, what that changes in the plan, its rockwool sheets) | `towers` (a job changed, planted and undone, the kind of tower, the maker's figure, and on a phone planted by sections, at 1440 and 390) | |
| **Restaurant orders** (`orders.js`, `orderstock.js`, `orderbills.js`, `invoicenames.js`, `worker/orders/`) | `restaurant orders` (the service's rules, stock, picks by bed, a short harvest shared, what is getting old, what each invoice waits for, each crop's name and item in QuickBooks) | `orders` (an order from review to delivery) and `invoicenames` (names seen, ticked, typed over, made, and kept as QuickBooks has them), each at 1440 and 390, against the service's own code | `tools/orders_faults.py`, run by hand |
| **Messages on the phone** (`worker/messages/`) | `phone messages` (who may turn them on, a test to one phone only, the encryption against the standard's own example, an address that has ended) | none yet: the page is not built | `phonemessages` |
| **Crates** (`cratejob.js`, `cratespage.js`, `cratepic.js`) | `crate job` (which plantings stand in the same crates, what a change of them does to the plan, where each plant is drawn) | `crate-page` (flowers put into the same crates, planted and undone, how the crates stand, and on a phone planted crate by crate, at 1440 and 390) | |
| **Autopilot** (`autopilotpage.js`) | none: it works nothing out | `autopilot` (every ask of Water, Climate and Feed on it once, answered and taken back, a house on Hold, Climate and Water switched off; nothing leaves but the asking what a house's change would write; 390 and 1707 wide) |
| **Fill Short Weeks** (`shortweeks.js`, `shortpage.js`) | `short weeks` (where a day's towers or a set of crates go once more, nothing booked twice, what each week then has, the rockwool and plug trays) | `short-weeks` (opened from Towers and from a crate planting, one week and all of them filled and undone with the page still up, at 1440 and 390) | |
| **Pests: looks, sprays, releases and covers** (`pestlog.js`, `pestproducts.js`, `pestspage.js`, `pestform.js`, `pestsay.js`) | `pest record` (until when nobody goes in, from which day a bed is picked, the next release and its order day, a look answered by a later one, shape, notes, two devices joined), `pest products` (what is offered in a place, by its label and its crop; a figure nobody read is never made up) | `pests` (a spray, a release and a look written down, what each then asks, an entry put right and taken out, the hours running down, printing, what Today, the harvest sheet and a bed’s card say of it, at 1440 and 390) | `pests` |
| **Pests: what to look for today** (`pestlooks.js`, `pestlookview.js`) | `what to look for today` (which sign is due where, by what stands there and what was written down; an insect on its flight; a house whose nights suited gray mold or leaf mold brought forward; answered in one press; the next look; which beds to cover and when; what is left alone; a whole season on the plan) | `pests` (a photo opened, Nothing There and Found It, asked again in a week, a wet house's sign first on the third day, the farm's place asked for, a cover asked for on Pests and on Today, written down, put right and taken out, at 1440 and 390) | `pestlooks` |
| **Insects by the season’s heat** (`insectheat.js`) | `insects by heat` (the heat added up, what is read, forecast and usual, the dates of five seasons at Hyannis, how far off a date is four weeks before, whose crops) | `pests` (the next flights, once the farm has a place) | `insectheat` |
| **Each week's forecast, kept** (`forecastlog.js`; written by `app.js` and `appsave.js`) | `forecast log` (made once from the plan as it stood, never changed, the week across New Year, shape, notes, two devices joined), `sync client` (no question asked for it) | `forecast-log` (written by itself or just before the first change, undone by nothing, back with a backup; none from the sample, a second window or a practice copy) | `forecastlog` |
| **Sold** (`soldlast.js`, `salesfile.js`, `soldpage.js`) | `last year's sales` (one row a crop in dollars, a sale with no crop counted by itself, a crop left out in no sum, a file of invoices read twice once), `sales` (the reading of a line), `merge`, `plan guard` (who bought and the crops left out: joined, and held where they are not text) | `sold` (a file asked about, brought in, twice, and undone; a crop left out and back; the list for the kitchens; at 1280, 1707, 393 and 360) | `soldlast`, `sales` |
| **Look Back** (`lookback.js`, `lookbackpage.js`) | `look back at the forecast` (which weeks are judged, how far ahead a crop can be promised, when it is the yield, the first day there is something to say) | `look-back` (the page before a season and after one, a distance and a week pressed, on a computer and a phone; nothing saved by looking) | `lookback` |
| **Next year's beds** (`nextyear.js`, `nextyearpage.js`) | `next year's beds` (which beds did not sell, how many more kitchens asked for, when a crop can be settled, what is not judged; the answers kept) | `next-year` (the page before a season and after one, a bed pressed, the answers saved in one step that moves no planting, undone and read again, on a computer and a phone) | `nextyear` |
| **What kitchens asked for, kept** (`asklog.js`; written by `appsave.js` once `kitchenspage.js` has read the kitchens' plans) | `ask log` (an ask and its order counted once, followed until the week is over and never changed after, the same totals as Asked on the Forecast, what a paused page holds back, shape, notes, two devices joined) | `ask-log` (a season through a kitchen's own link on the service's code; undone by nothing, sent with the next change; none from a second window, a practice copy or a reading that failed) | `asklog` |
| **Water** (`waterfeed.js`, `advicelog.js`, `walklog.js`, `farmcore.js`, `farmweek.js`, `waterview.js`, `waterweekview.js`, `waterweekpage.js`, `fertshelf.js`, `fertshelfview.js`, `labtests.js`, `gardentests.js`, `testsview.js`, `equipment.js`, `scoutlook.js`, `worker/lrf-ecowitt-collector.js`) | `water and feed`, `advice record` (the season's record of advice: kept, shaped, noted, joined), `walk record` (the farm walk's readings, his tasks, the run-off check: kept, shaped, noted, joined), `farm model` (the rules, #441), `house week` (a house's week gathered from the plan, #493), `crop feed targets` and `crop feed` (`croptargets.js`, `cropfeed.js`: the pounds a crop is to have and by when, what it was fed, and how it stands today), `fertilizer shelf` (its bags, the fills they hold, what to buy by which day), `garden tests` (low, good or high by the lab's own range, the pounds to feed), `drip tape and lines`, `equipment adapters`, `soil collector` | `water-week` (This week: the farm's week approved as one, an extra run, a zone left out, Undo), `water-feed` (first set-up, the phone refill card, the irrigation dashboard, photos sent to Scout from the walk and the guesses that come back), `advice` (the record's list, a backup and a restore with a walk and its photo, Water and feed off), `tape` (lines of tape on the panel, the card and the bed), `equipment` (soil snapshots, archived days, run volumes), `fertshelf` (the fertilizer shelf: bought, counted, spread, taken back), `gardentests` (a garden's tests: planned, typed in, put right, taken out) | `water`, `advice`, `walk`, `farmweek`, `tape`, `cropfeed`, `fertshelf`, `gardentests`, `ecowitt` |

What the table does not say, said plainly:

- A feature's fast checks and its faults are where a figure is held. Its browser checks hold what a grower sees and does; most
  of them have no faults, and a screen's failure that could block work has one focused check of it.
- Checks that cover every feature rather than one are `what the build changed`, `hooks`, `scale`, `plain` (plain words),
  `polish`, `r1` (where things live), `wide` and `screens`; the plumbing ones (`the files the merge writes`, `the job that takes
  main in`, `the made-up farm`, `the built site`) check the repository's own tools.
- The sync service, the fetch service and the message service (`worker/`) are checked from `tools/`, beside their code (`sync service`, `fetch
  service`, `phone messages`, `page reader`).

**New checks go into the suite of their feature, not into one file per build.** A build that changes a feature adds its lines
to the check the table names for it (the nearest `*_test.cjs` for a figure, the nearest `*_check.py` for a screen), and its
faults to that feature's `mutate*.py`; a new file is for a feature with no suite yet, and is named for the feature, not for the
build or its number (`water_feed_check.py`, not `step6_check.py`). The table above gets a name if the feature gained a suite.

## The made-up farm

`farm/make_farm.cjs` writes "Example Farm" from a fixed seed: the same farm, byte for byte, every time. `farm/make_pictures.py`
draws its picture from above and a small picture for each variety. `farm/make_backup.py` packs it as a backup file. The
results are kept in `farm/data/`. `setup.sh` packs the backup afresh from them, and `quick.sh` writes the farm again to show
that nothing but the generator made it.

It has one of every kind of thing the planner knows: field beds and raised beds, a tunnel, greenhouse beds, two lines of
towers, crates and pots, live trays on heated benches, cane berries, bulbs, beds shared lengthwise and by rows, plantings
that carry figures of their own, ground booked twice, plantings longer than their bed, empty ground, seed on hand and on
order. Each part of it draws from a run of chance of its own, so adding to one part leaves the rest as it was.

`farm/new_farms.cjs` makes farms of a new grower from its crops, on other ground: a field of 120 beds, four blocks with two tunnels, two small gardens.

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

"This build moves no date, yield, price, seed count or bench figure by itself" is proven by the figures: `step3a_test`,
`step3b_test`, `step5a_test`, `step5b_test` and `stepF_test` work out every planting of the farm with this build's scripts and
with the scripts of the build before, and compare every date, the ground it holds, its yield and the forecast day for day.
`setup.sh` takes the build before from git: where the branch left `main`, or on `main` itself the commit before.

A build that is meant to change a figure says which, shows it on the page before anything moves, and has a check of its own
that the figure changes there and nowhere else. The same proof can be run on a real plan, on the computer that holds it:
`node tests/step3b_test.cjs <app folder> <plan.json> <js of the build before>`. A plan file never goes into this repository.

`screens_check.py` (`sh tests/run.sh screens`, by hand) photographs each main screen on the built site and on the build before,
at 1707, 3440 and a phone's 390, and fails a screen that looks different: run it when a pull request should change no screen,
or to see which ones it did. It is not part of CI (#296). Until Dec 10, 2026 each build also wrote a file under `tests/builds/`
naming the files and screens it changed; that file, and `what_changed.cjs` which held a build to it, are gone.

## Two builds side by side

Nothing a build writes is shared with every other build, so two pull requests collide only where they change the same code.

- **`js/built.js`** (the label and the list behind "What changed") and **`sw.js`** (the offline copy, which names every served
  file by its contents) are **never committed** (`.gitignore`). `tools/shared.cjs` writes them, with the rest of the site
  (`index.html`, `js/pwa.js`, the typefaces, the manifest), from the code: when the site is published (`pages.yml`), at the
  start of the checks (`tests/setup.sh`), and by hand:
  ```
  node tools/shared.cjs . $LRF_WORK/scratch/node_modules/@fontsource-variable
  ```
- **"What changed"**: the builds up to Dec 10, 2026 keep the words written for them (`tools/builds-before.json`). After that,
  every commit on `main` that changes what a browser is served is one build: the next label, the day it was merged, and the
  pull request's title as its line. So **a pull request's title is written for the grower**: one line on what is different on
  the page, nothing of any grower's plan.
- **Taking main in** is plain git: `git fetch origin && git merge origin/main`, settle any conflict in the code, push. `main`
  is the only place the two are run together in full, after the merge; only a commit whose run passed is published.

What each build still settles by hand when two builds meet in it: its code, and the lists every build adds a word to (the sets
in `faults.sh`, a part's checks in `run.sh`), which are one name a line so that two additions are two lines.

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
- `shape_check.py` (in a browser, part `app5`) takes a tour of the page's own functions that change a plan, one for every kind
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
a word changed back, a figure off by one) and requires that the check then fails where it passed before. Fourteen sets (`changed`,
`cleanup`, `farmweek`, `guard`, `join`, `look`, `map`, `merge`, `scale`, `screens`, `shape`, `shared`, `walk`, `windows`) name the line that has to fail; the others count any line that passed with no fault in it and fails with it.

```
sh tests/faults.sh list             # every set, its modes, how many faults
sh tests/faults.sh step5a node      # a fast set
FROM=0 TO=12 sh tests/faults.sh r1 page
```

Each run ends with one line: how many faults, how many caught, and by name any that were missed or could not be put in.
A fault that is missed is a weak check: mend the check. **Faults are owed only by a change to the files that compute
planning figures or keep saved records** (the T3 files listed in `AGENTS.md` §1): it adds the faults of the
checks it adds, and runs the faults of the checks that cover what it changed before it asks to be merged ("Tests by feature"
says which sets). Any other build owes none, a UI batch included: it still adds its targeted tests where it can affect a
planning figure, a saved record or sync, a wording tweak gets a quick check in the app, and a screen whose failure could block
work gets one focused check of that failure. `faults.yml` is started by hand and runs on no path, so it needs no trigger to match.

## Making a build

1. **Branch** from an up-to-date `main`. One build to a branch.
2. **The code** is edited where it is served from: `js/`, `css/`, `index.html` (a new script or sheet goes in load order). Never
   commit `js/built.js` or `sw.js`; `tools/shared.cjs` writes them ("Two builds side by side"):
   ```
   export LRF_WORK=/tmp/lrf-work
   sh tests/setup.sh        # the work folder, js/built.js and sw.js
   ```
3. **The title** of the pull request is the build's line in "What changed": what is different on the page, for a grower who
   has not read the code.
4. **Checks.** Add the build's own; a new screen gets a line in `cleanup_check.py`, which reads every screen for words that
   do not belong on it. Push: GitHub runs the checks the change can affect, in the app and in a smoke set of the built site ("On GitHub"). Run the
   deliberate faults where the build owes them ("Deliberate faults").
5. **Nothing private.** No plan, photo, garden or variety name, address, email or service address goes into this
   repository. Search the lines the build adds before asking for a merge.
6. **Merge** as one commit (squash). The full checks run on `main`, and `pages.yml` publishes what passed after the evening walk
   (AGENTS.md §3). For an urgent fix marked `[publish now]`, confirm it was put up ("Pages", after "Checks" on main).

## Writing a check

What has gone wrong before, so that it does not again.

- **A check finds a thing on the page by its hook** where it has one, and gives it one where a change of look broke the
  check ("Hooks").
- **A check finds its subject on the plan it is given** and names nothing from any plan: not a date, a bed, a crop's place
  in a list. Where it needs a week with a shared batch, it looks for one (see `WEEK0` in `sowing_view_check.py`).
- **A check that finds no subject fails a named line.** The older checks do not all do this yet: some skip a block of lines
  when the plan has no subject for it; mend such a check to fail a named line when it is next touched.
- **A fault should fail a named line, not stop the check.** In a Node check, register the report on `process.on('exit')`
  first and set a flag on the last line. In a page check, test that a thing is there before acting on it.
- **A bound loose enough to pass the fault it is there for is no check.** After writing a check, put the fault in.
- **"At once" is checked inside the event**, not after it: a listener on `window` hears an event after the page's own
  handler and reads the state there. Reading it after the mouse call returns is a race.
- **A mouse event carries whole pixels**: move the pointer to whole pixels before comparing what lies under it.
- **A check that undoes what it did compares records**, and says so if their order may differ.
- **A check that compares the whole plan before and after leaves out what the Forecast said and kitchens asked for each week**
  (`LRFForecastLog.without`): those records are written once the page is quiet, so they can fall between the two.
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
