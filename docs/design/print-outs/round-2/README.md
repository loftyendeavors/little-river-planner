# Print-outs, round 2

December 23 to 24, 2026. Design only: nothing in the planner changes. Round 1 (`../round-1/`) holds the list of every sheet, what each is for, the Print key, the features table and the faults found; all of that stands.

His word on round 1, 9:37 pm: "print sheet great in concept, needs refining to make it more attractive". So the ideas, facts and page counts stay, and this round is about looks.

| File | What it is |
|---|---|
| `print-sheets-sample.pdf` | Eight letter pages, black. Print at 100% |
| `print-sheets-color.pdf` | The same eight pages for the Brother color laser |
| `print-r2-1-nursery.png` | Nursery sheets before and after, in color, the two characters, close up |
| `print-r2-2-others.png` | Field, Pick and pack, Week |
| `sheets.js`, `sheets.css` | The sheets. `INK.color` is the only difference between black and color |
| `build.py` | Prints them: `python3 build.py` (black), `python3 build.py "" print-sheets-color.pdf color`. It checks words cut off or outside the margins, type under 9 pt, labels that touch, and that Sow and Nursery agree (11 sowings, 536 seeds, 8 live trays) |
| `board.py`, `board.js`, `board.css` | The boards; run after both PDFs |

## Two characters

**A, the timetable (chosen, carried through all sheets).** One heavy rule at the top, the day at 38 points, everything in columns, trays in pairs.
**B, the seed packet.** A list at the side, trays 134 points wide, names at 20, a line drawing of each plant. Not chosen: the drawings say nothing the name doesn't, which he has turned down before, and the larger trays leave less room for notes. Only Sow is drawn in B.

## The look on paper

| Points | Used for |
|---|---|
| 38 | The day: the weekday bold, the date light |
| 30 | A kitchen on its crate slip; the day's number on Week |
| 15 to 17 | A name: variety, bed, crop, stake |
| 12.5 to 13 | Variety on the one-page sheet, the farm's name |
| 11 on 15 | Everything else, crop names on the one-page sheet included |
| 9 to 10 | Row numbers, column heads, garden names, the foot |

- **Lines:** the rule at the head, hairlines between crops and days, and lines a pencil writes on. Nothing else.
- **Trays:** rounded, square cells, dots for the seeds in a cell. Black: light tint, fine diagonal, fine dots, level lines. Color: the kept fruit colors, light beside dark, on a pale sage tray, each sown cell with a fine brown edge so that the color page still reads from a black laser. White is always empty.
- **Tick box, bar and name are one piece.** The bar runs down the variety's rows.
- **Empty paper is for the pencil:** faint lines on Sow and Week when at least two fit, blank stakes on Stakes.
- **Field:** each garden one soft shape as on the Map's round 2, today's beds solid, numbers at 12.5 points.
- **The farm's face:** its name in bold beside a small sprig. No logo of his is in the repository, so none is used.
- Color uses green for the head and today's beds, sage for grounds, orange-red only for seed that is short.
- A sign-off line never stands alone on a page: the last block goes with it.

## Changed since round 1

- "Short" is a column of its own (needed less on hand) in place of a box round the figure.
- On the one-page sheet the line "Sow, 14 trays, 15 varieties" went, so that crop names could be 11 points.
- A crop is named over its tray, and beside a variety only where the tray holds two crops.

## Real and made up

All names, beds, trays and figures are the made-up farm's (`tests/farm`), counted by the planner's own functions. The three kitchens and their orders are made up. The picture of the color page from a black laser is worked out, not printed.

Tried and not shown: a 200-cell day with ten trays alike; long variety names (they wrap; the one-page sheet then runs to two pages); August 1, a day with six beds and eight towers (Field runs to two pages); towers, crates, live trays and restaurants switched off.

**Not tested:** a real printer. **Not drawn:** the seed order sheet, stakes at the size he will buy, more than three kitchens, the Print key's panel with the new pages in it.

## Looked at for this round

| Example | Took | Where |
|---|---|---|
| [Piccolo seed packets](https://piccoloseeds.com/) | One very large thing, the name under it, then small tidy columns | The day at 38 points over quiet columns |
| [Art of the Menu](https://www.underconsideration.com/artofthemenu/) | A heavy rule and hairlines are enough to order a page; a name far larger than its lines | Head of every sheet, crate slips |
| [Fahrplan](https://muz.li/mcp/showcase/work/fahrplan/) and [the Swiss railways manual](https://peoplesgdarchive.org/item/17132/swiss-federal-railways-sbb-visual-information-system) (seen in round 1) | Columns that never move, bold only for what is looked up | Seed list, Pick, Week |

Hobonichi's site was opened, but its shop notice covered the pages, so nothing was taken from it.
