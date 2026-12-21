# Roadmap

*Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. Not open source: see [LICENSE](../LICENSE).*

The one page of what the planner is building next and in what order. The owner's farm may be named here (AGENTS.md §7). The queue itself is the issue labels; this page says why the order is what it is. **Rewritten Dec 19, 2026** (water and crop steering build planned).

## Where things stand

- `main` is green. The core jobs are built: map and layout, Timeline and successions, nursery (bench room, sowing tab, tray map, crew sheets), Tasks, seeds and the swap, forecast, sync with record-by-record joining, snapshots, invite links (trial), Features, the chef planning sheet and chef links.
- The correctness work of the week of Dec 14 is done (#417 to #425, #427, #428, #339, #367 closed).
- The first sowing of the season is **January 18, 2027**. Whatever this page puts first is about that day working.
- **Water and crop steering:** the design is final (round 21, kept Dec 19, 5:20 pm; its drawings and `STYLE.md` arrive with #855). The build pause is lifted (Dec 19, 3:43 pm). Builders take the lowest step below whose dependencies are met; **one T3 at a time per file.**

## 1. Before January 18 (comes before everything else)

| Item | Who | By |
|---|---|---|
| #245: the two-device and phone test, the two scenarios left (both computers offline at once; a phone) | the owner's hands, about 30 minutes | Jan 10 |
| #488: the variety fetch and order import services on the code on `main` (the sync service has deployed from `main` since Dec 16) | the owner's hands in Cloudflare | Jan 10 |
| #712: the chef link's sheet and requests kept by the sync service | Antigravity | the chef sessions, week of Dec 21 |

A water build never takes a builder these items need.

## 2. Water and crop steering: the rules (T3, one at a time, in this order)

Each touches `js/farmcore.js` and `js/farmweek.js`, so each starts only when the one before has merged. They may start now.

| Step | Issue | What | By |
|---|---|---|---|
| 2.1 | #799 | Each bed on a valve keeps its own balance; the bed that would dry out first sets the run | Jan 8 |
| 2.2 | #800 | Autopilot sizes each week to end Sunday in Ideal; bag zones in runs a day; each zone's longest run | Jan 15 |
| 2.3 | #801 | Each meter marked full and refill point on its own scale; "estimated" until then | Jan 22 |
| 2.4 | #702 | Every zone's week in minutes a day, for one approval; Needs you | Jan 29 |
| 2.5 | #856 | Feed: each element's ppm and heading, and a new recipe suggested at the fill | Feb 5 |

## 3. Water and crop steering: the screens (T2, from round 21's boards and `STYLE.md`)

All wait for #855 to merge (they carry `paused` until then). Batched by area; one screen, one open pull request; different screens may be built side by side.

| Step | Issue | Screen | Waits for | By |
|---|---|---|---|---|
| 3.1 | #857 | The shared pieces: strip, pills, direction badge, zone chart with its scale and day bars, ppm chart, forecast arrow | #855 | Jan 15 |
| 3.2 | #859 | Clocks: each station's longest run, online or offline, what waits | #857, #800 | Feb 5 |
| 3.3 | #858 | Water, This week: Needs you, every zone's row, the zone panel, one approval | #857, #702 | Feb 13 |
| 3.4 | #861 | Meters: the meter card, the March To do, the meter's scale | #857, #801 | **Feb 27** (must be live before the third week of March, when House A's meters are marked) |
| 3.5 | #860 | Feed: the cards, the ppm chart, the fill table, the recipe record, the D14MZ2 | #857, #856 | Mar 5 |
| 3.6 | #862 | The season chart on each house's page | #857, #801 | Mar 5 |

## 4. Sending to Hydrawise (last)

- **#695**: an approved week changes each clock's program, within its longest run; an offline clock's changes wait. **Step 0** (prove the write path on clock 205 zone 4, which is empty) may run now, because a failure there changes the plan. The rest comes after steps 2 and 3.2–3.3. **By Mar 12**, before House A is planted (third week of March). The sync service deploys from `main`: T3 reading of the exact head, and the live service checked after.

## After this

- **Soil temperature sets first planting dates** (owner's idea, Dec 19, 3:45 pm; `docs/IDEAS.md`). For 2027 only an in-season "soil ready" To do from the meters (e.g. "Front Field South: soil at 4 in above 50 °F for five mornings"); planning dates from each garden's own record from 2028. The owner plans a WH52 in every garden (Dec 19, 6:25 pm); for the 2027 To do they must be in the field gardens by mid-March, set at about 4 in. **With it, soil temperature in the feed model** (owner, Dec 19, 5:52 pm): how fast nitrogen is released from organic matter and fertilizer, and phosphorus held back in cold soil. Rules after #856.
- **The next water design round** (`docs/IDEAS.md`): each Hunter clock's own control page, leak inference, leaks and turgor on the walk.
- **The rest of round 21's boards, as their own screen batch:** the house pages (`HouseA`, `HouseB`, `HouseGlass`, `HouseCuke`), the map's lenses and layers (`TheMap`), placing Dosatrons, meters and valves (`Equipment`), the dashboard (`Dashboard`), the phone push (`PhonePush`).
- A new grower's first hour: the blank-farm walk (#343), before any tester is invited. Accounts and a guided start.
- The shell and map trials that need the owner's preview first (#253, #254, #255).
- QuickBooks: items remade (#348) in January, sales read as harvest data (#347) when invoicing starts.
- Trials that do not gate: accessibility and WebKit (#265), a faster offline copy (#266).
- The set-up film (#345), last.

## Rules of this page

- One page, current state only. History lives in the issues and pull requests.
- An item enters only as an issue with a tier and a context pack (AGENTS.md §1).
- Changed by the agent that plans a batch, in a pull request of its own.
