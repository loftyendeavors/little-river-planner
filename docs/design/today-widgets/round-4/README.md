# Today and its widgets, round 4: the work, and the farm beside it (December 24, 2026)
Drawn, not kept. Look at `board.webp` (or `.png`). The Map's look is being decided elsewhere, so the map widget is a stand-in.

## His words
"need more attention and refinement but the concept is sound"; "improving need more iterations of improvement"; "not back to the drawing board but serious improvement"; "I like this concept, should probably go hand in hand with scout, polish more".

**What failed in round 3, read from those words and his ratings:** one huge picture a job (watch, seed packet, cucumber) where he wants data; the list hidden in a drawer; Scout an extra line at the foot. In round 1, his sound concept, every widget had its own layout and only one and a half fit on his screen.

## What changed
- **Back to the kept page.** The calendar bar and the day's list stay. One grid of four columns: work in two, farm in two. Three widgets show whole on his screen; seven more go on below in all four columns, so "Whole farm" is not needed.
- **Every widget is built alike:** name, one line that says it, its picture, and at the foot what to do with its key. Two heights only (268 and 548), padding 16, keys 48. The map ends in rows to press instead.
- **Orange only where something is wrong; a solid green key only there** (Scout's Start aside). The others have a pale key.
- **From his ratings:** the dial with the suggestion on its ring (5), numbers tied to a list (5), work leads (5); a bar a crop, the driest zone by day, benches from above, projected revenue by itself (4). One dial on the page.
- **Scout:** a white line over the list. She offers (Silence, Not now, Start). When a key gives her work, the line says what she is doing, with Stop; the steps show only when pressed. Then Undo. No progress bar. Silenced, she waits in the bar; alarms and a failed save must still show.
- **A widget pressed** grows over both farm columns; the list stays.
- **Arranging:** drag, or Earlier and Later; Small or Tall; ×; Add says what each would tell him today.
- **Phone:** the work, then "To decide" and "The farm this week", one line a widget, the first one open.

## Changed on kept things, to be told
- The row of day totals (265 heads, 294 plants, 4 sheets) is folded away: the list's rows and headings say them.
- The dial has colored ends again (put back by the main chat; one green is a rule for the Map's beds). Blue is the cold side and orange the hot one. On the dial he gave a 5 it was the other way round: orange where the heat comes on, blue where the vents open. Told him.
- The list's columns are narrower (406 px). Its small letters went from 14 to 15.

## Real and examples
- **His plan** (from round 1's `data.js`): jobs, forecast for the week, seed, trays on the benches, open beds, gaps, projected revenue, 8 of 47 prices confirmed.
- **Examples:** all temperatures, the hourly lines and 84° with the doors open, weather, water, what is picked or late, Harbor Café's order, the walk's finds, the lines under Add.
- **Not worked out by the planner yet:** what open doors do to a house's peak, and how to split a catch-up over days. Both need a rule before a build. That House B's doors are opened by hand is assumed.

## Weak
- On a light day the ground under the list is empty; on a heavy one the list pushes the lower widgets down. Only July 8 is drawn: not April, winter, an alarm or a small farm.
- "4 places need you" repeats what the widgets beside it say.
- Arranging on the phone, and the tall Picking and Water, are not drawn.
- Letters on the laptop page: 30, 20, 16, 15, 13 and the dial's 64. The phone's kept list still has 14 and 19.

## Open for him
On the phone: one line a widget with the first open (recommended), or every widget open, about four screens long?

## Draw it again
`python3 pic.py 1.3` writes `board.png` and `board.webp` and lists what spills or is cut. `widgets.js` the widgets and Scout's line, `board.js` the pages, `today.css` the look, `pics/` round 3's pictures. The frame and figures are read from `../round-1`, which must stay.
