# Planner

One app that runs a market farm's season: what to grow, where and when; what to sow, pot up and pick this week; what the restaurants can expect; and how each greenhouse and irrigation zone is doing.

It is built for and used at Little River Farm, a small farm with field beds, tunnels, heated greenhouses, towers, crates and a nursery. It runs in the browser, installs like an app, and keeps working with no signal.

**[Open the planner](https://loftyendeavors.github.io/little-river-planner/)** · [Guide](docs/guide.md) · [Roadmap](docs/ROADMAP.md) · [For developers](#for-developers)

> **All rights reserved. This is not open source.** You may read this repository on GitHub. You may not copy, reuse, adapt, host or sell any part of it, or use it to train AI models, without written permission. See [LICENSE](LICENSE).

![The Forecast: every crop's harvest week by week, with projected revenue for the season](docs/images/forecast.webp)

*Every picture on this page shows the made-up farm the checks run on, not a real one.*

## What it does

It works on a computer and on a phone, which has a layout of its own.

### Plan the season

- **Map.** The whole farm on one page, garden by garden. Pick a crop, and every bed that can take it says when you would pick. Press one and plant it, carry a crop to another bed, or split a bed between crops. It can also show water and health bed by bed, or play the whole year from January to December.
- **Timeline.** Every planting from nursery to turnover, with the open weeks between them.
- **Successions.** Starts from the crops that will have weeks with nothing to pick, shows each one's harvest as hills, and works out the fewest sowings that fill the gaps, in beds, towers or crates. On a computer it also plans repeats a set number of days apart.
- **Crop figures.** The days, spacing, yield and price behind every number, crop by crop. A change says what it does to the plan and to projected revenue, and can be undone.

| Map | Timeline |
|---|---|
| ![The farm map with a season of crops in its beds](docs/images/map.webp) | ![The season timeline, one row for each bed](docs/images/timeline.webp) |

### Do the work

- **Today.** The week's jobs, nursery and field, ticked as they are done. A tick dates the planting and takes the seed off the shelf. A job done late shows what it moves before it is recorded. On a phone, **Outdoors** shows one job at a time in large letters, to read in bright sun.
- **Nursery.** Each tray drawn with its rows and varieties, the seed it takes, and the room left on the benches. Prints for the potting shed.
- **Harvest sheet.** What to pick, garden by garden in the order you walk them, and from which beds. An amount typed wrong is put right where it stands.
- **Pests.** What to look for on today's walk, in large pictures, and which insects to leave alone. What was looked at, sprayed and released, bed by bed: until when to keep out, when picking may begin, when to hang the next sachets and when to order them.
- **Crew.** A helper gets a link and uses their own phone for the jobs, the Map, what to pick and the farm walk, without seeing prices, orders or customers' names.
- **When a planting fails** in a field bed, the planner shows what can still finish there and drafts the words for each kitchen that was counting on it.
- **Seeds.** Varieties, stock and orders. It says what is short and the cheapest pack sizes that cover it, counts packets by picture or by voice, and reads a variety's details from a supplier's page.
- **Scout,** the assistant. Ask by voice or typing: "What's in House A bed 2?" or "I picked 8 lb of tomatoes." Every change is shown for a yes before it is saved.

![The Nursery's week: each tray to fill, its variety, its seed and where it goes](docs/images/nursery.webp)

### Sell the harvest

- **Forecast.** What the plan gives and earns, by week and by crop, which weeks have none, and what could still fill them.
- **Restaurants.** Each kitchen gets a private link to its own share of the harvest. It never sees another customer or the farm's total.
- **Kitchens.** What each kitchen asks for this season, week by week against the forecast, is approved, held or declined, and told in one note. Each has a page of its own: what it sees, its share, its link and its notes.
- **Orders.** Requests are reviewed, picked, packed and turned into one QuickBooks Online invoice each.

### Run the houses and the water

- **Climate.** Live readings, tonight's outlook and the controls of each greenhouse, through its HeadGrower controller.
- **Water.** Every irrigation zone's week, sized on Monday for one approval, with the extra runs that a dry week asks for. A zone is set up by pressing the beds its valve waters, and a soil meter by pressing its spot on a bed. The fertilizer shelf says how many bags to buy by which day, and a garden's lab tests show what is low and how much to feed. Irrigation clocks (Hunter Hydrawise), fertilizer tanks and injectors, soil meters and leaks.
- **The farm walk.** One question a page, on a phone, in the greenhouse: how the plants look, how thick the stems are, leaks, and what is wrong and where, touched on a drawing of the beds. It asks again about each problem until it is gone, and ends on the week's jobs. Scout can ask the questions aloud and take the answers by voice.
- **One weekly move for each house.** The walk and the readings feed one set of rules, which suggests a single change for the week and says why. The suggestion is not sent to the greenhouse, and an approved watering week is not yet sent to the irrigation clocks.

<p>
  <img src="docs/images/walk-houses.webp" width="280" alt="The farm walk's opening page: each house with one key to start">
  <img src="docs/images/walk-plants.webp" width="280" alt="A page of the walk: how do most full-size tomatoes look? Balanced">
</p>

## Where it stands

In use for planning the 2027 season on one farm. It is not offered to the public; a few invited growers come next.

| Works today | Being built | Planned |
|---|---|---|
| Map, on a laptop and on a phone, over the farm's own land | The new look, on the pages still to come | |
| Timeline, Successions, crop figures | Sign-in with an email address and a code | Insects by degree days, and suggested spray and release dates |
| Nursery, jobs, harvest sheet, seed stock and orders, pest records, every suggestion that waits for a yes on one page | | Approved watering sent to the irrigation clocks |
| Forecast, restaurant links, kitchens, orders | | The house's weekly move sent to the greenhouse |
| On an invited farm, work that saves itself: two devices joined, any day of the season to go back to, no signal needed. The first farm changes over last | | Next year's plan, started from this year's beds |
| How many beds of each crop to grow next year, once a season is recorded | | |
| Climate readings and controls, water records, the farm walk by thumb or by voice, one weekly approval for every irrigation zone, disease risk for each house | | |
| **A first setup with Scout,** from the farm's address and frosts to its gardens, its crops and a first plan, on a computer or a phone | | |
| **A Season with Scout,** a walk through the farm's year, and parts of the farm switched off when they aren't needed | | |

The order of work is in the [roadmap](docs/ROADMAP.md). Inside the app, **What’s new**, on the farm's page, lists every build.

## Principles

- **The grower decides.** The planner suggests one move a week for each house and gives its reasons. The grower says yes or no.
- **It says what it doesn't know.** A missing figure is shown as missing, never filled in with a guess.
- **Nothing is lost.** Changes can be undone, the whole plan is kept as snapshots, and the farm's own copy never depends on a connection.
- **One answer.** A figure is worked out in one place, so every page says the same thing.
- **Private by default.** The plan stays in the browser unless the farm sets up its own cloud storage. Scout's AI gets the question and only the records it needs, never customers, prices, orders or invoices.

## How it is built

Plain HTML, CSS and JavaScript, with no framework and no build step to run it. Planning rules are separate from the screens, so they can be tested without a browser. Behind the app are a few small Cloudflare Workers, each optional: planning works with none of them.

```mermaid
flowchart LR
  app["Planner<br/>(browser, works offline)"]
  sync["Plan sync service"]
  store[("Farm's own<br/>storage")]
  houses["Greenhouse service<br/>(separate, private)"]
  clocks["Irrigation clocks"]
  ai["Scout's AI and voice"]
  orders["Orders service"]
  chef["Restaurant page"]
  qb["QuickBooks Online"]

  app <--> sync
  sync <--> store
  sync <--> houses
  sync <--> clocks
  sync --> ai
  sync <--> orders
  chef <--> orders
  orders --> qb
```

| Path | What is there |
|---|---|
| `index.html`, `css/`, `js/` | The app |
| `js/engine.js` | Dates, plant counts and ground: the rules every page starts from |
| `js/forecast.js`, `js/succession.js`, `js/sowing.js`, `js/nursery.js` | Harvest and revenue, repeat plantings, trays, benches and supplies |
| `js/farmcore.js`, `js/farmweek.js` | The greenhouse and water rules, and each house's weekly move |
| `js/store.js`, `js/sync.js`, `js/merge.js`, `js/snapshots.js` | Saving, cloud sync, joining two devices' changes, going back |
| `worker/` | The Cloudflare services, each with its [set-up](worker/README.md) |
| `tests/`, `tools/` | The checks and the made-up farm, and the scripts that build the site |
| `docs/` | Product, design and crop notes |

The restaurant page lives on its own branch, `chef-link/stage-1`, and the greenhouse service in a private repository.

## For developers

To look at the app, serve the folder and open it. With no plan in the browser it starts by setting up a farm; **I have a plan already** closes that and shows a small sample plan.

```sh
python3 -m http.server 8000      # then open http://localhost:8000
```

To run the checks you need Node 22, npm, Python 3 with `playwright` and `pillow`, and Chrome.

```sh
sh tests/setup.sh                # once per clone: a work folder with the made-up farm
sh tests/quick.sh                # fast checks, no browser
sh tests/b.sh sowing             # one browser check by name
sh tests/run.sh                  # everything
```

Work reaches `main` only through a pull request whose checks have passed. The site is published once a day, from the newest commit on `main` that passed them all and was there for that evening's walk. `js/built.js` and `sw.js` are written during publishing and are never committed.

| To find out | Read |
|---|---|
| Where to begin, for a new builder | [docs/START-HERE.md](docs/START-HERE.md) |
| What the planner is for, and the rules it keeps | [docs/PRODUCT.md](docs/PRODUCT.md) |
| What was decided, and when | [docs/decisions/](docs/decisions/), and [docs/decisions.md](docs/decisions.md) up to December 29, 2026 |
| What is next, and what is not yet scheduled | [docs/ROADMAP.md](docs/ROADMAP.md), [docs/IDEAS.md](docs/IDEAS.md) |
| How a screen should look and read | [DESIGN.md](DESIGN.md), [docs/glossary.md](docs/glossary.md) |
| What each greenhouse crop needs | [docs/crop-guide.md](docs/crop-guide.md) |
| How changes are built, reviewed and merged | [AGENTS.md](AGENTS.md) |
| How the checks work | [tests/README.md](tests/README.md) |

## Contributing and license

Fault reports are welcome as issues; please leave out private farm data. Outside pull requests are not accepted. See [CONTRIBUTING.md](CONTRIBUTING.md).

Planner and its assistant, Scout, were created and are directed by Joshua Schiff, with the help of AI coding tools. Copyright (c) 2026. All rights reserved. The typefaces and the test tools keep their own licenses ([fonts](fonts/LICENSES.txt), [test tools](tests/vendor/LICENSES.txt)). The planner is independent: it is not made, endorsed or sponsored by the makers of the controllers, injectors, sensors, bookkeeping software or seed it names.
