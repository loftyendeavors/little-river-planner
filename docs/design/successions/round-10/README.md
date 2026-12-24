# Successions, round 10: one picture that answers

December 23, 2026, late evening. **Drawing only, nothing kept.** His word on round 9, 10:01 pm: "successions need an iteration, not sure about the bar graphs, all seems unclear and half baked."

**A planting question for him, apart from the drawing.** His real plan has no bush beans August 2 to 29, then about 21 lb a week September 5 to 27. Three dates even it out, in the same four beds: **Pool Garden 5 sown June 7, Pool Garden 4 June 28, Pool Garden 6 July 19** (all three are July 12 now). That gives 6 to 8 lb every week, July 12 to October 3. Does he want it? Nothing in his plan was changed. Read from his plan of December 21; check the live plan first.

| File | What |
|---|---|
| `succ-r10-1-one-picture.webp` | His beans now and one press later; three ways compared; last time and now |
| `succ-r10-2-states.webp` | Every state, on his own beds |
| `succ-r10-3-phone-forecast-scout.webp` | Phone, from Forecast and back, Scout silent, a small farm |
| `succ-r10-4-press-it.html` | The page to press, laptop and phone. Weeks, amount and beds work out again |

## What was wrong
Two sets of bars in one chart, three legends, stripes, four boxes that changed each other, and a map with its own colors. He had to work the answer out.

## What it is now
He asks two things: how much a week, and which weeks. **One row of weeks answers:** an empty box is none, pale is short, full color is enough, dark is too much, each with the word over it. Under it stand the sowings as in Timeline, on the same dates. Under that is the farm, where a press uses a bed or lets it go. The row counts everything in the plan, so new and old are not two charts.

| Way | For | Against |
|---|---|---|
| **1. Weeks against what is asked (recommended)** | Gap and glut are seen before a number is read | Which bed gives which pounds takes a press |
| 2. A table, a row a bed | Exact | He adds up himself; every bed needs a color |
| 3. The farm first | Place | Cannot show when |

## What his plan says
Bush beans hold four 20 ft beds. As planned they give nothing August 2 to 29, then about 21 lb a week for three weeks. **The same four beds, with Pool Garden 5 sown June 7, Pool Garden 4 June 28 and Pool Garden 6 July 19 in place of July 12, give 6 to 8 lb every week from July 12 to October 3.** No new ground, same seed.

## Looked at cold: what a grower would ask
| Question | Answer |
|---|---|
| Will I run out? | The headline, in words |
| When do I sow, and where? | Each line: bed and day |
| What was it before? | "was Jul 12" under the bed |
| What if I use this bed? | Point at it; it is tried. On the phone, press an empty week, or a line and Another bed |
| Why can't it fill that week? | It says so: no bed that early, frost, or no open bed |
| Is it in my plan yet? | Not until the green key, which counts the changes |
| Is that a good bed for beans? | **Not answered.** It knows a bed is open, not what grew there last year |
| Do I have the seed? | **Not answered.** Not drawn |

## Real, assumed, made up
- Every sowing (day, picking, pounds, frost) is one answer of the planner's own `js/succession.js` for one bed and one day, saved by `solve.cjs` in `data.json`. Beans and fennel only.
- Plan: his field beds as read December 21, 2026. A few dates differ by some days from Forecast as read December 23.
- **New here, not in the planner:** choosing which of those sowings to use, and moving plantings already in the plan (`core.js`, `propose`). Its limits are mine: under 80% is short, over 160% is too much. The planner's solver never moves a planting today.
- New bean sowings are taken as Dawson. Fennel's heads are cut to three in four, as Forecast counts them. The amounts and weeks asked are examples.

## Not drawn or not working
Changing a variety is drawn, not pressable. Towers, houses and crates; seed on hand; leaving a bed short of its full length; sold by the bunch or the pound; print.

## A feature switched off
| Off | What goes | What closes up |
|---|---|---|
| Scout | Head, Silence key, suggestion | "Even it out" stands as a plain key; the bar ends at Saved |
| Orders | Its word in the bar | Harvest shows no switch |
| Nursery | Pale green piece, tray count | The bar starts at planting |
| Houses | Its word in the bar | The bar closes |
| Map | The farm under the picture | "One more bed" still adds the best open one |

## Make it again
`python3 pic.py b1` (b2, b3) and `python3 pic.py press` write to `/tmp/succ-out/`. `node solve.cjs <repository> <core.json> bean_bush beans.json` works the figures out again, about 11 minutes; `own` as a last word does his own plantings.
