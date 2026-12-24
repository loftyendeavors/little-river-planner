# Print-outs, round 4: the Field sheet

December 23, 2026. Design only, waiting for his word. The other sheets are approved.

His words: "putting too much on one page maybe?", "less on one page, a much simpler table" (tonight); "Row spacing more prominent for field print outs" (11:38 pm, on the first board of this round). The lead, after both boards: spacing in its own column, beds with the same job in one row.

| File | What it is |
|---|---|
| `print-r4-1-field.png` | Round 3 beside the new page one, the planting pages, color |
| `print-r4-2-days.png` | Light, normal and fullest days, towers off |
| `print-r4-sheets.pdf` | Pages to print: Field June 15, March 29, May 11, November 1, September 30, then Sow, Nursery, Stakes, Pick and pack, Week |
| `field.js` | The Field sheet. `sheets.js` holds the other sheets, unchanged but for how few note lines may stand; `sheets.css` the type and boxes |
| `gather.py <app folder> <days>` | One day of a plan, by the planner's own functions, to `data/field-DAY.json` |
| `build.py`, `board.py` | The PDF; the boards (need the page pictures) |

## What changed
- **Page one:** only the gardens with work, level, their beds in the rows and directions they have on the farm. The black number is the bed's own number, on the drawing and in the list; the job numbers of round 3 are gone.
- **The list:** Bed, Rows, Job, Done. "4 × 12 in" (four rows, 12 inches apart) stands in its own column at 20 points, "plants 10 in" under it at 13.5; the variety is 18, the job and amount under it 13. The Rows column goes on a day without planting or sowing.
- **Beds that share a job share a row** and one box: always where nothing is measured, and in planting where variety, spacing and amount are the same ("30 plants each"). November 1 went from 19 rows to 8, on one page; May 11 from 14 to 9.
- **Own page:** a bed with several varieties, and towers with several varieties. Page one says "page 2". Towers with one variety stay one row.
- **Spacing:** second after the variety, and drawn on the bed: rows at their real distance, a measure between rows and between two plants.
- **A line to write on** where the plan has no figure, or where its rows would not fit the bed.
- More beds than page one holds go on, and its foot says how many.
- Only the boxes grew on Sow, Nursery, Pick and pack, slips and Week, with the varieties on Pick (12 pt) and the slips' lines (11.5 pt).

## Off the Field sheet
Gardens without work; planted or open; the next crop after a pull-out; tray and sowing day of a single variety (Nursery has the job, the stake has the day); "Keep picking" (Pick and pack has it); Crew.

## Real, changed, made up
- His plan of December 21 (`successions/round-11/core.json`): all Field days but May 19, which is the made-up farm, as are the other sheets and the kitchens.
- His plan counts 42 plants a tower. The lead says 44 ports: the sheets say 44 (`ports` in `build.py`).
- Crop names are turned into plain words ("Tomato (Cherry)" to cherry tomatoes): a rule the build needs.
- **14 of 120 bed plantings have rows that do not fit their bed.** The sheet leaves a line to write on:

| Garden, beds | Crop | Goes in | The planner's rows | Bed width |
|---|---|---|---|---|
| Front Field South 5, 7, 8 | Tomatoes | May 1 | 2 rows, 48 in | 42 in |
| Front Field South 11, 12 | Cherry tomatoes | May 1 | 2 rows, 48 in | 42 in |
| Front Field South 2, 3 | Tomatoes (Contessa) | May 11 | 2 rows, 48 in | 42 in |
| Glass GH Garden South 1 | Cherry tomatoes, 2 varieties | May 11 | 2 rows, 48 in | 42 in |
| Front Field North 6 | Bok choy | Sep 13 | 5 rows, 12 in | 42 in |
| Cuke Tunnel 2 | Turnips, twice | Apr 6, Sep 23 | 5 rows, 12 in | 48 in: rows on both edges |
| Berry Patch 2, 3 | Kale | Apr 6, Aug 3 | 3 rows, 18 in | 36 in: rows on both edges |

- He set 20 in by hand on Front Field South 1 and 4, beside beds that still carry the crop's 48: likely the figure for all of them, his to say.
- `gather.py` reads each bed's own spacing. The first two boards of the evening read the crop's usual one, which was wrong for House A 1 (12 in, not 48 and 20) and Front Field South 1.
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
