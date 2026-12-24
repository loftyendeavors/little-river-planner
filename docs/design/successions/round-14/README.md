# Successions, round 14: every crop, and where it stops (December 24, 2026)

**Drawn, not kept. Build nothing from here.** `successions.webp`; drawn from `../../parts/`, says `clean`.

**His words:** "Change", "keep thinking about this" (round 13). Before: "slight progress in the right direction" (12), "hard no" (11), "all seems unclear and half baked" (9). On the round: "simple, graphical, intuitive, smooth, lots of clear data with actionable insights."

## The idea
Rounds 9 to 13 began with one crop and an empty question. This one begins with the answer his plan already gives: nine crops, week by week, holes in orange. A crop opens in its place, on the same weeks: pounds against the line he wants, and straight under them each sowing in the bed it takes. He changes one of four numbers; the green key adds the sowings.

## Three ways thought of
| Way | Result |
|---|---|
| **1. All crops on one set of weeks, one opened in place** | **Kept.** When, how much and which bed are read down one column of weeks |
| 2. A wave of pounds to drag, the farm under it (`other-way.webp`) | Drawn whole, lost. Smooth hills invent pounds between the days, sowing days don't stand on their dates, and the beds lose their time. The other crops' holes are on another scale |
| 3. The farm first, press beds | Not drawn again: it is round 13. Kept from it: the weeks over the sowings, and pressing a bed to swap it |

Started from round 13's weeks and the season strip of `forecast-crops/round-3`.

## What the figures say
| Radish, 20 ft each | Beds | Sowings | A week | Season |
|---|---|---|---|---|
| Now | | 11 | none for 16 weeks | 188 lb, $940 |
| Every 7 days | 6 | 17 | 13 lb | 405 lb, $2,024 |
| **Every 10 days** | 4 | 12 | 9 lb | 341 lb, $1,705 |
| Every 14 days | 3 | 9 | 5 to 8 lb, 8 weeks thin | 303 lb, $1,514 |

One sowing is picked for 10 days, so 10 days apart leaves no hole. The planner's 21 days to the first pick is Donato's, all season.

**Beans:** shown as an offer only. Not answered by him, nothing moved.

## Real, example, mine
- **Real:** the crop rows, prices and season totals (Forecast, December 23); beds, sowings, days and pounds (round 11's solver and the plan of December 21). `node data.cjs` works them out and writes `succ-data.js`.
- **Examples:** 8 lb of radish wanted a week; kitchens asking 6 lb of beans (from Forecast's drawing).
- **Mine:** thin is under 75% of the line, too much is over 160% (rounds 11 and 13 used 80%; the week of September 13 comes to 79%). Tall bars are cut at three times the line, with a white slash; the figure stands over them.
- Dollars are pounds times price. No labor, no seed, and no promise that anyone buys them.

## Weak
- **Summer radish may be a hole he wants.** Heat makes it bolt or turn hot; the planner does not know that. There is no "on purpose" key on the page yet.
- **Radish follows radish** three times in each bed. The page does not warn of it.
- **The farm is one press away,** and he often starts from beds. Round 13 is still better at that.
- The five weeks with too much are shown, but have no key that thins them.
- On the phone the sowing dates and the first and last pick are not seen; the key would be More.
- Seed on hand is not in the data. Flowers, More, and Add a crop are not drawn.

## Parts missed (in `lib.js`)
`strip` with holes and numbers, `bars` against a line, `lanes` (sowings in beds over time), a labeled stepper (`ctl`), before and after (`chg`).
