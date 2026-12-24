# Successions, round 14: every crop, and where it stops (December 24, 2026)

**Drawn, not kept. Build nothing from here.** `successions.webp`; drawn from `../../parts/`, says `clean`.

**His words:** "Change", "keep thinking about this" (round 13). Before: "slight progress in the right direction" (12), "hard no" (11), "all seems unclear and half baked" (9). On the round: "simple, graphical, intuitive, smooth, lots of clear data with actionable insights."

## The idea
Rounds 9 to 13 began with one crop and an empty question. This one begins with the answer his plan already gives: nine crops, week by week, holes in orange. A crop opens in its place, on the same weeks: pounds against the line he wants, and straight under them each sowing in the bed it takes. He changes one of four numbers; the green key adds the sowings.

## Three ways thought of
| Way | Result |
|---|---|
| **1. All crops on one set of weeks, one opened in place** | **Kept.** When, how much and which bed are read down one column of weeks |
| 2. A wave of pounds to drag, the farm under it (`other-way.webp`, a picture from before the heat rule) | Drawn whole, lost. Smooth hills invent pounds between the days, sowing days don't stand on their dates, and the beds lose their time. The other crops' holes are on another scale |
| 3. The farm first, press beds | Not drawn again: it is round 13. Kept from it: the weeks over the sowings, and pressing a bed to swap it |

Started from round 13's weeks and the season strip of `forecast-crops/round-3`.

## What the figures say
Opened first: **carrots**, with the sowing Forecast offers (`../../forecast-crops/round-3`). Kitchens ask 13 lb a week; the hole is August 2 to September 12.

| Carrots, Gold Star | Beds | Weeks filled | Season |
|---|---|---|---|
| Now | | 0 of 6 | 446 lb, $1,674 |
| **35 ft once, June 14** | Extension 2 | 5 of 6, three of them 23 lb | 544 lb, $2,041 |
| 20 ft, 30 days apart: June 5, July 5 | North 10, 11 | 6 of 6, 13 lb each | 558 lb, $2,093 |
| 20 ft, 14 days apart: June 5, 19, July 3 | North 10, 11, South 6 | 6 of 6, four with too much | 614 lb, $2,302 |

- **Two sowings do better than Forecast's one:** every week filled, for 5 ft more. They add to September, which already has enough.
- **Forecast's $293** is what kitchens ask over all six weeks (78 lb). Here $367 is all 98 lb the sowing gives. Five weeks of 13 lb are $244, so "Fills 5 of the 6 weeks, $293" on Forecast is not quite right.

**Too hot:** the planner's library (`js/library.js`, "blackout") leaves out radish June 15 to August 20, turnips June 20 to August 20 and lettuce July 15 to August 20. It has none for the other six. A week of a hole with four days or more in that gap is a quiet white piece, and is not counted. Radish comes from 16 weeks to 6, turnips from 17 to 9. Still 5 of 9 crops stop. Lettuce is picked all through, so it has no such piece.

**Radish, small:** six sowings outside the heat, 6 empty weeks to 0, 265 lb. The three in fall follow radish in the same bed: amber edge and words.

**Beans:** shown as an offer only. Not answered by him, nothing moved.

## Real, example, mine
- **Real:** the crop rows, prices and season totals (Forecast, December 23); beds, sowings, days and pounds (round 11's solver and the plan of December 21). `node data.cjs` works them out and writes `succ-data.js`.
- **Examples:** 8 lb of radish wanted a week; kitchens asking 13 lb of carrots and 6 lb of beans (from Forecast's drawing).
- **Mine:** thin is under 75% of the line, too much is over 160% (rounds 11 and 13 used 80%). Tall bars are cut at three times the line, with a white slash; the figure stands over them.
- Dollars are pounds times price. No labor, no seed, and no promise that anyone buys them.

## Weak
- **The first sowing shown is not the best one.** It agrees with Forecast; two sowings of 20 ft fill the sixth week. The page does not say so by itself.
- Radish after radish could be avoided in fall with South 10 and Ext North 3. The page names them; it has no key that spreads the sowings.
- His own carrot beds of one day and garden share a line, so four beds look like one.
- **The farm is one press away,** and he often starts from beds. Round 13 is still better at that.
- The weeks with too much are shown, but have no key that thins them.
- On the phone the first and last pick are not seen; the key would be More.
- Seed on hand is not in the data. Flowers, More, and Add a crop are not drawn.

## Parts missed (in `lib.js`)
`strip` with holes and numbers, `bars` against a line, `lanes` (sowings in beds over time), a labeled stepper (`ctl`), before and after (`chg`).
