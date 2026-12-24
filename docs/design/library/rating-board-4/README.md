# Board 4: the Map

December 23, 2026, evening. **A drawing. He has not rated it, so build nothing from here.** Laptop first, then the phone.

**His words.** What on the Map most needs to get better? All four (7:50 pm): "Crop names, hard to read", the look of the beds, finding open ground, placing and moving crops. Settled before and kept: the card floats over the map; it opens centered on Whole season; the colors menu sits on the date strip; names lie in the beds, call-outs only where crowded or too short; the variety where neighbors grow one crop; opaque, with depth; a color for each crop, darker when picking. Turned down before and not drawn again: map names by zoom, the quiet gray map (2), gardens as blocks (1), tags such as "Tomatoes · 5". A small map with numbers tied to a list got a 5.

| Picture | What is on it |
|---|---|
| `map-1-beds-and-names.webp` | Three ways to draw a bed; the whole farm before and after, then at true size; the colors menu; the farm on one date |
| `map-2-working-on-it.webp` | Close in on July 8 with the card open; open ground; planting a crop; moving one |
| `map-3-phone.webp` | The phone: the farm, a garden, a bed pressed, open ground |

**Recommended: B, one planting, one name.** Neighboring beds of one crop close up into one planting, and its name is written once, as large as the planting allows. A line still marks each bed, and each bed is still pressed by itself. A (rows of plants) turns to dots at the size of the whole farm. C (light beds, dark names) reads well but says "Tomatoes" five times, and its colors go faint.

## What the page shows and does today

Listed from the running planner (build 0.494), and where each thing stands in the drawing.

| Today | In the drawing |
|---|---|
| Crop library: search, My crops / All crops / To place, color, photo, count, varieties under a crop, hide | The same, at the left |
| Hint at its foot ("Drag a crop onto a bed. Or click it, then a bed.", Shift to plant more) | Behind "?" |
| Edit layout, +, −, Fit farm, Photo, Labels (Off, Names, Names and call-outs), "?" | The same, in one block at the right |
| Color groups with counts, press one to see it alone; Key; Dim photo | The block under it. "Growing, picking, turning over" stand on the map when it shows a date |
| Date with calendar, arrows, week; Whole season / On this date / Projected revenue / In use; Year; Print for the crew; Play season; Season… | One strip. Year, revenue and In use are not drawn again: they take the new beds and names |
| The year's curve, frosts, peak week | The same strip |
| Scale bar | On the map |
| Press a bed: the card. Press a garden's name: close in. Double press, wheel, drag, Space, arrow keys, Escape | Unchanged |
| Point at a bed: what it grows all year | Unchanged, not drawn |
| Drag to plant, move, copy (Alt), trade; drop on a taken bed to split or replace; pull a planting's ends | Unchanged. New beside it: a press does the same (Plant here, Move it, Copy it) |
| "Planting…, 10 whole beds fit, 2 have partial room", Beds (12), Done | The block at the right, no longer over the map |
| Loose ends, search, undo, redo, Saved, Scout | The header. "Farm planner 2027" and the build number are not drawn |

On the phone, Year, Play season, Print, Season, Labels, Photo and Edit layout are not drawn. Editing the layout stays on the computer; the rest would go behind the date and "On this date".

## Looked at, outside farming

Links only. Taken: ideas, no artwork.

| Example | Taken | Where it stands |
|---|---|---|
| [National Park Service, Harpers Ferry Lower Town](https://npmaps.com/wp-content/uploads/harpers-ferry-downtown-map.jpg) | Place names are lettering straight on the land; a box only for the one place to start; the crowded street keyed to a list | Garden names without tags; names beside short beds; the crate list |
| [New York subway diagram](https://commons.wikimedia.org/wiki/File:NYC_subway-4D.svg) | Lines that run together are one bundle; a district is named once, large, behind them | One planting, one name |
| [National Park Service, National Mall](https://npmaps.com/wp-content/uploads/national-mall-map.jpg) | Pale ground, full color only for what matters | Woods lifted a little, beds in full color; everything planted steps back when looking for open ground |
| [Visitor map of Kew Gardens, Mike Hall and Agenda](https://www.behance.net/gallery/121704589/Visitor-maps-for-Kew-Gardens-and-Wakehurst) | Rich green ground can stay if the labels are few. Its many colored tags are what not to do | The ground keeps its color |
| [SeatGeek's seating charts](https://chairnerd.seatgeek.com/seating-map-enhancements/) | Seats stay plain; only what is for sale is lit | Beds that fit, white with a green edge |
| [AeroLOPA, Delta A350](https://www.aerolopa.com/dl-359) | Cabins counted at the side, in the map's own colors | The blocks at the right |
| [Apple Maps, the 2021 city maps](https://www.apple.com/newsroom/2021/09/apple-maps-introduces-new-ways-to-explore-major-cities-in-3d/) | Soft shadows give depth without glass; one card names the thing pressed | Beds on soil; the plate for the bed pressed |
| [Felt, how to design a beautiful map](https://felt.com/blog/how-to-design-a-beautiful-map) | Front, middle and back: decide what stands in each | Beds, then names, then ground |

Not seen: a city-building game (Civilization's page refused the browser) and Piet Oudolf's planting plans (only the head of the page was seen).

## What is real, what is made up

- **Real:** the ground (`rating-board-2/pictures/base.webp`), every bed's place and size, 124 plantings of the field gardens, houses and tunnel with their days, plants, pounds and dollars (read December 22 for the phone layout), towers and crates (read December 23 for the Timeline), the variety photos, the 422 plantings on the map.
- **Before** is not a drawing: the planner itself, run on a copy of his plan put together from those readings (`source/mkplan.py`). The card is the kept one (branch `crop-card-build`), run on the same copy.
- **Answered by the planner on that copy:** openings, where carrots fit on July 8 and until when a bed is taken, what a move would trade, what fits Front Field Extension, the counts by color, peak 88%. The live plan was not opened, so a change since then is not in it.
- **Estimated:** where the 32 towers stand (between the two houses, from the Scout film), how the 154 crates are laid out, and which crates hold which crop. The copy counts crate plantings by batch: "Before" says 334 plantings, his plan 422.
- **Changed for the drawing:** the ground is enlarged three times and its darks are lifted (`ground.py`). Beds are drawn up to a third wider than true so a name has room; their length is true, except Dahlia Garden's, a little longer. In Whole season a bed's crops share its length by their days, rounded.
- Today's date on the page, July 8, 2027, is chosen. Nothing on the boards is late or in trouble.

## What to know before building

- Crop names at Fit farm are set at 8 today, and at 10 to 20 here. The gain is half room (the farm is a fifth larger) and half the joining.
- His crop colors hold many dark reds and browns (tomatoes, cherry, pepper, grape, carrots). The names now tell them apart, but light tomatoes and full-colored carrots stand close. New hues were not drawn: his colors are his to change.
- Joining looks at crop, garden and neighborhood on the day shown, so it moves with the date. A bed of several crops or shared rows does not join.
- `claude/map-polish-brainstorm-2026-12-17.md` in the claude.ai project could not be opened from here. What the task said of it was used.

## To make one again

`python3 pic.py look 1.35` (also `jobs 1.3`, `phone 1.35`) writes the picture and lists what spills. `farm.js` holds the farm, `map.js` draws it, `parts.js` the page round it. `source/` made `farm.js` and `before/`: `mkplan.py` builds the copy of the plan from the data inside the phone layout's round 1 page, `app.py` runs the planner on it, `dump.py` asks it, `shots.py` and `cards.py` picture it. Their paths are the drawing session's own.
