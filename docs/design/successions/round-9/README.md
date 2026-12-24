# Successions, round 9: round 8's idea in the shared look

December 23, 2026. **Drawing only. Nothing here is kept; build nothing from it yet.** Goes on from rounds 7 and 8 (project notes `successions-round-7-2026-12-21.md`, `successions-round-8-2026-12-22.md`), which he had not tested.

| Picture | What it shows |
|---|---|
| `1-ways-in.webp` | Choosing the crop, the screen with nothing set, and the three starts |
| `2-working-screen.webp` | The working screen two ways, a bed pointed at, two versions compared |
| `3-forecast-added-phone.webp` | Coming from Forecast, after Add, the next visit, the phone |

## His words this answers
- Dec 23, 7:50 pm, asked what he wants to start from (beds, amount, short weeks, or choosing each time): "all of the above if possible".
- Round 1: "still too complicated and text heavy, not intuitive or graphic enough". Round 8: "keep doing refinements on this".
- "I almost start spatially but assigning beds because I anticipate demand and have to think about rotation and ideal location"; "I like the modeling aspect and I like the ability to experiment and be suggested openings".

## How it works
One screen. Beds, amount and weeks are three boxes, and days between sowings a fourth. **The one he set is green; the others are worked out, and each can be pressed too.**

| He changes | Stays | Worked out |
|---|---|---|
| Beds | Weeks | Amount and days apart (the sowings spread evenly over the weeks) |
| Amount | Weeks | Beds and days apart |
| Weeks | Amount | Beds |

With nothing set, the weeks run from the first thin week to the last week the plan picks that crop. Beds he pressed are solid green; beds the planner found have a dashed edge. Nothing enters the plan until Add.

**Recommended: way 1,** the farm beside the stairs. He thinks from the place, and there the place is what he presses. Way 2, a board with a row a bed and a step a week, chooses bed and date in one press, but it is close to the Timeline.

## Clashes with the shared look, answered
Dark pill: now the four white boxes. Black keys: green for Add, white for the rest. Dark ground: sage. Plant and crate pictures: gone; a bed is a labeled plate. His map stays, in color, because beds are pressed on it. Its crop names stand sideways in the narrow beds, at 14 px.

## What is real
- Beds, plantings and dates: his field plan as read December 21, 2026, rebuilt by the script in the project note `crop-card-preview-plan-2026-12-22.cjs`. Season bars: his forecast as read December 23 (`data.js`). Bed positions: `rating-board-2/beds.js`.
- Every sowing date, amount and open bed on the screens: the planner's own `js/succession.js`, run by `solve.cjs` into `states.json`. Three Extension beds 21 days apart give 12.6 lb a week for nine weeks. Typing 12 lb finds the same three beds, 22 days apart. June 8 in Front Field Extension 1 is the opening named for the Forecast card.
- Before: today's page running on that rebuilt plan. That copy has no variety photos and no crates.

**Assumed:** beds are numbered from left to right on the map, as in his plan's order. **Made up:** that he pressed, typed or added anything.

## Where today's controls go
Nothing is meant to be dropped. On the screens: crop, variety, days apart, amount a week, weeks, beds, plantings, feet, frost, See on Timeline, Add, Remove, editing the sowings left. Under **More**, not drawn: dates for planting instead of picking, sold by, weekly overplanting, crop already started, where to go if it runs out of room, a shorter planting, leaving one sowing out. Also not drawn: towers, houses and crates, a crop with nursery days (the bar needs its sowing line), the choice to keep or take out plantings on Remove, a refused date, live trays (planned in the Nursery, as now).

## For the build (T3)
1. Even spacing over the weeks asked is a new starting rule: today's is the days a bed is held, divided by the beds (28 here, which leaves the week of August 23 empty).
2. "Fewest beds that leave no week empty" when the weeks are set does not exist yet.
3. Pointing needs a match for a touch screen: "Try it" does the same with a press.
4. Rotation is not known: a bed is "open", never "good".

## Looked at outside farming
| Example | Taken | Where |
|---|---|---|
| [Tangle, by Bret Victor](https://worrydream.com/Tangle/) | A figure you change makes the others answer at once | The four boxes |
| [Ableton, Learning Music](https://learningmusic.ableton.com/make-beats/make-beats.html) | A lit step in a row is the whole control | Way 2's open weeks |
| [Logic Pro Step Sequencer](https://support.apple.com/en-mo/102117) | The name at the left, its steps on one line | Way 2's rows |
| [A seat map with its total](https://21st.dev/@starc007/components/beui-flight-seat-map) | Pick on the plan; the list and the total stand beside it | Way 1: farm left, answer right |
| [Rate Calculator for Factorio](https://mods.factorio.com/mod/RateCalculator) | Select machines, see the rate, and what one more would do | "Would add 1.7 lb a week" |
| [Marey's train chart, 1885](https://www.c82.net/blog/visualizing-metra) | One time scale under everything, so a slope is the rhythm | The stairs under the weekly bars |
| [Metra's proposed cuts](https://www.c82.net/metra/) | The old schedule stays, faint, behind the new | Version A as dashes behind B |
| [Float's schedule](https://www.float.com/scheduling) | What is booked sits in the same row as what is free | What was in the bed before |

Google Flights' date grid was read about, not seen.

## To make one
`python3 pic.py b1` (then `b2`, `b3`) writes `/tmp/succ-out/b1.png` and lists what spills or is too small. `node solve.cjs <repository> <core.json>` works the figures out again.
