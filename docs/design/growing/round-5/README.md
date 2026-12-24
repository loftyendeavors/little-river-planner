# Growing, round 5: What comes on when, and Autopilot

December 24, 2026. Drawn, **not kept**. Nothing built; no controller, clock or live page touched.
Boards: `air.webp`, `autopilot.webp`. `house.js` holds the one chart both pages use.

## His words
- **Air:** "dont love this iteration, please make this look better. previous may have been better." On round 2: "visual polish on this, better buttons / smybols for equipment, polish on chart and graph, cocneptually decent but needs work".
- **Autopilot:** "polish again". On round 2: "This looks good but needs to be enhance, fleshed out more."

## Started from, and why
- **Air: round 2.** One large chart, the vent's steps in it as stronger blue, the heater in orange. Round 3 shrank the chart, turned the colors round and put a second scale beside it. Taken from round 3: the symbols, the bars before and after, the vent step beside the figures.
- **Autopilot: round 4's arrangement** (one open, the rest one line each) with round 2's idea and the chart from Air.
- **Two arrangements of Air were drawn.** The other had the chart over the whole width with weather and damp air under it. It lost: about 330 px high, the keys at 98°, the vent step and 80° touched. Autopilot was drawn in one arrangement only.

## What changed
| Air | Autopilot |
|---|---|
| The night comes first, 6 pm to 6 pm, so the chart ends in the day and each figure is level with the edge it moves. In round 2 the edge beside the keys was the night's | Same chart, same colors, closer: the day with the change and without it |
| Stronger blues; the hours the vents stand open are filled | His limits are a green bar on the chart's own height |
| Alarms are lines through the chart; the backup heater has its own band | Three figures, before and after |
| 78° and 80° as two bars on the hours: 5 h 45 min, 4 h 15 min | Last night: what it said, what it was |
| A step of 5°: the band where the alarm rings before the roof is open | Limits page: green frames the edges can't leave, keys level with them |
| Glass house: each machine's day as a bar | When it stops: on the page, and an alarm and storms on the phone |

## Real
House A's air, July 6 to 8, 2026; 39 damp hours; nights and $20 (2026 record). 85° and 60° are the crop guide's for tomatoes. Worked out in `house.js`: 82.2° and 84.2° at the most, 77.3° and 78.1° on average from 6 to 6, the hours open.

## Made up, or an estimate
- The line at 80° (up to 2° warmer, as in rounds 3 and 4). After 8 am it is hindsight.
- All settings, the glass house's day, the suggestions, what Autopilot "said", gas, the alarm, the storms and the 63° it would go to.

## Weak
- The planner has no forecast of a house's air yet and keeps no record of what it expected of a night. Both pages lean on them.
- The night side of "By day, By night" is not drawn. On a house with limits closer than 4° the keys on the limits page would touch.
- The alarm and "Your phone tells you" pages leave their lower half empty.
- "It stops and tells you" stands on today's page, but means more once Autopilot may send by itself.
- "Why?" pressed, water pressed, the recipe pressed, no contact and handing over a house are still round 4's drawings.

## Parts missed (written in `house.js`)
`air` (the chart with night and day, vents' steps, limits), `pill`, `bars`, `stepA` (minus and plus at 20 px; the part's are small letters), `eqx` (feed tank, no contact), `old` (a page cut from an old board). The class `ch` on a row clashes with the card head's.

## Draw it again
`flock /tmp/chrome.lock python3 docs/design/parts/draw.py docs/design/growing/round-5/air.js 1.12` (or `autopilot.js`).
