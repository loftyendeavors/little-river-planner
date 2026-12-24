# Print-outs, round 4: the Field sheet

December 23, 2026. Design only, waiting for his word. The other sheets are approved.

His words: "putting too much on one page maybe?", "less on one page, a much simpler table" (tonight); "Row spacing more prominent for field print outs" (11:38 pm, on the first board of this round).

| File | What it is |
|---|---|
| `print-r4-1-field.png` | Round 3 beside the new page one, the planting pages, color |
| `print-r4-2-days.png` | Light, normal and fullest days, towers off |
| `print-r4-sheets.pdf` | 16 pages to print: Field June 15, March 29, May 11, September 30, then Sow, Nursery, Stakes, Pick and pack, Week |
| `field.js` | The Field sheet. `sheets.js` holds the other sheets, unchanged; `sheets.css` the type and boxes |
| `gather.py <app folder> <days>` | One day of a plan, by the planner's own functions, to `data/field-DAY.json` |
| `build.py`, `board.py` | The PDF; the boards (need the page pictures) |

## What changed
- **Page one:** only the gardens with work, level, their beds in the rows and directions they have on the farm. The black number is the bed's own number, on the drawing and in the list; the job numbers of round 3 are gone.
- **The list:** Garden, Bed, Job, Amount, Done. One row a bed, a garden named once, boxes 21 points. The job is 18.5 points, its spacing 13.5 bold, nothing in a row under 12.5. Amount leaves when no row has one.
- **Own page:** a bed with several varieties, and towers with several varieties. Page one says "page 2". Towers with one variety stay one row.
- **Spacing:** second after the variety, and drawn on the bed: rows at their real distance, a measure between rows and between two plants.
- **A line to write on** where the plan has no figure, or where its rows would not fit the bed.
- More beds than page one holds go on, and its foot says how many.
- Only the boxes grew on Sow, Nursery, Pick and pack, slips and Week, with the varieties on Pick (12 pt) and the slips' lines (12 pt).

## Off the Field sheet
Gardens without work; planted or open; the next crop after a pull-out; tray and sowing day of a single variety (Nursery has the job, the stake has the day); "Keep picking" (Pick and pack has it); Crew.

## Real, changed, made up
- His plan of December 21 (`successions/round-11/core.json`): all Field days but May 19, which is the made-up farm, as are the other sheets and the kitchens.
- His plan counts 42 plants a tower. The lead says 44 ports: the sheets say 44 (`ports` in `build.py`).
- Crop names are turned into plain words ("Tomato (Cherry)" to cherry tomatoes): a rule the build needs.
- **14 of 120 bed plantings have rows that do not fit their bed:** 9 tomatoes, 2 rows 48 in apart in 42 in beds (Front Field South and glass house gardens); bok choy, 5 rows 12 in apart in 42 in; turnips (2) and kale (2), whose outer rows would stand on the bed's edges. The sheet leaves a line.
- House A bed 1 has cherry tomatoes at 48 in between rows and grape tomatoes at 20 in, in one bed. Drawn as the plan has it.
- The plan holds no distance from the bed's edge: not drawn. Dahlias are "seeds" because the plan sows them.

## Features off
| Off | What goes | What closes up |
|---|---|---|
| Towers | The row of towers, their rows, their page | The gardens grow, notes gain lines |
| Crates | Crate gardens and their rows | The same. Tried on the made-up farm; his plan file has no crates |

## Outside
| Example | Took | Where |
|---|---|---|
| [RapidRead checklists](https://d.ucsd.edu/srk/papers/2014/RapidReadPervasiveHealth2014.pdf) | The thing bold, its figures beside it, few items at a time | The list |
| [Rally road book](https://donbarrow.co.uk/tulip-road-book-software-demo-download/) | Every action the same row, whatever it is | The list's columns |

Only these two were looked at; other pages did not load.

## Not done
A real printer. In beds of 80 ft and more the plants stand too close to draw the measure between two; the words say it. The towers are to be swapped for the ones redrawn from his photos (`kit/farmlook/TOWERS.md`), which was not there yet.
