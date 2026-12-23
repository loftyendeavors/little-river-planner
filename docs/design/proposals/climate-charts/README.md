# Climate page: charts, round 7 (kept)

**Kept by the owner, December 23, 2026: "Keep it, mend Septoria".** Septoria is mended here (below); nothing else was changed. Drawn December 22. No app code, nothing sent to a controller. Rounds 1 to 5 are on the branch `design/climate-round-6`. Round 6 is whole in `round-6/`; its README holds the figures and the graphs, which stand except where corrected below.

His words on round 6, December 22, 10:00 pm: "I like the disease data but could be displayed better with corresponding action items", then "Or guidance / insight/ integrated w autopilot and scout".

## Septoria, mended December 23
**What was wrong.** It added TOM-CAST points from April 1 and called 15 the line, so it read High from June 23 to the end of the season.
1. **15 was the wrong line.** The first line of a season is **35** points from transplanting ([Rutgers](https://plant-pest-advisory.rutgers.edu/wp-content/uploads/2013/01/7-31-12-Tomato-Report.pdf), [UConn](https://ipm.cahnr.uconn.edu/early-blight-management-in-fresh-market-tomatoes/)). 15 to 25 is the count between one spray and the next.
2. **In TOM-CAST only a spray takes points off** ([UC IPM](https://ipm.ucanr.edu/DISEASE/DATABASE/dsvtable.html), UConn). The planner names no spray and keeps no spray record, so that way is closed here.
3. **FAST, the model TOM-CAST was made from, has a count that falls by itself:** the points of the last seven days. After the season reaches 35, with the plants five weeks in the field, more than **11** in seven days is its line ([Madden and others, 1978](https://www.apsnet.org/publications/phytopathology/backissues/Documents/1978Articles/Phyto68n09_1354.pdf); the same rule in [Plant Disease, 1986](https://www.apsnet.org/publications/plantdisease/backissues/Documents/1986Articles/PlantDisease70n10_915.PDF)).

**The rule now.** Below 35 points since planting, or before five weeks: Low. After that, by the last seven nights: over 11 High, 6 to 11 Medium, 5 or fewer Low.

| House A, 2026 | Before | Now |
|---|---|---|
| Starts to count | June 23 (15 points) | July 23 (35 points) |
| High | June 23 to the end | August 1 to 4, August 23 and 24 |
| The night drawn, August 21 | High, 68 points | Medium, 9 points; 7 if the night is dried |

**How far to trust it.** The seven-day line was made for early blight. That it serves Septoria is a step taken here: UConn says TOM-CAST, which uses the same points, covers both. UC IPM notes the authors were still testing the seven-day line. Medium from 6 is a choice, not a published figure. Only nights are counted, so a wet day is missed. The two papers were read through a summary of a poor scan, so the builder opens the first one before the figure 11 goes in the code. He has no dates for Septoria, so none of this is tested against his crop.

## What changed
- **Each disease carries its own action**, on its row and in a card under its graph: who does it, when, what it changes, and a tick. The separate list of steps is gone.
- **The settled roles are drawn** (PRODUCT.md, "Steering: who decides, who sends, who explains"): the engine decides, Autopilot carries out what he approves, Scout takes readings and explains.

| Who | On the page |
|---|---|
| The engine | The level, the action, and the first thing to check |
| Autopilot | One line in the house's own tile: what it suggests, or why it doesn't. Still only suggests |
| Him | A tick shows what a change does before it is set; his own change is one press |
| Monday's walk | A ticked look goes on the walk, with a picture of where to look |
| Scout | One line under each disease, saying what is missing. Pressed, it answers four questions from the engine's reasons and takes a find by voice. It picks nothing and sends nothing |

| House A | Action | House B | Action |
|---|---|---|---|
| Powdery mildew | Walk: look at the lower leaves | Downy mildew | Nothing until it is reported near |
| Gray mold | Tonight, his call: warm the night to 72 °F | Powdery mildew | Walk: look at the older leaves |
| Leaf mold | Walk: take out old lower leaves | Gray mold | Tonight, at the controller: Dehumidify, nights |
| Speck and spot | Walk: check the green fruit | Bacterial spot | Walk: check the green peppers |
| Septoria | Walk: take off spotted lower leaves | | |

## Round 6's steps were wrong in four places
Found by checking them against the record and the app, not the drawing's stand-ins.
1. **"Crack the vents" in House A.** A vent or the louvers were already open 70% of that night (`season_days_2026.csv`, `night_open` 0.7).
2. **Neither house's vents can be cracked from the planner.** They have Auto and Closed, and Auto opens them only over the set point (65 °F at night). The controller's own Dehumidify mode vents, warms and vents again. It is already on the kept Season page, for nights in spring and fall, and the planner can't send it yet.
3. **"Heat to 72 °F" in House A costs the crop.** Tomatoes want nights of 62 to 65 °F (`js/cropguide.js`), so it is outside what Autopilot may do. It is drawn as his own call, with the cost beside the gain. It would hold until he puts it back (no temporary set points).
4. **The heat didn't do what the sums assume, on either night. The heaters themselves work:** Heat 1 fired and blew warm air in House A in the controls test of December 22, 2026, and House B is wired the same on his word, which the log supports. So this is not a fault to repair.
   - House A, August 21: Heat 1 called for 15 hours on a 74 °F day setting, and the house never passed 72 °F. An open door or the heater's own switch being off would both do that. The 2026 record holds neither, so it can't say which.
   - House B, May 24: 60 to 62 °F through the night under a 65 °F setting, with 0.9 hours of heat called all day. The controller hardly asked for heat. Its Heat 1 mode and offset on that day are not in the record.
   - Drawn as the first line in each house's own tile, as a question. (Corrected December 23: it first said "Check that Heat 1 fires", which the test had already answered.)

## Figures (`node round6.cjs`)
- House A at 72 °F, vents shut: 12 wet hours to 1.5, about $2 a night. Kept up for a week, the leaf mold average goes from 10.2 to 8.2, Medium. 71 °F is enough for gray mold; 72 °F is the first that helps leaf mold.
- House B with Dehumidify: 12 wet hours to 2, drawn from the louvers cracked and the house held at 65 °F, $2 to $7 a night. The leaves get no drier past 62 °F. The controller's own cycle has not been measured.
- All at best, and only if the heat reaches the house.

## Which leaf mold measure, and why
The two-week average. A round of the disease takes 10 to 12 days, one dry night doesn't wipe it out, and the steps move it. His five-night line stays the only alert: the replay didn't beat it in a way to trust (July peaked at 9.93 against 10).

## To run
The Septoria level and graph are worked out in `r7.js` (`sept`) from the season's points in `data.json`.

`node round6.cjs`, `python3 build.py`, `python3 check.py`: 528 screens at six windows, 360 to 2560 wide: every disease, action and opened page, and real presses. Clean. It also fails if powdery mildew moves or gets a house setting, if "No rule yet" shows as anything else, or if a disease has no action. Not opened on a real phone. Not drawn: All houses, the glass house; the hot day and Tonight keep round 6's lists of steps.
