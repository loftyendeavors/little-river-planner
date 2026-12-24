# Autopilot, round 4: can he trust it at 5 in the morning

December 24, 2026. Drawn, **not kept**. Nothing built, no greenhouse tool used, no live page opened. It starts from `../round-2/houses-r2-1-autopilot.png`, which he kept; frame, symbols and colors are `../round-3`'s.

Board: `autopilot.webp`, `autopilot.png`.

## His words
"This looks good but needs to be enhance, fleshed out more." Decided since: his phone tells him each time Autopilot changes heat by itself; a house setting pressed without signal asks again after an hour. "Autopilot's line" got 1 and "Last night in steps" 2, so neither is here.

## What changed
| Was | Now |
|---|---|
| Four suggestions, eight keys | One open with its two keys, the rest one line each. The × on a line refuses it in one press; Undo follows |
| A suggestion was a sentence | The house's day with it and without it, and three figures |
| Why stood under every one | Behind "Why?", one sentence, in Scout's voice |
| What it did was a log | What it said the night would be, beside what the night was. Take it back is one press |
| "Change the limits" | Lowest and highest beside each house; the house pressed shows limits and steering |
| Autopilot drawn as if it ran | The page is today's: Suggest and Hold. What needs sending by itself is marked "Later" |
| Nothing said when it can't work | It stops and says so: an alarm, no contact, days of storms |

## Balance and Speed
Read from `js/housecontrols.js` and `js/climateboard.js`; the meaning is clear, so they are drawn.
- **Balance**, 3 steps to leaf, 3 to fruit: moves the day only, 3° a step for tomatoes. Peppers have no day step, so they have no Balance ("steer by fruit left on").
- **Speed**, 2 steps cooler, 2 warmer: day and night together, 1° a step.
- The walk asks for one step to fruit. Its vents go up 2°, not 3°, as in rounds 2 and 3: an example. The build must say the degrees that really move.

## Real
- House A's air, July 6 to 8, 2026: 64.4° at 4 am, 82.2° at the most. House B 66.1° and House A 71.5° as the lowest of the other two nights named.
- 85° is the crop guide's day ceiling for tomatoes, 60° its floor with flowers. Night limits as in round 2; vents 68° to 83° from the rule in `limits()` with vents 4° over the set point; 3° a day.
- Backup at 40°. No contact counts after 30 minutes (`houses.js`). Gas: 1.5 therms an hour at $1.977, so 1 h 20 min is $4.
- 189 to 203 ppm and 1.25 lb, from round 2.

## Examples
Every suggestion and its date, what it "said", the heater's hours, the days without water, clock 205, the alarm, the lost contact, the storms.

## Weak, or needs a rule
- **The line at 80° is an estimate made here:** 2° warmer wherever the old vents would have been open, reached slowly, lost again within the hour. So the vents stand open 4 h 15 min. Round 3's board says 2 h 30 min because it held the air the same; this one is nearer, and that board has to follow. After 8 am it is hindsight: the planner needs a forecast that beats "same as yesterday" before it may draw this.
- **"It said" needs a new record:** the planner does not keep what it expected of a night.
- Stopping before storms is my proposal, and the question on the board. How many days, and how sure the forecast must be, is open.
- 84° leaves 1° under "too warm". A hotter day than the forecast crosses it.
- "Take it over" sets the house to Hold in the drawing's sense; the word may need to be Hold.
- On the phone, vents and Balance follow the same page further down; not drawn. House A's extra water opens like the other water; not drawn.

## Draw it again
`flock /tmp/chrome.lock python3 pic.py autopilot`. It reads `../round-1`, `../round-2` and `../round-3`, which must stay.
