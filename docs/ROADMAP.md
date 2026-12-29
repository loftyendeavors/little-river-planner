# Roadmap

*Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. Not open source: see [LICENSE](../LICENSE).*

The one page of what the planner is building next and in what order. The owner's farm may be named here (AGENTS.md §7). This page is the order of work, and says why; the labels on issues do not set it. The steering order below was approved on Dec 21, 2026, and brought up to date on Dec 29.

## Where things stand

- The core jobs are built: map and layout, Timeline and successions, nursery (bench room, sowing tab, tray map, crew sheets), Tasks, seeds and the swap, forecast, sync with record-by-record joining, snapshots, invite links (trial), Features, the chef planning sheet and chef links.
- **The redesign goes on, and the owner uses the planner on real work every week meanwhile,** from the January 6 sowing on (Dec 29). What the owner finds goes before new pages.
- The first sowing of the season, House A's tomatoes, is **January 6, 2027**; the rest starts February 6. House A is planted **the week of March 15**.
- **Water:** the clocks and their pages, Feed, meters, leaks, the season chart, the bed balance (#799) and the week's sizing (#800) are built. The meters' own scale, the week's approval and the feed rule are not, so the Feed and meter screens leave those parts blank or say "estimated".
- **Walk:** how the plants look, second signs and stems, leaks, the midday check and problems, in the new look. What is left is on #1442.
- **Engine:** one move a house a week, from every reading the farm has (#1011, #1012).
- **Climate:** the page, its controls (switched off) and the 2026 archive. Its autopilot is not joined to the engine.
- **Scout:** in the planner since Dec 22 (#948): finds a page, records a harvest, reviews a change. On Crops it offers the nursery days, season or drip lines a crop is missing (#1293); the other fields of that drawing are not built. It does not yet explain a house's week (#1016).

## 1. Left over from the list for the first sowing

Everything else on it is built: shared trays, the nursery and seed bugs, the seed count, named varieties for chefs and the chef link's own store.

| Item | Who | When |
|---|---|---|
| #245: the two-device and phone test, the two scenarios left (both computers offline at once; a phone) | the owner's hands, about 30 minutes | from January 6 |
| #488: the variety fetch and order import services on the code on `main` | the owner's hands in Cloudflare | after the redesign |

## 2. One steering loop, from the walk to the valve

**The goal:** he walks House A and says how the plants look. The engine picks one move. Water, Climate and Scout all say that same move. He approves. It is sent and read back. The next walk says whether it worked. Who does what: `docs/product/houses.md`, "Steering: who decides, who sends, who explains".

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
| 4 | **#1012** | The engine gets every reading the farm has, the bag drain first | **merged Dec 23** |
| 5 | #801, #928 | Meters on their own scale; one "too wet" line. One after the other | Jan 22 |
| 6 | #702 | Every zone's week for one approval, which also keeps the week's move in the season record | Jan 29 |
| 7 | #856 | Feed: each element's ppm and heading, a new recipe suggested at the fill, House A's worked out from stage, soil test and conditions | Feb 19 |
| 8 | #1375 | Later vents wait while the days ahead are forecast to reach the house's limit. Small; may go in any gap between two | May 31 |

### Beside it

| Line | Issue | What | Tier | Waits on | Latest |
|---|---|---|---|---|---|
| Walk | **#1013** | "How do the plants look?": the drawing. **Kept Dec 23 as round 7** | drawing | done | done |
| Walk | **#1013** | The round 7 screen. **Merged:** the record (#1047), plants, second signs and stems (#1111, #1196), leaks and midday check (#1205). **Left:** finds and open problems (#1102, #1103), what got done and the week's list (#1182), this week's move (#1183), lab results, soil squeeze and the opening page (#1184, #1181, #1185). Then tried on his phone inside House A | T2 | #1183: #1012 | Feb 12 |
| Water | #695, step 0 | Prove a clock change on clock 205 zone 4, which is empty. The service side is live (#1020, #1027); the test is with him: test sheet of Dec 22 on the issue, no sign-in needed | T3 | him at the clock, switched on, its water shut off; station 4 resumed first (the clocks are suspended to Mar 15) | Jan 8 |
| Water | #858 | This week: Needs you, every zone's row, one approval | T2 | #702 | Feb 12 |
| Water | #695 | Approved minutes sent to the clocks, inside each zone's longest run | T3 | step 0, #702, #858 | Mar 12 |
| Water | #984 | After a drip repair, whether the soil meter keeps the usual response it learned before the break. A question to settle first; nothing to build yet | T3 | the owner's choice | none set |
| Water | #1688 | The service that keeps the soil meters' and canopy sensors' readings is put up. It is written and tested (#1189) | T3 | the owner's keys, typed into Cloudflare | Mar 1 |
| Forecast | #1701 | Each week's forecast kept as it stood, so the farm can see how good it was. No page. A week that isn't kept can't be worked out later | T3 | #1658 and #1684, which share its files | eight weeks before the first field picking; the sooner the better |
| Climate | the controls test | Every vent, fan and heater, in all three houses. **Done Dec 22** (House A and the Glass GH tried with him there; House B wired like House A, on his word). Not to be asked again | done | done | done |
| Climate | **#1014** | Climate shows the engine's targets and move, House B's two crops blended. Shown only. **Done** December 28 | T3 | #1011, #1012 | Feb 12 |
| Climate | #826, #824 | Season, Coming week and Doors, kept Dec 21; building from Dec 22. Season: `houses-headgrower` #9, then #1021 (T3), then #1022 | T3, T2 | one another | Mar 5 |
| Climate | **#1206** | Disease risk on a house's page, kept Dec 23, with Septoria mended: the rules, then the page. **Done** December 28 | T3, T2 | nothing | week of Mar 15 |
| Scout | #948, #1005, #1006 | Live, then 40 test questions, then the farm's own records | T3, T2, T3 | one another | Jan 22 |
| Scout | **#1016** | Scout explains the house's week | T3 | #1011, #1006 | Feb 26 |
| Scout | #1612 | Scout answers how cold a house got, whether rain is coming, what was picked and what a zone gets this week | T3 | #1006 | none set |
| Scout | #1157, then #1158, #1159, #1160 | One place: what is open, what needs him, a planting moved by words, follow-ups for the AI. Kept Dec 22. The first three are built | T2, T3 | #1153, then #1157 | none set |
| Scout | #1161, #1162, #1163 | A new grower sets up a farm with Scout, then on a phone. Behind the farm's own work: no tester before #343 says yes | T3, T3, T2 | #1157, one another | none set |

**March 8 to 12, a dress rehearsal:** the whole loop on the made-up farm and on his phone in House A, before planting.

### After House A is planted

The plants settle for a week and most moves need two walks, so the first real move is about April 5.

| Issue | What | Tier | Latest |
|---|---|---|---|
| the owner | Mark each meter full and at its refill point; bucket tests; cherry's own valve | his hands | planting week |
| **#1306**, step 1 | Each house's own page, in the redesign's look; what #1015 listed stands on it | T2 | **Done** December 26 (#1502) |
| **#1306**, step 2 | Every house side by side, with the fields | T2 | **Done** December 28 |
| **#1306**, step 3 | Fields and Equipment | T2 | **Done** December 28 |
| #480 | The greenhouse service follows the approved week, after a week on watch (the controls test is done, Dec 22) | T3 | Apr 30 |
| **#1018** | One damp-night rule. The count is done (#1010); he picks the line, then one evening line | T3 | his pick, then Apr 30 |
| **#1017** | House equipment warnings from the engine, which knows the backup heater and what is planted | T3 | Apr 30 |
| filed once #1013 is built | Scout takes the walk's readings by voice, into the same record as the slider | T3 | May |
| #897, #479 | Did it work? | T2 | after about six walks |

### If time runs short

- **Cut in this order:** Scout by voice, #1017, the Season and coming week screens, #856. If #695 slips, he types the approved minutes into Hydrawise himself.
- **Never cut:** #1011, #1012, #1013, #801, #702.

Dates are the latest each piece can land and still be ready for House A, not forecasts.

## 3. The redesign

Every kept page has one issue a builder can work from. The drawings are on the branch `design/all-together`; the issue says which picture counts. Who builds: `AGENTS.md` §4. Label: `redesign`.

**The order**

| | Issue | What | Waits on | Needed by |
|---|---|---|---|---|
| 1 | **#1302** | The shared parts: the top bar with six words, a phone's bar at the foot, letters, keys, colors, corners. Claude | nothing | **Done** December 25 (#1396, #1398) |
| 1a | #1393 | The first touch after a rest answers at once, on every page. The shared parts' chat | #1302's first pull request | **Done** December 25 (#1399) |
| 2 | **#1389 to #1392** | The Map, in four steps: the farm, a garden opened, planting (it takes today's Map's place), the phone. Claude | #1302, #1388; step 3 also #1387 | **Done** December 26 (#1456, #1469), and what its first use showed December 27 (#1483, #1499, #1509); the phone's Map drawn anew the same day (#1540) |
| 3 | **#1372** | Changing the temperature a vent opens at moves the roof with it. No screen. Claude, since December 25 | nothing: answered December 26, limits he set himself move too | **Done** December 26 (#1452) |
| 4 | **#1373** | What comes on when. Claude | nothing | **Done** December 27 |

**Then, in this order.** They no longer wait for #1373 as a trial, and several are built at once where they share no files (his word, December 26). A builder starts its next page when its last one is on `main`.

| Issue | Page | Waits on, besides #1302 | Needed by |
|---|---|---|---|
| **#1301**, part 1 | Nursery, This week | nothing | **Done** December 26 (#1405) |
| **#1301**, parts 2 to 4 | Nursery, Benches, Live trays and Supplies | nothing | **Done** December 28 (#1584, #1608) |
| **#1310**, sheet 1 | The printed nursery sheet | not even #1302 | **Done** December 26 (#1435) |
| #1281 | Forecast | nothing | **Done** December 26 (#1418, #1446, #1477) |
| **#1306**, step 1 | A house's own page | nothing | **Done** December 26 (#1502) |
| **#1306**, step 2 | Every house side by side | nothing | **Done** December 28 |
| **#1306**, step 3 | Fields and Equipment | nothing | **Done** December 28 |
| #1377 | Watering clocks | nothing | **Done** December 28. Skip, other minutes for a day and a run that waits for an offline clock come with #695 |
| #1376 | Autopilot | worth it after #702 and #1014; sending: #695 | |
| #1386 | The chef's phone, on its own branch | nothing | Its time by March 1, the rest by April |
| #1308 | Orders, Inventory, Invoices, Kitchens | nothing | In (#1649, #1668, #1670). Left: kitchens texting the farm from their page. First orders about April 19 |
| #1318 | Delivery days | nothing | **Done** December 28 (#1649) |
| **#1299**, **#1304** | Today; putting off a job | nothing | **Done** December 27 (#1437 to #1492, and Water, Running out and Revenue after them) |
| #1379 | Harvest sheet | the Map (#1391) | **Done** December 27 (#1547, #1548) |
| #1303 | Timeline | nothing | **Done** December 27 (#1470, #1496, #1507, #1512). Left: the season strip as a ruler, off until asked for |
| #1305 | Successions on the Map | the Map (#1391) | |
| #1378 | Which bed | the Map (#1391, #1392), #1102 | |
| **#1282** | Crops | nothing | **Done** December 27 (#1515, #1520, #1522) |
| #1300 | Seed | nothing: Crops is in | In, on a computer and on a phone: the list, the photos, a variety's card, Orders beside "On the way", and the packet each recorded sowing came from (#778) |
| **#1551** | Pests, step 1: what was seen, sprayed and released is recorded by bed. Its drawing is approved; the saved record is built first, then the page | nothing | Before House A is planted, the week of March 15. The record and the page are in (#1675, #1678); left: the notices on Harvest, a bed's card and Today |
| #1307 | Pests and diseases, the page and its later steps: insects by degree days and the forecast, disease risk, plant disorders, suggested spray and release dates | #1206, #1551 | |
| #1380 | Feed and tanks | nothing | **Done** December 28 |
| #1381 | Loose ends, Find, Print and the small windows | nothing | Loose ends and Find are in. In Loose ends, planting where the bed is open and the last picking day answer by themselves (#1676, #1683) |
| #1298 | Saving itself, settings, sign-in, no signal | steps 1 to 4 have no new screen | His plan stays on today's saving until then |
| #1382 | Leaving a part of the farm out | shares its page with #1298 | The dollars on each switch, the Nursery, Restaurants, and the water pages without the greenhouses are in (#1630, #1679, #1697, #1685) |
| #1322 | Towers and crates | the Map (#1391); step 1 on nothing | |
| #1383 | A new farm's crop library; the rest of its walk is #1161 to #1163 | #1340, figures for about 100 crops | |
| #1384 | Seed packets by photo | his 20 photos, #1092 | |

**Work in them that has no screen** gets its own issue when its page is next. #1372, #1374 and #1388 are built, #1387 is in its last reading (#1455), #1375 comes in its turn.

**From review book 5, after the Map's step 3, all done** December 27: a garden's own settings (#1415, in #1519), a new grower's Map (#1414, in #1521), making a garden (#1413, in #1524).

**The new pages were laid side by side** at three widths on December 26. What doesn't match is corrected with each page's next change; the top of every page on a phone is done (#1510).

**Four pull requests from before** (#1290, #1291, #1297, #1309) are not merged as they stand; each says on itself what becomes of it.

### Rules for every page

Part of "Done when" on every issue above.

1. **Made from the shared parts** (`css/parts.css`, `js/parts.js`). No color, letter size, corner or gap of its own. What only one page has is named once in `css/parts.css`. Where a drawing and `docs/design/round-4/FAMILY.md` (on `design/all-together`) differ on these, FAMILY wins; on what stands where, the drawing wins.
2. **Pictures of the built page beside the drawing** on the pull request, at 1707 by 842 and 390 by 844, at rest and pressed, with every difference listed. From his plan, read only, where the drawing is of his plan; else the made-up farm. They are sent to him; none waits for his answer before it merges.
3. **Also looked at** 1280 and 3440 wide. Below 1400 a whole thing leaves, nothing is squeezed; from 2400 what was one press away stands open.
4. **Nothing is lost.** Before building, list on the issue what today's page shows and does; each has a place or is asked about.
5. **A part of the farm that is off** (`js/features.js`) takes its page, rows and words with it, and leaves no hole. An empty page says why in one sentence and has one green key (`docs/design/shell/corners-1/corners-2-empty.png`, kept December 24).
6. **One solid green key a screen.** No key that leads nowhere: what can't be kept yet isn't shown.
7. Keys 48 high, 56 for the main key on the phone. A suggestion is as easy to refuse as to take.
8. The words and figures in a drawing marked as examples are never built in.
9. The old page's code, styles and checks go in the same change.
10. The chef's page and Orders don't wait for the meeting with the chefs. A detail that was to be settled there follows the kept drawing, is named as assumed, and stays easy to change.

## After this

- **Soil temperature sets first planting dates** (owner's idea, Dec 19, 3:45 pm; `docs/IDEAS.md`). For 2027 only an in-season "soil ready" To do from the meters (e.g. "Front Field South: soil at 4 in above 50 °F for five mornings"); planning dates from each garden's own record from 2028. The owner plans a WH52 in every garden (Dec 19, 6:25 pm); for the 2027 To do they must be in the field gardens by mid-March, set at about 4 in. **With it, soil temperature in the feed model** (owner, Dec 19, 5:52 pm): how fast nitrogen is released from organic matter and fertilizer, and phosphorus held back in cold soil. Rules after #856.
- **The rest of round 21's boards, as their own screen batch:** the map's lenses and layers (`TheMap`), placing Dosatrons, meters and valves (`Equipment`), the dashboard (`Dashboard`), the phone push (`PhonePush`). The house pages are #1306.
- A new grower's first hour: the blank-farm walk (#343), before any tester is invited. Accounts and a guided start.
- QuickBooks: items remade (#348) in January, sales read as harvest data (#347) when invoicing starts.
- Scout's tour in the app (#1296), in place of the set-up film (#345). Its drawing is kept (Dec 29, 2026, `docs/design/scout-tour/round-3/`); built when a building place is free.
- Water and Health as questions on the Map (#1723). The drawing is kept (Dec 29, 2026, `docs/design/map-water-health/round-9/`); built when a building place is free. Fertility follows once it has figures.
- The Map through the year, "The Year" (#1750). The drawing is kept (Dec 29, 2026, `docs/design/map-year/round-2/`); built after #1723, because both change the same files.

## Rules of this page

- One page, current state only. History lives in the issues and pull requests.
- An item enters only as an issue with a tier and a context pack (AGENTS.md §1).
- Changed by the agent that plans a batch, in a pull request of its own.
