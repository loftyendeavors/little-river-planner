# The product

*Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. Not open source: see [LICENSE](../LICENSE).*

The one written picture of what Planner, the app built at Little River Farm, is and where it is going. **Every design, build and reading starts here.** A decision made in a chat, in the dashboard or in a comment counts only once it is written here: the rule in its area, and what was decided, with its date, in a file of its own in [`docs/decisions/`](decisions/). A build reads the first two sections here and the page of the area it works in.

`docs/ROADMAP.md` holds the order of work, `docs/IDEAS.md` the ideas not yet scheduled, `DESIGN.md` the screens' rules, `docs/glossary.md` the words, and `AGENTS.md` who does what.

**Drawings are in `docs/design/`,** each round with the owner's answers; `docs/design/README.md` lists the newest of each. New drawings are shown in the review book in the owner's dashboard. A design session reads the latest round on its subject before it proposes anything, and what a round settles about the product is written here. Notes named `claude/…` on these pages were kept in an earlier project that can no longer be read from here: what these pages say of them is the record.

Written Dec 18, 2026, from the owner's spoken walkthrough of that day.

## What it is for

One app that runs a market farm's season: what to grow where and when, what to sow and pot up this week, what to pick and record, what the restaurants can expect, and how each greenhouse and each irrigation zone is steered. Its first user is the owner, at Little River Farm; next come a few trusted test growers.

The owner approved chef ordering on Dec 20, 2026 at 8:53 am. Chefs place orders through their link. The grower reviews orders in the planner and confirms final quantities for one QuickBooks invoice per order. Until an approved order is packed, the grower can change its amounts, crops, day and time, sees the words to tell the kitchen before they go, and has one Undo. Planning requests still guide demand and successions.

The grower sets the delivery days, the times and the order cut-off. With every day off there are no deliveries: a kitchen sees no day to order for, and orders already sent stay as they are.

## The jobs that must be exactly right

All four, before the first sowing of 2027 (the date is in `docs/ROADMAP.md`):

1. **Bed map and successions:** what goes where, and when.
2. **Nursery, sowing and trays.** Where too little came up, the seed sown again is recorded on the same planting (Sow more): it comes off stock, and the planting keeps its date, its bed and its numbers. A recorded sowing says which packet it came from, and keeps saying it when the planting is given another variety; Correct sowing puts it right where the other packet was opened.
3. **Field tasks and harvest recording,** on a phone in the field.
4. **Forecast and demand for the restaurant accounts,** over the whole season.

**A house tomato sown in winter shows a second first-pick estimate beside the planned one** (kept Dec 28, 2026, 5:23 pm; #351, `js/winterlight.js`): Likely First Pick, a line under the year on the bed's card, and pressed, the daylight it is counted from. It is a range counted from the sowing day by winter light, for full-size tomatoes sown from October to March in a heated house and not picked yet. It only informs: planned dates, the Forecast and chefs' offers never move by it.

**The phone gets a layout of its own** (#1128, Dec 22, 2026), not a narrower desktop: a bar at the bottom with Today, Map, Nursery, Houses, Field, Harvest and More, and every page in reach. Drawing beds and moving plantings by hand stay on a computer, unless the owner says otherwise. Its look is not settled. He wants at least five more rounds of improvement and brainstorming after round 2 (5:30 pm: "it has to look and work great, and be adaptable as we inevitably change things"), and nothing is built until he says "keep it". **Today leads with work, the most urgent tasks at the top** (Dec 22, 8:30 pm, on round 3: "work first on today", "tasks that are most urgent"). Round 3 "looks excellent and just needs a good polish round"; a few polish rounds come first, and the laptop may borrow some of the phone's simplicity later. **A pick is typed in a box on the crop's row,** unless he says otherwise (Dec 22, for round 4). **The keys that run irrigation are coloured** (Dec 22, 8:40 pm: "the irrigation run buttons should probably be colored"): round 4 draws them in the blue the kept water drawings use for a run. **Urgent work on Today stands in a card of its own,** first on the page, each job with its reason in a few words: late, holding up another job, or due soon (Dec 22, 9:04 pm, on round 4: "a card of its own"). **The phone layout takes in the work on the walk** (same message: "this should obivously integrate work on walk"), drawn in round 5. **On a Monday the walk has a card of its own on Today,** under Urgent, a row for each house (Dec 22, 9:58 pm, on round 5: "Card of its own"; chosen over a key on each house and over rows among the house jobs). Whether the finished walk (round 7) is kept is still open. **Round 6 is kept** (Dec 23, 10:01 pm: "looks great"). Its bar at the foot is built with Today, Houses, Harvest and More (#1302, Dec 25); the Map joins it when it is built for a phone (#1392), and each page under it comes with its own issue ("The redesign" in `docs/ROADMAP.md`). **Every page there has the same top** (Dec 26, 9:58 pm): its name, its keys, Scout last, then the pages of the place and the page's tabs; trays and houses carry a picture; Undo and Redo are under More. **The Map there is a tile a garden, with a list under it** (Dec 27, 2026, 10:20 am, its fifth drawing; #1540): three tiles to a row, in the order the gardens have on the ground, each with its whole name and its beds; under them This week, Open and Plant, and a line for each thing they name. A garden opens as one strip of its beds, each with its number and photo, over a list with a line a bed; the next garden is a key at the foot. It is never a smaller drawing of the farm, and an opened garden has no boxes. A crop in hand has the beds that take it as the list. Arranging gardens stays on a computer. **The whole week there is a card a day** (Dec 27, 2026, 9:06 am): each day's jobs as Today's own rows, three or more of one kind in one line that opens. **Seed there is one page with three tabs** (Dec 27, 2026, 3:11 pm, its second drawing; #1300): Varieties by first sowing, To order and On the way. To order has a card a supplier, parted into Order now, sown within two weeks, and Can wait; a line has no boxes on it, and a press on it chooses the packets. A variety opens as a page of its own. Orange means order now, green means there is enough, and pale green means it is ordered. Nothing on Seed sends a grower to the full planner.

## The areas

- **[In the field](product/field.md)**: the farm walk, the crew’s phones, picking, and a planting that fails. Sections: “The farm walk”, “The crew's own phones”, “Recording a harvest”, “Outdoors, in bright sun”, “When a planting fails”.
- **[Restaurants and chefs](product/restaurants.md)**: kitchens, chef links, orders and deliveries.
- **[The map](product/map.md)**: putting a farm on the map, and what the map shows. Sections: “Putting the farm on the map”, “The map carries information, not only crops”.
- **[Seeds, towers and crates](product/seeds-and-crates.md)**: the pages of Crops, seed packets and lots, towers and crates. Sections: “Crops, and its three pages”, “Seed packets and lots”, “Towers and crates”.
- **[Water and feed](product/water.md)**: watering, feeding and the soil meters.
- **[Houses](product/houses.md)**: who decides, sends and explains, and the climate of the houses, pests and diseases with it. Sections: “Steering: who decides, who sends, who explains”, “Houses: climate in the same app”.
- **[Scout](product/scout.md)**: the planner’s assistant.
- **[Around the pages](product/shell.md)**: the dashboard, messages and the next job on a phone, accounts, what can be turned off, and the look. Sections: “The farm at a glance: a dashboard”, “Messages on the phone”, “The next job on an iPhone”, “Accounts and a guided start”, “Modules on and off”, “The look”.

A new subject gets a section in the area it is nearest to, or a page of its own once it is long.

## How the work runs

- **Claude designs, builds, reviews and merges, in the cloud; Antigravity may test.** The owner approves new screens, layouts and looks before they are built. `AGENTS.md` holds the working rules (§§3–4).
- **Models follow the risk** (Dec 28, 2026). Opus designs, and builds and reads whatever changes the saved plan, crop figures, watering or greenhouse controls, at high effort. Opus at medium effort builds pages from kept drawings. Sonnet at high effort does small fixes and the work around the building. `AGENTS.md` §1 has the list.
- **Parallel lines of work, each on its own area** (AGENTS.md §3 "Batch by area"), all starting from this page and each area's own. Two lines never change the same screen at once.
- **Settled foundations:** five areas are built on, not redesigned — **Water and feed** ("Water and feed" in [water.md](product/water.md), kept drawings and `STYLE.md` in `docs/design/water-and-steering/`, build order in `docs/ROADMAP.md` §2), **the crop health walk** ("The farm walk" in [field.md](product/field.md), `PhoneWalk.dc.html` and `R23.dc.html` in `docs/design/water-and-steering/`), **Climate and houses** ("Houses: climate in the same app" in [houses.md](product/houses.md), `docs/design/proposals/826/` and `#824`), **historical data analysis** (`docs/data/houses-climate-2026/` and `#826`), and **Chef link and orders** ("Restaurants and chefs" in [restaurants.md](product/restaurants.md), `chef/` on `chef-link/stage-1`, and `docs/design/chef-orders/`). A new screen, flow or rule in them goes to its issue with a drawing and a recommendation, and to the owner. A decided rule is never changed silently.
- **Independent review** follows `AGENTS.md` §§1 and 4: no change is read by whoever built it, and Opus reads every T3 change on the exact commit.

## Decisions

What was decided, and when, is in [`docs/decisions/`](decisions/), a file each, and up to December 29, 2026 in [`docs/decisions.md`](decisions.md). A new decision is a new file, and the rule it changes is changed here or on its area's page in the same pull request.
