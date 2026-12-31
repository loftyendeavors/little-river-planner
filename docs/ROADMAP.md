# Roadmap

*Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. Not open source: see [LICENSE](../LICENSE).*

The one page of what the planner is building next and in what order. The owner's farm may be named here (AGENTS.md §7). This page is the order of work, and says why; the labels on issues do not set it. The steering order below was approved on Dec 21, 2026, and brought up to date on Dec 29.

## Where things stand

- The core jobs are built: map and layout, Timeline and successions, nursery (bench room, sowing tab, tray map, crew sheets), Tasks, seeds and the swap, forecast, sync with record-by-record joining, snapshots, invite links (trial), Features, the chef planning sheet and chef links.
- **The redesign goes on, and the owner uses the planner on real work every week meanwhile,** from the January 6 sowing on (Dec 29). What the owner finds goes before new pages.
- The first sowing of the season, House A's tomatoes, is **January 6, 2027**; the rest starts February 6. House A is planted **the week of March 15**.
- **Water:** the clocks and their pages, Feed with its new recipe at the fill (#856), meters on their own scale (#801), leaks, the season chart, the bed balance (#799), the week's sizing (#800) and the week's one approval (#702, #858) are built. Sending an approved week to the clocks (#695) is not.
- **Walk:** whole, in the new look (#1442), and a helper can walk the houses on their own phone (#482). It has not been tried on a phone inside House A.
- **Engine:** one move a house a week, from every reading the farm has (#1011, #1012).
- **Climate:** the page, its controls (on for all three houses since December 22: a change the grower presses goes to the controller, and Autopilot only suggests), the 2026 archive, and each house's week from the engine (#1014).
- **Scout:** finds a page, records a harvest, answers from the farm's own records (#1006, #1612), moves a planting by words (#1159), follows "why?" and "and bed 5?" (#1160) and shows a new grower around (#1296). On Crops it offers the nursery days, season or drip lines a crop is missing, and asks about spacing and days that look wrong; on a bed's card it offers the drip lines (#1293). The seed count, Edit layout, voice and the off switch of that drawing are not built. It explains a house's week: the engine's move, why, what was ruled out and what is missing (#1016).
- **The crew:** a helper's own phone has Today, the Map, what to pick and the walk (#482), and says what a spray holds (#1551).

## 1. Left over from the list for the first sowing

Everything else on it is built: shared trays, the nursery and seed bugs, the seed count, named varieties for chefs and the chef link's own store.

| Item | Who | When |
|---|---|---|
| #245: the two-device and phone test, the two scenarios left (both computers offline at once; a phone) | the owner's hands, about 30 minutes | from January 6 |
| #488: the variety fetch and order import services on the code on `main` | the owner's hands in Cloudflare | after the redesign |

## 2. One steering loop, from the walk to the valve

**The goal:** the grower walks House A and says how the plants look. The engine picks one move. Water, Climate and Scout all say that same move. The grower approves. It is sent and read back. The next walk says whether it worked. Who does what: `docs/product/houses.md`, "Steering: who decides, who sends, who explains".

**The joined-up check.** On the made-up farm one walk goes in, and every part must name the same move. It is written with #1011, and each later step adds its part. If two parts disagree, nothing merges.

**Rules for the order**
1. `js/farmcore.js` and `js/farmweek.js` take **one T3 at a time.** That queue sets the pace.
2. No screen ships before its rule.
3. A new screen needs the owner's "keep it" first.

### The engine queue, in this order

| Slot | Issue | What | Latest |
|---|---|---|---|
| 1 | #927, #800 | A repaired zone released on the right Monday; the week sized to end Sunday in Ideal | **merged Dec 21** (#965, #973) |
| 2 | #1008 | House forecasts start from the last day and are shown only where they beat "same as yesterday" | **merged Dec 21** |
| 3 | **#1011** | One move a house a week. The older rule is gone; targets, summary, sizing and season record follow the one that stays | **merged Dec 23** |
| 4 | **#1012** | The engine gets every reading the farm has, the bag drain first | **merged Dec 23** |
| 5 | #801, #928 | Meters on their own scale; one "too wet" line | **merged Dec 27** |
| 6 | #702 | Every zone's week for one approval, which also keeps the week's move in the season record | **merged Dec 26** |
| 7 | #856 | Feed: each element's ppm and heading, a new recipe suggested at the fill, House A's worked out from stage, soil test and conditions | **merged Dec 29** |
| 8 | #1375 | Later vents wait while the days ahead are forecast to reach the house's limit | **merged Dec 30** |

### Beside it

| Line | Issue | What | Tier | Waits on | Latest |
|---|---|---|---|---|---|
| Walk | **#1013** | The whole walk is in (#1047, #1111, #1196, #1205, #1442). **Left:** tried on a phone inside House A | T2 | House A planted | week of Mar 15 |
| Water | #695, step 0 | Prove a clock change on clock 205 zone 4, which is empty. The service side is live (#1020, #1027); the test is the owner's: test sheet of Dec 22 on the issue, no sign-in needed | T3 | the owner at the clock, switched on, its water shut off; station 4 resumed first (the clocks are suspended to Mar 15) | Jan 8 |
| Water | #695 | Approved minutes sent to the clocks, inside each zone's longest run | T3 | step 0 | Mar 12 |
| Water | #1688 | The service that keeps the soil meters' and canopy sensors' readings is put up. It is written and tested (#1189) | T3 | the owner's keys, typed into Cloudflare | Mar 1 |
| Forecast | #1701 | What the Forecast says is kept once a week, and Look Back shows how good it was. **Done** December 31, with the grower's promise by weeks and a "likely" week on the kitchens' page (#1876) | T3 | nothing | done |
| Forecast | #1761 | What kitchens asked for is kept each week beside what there was to sell. **Done** December 30. Next year, under Crops, reads it (#1762) | T3 | a season's weeks | none set |
| Climate | the controls test | Every vent, fan and heater, in all three houses. **Done Dec 22** (House A and the Glass GH tried with the owner there; House B wired like House A, on the owner's word). Not to be asked again | done | done | done |
| Climate | #826, #824 | Season, Coming week and Doors, kept Dec 21; building from Dec 22. Season: `houses-headgrower` #9, then #1021 (T3), then #1022 | T3, T2 | one another | Mar 5 |
| Scout | **#1016** | Scout explains the house's week: built. **Left:** its nine questions for the AI, scored on the live service with those of #1160 | T3 | the owner's sign-in | Feb 26 |
| Scout | #1160 | Follow-ups are in. **Left:** the 40 test questions, 8 of them follow-ups, scored on the live service signed in as the owner | T3 | the owner's sign-in | none set |
| Scout | #1092, #1105 | Scout looks at the walk's photos of a problem the grower can't name. The service is in. **Left:** the page | T3, T2 | nothing | none set |

**March 8 to 12, a dress rehearsal:** the whole loop on the made-up farm and on the owner's phone in House A, before planting.

### After House A is planted

The plants settle for a week and most moves need two walks, so the first real move is about April 5.

| Issue | What | Tier | Latest |
|---|---|---|---|
| the owner | Mark each meter full and at its refill point; bucket tests; cherry's own valve | the owner's hands | planting week |
| #480 | The greenhouse service follows the approved week, after a week on watch (the controls test is done, Dec 22) | T3 | Apr 30 |
| **#1017** | House equipment warnings from the engine, which knows the backup heater and what is planted | T3 | Apr 30 |
| #897, #479 | Did it work? | T2 | after about six walks |

### If time runs short

- **Cut in this order:** #1017, the Season and coming week screens. If #695 slips, the owner types the approved minutes into Hydrawise by hand.
- **Never cut:** #1011, #1012, #1013, #801, #702. All but the trial in House A (#1013) are in.

Dates are the latest each piece can land and still be ready for House A, not forecasts.

## 3. The redesign

Every kept page has one issue a builder can work from. The drawings are on the branch `design/all-together`; the issue says which picture counts. Who builds: `AGENTS.md` §4. Label: `redesign`.

**In,** each kept page with its issue: the shared parts (#1302, #1393), the Map on a computer and a phone (#1389 to #1392), its garden settings, a new grower's Map and making a garden (#1413 to #1415), vents that move together and What comes on when (#1372, #1373), Nursery with its sheets (#1301, #1310), Forecast (#1281), the farm's own yields at the season's end (#1605), every house, the fields and equipment (#1306), Watering clocks (#1377), Feed and tanks (#1380), Orders, Inventory, Invoices and Kitchens (#1308), Delivery days (#1318), the chef's phone (#1386, on its own branch), Today (#1299, #1304, #1715), the Harvest sheet (#1379), Outdoors for bright sun (#1759), Timeline (#1303; its season strip as a ruler is off until asked for), Crops (#1282), Seed (#1300), Towers and Crates (#1322), a harvest put right in place (#770), Pests, step 1 (#1551, #1729), leaving a part of the farm out (#1382), Water and Health on the Map (#1723), the Map through the year (#1750), Scout's tour (#1296), A Season with Scout (#1770) and the farm walk by voice (#1217).

**Being built, or next.** Several are built at once where they share no files. The files that open, join and save the plan (`js/app.js`, `js/appsave.js`, `js/merge.js`, `js/planshape.js`, `js/sync.js`) take one pull request at a time: #1800 now.

| Issue | What | Waits on | Needed by |
|---|---|---|---|
| #1720 | A house near freezing reaches a locked phone. The service is in (#1733). **Left:** the greenhouse service's own emergencies, once its readings are back, then the phone's side | the houses online | the first cold night with a crop in |
| #1298 | Saving itself. In on farms with an address of their own: two devices joined (#1792), any day to go back to (#1797), no signal (#1799). **Left:** sign-in by a code (#1796): its page is kept (December 31) and its first of four steps is being merged, switched off; then the owner's plan changes over | the build | the owner's plan changes over last |
| #1305 | Successions plans from a crop, for beds, towers and crates, with extra bench trays (#1878). A crop not in the plan yet and part of a bed are being merged (#1886). **Left:** moving the rest of a succession along with one of its sowings, then taking the older page away | a drawing | none set |
| #1376 | Autopilot: every ask is on one page. **Left:** sending the approved water (#695), and a Hold that every device keeps | #695 | |
| #1307 | Pests and diseases. In: insects by the season's heat, the Pests page in large pictures, and covers before the maggots fly (steps 1 and 2). **Next:** disease risk from the houses' nights (step 3), then plant disorders and suggested spray and release dates | nothing: the order of its five steps is settled (`docs/product/houses.md`) | |
| #1378 | Which bed: finds in the fields marked on the Map's own beds | what #1551 shows is missing | |
| #1383 | A new farm's crop library. In: figures for 100 more crops, the wall a new farm picks from, Add Varieties, and the same figures in Add a Crop and on Seeds. **Left:** which varieties, and photos for the last crops | nothing | |
| #1384 | Seed packets by photo: the codes are read; what is printed beside them (batch, germination, year) is left | the owner's 20 photos, #1092 | |

### Rules for every page

Part of "Done when" on every issue above.

1. **Made from the shared parts** (`css/parts.css`, `js/parts.js`). No color, letter size, corner or gap of its own. What only one page has is named once in `css/parts.css`. Where a drawing and `docs/design/round-4/FAMILY.md` (on `design/all-together`) differ on these, FAMILY wins; on what stands where, the drawing wins.
2. **Pictures of the built page beside the drawing** on the pull request, at 1707 by 842 and 390 by 844, at rest and pressed, with every difference listed. From the owner's plan, read only, where the drawing is of that plan; else the made-up farm. They are sent to the owner; none waits for an answer before it merges.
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
- **The rest of round 21's boards, as their own screen batch:** the map's layers (`TheMap`), placing Dosatrons, meters and valves (`Equipment`), and the messages on the phone (`PhonePush`, drawn again and kept December 29, 2026: #1720). The map's lenses and the dashboard (`Dashboard`, now Rest of the farm on Today) are in the planner. The house pages are #1306.
- A new grower's first hour. The blank-farm walk (#343) was done December 31 and says not ready yet. Mended since: dates already past (#1862), the empty crop list and the bed names (#1874). A farm is now set up with Scout, on a computer or a phone, down to its first plan and first job (#1161 to #1163). Accounts are still to come (#1796), and the walk is done again before any tester is invited.
- **How many beds of each crop next year** (#1762) is built, and waits for a season to read: October and November 2027. What it still needs before then is sales in the planner (#347), with the QuickBooks items remade (#348) before the first 2027 invoice.
- **Next year's plan started from this year's beds** (#1763), with this year kept to look back on. Not drawn: a drawing by September 2027, in the planner by November.
- QuickBooks: the page that remakes the items is built (#348); the names are tried in a practice company before the first 2027 invoice. Last year's sales beside this year's plan (#347): built, the Sold page on the Forecast.
- A kitchen's own invoice card (#1052): the services and Orders are in. **Left:** the card on the kitchens' page.
- **Waterings kept for every season** (#601): each clock's waterings, and the typed ones, tank refills and soil meters' days, are in a database of their own. **Left:** the plan keeps only weekly totals, once a season's rows are proved equal.

## Rules of this page

- One page, current state only. History lives in the issues and pull requests.
- An item enters only as an issue with a tier and a context pack (AGENTS.md §1).
- Changed by the agent that plans a batch, in a pull request of its own.
