# Roadmap

*Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. Not open source: see [LICENSE](../LICENSE).*

The one page of what the planner is building next and in what order. The owner's farm may be named here (AGENTS.md §7). The queue itself is the issue labels; this page says why the order is what it is. **Rewritten Dec 21, 2026:** the steering order below is approved by the owner (1:11 pm). Brought up to date Dec 23.

## Where things stand

- The core jobs are built: map and layout, Timeline and successions, nursery (bench room, sowing tab, tray map, crew sheets), Tasks, seeds and the swap, forecast, sync with record-by-record joining, snapshots, invite links (trial), Features, the chef planning sheet and chef links.
- The first sowing of the season is **January 18, 2027**. House A is planted **the week of March 15**.
- **Water:** the clocks and their pages, Feed, meters, leaks, the season chart, the bed balance (#799) and the week's sizing (#800) are built. The meters' own scale, the week's approval and the feed rule are not, so the Feed and meter screens leave those parts blank or say "estimated".
- **Walk:** leaks, the midday check and problems. No screen yet asks how the plants look, and the engine has nothing to go on without it.
- **Engine:** it gives two answers for one week, and most of the farm's readings never reach it.
- **Climate:** the page, its controls (switched off) and the 2026 archive. Its autopilot is not joined to the engine.
- **Scout:** in the planner since Dec 22 (#948): finds a page, records a harvest, reviews a change. It does not yet explain a house's week (#1016).

## 1. Before January 18

| Item | Who | Latest |
|---|---|---|
| Shared trays, one at a time because all change `js/engine.js`: #1060 (mended in #1067), then #1063 and #1064, then #1048 and #1065. **If #1060, #1063 or #1064 is not merged by the end of January 10, #791 is taken back out** (owner, Dec 22) | Antigravity | Jan 8 |
| Nursery and seed bugs: #749, #777, #778, #779, #780, #781, #782, #783. They share `js/sowview.js`, `js/week.js` and `js/seedlib.js`, so one at a time where they overlap, #1048 included | Antigravity | Jan 15 |
| **#1261: count seed by pressing the picture that looks like the packet.** He counts every packet before the first sowing and is away from January 20. Goes ahead of other seed work | Antigravity | Jan 8 |
| #1053: a chef orders a named variety only up to what is available that week, and can ask for more | Antigravity | before the first chef orders |
| #245: the two-device and phone test, the two scenarios left (both computers offline at once; a phone) | the owner's hands, about 30 minutes | Jan 10 |
| #488: the variety fetch and order import services on the code on `main` | the owner's hands in Cloudflare | Jan 10 |
| #712: the chef link's sheet and requests kept by the sync service | Antigravity | the chef sessions, week of Dec 21 |

**Everything keeps going until then: builds and design rounds side by side** (owner, Dec 23). These items keep their dates and a builder; they use other files than the steering work, so neither waits for the other.

## 2. One steering loop, from the walk to the valve

**The goal:** he walks House A and says how the plants look. The engine picks one move. Water, Climate and Scout all say that same move. He approves. It is sent and read back. The next walk says whether it worked. Who does what: `docs/PRODUCT.md`, "Steering: who decides, who sends, who explains".

**The joined-up check.** On the made-up farm one walk goes in, and every part must name the same move. It is written with #1011, and each later step adds its part. If two parts disagree, nothing merges.

**Rules for the order**
1. `js/farmcore.js` and `js/farmweek.js` take **one T3 at a time.** That queue sets the pace.
2. No screen ships before its rule.
3. A new screen needs his "keep it" first.

### The engine queue, in this order

| Slot | Issue | What | Latest |
|---|---|---|---|
| 1 | #927, #800 | A repaired zone released on the right Monday; the week sized to end Sunday in Ideal | **merged Dec 21** (#965, #973) |
| 2 | #1008 | House forecasts start from the last day and are shown only where they beat "same as yesterday" | **merged Dec 21** |
| 3 | **#1011** | One move a house a week. The older rule is gone; targets, summary, sizing and season record follow the one that stays | **merged Dec 23** |
| 4 | **#1012** | The engine gets every reading the farm has, the bag drain first. **Being built** (#1219) | Jan 15 |
| 5 | #801, #928 | Meters on their own scale; one "too wet" line. One after the other | Jan 22 |
| 6 | #702 | Every zone's week for one approval, which also keeps the week's move in the season record | Jan 29 |
| 7 | #856 | Feed: each element's ppm and heading, a new recipe suggested at the fill, House A's worked out from stage, soil test and conditions | Feb 19 |

### Beside it

| Line | Issue | What | Tier | Waits on | Latest |
|---|---|---|---|---|---|
| Walk | **#1013** | "How do the plants look?": the drawing. **Kept Dec 23 as round 7** | drawing | done | done |
| Walk | **#1013** | The round 7 screen. **Merged:** the record (#1047), plants, second signs and stems (#1111, #1196), leaks and midday check (#1205). **Left:** finds and open problems (#1102, #1103), what got done and the week's list (#1182), this week's move (#1183), lab results, soil squeeze and the opening page (#1184, #1181, #1185). Then tried on his phone inside House A | T2 | #1183: #1012 | Feb 12 |
| Water | #695, step 0 | Prove a clock change on clock 205 zone 4, which is empty. The service side is live (#1020, #1027); the test is with him: test sheet of Dec 22 on the issue, no sign-in needed | T3 | him at the clock, switched on, its water shut off; station 4 resumed first (the clocks are suspended to Mar 15) | Jan 8 |
| Water | #858 | This week: Needs you, every zone's row, one approval | T2 | #702 | Feb 12 |
| Water | #695 | Approved minutes sent to the clocks, inside each zone's longest run | T3 | step 0, #702, #858 | Mar 12 |
| Climate | the controls test | Every vent, fan and heater, in all three houses. **Done Dec 22** (House A and the Glass GH tried with him there; House B wired like House A, on his word). Not to be asked again | done | done | done |
| Climate | **#1014** | Climate shows the engine's targets and move, House B's two crops blended. Shown only | T3 | #1011, #1012 | Feb 12 |
| Climate | #826, #824 | Season, Coming week and Doors, kept Dec 21; building from Dec 22. Season: `houses-headgrower` #9, then #1021 (T3), then #1022 | T3, T2 | one another | Mar 5 |
| Climate | **#1206** | Disease risk on Now, kept Dec 23, with Septoria mended: the rules, then the page | T3, T2 | the page: #1192 | week of Mar 15 |
| Scout | #948, #1005, #1006 | Live, then 40 test questions, then the farm's own records | T3, T2, T3 | one another | Jan 22 |
| Scout | **#1016** | Scout explains the house's week | T3 | #1011, #1006 | Feb 26 |
| Scout | #1157, then #1158, #1159, #1160 | One place: what is open, what needs him, a planting moved by words, follow-ups for the AI. Kept Dec 22. After the nursery and seed bugs due January 18 | T2, T3 | #1153, then #1157 | none set |
| Scout | #1161, #1162, #1163 | A new grower sets up a farm with Scout, then on a phone. Behind the farm's own work: no tester before #343 says yes | T3, T3, T2 | #1157, one another | none set |

**March 8 to 12, a dress rehearsal:** the whole loop on the made-up farm and on his phone in House A, before planting.

### After House A is planted

The plants settle for a week and most moves need two walks, so the first real move is about April 5.

| Issue | What | Tier | Latest |
|---|---|---|---|
| the owner | Mark each meter full and at its refill point; bucket tests; cherry's own valve | his hands | planting week |
| **#1015** | Each house's own page, from the kept boards (replaces #478) | T2 | Apr 2 |
| #480 | The greenhouse service follows the approved week, after a week on watch (the controls test is done, Dec 22) | T3 | Apr 30 |
| **#1018** | One damp-night rule. The count is done (#1010); he picks the line, then one evening line | T3 | his pick, then Apr 30 |
| **#1017** | House equipment warnings from the engine, which knows the backup heater and what is planted | T3 | Apr 30 |
| filed once #1013 is built | Scout takes the walk's readings by voice, into the same record as the slider | T3 | May |
| #897, #479 | Did it work? | T2 | after about six walks |

### If time runs short

- **Cut in this order:** Scout by voice, #1017, the Season and coming week screens, #856, #1016. If #695 slips, he types the approved minutes into Hydrawise himself.
- **Never cut:** #1011, #1012, #1013, #801, #702.

Dates are the latest each piece can land and still be ready for House A, not forecasts.

## After this

- **Soil temperature sets first planting dates** (owner's idea, Dec 19, 3:45 pm; `docs/IDEAS.md`). For 2027 only an in-season "soil ready" To do from the meters (e.g. "Front Field South: soil at 4 in above 50 °F for five mornings"); planning dates from each garden's own record from 2028. The owner plans a WH52 in every garden (Dec 19, 6:25 pm); for the 2027 To do they must be in the field gardens by mid-March, set at about 4 in. **With it, soil temperature in the feed model** (owner, Dec 19, 5:52 pm): how fast nitrogen is released from organic matter and fertilizer, and phosphorus held back in cold soil. Rules after #856.
- **The rest of round 21's boards, as their own screen batch:** the map's lenses and layers (`TheMap`), placing Dosatrons, meters and valves (`Equipment`), the dashboard (`Dashboard`), the phone push (`PhonePush`). The house pages are #1015.
- A new grower's first hour: the blank-farm walk (#343), before any tester is invited. Accounts and a guided start.
- The shell and map trials that need the owner's preview first (#253, #254, #255).
- QuickBooks: items remade (#348) in January, sales read as harvest data (#347) when invoicing starts.
- Scout's tour in the app (#1296), in place of the set-up film (#345). Drawn first; built once the pages it visits have their new look.

## Rules of this page

- One page, current state only. History lives in the issues and pull requests.
- An item enters only as an issue with a tier and a context pack (AGENTS.md §1).
- Changed by the agent that plans a batch, in a pull request of its own.
