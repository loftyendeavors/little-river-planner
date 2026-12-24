# Successions, round 13: press beds, and the weeks fill

December 24, 2026. **Drawn, not kept.** Look at `successions.webp` (or `.png`), then press it: `successions-press-it.html`, laptop and phone. One way, thought through; no second one was worth his time.

## His words it answers
"slight progress in the right direction" (round 12, way 3 is where this starts); "I almost start spatially by assigning beds"; "I often pick and make successions spatially using visible gaps in map"; "the interface and buttons and everything is quite confusing"; "not sure about the bar graphs, all seems unclear and half baked". Ideas 22 (the beds answer) and 20 (numbers tied to a list) got a 4.

**Why the earlier ones confused:** figures, bars, keys and a map stood beside each other and he had to work out the order.

## What he does, and what the page shows then
| He asks himself | The page shows |
|---|---|
| Which crop, how much, which weeks | One row: crop, minus, 7 lb a week, plus, the weeks |
| What is still missing | One box a week. Full is what he asked for |
| When do I sow the next one | One line: "Sow Jun 5, pick Aug 1 to 21", a week earlier, a week later |
| Which bed is free then, and what stood there | The whole farm, by strength of white. The reason in words only on the bed he points at |
| Does the picking go on | The box fills; a hole or too much is orange, with its figure |

**One rule carries it:** there is always one sowing in hand, the next one or the one he pressed. The white beds are where that sowing can go. So placing, moving and repairing are the same press.

## How it answers
1. **First press.** An open bed, then the crop; a week with nothing in Forecast; or the crop. All land here. A bed pressed first takes the first sowing if it fits.
2. **Beds.** White: fits. Dimmer: open, but the wrong size. Dimmest white: the same family stood there last. Faded with its crop: taken. The four are strengths, no marks.
3. **The day.** The latest sowing whose first picking comes when the last one ends.
4. **How much.** Under 80% of a week shows part full, under 30% before a later picking is a hole, from 140% the extra stands on top in orange. These three limits are mine.
5. **Take out, move, Scout.** Press a sowing (on its bed or under the weeks), then a white bed or Take it out. "Do the rest for me" is one press, Undo is one press.
6. **No bed open.** The open bed nearest in size, and the nearest earlier day with a bed that fits (up to four weeks).
7. **Done.** "Add 4 sowings", then seeds, trays and the first sowing in one line, with Undo. Nothing is in the plan before that key.
8. **Phone.** One garden at a time, its beds lying level, 48 px each. The figure on a garden's key is how many beds fit. There is no pointer, so pressing a taken bed says why.

## Layouts tried at true size
Weeks at the foot under the beds (as in round 12), and weeks on top with the sowing's line between them and the beds. **Weeks on top is kept:** it reads in the order he thinks, and the phone, where thumb and keys need the foot, is the same page. A third, the weeks standing down the side, was given up on arithmetic, not drawn: the beds would come to about 32 px apart instead of 44.

## Real, examples, mine
- **Real:** beds, plantings, days, pounds and heads, from round 11's solver file and his plan of December 21. `node check.cjs` prints them. Beans on May 15, June 5, June 26, July 17 and August 7 in 20 ft beds: 7.2 lb a week, July 11 to October 23.
- **Examples:** 7, 14 and 26 lb, 80 heads and 20 lb a week, and the first and last weeks. The seeds are one a place at 4 in. in three rows, as his May 15 bed is planned: 180 a bed.
- **Left out on the bean pages:** his three Pool Garden beds of beans, July 12, so those beds show open. The question at the foot and step 6 count them; a box on the page to press puts them in.
- **Only this year's plan is known.** "The same family" sees what stood there earlier in 2027, not in 2026.
- Lettuce counts field beds only, not towers.
- New sowings are his most used variety of the crop.
- The gardens are closer together than on his land, Pool Garden stands in one row and Extension upright. Berry Patch Small is left out (berries all year). The ground is plain because its look is not decided.

## Pressed through
`press-test.py`: 20 presses on the laptop (1707 and 1280 wide) and 23 on the phone, real clicks and taps, no errors. Beans for the whole summer: crop, four beds, Add: 6 presses, or 3 with Scout.

## Weak
- **The two dim whites are close to each other** on the sand; the words on the bed have to carry the difference.
- Small gardens (Hill, Berry, Glass, Dahlia, Shade) are drawn small on the laptop, so a bed that fits there is a thin target. On the phone they get full rows.
- A crop sown every few days, or three overlapping sowings, makes the numbers under the weeks small.
- A 35 ft bed can't be sown for 20 ft only. The planner can; the page should offer it.
- The phone can't change the first and last week yet. Choosing a variety, typing a crop's name, pulling a sowing with the pointer and seed on hand are not drawn. Six crops can be pressed.
- The board is 5800 px tall, over the 5000 asked for.

## Features off
Nursery off: no trays in the last line. Scout off: her key goes and nothing moves. Forecast off: one way in less.

## Files
`python3 pic.py` through `flock /tmp/chrome.lock` draws the board and writes the page. `logic.js` is the working out, `app.js` and `succ.css` the page, `board.js` and `board.css` the board, `page.py` puts it together, `farm.js` is made by `node data.cjs`. The bed is `../../map-look/round-4/step-1-round-9/bed.js`, unchanged; the frame comes from `../../today-widgets/`.
