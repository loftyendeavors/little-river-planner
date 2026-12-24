# Houses & Fields, round 3: the clocks, what comes on when, feed and tanks

December 24, 2026. Drawn, **not kept**. Nothing built, no greenhouse tool used, no live page opened. It starts from `../round-2`; behavior not named here is still round 2's.

| Board | Files |
|---|---|
| The clocks | `clocks.webp`, `.png` |
| What comes on when | `air.webp`, `.png` |
| Feed and tanks | `feed.webp`, `.png` |

## His words, and what was done
| He said | Now |
|---|---|
| Clocks: "M5, T8 need clarificaiton or to be replaced with something easier to understand... its not obvious how to use it" | "Mon 5" to "Sun 11", today on green. Minutes instead of ticks, no legend. What ran is plain text, a day to come is a key, and every garden has Water now |
| What comes on when: "better buttons / smybols for equipment, polish on chart and graph, cocneptually decent" | A symbol for each machine, keys of 48, one grid by hours and degrees, the roof vent's steps drawn as how far it opens, the change shown before and after |
| Feed: "This looks good, just make sure its easy as hell to use" | The weight is the largest thing, right under the gallons that make it; one press a tank |
| Idea 23, a needle and its good range: 4 | The kept dial with the held range on its rim, only on the phone where one figure is set. On the laptop the scale says it already, so there is no dial |
| Idea 29, set the gallons, the recipe follows: 4 | Minus, plus, or type the figure; the weights change at once. The phone's own keyboard opens: he turned down a number pad of ours |

## How the pages work
- **Clocks.** Water now opens the garden's row: minutes, Start, and the × to go back. A day to come pressed: other minutes, Skip, Save for that day or for every day. One row is open at a time. After: the row says "Watering, 14 of 20 min left" with Stop.
- **The clock that is off** leads. Today says "Not known", never missed. What waits for it stands on its garden with Cancel. Water now is not offered there.
- **Water never goes over a garden's longest run.** The row says the figure; plus stops there. Saturday's extra water is asked for behind "More water on Saturday?", because an extra run always asks.
- **What comes on when.** Colors are the dial's: blue cold, green held, orange hot. Round 2 had them the other way round.
- **The vent step** stands beside the scale and says where the roof is fully open. At 5° it turns orange: 101°, after the 98° alarm. A larger step also moves the start from 80° to 81°, because one step size sets both.
- **Feed.** Either tank can be filled first: the page makes no rule about order. Scout's question about potassium no longer stands in the recipe, so the fill does not wait for it. The three keys at the top right are one, "Recipes and stock".

## Symbols
`equipment.js`: heater, backup heater, boiler, roof vent, louvers, exhaust fan, drying, alarm, rain or wind, water clock. 40 x 40, in the line of the crop icons in `../../map-look/round-4/step-1-round-4/icons.js`; the line grows heavier when small so that they read at 24 px.

## Real
- The four clocks and their gardens; the nine Dosatrons, their products, 20 gallons, 1:200.
- The weights, worked out in `feed.js`: 1 lb a gallon of calcium nitrate and of 4-18-38, 0.625 of Epsom salt, 19.6 lb of 17-5-17 to 20 gallons. So 17.6 gal is 17.6 lb, 15 gal is 15 lb; 8.4 gal is 8.4 and 5.25 lb; 14 gal of 17-5-17 is 13.7 lb.
- House A's air, July 6 to 8, 2026, the 39 damp hours, the nights and $20 (round 2). After 8 am it is hindsight.
- The hours the vents stand open are worked out in `air.js` from that line, to the quarter hour: 5 h 45 min at 78°, 4 h 15 min at 80°.

## Examples
Minutes, finishing times, which garden is dry, the longest run, clock 205 being off, all set points and alarms, the glass house's whole day and what its roof vents do in rain, tank levels, dates, the sap test and its 1.25 lb, 56 lb for Thu 15.

## Weak, or needs a rule
- **The line at 80° is an estimate,** the same as on the Autopilot board (`../round-4-autopilot`): 2° warmer wherever the old vents would have stood open, reached slowly, lost again within the hour. The first picture sent on December 24 held the air the same and said 2 h 30 min. The planner needs a forecast before it may say either.
- **The clocks show the same minutes seven times** in a steady week. A changed or skipped day stands out.
- Three rungs stand close together on the laptop's scale (98°, the vent step, 80°). With the alarm much lower they would touch and have to move apart.
- The Day and Night key is drawn, the Night side is not.
- Minus and plus move the gallons by 1; that step is a guess. The figure starts at a full tank.
- On the phone the vent step pressed is not drawn; it follows the louvers' page, with the warning.
- "Close up for wind" is round 2's, not redrawn.

## Draw it again
`flock /tmp/chrome.lock python3 pic.py clocks` (or `air`, `feed`) writes the PNG and WebP and lists what is cut or too small. `common.js` and `look.css` hold the frame, `<name>.js` and `<name>.css` the page. Shared parts are read from `../round-1` and `../round-2`, which must stay.
