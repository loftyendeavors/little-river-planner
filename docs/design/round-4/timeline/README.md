# Timeline
## The polish round, evening of December 24, 2026 (`first.webp`; draw with `flock /tmp/chrome.lock python3 shoot.py`)
- **Bar:** one shape, a straight line where picking starts, no pill inside a pill. Crop in strong letters, variety in plain ones. Colors calmer (`fam` in `plan.js`).
- **Open ground:** white, a thin line, a plain plus, from when. What fits and what it earns only in the card.
- **Dates:** months and their 15th on one line, today and the two frosts as tags on their own lines below.
- **On the phone** a name may run into the picking part, or stand behind the bar, so every crop has its name.
- Everything below is the round before; where it differs, this wins.

## The second round of December 24
Drawn, not kept. `timeline.png` (or `.webp`); `other-top.webp` is the arrangement not taken.

**His words.** 1:13 pm, on the last round: Change, "this looked better on last draw somehow". Earlier: "I love the function and density of information but needs to be streamlined"; "make these bars beautiful"; "the line near end of pills and lines between are odd and its not clear what you are indicating"; every other month shaded: "this is better, keep"; "I like having the option to see both"; "I kind of like existing revision of the timeline".

## Started from
`../../rating-board-3/round-3/tl4.webp` (his better one, `rating-board-6/timeline/pics/before.webp`). At one size it had clean bars, larger names, taller beds and the start of open ground in words. The newest had packed dates into the bars. From the newest: one garden alone, and What moved with numbers.

## What changed
- **Bars:** his colors, round ends and photo heads, 24 px high in a row of 30, names 15 px (32, 42 and 16 in one garden). A soft light on top, as on the Map's beds. Nothing is written in the picking part. A name keeps 12 px clear of it, or gets shorter. A crop cut in one go ends in a strong round.
- **The year starts in April,** as the season bars of Crops do, so every bar is about a third longer. January to March is a scroll to the left.
- **Open ground only where a crop can still finish.** The kept page showed green after every last picking; from October on almost nothing fits there. Now: white with a green ring and a plus, from when, how many crops fit, what the best one earns. 42 of 87 field beds have room, 7 of them all season. Bare track elsewhere.
- **Pressed,** it lists what fits with picking days, amount and dollars; the chosen crop stands in the bed at once; one green key plans it.
- **A bar pressed:** picking days beside it; the card has first and last picking, sowing, planting, the crop's weeks with the empty one in orange, and one row of keys: Put off, Other day, and in green the move that fills the empty week.
- **What moved:** three radish sowings spread the fall picking over six weeks instead of four, 27 lb in the fullest week instead of 37. Old place pale, same number on bed and list, Move all 3 or Keep as it is.
- **One row of keys.** Whole farm stands first in the row; in a garden the same place holds the large way back.
- **Clashes:** worked out over all 87 field beds, none is booked twice, so nothing is shown. A clash would be the orange tag `h` on the bed.

## Two tops tried
A: one row of keys, bars over the full width (taken). B: gardens as a list on the left, with their open beds counted. B finds a garden faster, but bars lose a sixth of their width and the page reads as two lists.

## Real and made up
Real: beds, crops, colors, days, pounds and dollars (his plan, read December 21 and 23). What fits, its days and dollars, and the radish weeks come from the solver of `successions/round-11` through `figures.cjs` (18 crops it knows; his own varieties; no crop after one of its family). Assumed: the onions a week sooner keep the same number of days; the solver has no onions. Production House B's opening has no crops counted, because the solver knows field beds only.

## Weak
- 18 beds on a screen, where the kept page showed about 17 in the same height; it had more only because it was drawn taller. Front Field South is a scroll away.
- "Up to $960" is by price and yield alone. It doesn't know if he can sell 480 strawflower stems.
- On the phone short bars show only the photo, and short openings only the plus.
- Days, Weeks, Sowing days, Crop library and Open ground pressed as a filter are not drawn. The kept page's date menu and three dots are left out: check what they hold before building.

## Color and parts
The hues in `plan.js` are the plan's own, kept on this page only. They are not in the parts, and the checker doesn't see them because they sit in a figures file. Missing in the parts: the timeline bar and its open pill (`BAR`, `OPEN`, `TL` in `bars.js`), a "was and now" column chart, a photo row 60 px high with a gray line under the name.

## Draw it again
`node figures.cjs` writes `figures.js`. Then `flock /tmp/chrome.lock python3 docs/design/parts/draw.py <this folder>/timeline.js 1.08`.
